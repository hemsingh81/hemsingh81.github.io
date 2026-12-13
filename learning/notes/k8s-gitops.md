---
title: Chapter 10 · GitOps continuous delivery with Flux and Argo CD
track: Kubernetes and AKS
date: 2026-12-02
summary: How CloudCart ended month-9 configuration drift by moving from push-based kubectl deployments to pull-based GitOps, covering the reconciliation loop, removing cluster-admin credentials from CI, repository structure with Kustomize overlays and Helm values, the AKS Flux v2 extension and the Argo CD extension, image automation, Argo Rollouts canaries with Gateway API traffic splitting, secrets that never sit in Git, multi-cluster delivery with Fleet Manager, and rollback by git revert.
---

## In short

**GitOps** is a delivery model with one rule: **the cluster's desired state lives in Git, and an agent inside the cluster continuously makes reality match it.** Nobody, human or pipeline, changes the cluster directly. They change Git, and the cluster follows.

That one rule changes four things at once:

1. **Direction.** Classic CI/CD **pushes** changes into the cluster, so the pipeline needs credentials to the cluster. GitOps **pulls**: the agent in the cluster fetches from Git and a registry, so CI never holds a kubeconfig.
2. **Continuity.** A pipeline applies once and walks away. A GitOps controller runs a **reconciliation loop** every few minutes, so a manual change (drift) is detected and reverted.
3. **Audit.** Every change to production is a reviewed commit, with an author, a diff and an approval. "What changed at 14:02?" has an answer: `git log`.
4. **Rollback.** Going back means **reverting a commit**. The controller does the rest.

On AKS, the two tools are:

- **Flux v2**, offered as the AKS cluster extension **`microsoft.flux`**, which is **GA**. You configure it with `az k8s-configuration flux create`, Bicep or Terraform, and Azure tracks its compliance state.
- **Argo CD**, also offered as an AKS extension. It went to public preview in March 2026 and Microsoft has since announced general availability, but the exact GA date isn't confirmed here, so **check the current docs** before you rely on its support status.

Around them sit **Kustomize** (environment overlays), **Helm** (packaged charts with values), **image automation** (bump the tag in Git when a new image lands in `crcloudcart`), **Argo Rollouts** or **Flagger** (canaries with automatic analysis, using Gateway API to split traffic), and **Azure Kubernetes Fleet Manager** (placing the same configuration on many clusters, and staging upgrades with **update runs**, which are GA).

> 🔗 **Deep dive:** deployment strategies themselves (rolling, blue-green, canary, feature flags and DORA metrics) are taught in [the Services deployments chapter](#services-deployments), especially [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting). Infrastructure-as-code pipelines with OIDC are in [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation), and drift for Azure resources (not Kubernetes objects) is in [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide). This chapter is about what happens *inside* the cluster.

## The cluster crisis

### Month 9, Tuesday 12:15: the timeout that came back

It's month 9, three weeks after the flash sale from [Chapter 9](#k8s-autoscaling). The autoscaling fixes worked. But during the sale, people did what people do in an emergency: they fixed things by hand.

At 19:20 that Friday, **Indira Bhagat**, the on-call lead, had raised the payment provider timeout in `checkout-api`'s ConfigMap from 3 to 8 seconds with `kubectl edit`. It stopped a wave of false payment failures. Everyone agreed it was the right call. Nobody wrote it down in Git, because the weekend was a blur.

On Tuesday at 10:40, the checkout squad merges an unrelated change. Their GitHub Actions workflow runs as it always has: build the image, push it to `crcloudcart`, then `kubectl apply -f deploy/checkout/` with a kubeconfig stored as a repository secret. The folder in Git still says **3 seconds**. The apply quietly puts it back.

At 12:15, lunchtime traffic arrives. Payment failures climb to 4%. It takes Indira an hour to recognise her own fix being undone, because nothing in any log says "ConfigMap reverted". The pipeline log just says `configmap/checkout-api configured`, as it does every day.

At 13:10 she finally runs `kubectl get configmap checkout-api -n checkout -o yaml` and stares at one line: `PAYMENT_TIMEOUT_SECONDS: "3"`. "I changed this on Friday," she says to nobody in particular. "Didn't I?" She had. The cluster just had no memory of who changed what, or why.

> **Mini-challenge:** suppose Flux had already been reconciling `checkout-api` from Git every five minutes on that Friday. What would have happened to Indira's 19:20 `kubectl edit`, and what should she have done instead?
>
> <details><summary>Answer</summary>
>
> Flux would have set the timeout back to 3 seconds within five minutes, and the false payment failures would have returned that evening, loudly, instead of four days later. The right move is a one-line pull request (merged fast, with a webhook to skip the interval), or, if even that's too slow, `flux suspend` on that one `Kustomization`, the hand fix, then the commit and `flux resume`.
>
> </details>

### Thursday 21:30: the laptop apply

On Thursday evening, **Bhaskar Joglekar**, a backend developer on the basket service, is chasing a bug that only appears in production. Since the month-7 pen test ([Chapter 8](#k8s-security)), developers no longer have cluster-admin, but the basket squad kept **namespace edit** rights "temporarily, for the sale". Bhaskar applies a manifest from his feature branch to try a debug flag.

His branch was cut in month 7. Its Deployment still has the old resource requests, 1 vCPU and 2 GiB, from before the VPA right-sizing in Chapter 9. It also has `replicas: 4`, which fights the HPA every time he applies. By morning, NAP has added five nodes to fit the bloated basket pods. Nobody notices for two days.

Bhaskar did exactly what the access model allowed. The system made it possible for a laptop to be a deployment tool.

### The following Monday: "what is actually running?"

**Sarita Paranjape**, the platform lead, asks a simple question at the weekly review: **"For each service in production, does the cluster match Git?"**

Nobody can answer, so she writes a script that runs `kubectl diff` for every folder in every repository. The result:

- **41** objects in production differ from what Git says.
- Staging and production differ in **63** places that aren't meant to differ (image tags, replica minimums, feature flags, probe timings).
- Three Helm releases were upgraded by hand with `helm upgrade` and their values exist only on someone's laptop.
- One CronJob in `platform` exists in the cluster and in no repository at all.

```mermaid
pie showData
  title Sources of the 41 drifted objects, illustrative
  "Hand edits during the flash sale" : 14
  "Applies from laptops and branches" : 9
  "Pipelines applying part of a folder" : 8
  "Manual helm upgrade with local values" : 6
  "Unknown origin" : 4
```

Then **Shekhar Phadke**, the security engineer, adds the finding that turns a tidy-up into a project. The month-7 pen test report still has one open item: **every service repository's CI holds a kubeconfig with cluster-admin**, stored as a GitHub secret. Anyone who can push a workflow change to any branch of any of those 30 repositories can print it out (secret masking doesn't stop `base64`). One leaked token is the whole cluster.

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

**Mahesh Ranganathan**, the CTO, frames it in one sentence at Wednesday's architecture review: "If it isn't in Git, it doesn't exist, and nothing outside the cluster can write to it."

You lay out the plan:

1. **Pull, don't push.** Install the **Flux v2 extension** on every cluster. Flux pulls from a single **platform config repository**. CI pipelines lose their kubeconfigs entirely.
2. **One structure.** Separate **infra** (cluster add-ons, CRDs, namespaces, policies) from **apps** (the 30 services), with **Kustomize overlays** for staging and production, and **Helm** only where a chart already exists.
3. **Automated image updates** that write to Git, so a new image is a commit, not a `kubectl set image`.
4. **Canaries with automatic analysis** using **Argo Rollouts** and the Gateway API routes from [Chapter 5](#k8s-ingress-gateway).
5. **No secrets in Git**, only references to Key Vault.
6. **Break-glass, not edit rights.** Humans get read-only access. Emergency write access is time-limited and logged, and anything changed in an emergency is committed within the hour or Flux reverts it.

Indira asks the question everyone is thinking: "So next sale, when I need to change a timeout at 19:20, I open a pull request?" Yes, and the platform team makes that take under three minutes, end to end. You'll see how at the end of the chapter.

## Under the hood

### Push versus pull: the courier and the butler

Picture two ways to keep a large house stocked.

- **Push** is a courier service. The courier has a **master key**. When you order something, the courier lets themselves in and puts it on a shelf. If someone in the house moves it, the courier never knows. And anyone who copies the courier's key can walk in.
- **Pull** is a butler who lives in the house. A shopping list is pinned on the noticeboard outside (Git). Every few minutes, the butler reads the list, checks the shelves, fetches what's missing, removes what isn't on the list, and puts back anything that's been moved. Nobody outside needs a key. To change what's in the house, you change the list.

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

*In the push model, credentials flow **out** of the cluster to many places. In the pull model, the only thing with write access lives **inside** the cluster, and all its connections are outbound.*

**In plain English:** with push, something outside the cluster logs in and makes changes. With pull, a program inside the cluster reads a list in Git and makes the changes itself, so nothing outside ever needs the keys.

Where the analogy breaks: a butler who finds a moved vase only puts it back. Flux also *removes* things that aren't on the list (pruning), which is why a wrong list can empty a room.

#### Worked example: Indira's timeout, both ways

| Step | Push (month 8) | Pull (month 9 onwards) |
|---|---|---|
| Friday 19:20 hand edit | Sticks, silently | Reverted at the next reconcile, with an event and an alert |
| Who learns about the drift | Nobody, until Tuesday's apply | The on-call channel, within minutes |
| The real fix | A `kubectl edit` nobody remembers | A pull request with Indira's name and a reason |
| Tuesday's unrelated merge | Re-applies the old folder, reverting the fix | Changes only what the merge changed; the timeout is already 8 in Git |

> **Boundary check:** pull doesn't make bad changes safer; it makes *every* change go through the same door. A wrong value merged to `main` reaches production just as reliably as a right one. Reviews, canaries and fast reverts are still your safety net.

**Edge cases and exceptions:**

- **Non-Kubernetes steps.** A database migration or a Front Door rule change doesn't fit a pull loop. Keep those in pipelines and have them finish before the Git change that depends on them.
- **"Did it deploy?"** Push pipelines know when they've finished; pull pipelines must read status back. Wire commit statuses from the notification-controller from day one, or people will start running `kubectl` again just to check.

The pull model has two side benefits that CloudCart valued:

- **Private clusters are easy.** Flux needs outbound HTTPS to Git and to ACR. Nothing needs inbound access to the API server, so the API server can stay private and CI runners don't need a network path to it.
- **The same source can feed many clusters.** Twenty clusters pulling one repository is the same effort as one.

Push still has honest advantages: it's simpler to understand, the pipeline knows when a deploy has finished, and it works for things that aren't Kubernetes. GitOps answers the second point with **status and notifications** (below), and leaves Azure resources to the IaC pipelines in the Azure Infrastructure track.

### The reconciliation loop

Kubernetes is already built on control loops: the Deployment controller compares desired replicas with running pods and fixes the difference ([Chapter 2](#k8s-control-plane) covers the controller pattern). GitOps adds **one more loop on top**, whose "desired state" is a Git commit rather than an object in etcd.

**In plain English:** every few minutes, Flux reads Git, works out what the cluster should look like, applies the difference, and reports whether everything came up healthy. Then it does it again, whether or not anything changed.

**The everyday analogy:** a gardener with a planting plan. Each morning she walks the beds with the plan in hand: plants what's missing, pulls up what isn't on the plan, and straightens anything a visitor moved. If you want a new rose, you change the plan, not the bed. Where the analogy breaks: she only straightens the plants on her plan. A gnome someone added that the plan never mentions is left alone, just as Flux ignores fields it never set.

Flux v2 is a set of separate controllers, each with one job:

| Controller | Watches | Does |
|---|---|---|
| **source-controller** | `GitRepository`, `OCIRepository`, `HelmRepository`, `Bucket` | Fetches the source on an interval, verifies it (optionally checking commit or artefact signatures), and stores it as a tarball artefact with the revision, such as `main@sha1:4f2a…` |
| **kustomize-controller** | `Kustomization` (Flux's object, not the Kustomize file) | Runs a Kustomize build on a path in the artefact, decrypts SOPS secrets if configured, applies the result with **server-side apply**, prunes what was removed, and runs health checks |
| **helm-controller** | `HelmRelease` | Renders a chart with values and performs install, upgrade, test or rollback, with optional drift detection |
| **notification-controller** | `Provider`, `Alert`, `Receiver` | Sends events to Teams, Slack or a commit status, and receives webhooks that trigger an immediate reconcile |
| **image-reflector-controller** and **image-automation-controller** | `ImageRepository`, `ImagePolicy`, `ImageUpdateAutomation` | Scan a registry for new tags, pick the latest that matches a policy, and commit the new tag back to Git |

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

Four mechanisms in that loop matter in practice.

**Server-side apply and field ownership.** Flux applies with server-side apply, so the API server records which **field manager** owns each field. Flux owns the fields it sets. If a human changes one of *those* fields with `kubectl edit`, the next reconcile sets it back. That's how Indira's timeout change would have been handled: reverted within minutes, loudly, instead of silently four days later. Fields that Flux never set (for example, `status`, or `replicas` if Git leaves it out) are left alone.

> **Aha!** This is why **a Deployment managed by an HPA or KEDA must not set `replicas` in Git**. If it does, Flux and the HPA take turns overwriting each other, every interval. Leave `replicas` out of the manifest (or set it only for the first creation), and let the autoscaler own it. Bhaskar's laptop apply was a small version of exactly this fight.

**The inventory and pruning.** After each apply, the kustomize-controller records the list of objects it manages (the **inventory**) in the `Kustomization`'s status. Next time, anything in the old inventory but not in the new build is **deleted** if `prune: true`. Delete a file from Git and the object leaves the cluster. That's also what makes pruning dangerous: move a folder to the wrong path and Flux will delete everything that was in it. Protect critical objects with the annotation `kustomize.toolkit.fluxcd.io/prune: disabled`, and keep CRDs and namespaces in a separate `Kustomization` with pruning reviewed carefully.

**Health and dependencies.** With `wait: true`, a `Kustomization` isn't `Ready` until everything it applied is healthy (Deployments rolled out, Jobs complete). With `dependsOn`, the `apps` layer waits until the `infra` layer is `Ready`, so a HelmRelease never arrives before the CRD it needs.

**Status as the deployment signal.** In push CI, "deployed" means "the pipeline finished". In GitOps, "deployed" means "the `Kustomization` reports `Ready=True` at revision `9c1e`". The notification-controller turns that into a commit status on GitHub, so the pull request shows a green "deployed to production" tick, and into a Teams message if it fails.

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

*A failed build or apply never tears down what's running. The cluster stays on the last good revision, and the `Kustomization` reports `Ready=False` with the reason.*

The **suspend** state is the deliberate escape hatch. In a real emergency, the on-call engineer can suspend one `Kustomization`, change the cluster by hand, and resume after committing the fix. Suspension is itself an event that alerts, so it can't be forgotten.

#### Worked example: Thursday's laptop apply, replayed under Flux

Bhaskar applies his month-7 branch to `basket` at 21:30 (in month 9 he'd need break-glass, but suppose the old edit rights were still there):

| Field he changed | Owned by | What happens next |
|---|---|---|
| Requests back to 1 vCPU and 2 GiB | Flux (set in the base) | Restored to `300m` and `512Mi` at the next reconcile, within 5 minutes |
| `replicas: 4` | The HPA (Git leaves it out) | Flux ignores it; the HPA resets it at its next sync |
| A debug flag in the ConfigMap | Flux | Reverted, with a drift event naming the object |

NAP never adds five nodes, because the bloated requests last minutes, not days.

> **Boundary check:** reconciliation corrects drift in objects Flux manages, on its interval. It can't see objects outside its inventory (the orphan CronJob in `platform` stays until someone adds or deletes it), and it can't undo what a change *did* while it was live.

**Edge cases and exceptions:**

- **Immutable fields.** Changing a Deployment's `selector` or a Job's template fails to apply, and the `Kustomization` goes `Ready=False`. `spec.force: true` lets Flux delete and recreate such objects; use it per object, knowingly, because recreation means downtime.
- **Git is down.** The source fails, the cluster stays on the last good revision, and nothing is torn down. Alert on a stale source, not just on failed applies.
- **Admission says no.** If Azure Policy or Pod Security rejects an object, the whole apply reports the error. Run the same policies in CI so a pull request fails before Flux does.

> **Mini-challenge:** the base for `catalog-api` sets `replicas: 6`, and an HPA scales it between 6 and 40. It's 12:00 and the HPA wants 30. What does the replica count look like over the next 15 minutes with a 5-minute interval?
>
> <details><summary>Answer</summary>
>
> A sawtooth: the HPA scales to 30, Flux sets 6 at the next reconcile, the HPA scales back up, and so on every five minutes, with pods created and killed each time. That's this chapter's "Flux versus the HPA" war story. Delete the `replicas` line from Git.
>
> </details>

### Removing cluster-admin from CI

The most important security outcome of GitOps is what **disappears**: the cluster credentials in 30 repositories. Here's what changed at CloudCart, layer by layer.

1. **CI builds and publishes only.** GitHub Actions authenticates to Azure with **OIDC workload identity federation** (no stored secret; the mechanism is in [Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else)). Its identity has `AcrPush` on `crcloudcart` and nothing else. It builds, scans, signs ([Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images)) and pushes the image.
2. **The tag reaches Git, not the cluster.** Either CI opens a pull request against the config repository to bump the tag, or Flux image automation commits it. Either way, the change is a reviewed commit.
3. **The cluster has no local accounts.** AKS uses Microsoft Entra ID authentication with **Azure RBAC for Kubernetes**, and `--disable-local-accounts` removes the static admin kubeconfig. There's no certificate to leak.
4. **Humans read, they don't write.** Developers get the built-in **Azure Kubernetes Service RBAC Reader** role on their namespaces. Platform engineers get **Writer** only through a just-in-time, approved, time-limited group (break-glass), with every action in the audit log.
5. **Flux itself is fenced in.** By default the kustomize-controller acts with broad rights inside the cluster. CloudCart narrows it: the `infra` layer runs with the controller's own identity, but every app team's `Kustomization` sets `serviceAccountName` to a service account that can only touch its own namespace. A bad commit in `basket` can't create a ClusterRole.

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

After the change, Shekhar's open pen-test item closes. The number of identities that can write to the production cluster drops from "30 pipelines, 40 engineers and anyone who read a kubeconfig" to **the Flux controllers and one break-glass group**.

**In plain English:** before, thirty pipelines carried a key that could change anything in the cluster. Now the only thing that changes the cluster lives inside it, and everyone else can only propose changes in Git.

**The everyday analogy:** a hotel that stops handing master keys to every delivery firm. Deliveries now go to the front desk (Git), and only the housekeeper who lives in the building (Flux) carries keys, and only for the floors she's assigned. Where the analogy breaks: whoever can rewrite the front desk's delivery list can still get anything carried upstairs, which is why the repository needs the same care as the keys did.

> **Boundary check:** GitOps doesn't remove power; it relocates it. The crown jewels are now the `main` branch of `platform-config`, the Flux controllers' own permissions and the break-glass group. A compromised `infra` reconciler is cluster-admin by another name.

**Edge cases and exceptions:**

- **AcrPush is a deploy right in staging.** With image automation on, anyone who can push a matching tag to `crcloudcart` can change what staging runs. That's why signature verification at admission matters, not just in the pipeline.
- **Break-glass that never ends.** A time-limited group with no expiry alert quietly becomes standing access. Alert on every activation and review them weekly.

> **Mini-challenge:** an attacker gains push access to one service repository's workflow files. In month 8 that leaked a cluster-admin kubeconfig. What can they do in month 9?
>
> <details><summary>Answer</summary>
>
> They can get an image built and pushed with `AcrPush`, and open a pull request to `platform-config`. They can't merge it without the CODEOWNERS approval, and they can't touch the cluster directly. The real gap is staging image automation: a tag matching the policy would deploy itself, unless admission refuses unsigned images. Production stays behind the promotion review.
>
> </details>

> **Interview tip:** when an interviewer asks "why GitOps?", don't lead with "Git is the source of truth"; every pipeline claims that. Lead with **credential direction**: no system outside the cluster can write to it. Then drift correction, then audit. That ordering shows you think like a platform owner.

> **Watch out!** Moving credentials *out* of CI concentrates power in the **config repository**. Whoever can merge to `main` of `platform-config` can change production. Protect it like production: required reviews, CODEOWNERS per folder (`apps/basket/` owned by the basket squad, `infra/` by the platform team), signed commits if you verify them, and branch protection that even admins can't bypass silently.

### Repository structure: apps, infra and environments

GitOps succeeds or fails on the shape of the repository. CloudCart chose **one config repository** (`platform-config`) separate from the 30 service repositories. Service code and its Dockerfile stay with the service; *how it runs in each environment* lives in the config repository. That split means a config change never triggers a rebuild, and an image build never changes production by itself.

**The everyday analogy:** a restaurant group's recipe book. Each dish has one master recipe (the base). Each branch keeps a short card of local changes: "less chilli in Leeds", "bigger portions in Manchester" (the overlays). If a branch's card is longer than the recipe, it isn't a variation any more; it's a different dish.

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

The two layers deserve different treatment:

- **infra** is owned by the platform team, changes weekly, installs things that apps depend on (CRDs above all), and is reconciled **first**. Its pruning is reviewed by a human, because deleting a CRD deletes every object of that kind.
- **apps** is owned by the service squads through CODEOWNERS, changes many times a day, and is reconciled **after** infra with `dependsOn`.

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

**Kustomize** is built into `kubectl` and needs no templating language. You write normal YAML once in a **base**, then each **overlay** lists the base and applies **patches**: change the image tag, add a label, raise a limit. An overlay should be *short*. If staging and production overlays are each 400 lines, you don't have a base; you have two copies.

CloudCart's rules for overlays:

- Image tags are set with Kustomize's `images:` field in the overlay, never by editing the base.
- Environment-specific values (host names, Key Vault names, client IDs) go in a small patch or a generated ConfigMap, never copied manifests.
- The difference between staging and production must be **reviewable at a glance**: `diff apps/overlays/staging apps/overlays/production` should fit on one screen. The month-9 audit's 63 unintended differences came from copies, not patches.

#### Helm charts with values

Some things arrive as Helm charts: cert-manager, Argo Rollouts, a vendor's agent. Rewriting them as raw YAML is wasted effort. Flux's **HelmRelease** installs a chart from a `HelmRepository` or, better, an **OCI** chart in `crcloudcart`, with values held in Git. The helm-controller owns the release; nobody runs `helm upgrade` by hand again.

Two settings fix the "values on someone's laptop" problem from the audit:

- `valuesFrom` a ConfigMap generated per overlay, so each environment's values are visible in Git;
- **drift detection** on the HelmRelease, so a manual `helm upgrade` or `kubectl edit` on a chart-managed object is detected and corrected like any other drift.

CloudCart's own services stay as Kustomize, because a chart for one service, used by one team, is a template engine nobody needs. **Rule of thumb: Helm for things you consume, Kustomize for things you own.**

#### Worked example: the timeout, the right way

Indira's 8-second payment timeout becomes one line in one patch, `apps/overlays/production/checkout/config-patch.yaml`. The pull request diff is three lines long, CODEOWNERS asks the checkout squad to approve, and the merge message says why. Staging keeps 3 seconds until someone decides otherwise, and `diff` of the two overlays shows that difference on purpose, not by accident.

> **Boundary check:** one config repository scales to tens of services and a handful of clusters. With hundreds of teams, merge contention and review load push towards one repository per team or per domain, each with its own Flux source. The structure is a choice, not a law.

**Edge cases and exceptions:**

- **Shared files are hot spots.** `clusters/` and anything under `infra/` affect everyone. Give them stricter CODEOWNERS and a second reviewer, as CloudCart did after the rename war story.
- **Generated ConfigMaps rename themselves.** Kustomize's `configMapGenerator` adds a content hash to the name, so a change rolls the pods that use it. That's usually what you want; a ConfigMap referenced from outside the overlay will break, though.

### The AKS Flux v2 extension

On AKS you can install Flux yourself with the Flux CLI, or let Azure manage it as a **cluster extension**. The extension type is **`microsoft.flux`** and it's GA. Microsoft installs and upgrades the Flux controllers, plus two of its own components that connect Flux to Azure Resource Manager. The configuration you create becomes an Azure resource of type `Microsoft.KubernetesConfiguration/fluxConfigurations`, which means:

- it can be created with `az`, **Bicep** or **Terraform**, like any other Azure resource;
- its **compliance state** (is each `Kustomization` reconciled?) is visible in the Azure portal and through Azure Resource Graph;
- **Azure Policy** can require that every cluster in a subscription has a given GitOps configuration, so a new cluster arrives already pointed at the right repository ([the Azure Policy chapter](#az-governance-policy) covers deploy-if-not-exists).

The single command that wires a cluster to the repository:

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

If the extension isn't installed yet, the command installs it. Check the current CLI reference for the exact syntax of `dependsOn` in your shell and for repository authentication options. CloudCart's repository is private: the source uses a read-only GitHub App or deploy key held as a Kubernetes Secret created by the platform bootstrap, never a personal token. Newer Flux versions can also authenticate to Azure DevOps repositories and to ACR with **workload identity** (`provider: azure`), removing that last secret; check the current Flux and extension docs for the versions that support it.

> **Aha!** The extension gives you two places to look when something's wrong: Azure (the `fluxConfigurations` resource and its compliance state) and Kubernetes (`flux get kustomizations -A`, `kubectl describe kustomization`). They show the same truth from two angles. Azure is for "which of my 20 clusters are out of sync?"; Kubernetes is for "why is this one stuck?".

**In plain English:** the extension is Flux installed and kept up to date by Azure, with each cluster's GitOps setup visible as an Azure resource you can create, report on and enforce like any other.

> **Boundary check:** Microsoft manages the Flux *controllers*, not your repository, your manifests or your reconcile failures. The extension's Flux version can lag upstream releases, so check the extension's release notes before relying on a brand-new Flux feature.

**Edge cases and exceptions:**

- **Two Fluxes in one cluster.** Installing the extension on a cluster bootstrapped with the Flux CLI gives two sets of controllers fighting over the same CRDs. Remove one first.
- **Auto-upgraded APIs.** With `autoUpgradeMinorVersion: true`, a minor upgrade can deprecate a Flux API version your manifests still use. Watch the deprecation warnings and move manifests forward on your schedule.

### The Argo CD extension

**Argo CD** is the other mainstream GitOps controller, and many teams prefer it. Its model is the same pull-and-reconcile loop, with different strengths:

- a polished **web UI** that shows every application as a tree of live objects, with diffs and sync status;
- **Applications** and **ApplicationSets** (generate one Application per cluster, per folder or per pull request);
- **sync waves and hooks** for ordering within one application;
- **AppProjects** that restrict which repositories, clusters and namespaces each team may deploy to;
- `selfHeal` and `prune` options on automated sync, equivalent to Flux's drift correction and pruning.

On AKS and Arc-enabled clusters, Microsoft offers Argo CD as a **cluster extension** too. It went to **public preview in March 2026**, and Microsoft has published a general-availability announcement, but the exact GA date isn't confirmed in our verified facts, so **check the current docs** for its support status, extension type name and supported settings before standardising on it.

How CloudCart chose:

| Question | Flux v2 (`microsoft.flux`) | Argo CD |
|---|---|---|
| Azure-managed extension | Yes, GA, long-standing | Yes; check current docs for GA status |
| UI | None built in (Azure portal shows compliance) | Rich UI, a big draw for app teams |
| Model | Many small CRDs, composable | Applications and ApplicationSets |
| Multi-tenancy | Impersonation per `Kustomization` | AppProjects plus SSO roles |
| Helm | `HelmRelease`, real Helm releases | Renders charts to manifests, no Helm release history |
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

CloudCart chose **Flux** for the reconciliation layer, because it was GA as an extension, managed through Azure, and its `HelmRelease` keeps genuine Helm history. It chose **Argo Rollouts** for canaries, because the squads already knew it and its Gateway API support fitted Chapter 5. Mixing them is common and supported: Flux applies the `Rollout` object; the Rollouts controller performs the canary.

> **Interview tip:** "Flux or Argo CD?" has no wrong answer. What interviewers listen for is whether you can name what decides it: who operates it, whether teams want a UI, how multi-tenancy is enforced, how Helm releases are tracked, and whether a managed extension is available and supported on your platform.

> **Boundary check:** Argo CD's UI is a feature and an attack surface. Anyone who can press "Sync" or edit parameters in the UI is changing production outside a pull request, so restrict it with AppProjects and SSO roles, or make it read-only for most people.

### Image automation: the tag lives in Git

If the cluster only changes when Git changes, a new image must produce a **commit**. There are two ways:

1. **CI opens the pull request.** After pushing `checkout-api:2026.12.4`, the service's workflow edits `apps/overlays/staging/kustomization.yaml` in `platform-config` and opens a PR. Staging PRs auto-merge after checks; production PRs need a squad approval. Simple and explicit.
2. **Flux image automation.** An `ImageRepository` scans `crcloudcart` for tags. An `ImagePolicy` selects the newest tag matching a rule (a semver range, or a date-stamped pattern). An `ImageUpdateAutomation` rewrites the marked line in Git and commits, to `main` or to a branch that opens a PR.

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

CloudCart uses image automation **for staging only**. Production promotion is a pull request that copies the staging tag into the production overlay, approved by the squad. That keeps a human decision between "it built" and "customers see it", and makes the production history a clean list of promotions.

Two cautions. Use **immutable, unique tags** (date-plus-build, or semver), never `latest`, or Git can't describe what's running. And verify **signatures at admission** as well, so a tag that somehow points at an unsigned image is refused by the cluster, not just by the pipeline.

**The everyday analogy:** a library's catalogue. A new book on the shelf isn't "in the library" until the catalogue says so. Image automation is the librarian who adds new arrivals to the staging catalogue automatically; production's catalogue only changes when a person signs the slip. Where the analogy breaks: the librarian trusts the spine label. If a tag is moved to a different image, the catalogue still reads the same, which is why tags must be immutable.

**Edge cases and exceptions:**

- **Pre-release tags.** A semver range such as `>=2026.0.0` normally skips pre-releases like `2026.12.4-hotfix1`, so a hand-built hotfix tag won't deploy itself (check the current Flux docs for the exact rule). Name tags with that in mind.
- **The bot and humans both push to `main`.** The automation's push can fail on a race; it retries next interval. If staging updates seem slow, check the `ImageUpdateAutomation` status before blaming ACR.

### Progressive delivery: canaries that judge themselves

A rolling update replaces pods gradually, but it only checks **readiness**: "does the pod answer its probe?" It never asks "is the error rate worse than before?" A bad release that passes probes rolls out to 100% of users in minutes. **Progressive delivery** adds the missing question.

**Argo Rollouts** replaces a `Deployment` with a `Rollout` object (same pod template) and adds a **strategy**: a list of canary steps, each setting a traffic weight, pausing, or running an **analysis**. An `AnalysisTemplate` queries a metrics provider (Prometheus is the common one) and decides success or failure from a condition such as "5xx rate below 1% and p99 below 400 ms".

Chapter 5 already gave `checkout-api` two Services and an `HTTPRoute` with weights, as shown in [Canary weights in HTTPRoute](#k8s-ingress-gateway/h-canary-weights-in-httproute). Rollouts automates those weights through its **Gateway API traffic-router plugin**: at each step, it edits the `backendRefs` weights on the `HTTPRoute`. The Gateway (app routing on Istio, or AGC) does the splitting. **Flagger**, from the Flux family, does the same job with its own `Canary` object and native Gateway API support; either works.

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

**In plain English:** a canary sends a small share of real users to the new version, measures whether it behaves as well as the old one, and only then sends more. If the numbers turn bad, traffic goes back to the old version automatically.

**The everyday analogy:** a restaurant's soft opening. The new menu goes to one table in twenty for an evening. If those diners send plates back, the kitchen reverts to the old menu before the full house arrives. Where the analogy breaks: diners complain out loud. Software doesn't; you only hear what your metrics measure, so a version that returns fast, polite, *wrong* answers sails through a 5xx check.

#### Worked example: is 5% enough to judge?

Illustrative numbers. At lunchtime `checkout-api` serves about 2,000 requests a minute, so a 5% canary sees about 100 a minute and 1,000 over the 10-minute analysis. A 1% threshold then means about 10 errors in the window: enough to tell a real problem from bad luck. `loyalty-api` at 20 requests a minute gives its canary one request a minute: a single timeout reads as 100% errors. That's why CloudCart started with two services.

The cost of progressive delivery isn't the YAML. It's the **metrics**. An analysis is only as good as the signal: you need per-version labels on request metrics (the canary and stable pods must be distinguishable), enough traffic at 5% for the numbers to mean something, and thresholds the squad actually believes. Metrics, SLOs and alerting are covered in the [Observability and SRE track](#sre-story). CloudCart's first month used analysis only on `checkout-api` and `basket-api`, the two services with enough traffic to judge at 5%.

> **Watch out!** Canaries test **code**, not **data**. Both versions share the same database, so a schema change must be backwards compatible before the canary starts (expand, migrate, contract). See [the database section of the Services deployments chapter](#services-deployments/h-the-database-where-zero-downtime-goes-to-die).

> **Boundary check:** a canary judges what it measures, in the window it measures. Slow leaks, batch jobs that run at midnight and bugs that only hit 0.1% of baskets will pass a 10-minute 5xx check. It shrinks the blast radius of obvious failures; it doesn't prove a release correct.

**Edge cases and exceptions:**

- **Clients that see both versions.** A user can hit stable on one request and canary on the next. If the versions disagree on a cookie or a response shape, that user breaks. Keep both versions compatible, or use header-based routing for sticky canaries.
- **No data is not good data.** If the canary gets no traffic (a route weight that didn't apply), the query returns nothing or `NaN`. Argo Rollouts treats that as an error or failure and, after its limit, aborts, which is the safe outcome; check the template's limits.

> **Mini-challenge:** the canary of `checkout-api:2026.12.4` aborts at the 25% step. Git still says `2026.12.4`. Bhaskar suggests running `kubectl argo rollouts promote` "to get past it". What happens, and what should the on-call do?
>
> <details><summary>Answer</summary>
>
> Promoting skips the failing analysis and sends the bad version to 100% of users, from outside Git's review. The on-call should leave the aborted rollout on stable, revert the promotion commit in `platform-config`, and let Flux converge, so desired and running agree on `2026.12.3`.
>
> </details>

### Secrets in GitOps

"Everything in Git" has one exception that everyone hits in week one: **secrets**. [Chapter 6](#k8s-secrets-config) already moved CloudCart off base64 Secrets in Git and onto Key Vault. GitOps has to respect that. The options:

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

CloudCart's order of preference:

1. **No secret at all.** Workload identity to Service Bus, SQL, Storage and Key Vault ([the managed identity chapter](#sec-managed-identity)). Git holds a client ID, which isn't a secret.
2. **A reference in Git, the value in Key Vault.** A `SecretProviderClass` (Key Vault CSI, with rotation) lives in Git; the secret never does. This covers the payment provider's API key.
3. **Encrypted in Git, only if unavoidable.** SOPS-encrypted files, decrypted by the kustomize-controller using a key in Key Vault, with the controller authenticated by workload identity. Useful for bootstrap values in `infra`. It works, but every encrypted secret is still a secret with no rotation story, so CloudCart keeps fewer than five.

The test is simple: if the config repository were made public by mistake tomorrow, would you need to rotate anything? The answer should be "no".

**The everyday analogy:** a recipe that says "a pinch of saffron from the locked cupboard". Anyone can read the recipe; only the cook with the key can follow it. A plain Secret in Git is a recipe with the saffron taped to the page.

**Edge cases and exceptions:**

- **SOPS key loss.** If the Key Vault key that encrypts SOPS files is deleted or its access removed, Flux can't decrypt and the `infra` layer stops applying. Turn on soft delete and purge protection for that vault, and alert on decryption failures.
- **Git history remembers.** Deleting a leaked secret in a new commit leaves it in history. Rotate it first; rewriting history is cleanup, not remediation.

### Multi-cluster delivery with Fleet Manager

By month 9, CloudCart has four clusters: staging and production in UK South, a production cluster in West Europe for EU customers, and a small tools cluster. Pointing each one at a different path in `platform-config` works (that's what the `clusters/` folder is for), but two jobs get harder with every cluster: rolling out **the same thing everywhere in a safe order**, and **upgrading Kubernetes** without upgrading everything at once.

**Azure Kubernetes Fleet Manager** helps with both:

- **Update runs** are **GA**. You define an **update strategy** with **stages** (for example: staging, then tools, then UK South production, then West Europe production), with wait times between stages, and Fleet upgrades the Kubernetes version or node images stage by stage. A setting to allow a maximum number of failures per run is in preview (check the current docs).
- **Resource placement** is **GA (2026-07-28, v1 APIs)**. On the Fleet **hub**, a `ClusterResourcePlacement` selects namespaces or cluster-scoped objects and places them onto member clusters chosen by labels, by a fixed list, or by a count. Arc-enabled member clusters are GA too (2026-06-02).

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

CloudCart's division of labour:

- **Flux on each member cluster** still delivers that cluster's apps from its own path. Squads see one model.
- **Fleet resource placement** distributes the few things that must be **identical everywhere** (the `platform-shared` namespace with network policies, PriorityClasses and the headroom deployment), from one Flux-managed hub.
- **Fleet update runs** handle Kubernetes and node image upgrades in stages, so the West Europe cluster upgrades only after UK South has run a week cleanly.

Don't build two competing sources of truth: an object should be placed by Fleet *or* reconciled by a member's Flux, never both.

**The everyday analogy:** a restaurant chain. Head office sends the same food-safety poster to every branch (resource placement) and schedules kitchen refits one branch at a time (update runs). Each branch still writes its own specials board (member Flux). Where the analogy breaks: a poster is copied once, but placement keeps reconciling, so a branch that tears it down gets another.

> **Boundary check:** Fleet places objects and orders upgrades; it isn't a release gate for app changes. A bad network policy placed with `PickAll` reaches every customer-facing cluster as fast as Fleet can deliver it, so test it in staging through the same placement first.

**Edge case: an update run is only as safe as its waits.** A one-day wait between UK South and West Europe catches failures that show in a day. A bug that appears under a Monday peak needs a longer soak, or a health check in the stage.

### Rollback by git revert

With GitOps, rollback is not a special operation. It's a normal change: **revert the commit**, merge, and the controller converges on the old state.

```mermaid
sequenceDiagram
  participant I as Indira, on call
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

That's the three-minute path Indira asked for: a webhook **Receiver** removes the wait for the next interval, and a pre-approved "revert" pull request template with on-call approval removes the wait for a reviewer.

What `git revert` does **not** undo, and what CloudCart's runbook spells out:

- **Database migrations.** Reverting the code doesn't un-migrate the schema. That's why migrations are expand-only during a release.
- **Pruned objects with data.** If the bad commit deleted a PersistentVolumeClaim and Flux pruned it, reverting recreates an *empty* claim. Keep `prune: disabled` on anything holding state.
- **External side effects.** Messages sent, e-mails delivered and payments captured stay done.
- **Anything outside Git.** If the incident was caused by a manual change, revert can't see it. That's the drift GitOps exists to prevent.

And one habit to unlearn: **don't use `kubectl rollout undo` or `helm rollback` in a GitOps cluster.** They change the cluster without changing Git, so the next reconcile rolls *forward* to the bad version again. The only legitimate exception is Argo Rollouts' own automatic abort during a canary, which is why the revert commit follows it.

**The everyday analogy:** a shared online document with version history. You don't fix a bad edit by changing your printed copy; you restore the earlier version, and everyone's view updates. `kubectl rollout undo` is scribbling on the printout.

> **Mini-challenge:** at 12:20 a bad `basket-api` release (a plain Deployment, not a Rollout) is live. Indira runs `kubectl rollout undo deployment/basket-api -n basket`. Errors stop. The `Kustomization` interval is 5 minutes. What happens by 12:30?
>
> <details><summary>Answer</summary>
>
> At the next reconcile Flux sees the image differs from Git and applies the bad tag again, so errors return within five minutes. The undo bought minutes, not safety. Revert the promotion commit (or suspend the `basket` `Kustomization` under break-glass while the revert is reviewed).
>
> </details>

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Any cluster that more than one person changes.** Drift starts with the second engineer.
- **Regulated or audited environments**, where "who changed production, when, and who approved it?" must have a one-command answer.
- **Private clusters**, where nothing outside should reach the API server.
- **Many clusters** that should run the same platform layer, with Fleet Manager for placement and staged upgrades.
- **Services with enough traffic to judge a canary**, for progressive delivery on top.

### When NOT to use it

- **Azure resources.** Key Vaults, SQL databases and VNets belong to Bicep or Terraform pipelines ([the IaC chapter](#az-iac)). Running Azure infrastructure through in-cluster controllers is possible, but it hides Azure changes behind Kubernetes and couples their lifecycles.
- **Ephemeral experiments.** A throwaway dev cluster for an afternoon spike doesn't need a reconciliation loop.
- **Secrets as values.** Git holds references, not secrets.
- **One-off operational actions.** Draining a node, restarting a pod or capturing a heap dump are actions, not desired state. They stay as audited `kubectl` commands under break-glass.
- **Progressive delivery for low-traffic services.** At 5% of 20 requests a minute, the analysis is noise. Use a plain rolling update with good probes.

### Hard boundaries and costs

- **The config repository becomes production.** Its branch protection, CODEOWNERS and reviewer list are now your change-control system.
- **Reconciliation has a delay.** The interval (or a webhook) plus apply plus health checks. Plan "time to production" around it.
- **Pruning is a loaded weapon.** A wrong path or a deleted folder deletes live objects. Disable pruning on state-holding objects and CRDs.
- **Ordering is your job.** CRDs before custom resources, namespaces before workloads: `dependsOn` and layers, or failures on first install.
- **Two owners of one field means a fight.** Leave `replicas` to the autoscaler; never let Fleet placement and member Flux both manage one object.
- **Emergencies need a fast lane.** Without a quick revert path and a documented suspend procedure, people will bypass GitOps under pressure and drift returns.
- **The Argo CD extension's support status** must be checked in the current docs before you standardise on it.

## AKS vs Azure Container Apps lens

Azure Container Apps has **no in-environment GitOps controller** to install, because there's no cluster API for you to reconcile against. Its delivery model is **push through Azure Resource Manager**: a pipeline, `az containerapp update`, or Bicep creates a new **revision**, and you set **traffic weights** across revisions for blue-green or canary.

| Concern | AKS with GitOps | Azure Container Apps |
|---|---|---|
| Desired state | Git, reconciled continuously in-cluster | ARM resource, set by your pipeline or IaC |
| Drift correction | Automatic every interval | Re-run IaC, or detect with what-if and Azure Policy |
| CI credentials | None to the cluster | A narrowly scoped Azure role on the container app, via OIDC |
| Canary | Argo Rollouts or Flagger with automatic analysis | Revision traffic weights; analysis is your pipeline's job |
| Rollback | `git revert` | Shift traffic back to the previous revision |
| Multi-environment | Kustomize overlays | Separate apps or environments, parameterised IaC |

What you lose on ACA is the **continuous** correction and the automatic canary judgement. What you gain is that there's far less to drift: no add-ons, CRDs or node pools. Think of it as a serviced apartment with a strict inventory: fewer things to move, but nobody walks round each morning putting them back. The revision model is covered in [Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment); the full platform choice is [Chapter 11](#k8s-aks-vs-aca).

> **Mini-challenge:** suppose Malini's loyalty squad lands on ACA after the month-10 debate. Someone changes an environment variable in the portal during an incident. With no GitOps loop, how does CloudCart find and fix the drift?
>
> <details><summary>Answer</summary>
>
> Re-running the Bicep deployment puts the declared value back, and a scheduled what-if in the pipeline reports the difference before it does. Azure Policy can audit some settings. It's detection on a schedule, not correction every five minutes, so the "commit within the hour" rule matters even more there.
>
> </details>

## Production YAML and commands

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

The same configuration in Bicep, so every new cluster arrives connected (shape only: check the current API version and property names):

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

The Rollouts controller loads the Gateway API plugin from its ConfigMap. Pin the plugin version and its checksum, because it's a binary the controller downloads and runs ([the supply chain chapter](#sec-devsecops) explains why).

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

- [ ] No CI pipeline holds a kubeconfig; local accounts disabled; humans read-only outside break-glass.
- [ ] `platform-config` has branch protection, CODEOWNERS per folder and required reviews.
- [ ] Infra and apps are separate `Kustomization`s; apps `dependsOn` infra.
- [ ] Every tenant `Kustomization` impersonates a namespace-scoped service account.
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

> **War story:** *The rename that deleted a namespace.* A platform engineer renamed `apps/overlays/prod` to `apps/overlays/production` and updated the path in the same commit, but in the wrong cluster file. Flux built an empty path for production, saw its whole inventory missing, and pruned it. Pods vanished in 40 seconds. The fix was quick (revert), but the lesson stuck: CloudCart now protects namespaces with `prune: disabled` and requires a second reviewer for any change under `clusters/`.

> **War story:** *Flux versus the HPA.* After the migration, `catalog-api` swung between 6 and 40 replicas every five minutes. The base manifest still had `replicas: 6`. Each reconcile set 6, the HPA set 40, and pods churned through every cycle. Removing one line from Git ended it. The same fight happens with VPA-managed requests if Git and the VPA both set them.

> **War story:** *The suspension nobody resumed.* During an incident, someone suspended the `apps` Kustomization in staging and went home. For three weeks staging ignored every merge, and the squads tested against stale code. Now a suspended Kustomization older than four hours pages the on-call lead.

## Interview corner

**Q1. What problem does GitOps solve that a good CI/CD pipeline doesn't?** Credential direction and drift. Push pipelines need write credentials to the cluster and apply once, so manual changes persist unseen. A pull-based controller inside the cluster is the only writer, reconciles continuously, and makes every change a reviewed commit. More in [Tier 2](#k8s-interview-tier2).

**Q2. Explain Flux's reconciliation loop.** source-controller fetches and packages a Git revision; kustomize-controller builds the path, applies with server-side apply, prunes objects missing from the new inventory, waits for health, and sets `Ready` with the revision. It repeats every interval even with no new commit, so drift is reverted.

**Q3. How do you roll back in a GitOps cluster, and what won't it undo?** Revert the commit and let the controller converge, with a webhook to skip the interval. It won't undo schema migrations, data in pruned volumes, or external side effects. `kubectl rollout undo` and `helm rollback` are anti-patterns, because the next reconcile rolls forward again.

**Q4. How do canaries work with Gateway API?** Argo Rollouts (or Flagger) creates a canary ReplicaSet, edits the HTTPRoute's `backendRefs` weights step by step, and runs an analysis against metrics between steps. On failure it sets the canary weight to 0 and aborts; then you revert Git so desired state matches.

**Q5. You have 20 AKS clusters. How do you deliver and upgrade them?** Flux on each cluster from one repository with per-cluster paths; Fleet Manager resource placement for the identical platform layer; Fleet update runs with stages and wait times for Kubernetes and node image upgrades. See [Tier 3](#k8s-interview-tier3).

## Check your understanding

1. **Recall:** in a pull-based model, which component holds write access to the cluster, and where does it run?

<details><summary>Answer</summary>

The GitOps controller (Flux's kustomize-controller and helm-controller, or Argo CD), running inside the cluster. Its connections to Git and ACR are outbound.

</details>

2. **What happens if** someone runs `kubectl edit` on a field that Flux set, and on a field Git never mentions?

<details><summary>Answer</summary>

The Flux-owned field is set back at the next reconcile. The other field is left alone, because Flux only manages the fields it applied.

</details>

3. **What happens if** a commit moves an overlay folder and the cluster file points at an empty path, with `prune: true`?

<details><summary>Answer</summary>

Flux builds nothing, sees its whole inventory missing, and deletes it. Protect namespaces and stateful objects with `prune: disabled`, and review changes under `clusters/` twice.

</details>

4. **Which would you choose** for a service at 20 requests a minute: an Argo Rollouts canary with analysis, or a rolling update with good probes?

<details><summary>Answer</summary>

The rolling update. At 5% the canary sees about one request a minute, so its analysis is noise.

</details>

5. **Which would you choose** to roll back a bad production release: `helm rollback`, `kubectl rollout undo` or `git revert`?

<details><summary>Answer</summary>

`git revert` of the promotion commit, with a webhook to reconcile at once. The other two change the cluster without changing Git, so the next reconcile rolls forward again.

</details>

## Key takeaways

1. **GitOps is about who can write to the cluster.** Only the in-cluster controller; nothing outside.
2. **The loop never stops.** Continuous reconciliation turns drift from a mystery into an event.
3. **The config repository is production.** Protect it accordingly.
4. **Infra before apps, base plus short overlays, Helm for what you consume.**
5. **Let one owner own each field.** No `replicas` in Git for autoscaled workloads.
6. **Image tags reach the cluster through Git.** Automate staging, review production.
7. **Canaries need metrics you trust**, and they never protect your schema.
8. **Rollback is `git revert`**, rehearsed, with a fast lane for on-call.
9. **Flux extension is GA; check the Argo CD extension's status** before standardising.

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
