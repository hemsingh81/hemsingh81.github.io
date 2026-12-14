---
title: Module 2 answers · Kubernetes (AKS) & Container Orchestration (Q51–Q100)
track: Solution Architect Interview Encyclopedia
date: 2026-12-06
summary: Full architectural answers to the Module 2 scenarios on AKS node pools, upgrades, disruption budgets, autoscaling, pod networking, ingress and Azure Container Apps, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 2 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover AKS node pools, upgrades and disruption budgets; autoscaling with KEDA and Node Auto Provisioning; pod networking; ingress, Gateway API and service mesh; and Azure Container Apps.

**All 50 answers are here: Q51–Q100.** The titles are also listed in [Index Part 1](#sa-index-1/h-module-2-kubernetes-aks-container-orchestration-q51-q100), and the next module continues in [Module 3 answers](#sa-m03). Module 1 (compute and serverless) is answered in full in [Module 1 answers](#sa-m01).

Product behaviour, settings and limits were checked against Microsoft Learn, kubernetes.io and the KEDA docs in December 2026, and the pages relied on are listed under Sources. Anything that could not be confirmed is marked "check the current docs" or "shape only". All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Node pools, upgrades and disruption budgets (Q51–Q62)

### Q51. Payment p99 spikes on a shared pool

> **Scenario.** A global ticketing marketplace runs payment APIs and nightly re-pricing batch jobs on one shared user node pool. Every evening payment p99 jumps from 180 ms to 4 s, although every pod's CPU requests are met. What is really being contended, and how do you redesign pools, taints and limits?

#### Architectural answer

**1. Root cause / core challenge**

A CPU request does two things only: it reserves room at scheduling time, and it sets the pod's cgroup weight when the CPU is busy. "Requests are met" proves the payments pods get their share of CPU time. It says nothing about the resources the re-pricing jobs actually saturate when they land on the same nodes:

- **CPU limits and CFS throttling.** If payments containers carry a CPU limit, the kernel enforces it as a quota per 100 ms period. Under batch load each request runs slower (cold caches, busy cores), spends its quota earlier in the period, and is paused until the next one. A few 50–80 ms pauses per request turn 180 ms into seconds.
- **Shared hardware with no request at all.** L3 cache, memory bandwidth, the node's NIC bandwidth and conntrack table, and the OS disk's IOPS cap. Batch jobs that stream data and write scratch files to `emptyDir` share that disk with containerd writing every container's stdout log.
- **Memory reclaim.** Batch fills the page cache, the kernel reclaims under pressure, and payment threads stall in reclaim.
- **Node agents.** kubelet and containerd compete for CPU, so probes time out and endpoints flap.

How to prove it, comparing the evening window with a quiet hour:

- **Throttle ratio** per payments container: `rate(container_cpu_cfs_throttled_periods_total[5m]) / rate(container_cpu_cfs_periods_total[5m])`.
- **Pressure stall information.** The kubelet's PSI metrics (beta in 1.34, GA in 1.36) show CPU, memory and I/O waiting per container. Check the exact metric names on your node's `/metrics/cadvisor` scrape.
- **Disk.** The scale set's OS disk IOPS consumed percentage in Azure Monitor.
- **Placement.** Count batch pods per node and plot p99 per node. The slow pods sit on the busy nodes.

**2. Production architectural fix**

1. **Tonight: move batch off the shared nodes.** Add a batch pool with its own taint, and give the re-pricing CronJobs a matching toleration and a *required* node affinity. A toleration alone only *allows* a pod onto a node; affinity *keeps* it there.
2. **Give payments a dedicated pool.** Taint it `workload=payments:NoSchedule`, label it, spread it over three zones, and set autoscaler bounds that cover the evening peak. Payments Deployments tolerate the taint and require the label.
3. **Fix the QoS of payments.** Set requests equal to limits for CPU and memory, which makes the pods Guaranteed (lowest OOM score, last to be evicted). With whole-CPU requests and the kubelet's static CPU manager policy set through AKS custom node configuration (shape only — check the current docs), each pod gets exclusive cores and no cache-thrashing neighbour on them.
4. **Run batch on Spot.** AKS adds the taint `kubernetes.azure.com/scalesetpriority=spot:NoSchedule` to Spot pools, so batch pods must tolerate it as well as `workload=batch`. Make the jobs checkpoint and retry, because Spot nodes can be evicted.
5. **Priorities and caps.**
   - A high PriorityClass for payments.
   - A low one for batch with `preemptionPolicy: Never`, so batch never preempts anything.
   - In the batch namespace, a ResourceQuota, a LimitRange with default requests, and `concurrencyPolicy: Forbid` on the CronJobs.
6. **Disk.** Use ephemeral OS disks on both pools (the VM size must have a large enough cache or temp disk). Put batch scratch data on a generic ephemeral volume backed by a managed disk, not on the OS disk.
7. **Guardrails.**
   - An admission policy (Azure Policy for AKS or a `ValidatingAdmissionPolicy`) rejects pods without requests, and rejects batch-namespace pods without the batch toleration and affinity.
   - Alert on throttle ratio and PSI for payments, alongside the p99 SLO burn rate.

```bash
# Payments: dedicated, zone-spread, ephemeral OS disk
az aks nodepool add -g rg-tix --cluster-name aks-tix-prod -n payments \
  --mode User --node-vm-size Standard_D8ds_v5 --zones 1 2 3 \
  --node-osdisk-type Ephemeral --node-taints workload=payments:NoSchedule \
  --labels workload=payments --enable-cluster-autoscaler --min-count 6 --max-count 30
# Re-pricing batch: Spot, scales to zero between runs
az aks nodepool add -g rg-tix --cluster-name aks-tix-prod -n batchspot \
  --mode User --priority Spot --eviction-policy Delete --spot-max-price -1 \
  --node-taints workload=batch:NoSchedule --labels workload=batch \
  --enable-cluster-autoscaler --min-count 0 --max-count 40
```

```mermaid
flowchart TB
  K["Azure Kubernetes Service<br/>scheduler"]
  subgraph sys["System pool, CriticalAddonsOnly taint"]
    C["CoreDNS, metrics-server"]
  end
  subgraph pay["Payments pool, workload=payments taint"]
    P["Payment API<br/>Guaranteed QoS, high priority"]
  end
  subgraph bat["Spot batch pool, workload=batch taint"]
    B["Re-pricing jobs<br/>low priority, quota capped"]
  end
  K --> C
  K --> P
  K --> B
```

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Dedicated payments pool | Removes the noisy neighbour | Idle headroom; more pools to upgrade |
| Guaranteed QoS plus static CPU manager | Predictable latency, exclusive cores | Whole-CPU sizing wastes some capacity; a CPU limit throttles bursts |
| Spot batch pool | Large saving on a deferrable job | Evictions; jobs must checkpoint |
| Burstable payments with no CPU limit | No throttling at all | Only safe once the pool is dedicated |

Choose differently if payments traffic is small: a shared pool with no CPU limits on payments and strict quotas on batch can be enough.

#### Follow-up question and quick answer

> **Follow-up:** Why not just remove the CPU limits from payments and keep the shared pool?
>
> **Quick answer:** That removes CFS throttling, but not the cache, memory-bandwidth, disk and NIC contention that requests never covered. You would also lose Guaranteed QoS, so under memory pressure payments could be evicted before a batch pod that stays within its request.

> 🔗 **Go deeper:** [CFS throttling](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle) · [QoS classes](#k8s-pod-lifecycle/h-qos-classes-who-gets-evicted-first) · [Taints, tolerations and node affinity](#k8s-control-plane/h-taints-tolerations-and-node-affinity)

### Q52. Tenant storm starves CoreDNS on one pool

> **Scenario.** A SaaS provider's cluster loses CoreDNS and metrics-server for 20 minutes when a tenant workload with no taints or tolerations floods its only node pool during a scale-out storm. What went wrong in the system pool design, and how do you protect critical add-ons from tenant load?

#### Architectural answer

**1. Root cause / core challenge**

The cluster has a system pool in name only. AKS labels system-pool nodes `kubernetes.azure.com/mode: system`, and the scheduler *prefers* them for system pods. A preference is not a fence. With one pool and no `CriticalAddonsOnly=true:NoSchedule` taint, CoreDNS and metrics-server compete with tenant pods as equals.

The storm then chains failures:

1. **Request-less pods overcommit the nodes.** The tenant pods have no requests, so they are BestEffort. They cost the scheduler nothing, and it keeps placing them until `maxPods`. Real memory use runs far past what the scheduler thinks is free.
2. **The node runs out of memory.** The kernel OOM killer and the kubelet's eviction manager start killing pods. CoreDNS is usually Burstable, and under a query storm it exceeds its own request. That ranks it high for eviction, alongside the tenant pods.
3. **The add-ons cannot come back.** Evicted CoreDNS replicas stay Pending, because every node is full. New nodes from the cluster autoscaler take minutes, and the tenant's replicas race for them.
4. **The outage feeds itself.** With metrics-server down, the HPA is blind. DNS failures make every client retry, which adds load. Twenty minutes is about the time it takes for a few autoscaler cycles plus image pulls.

How to prove it:

- `kubectl get events -n kube-system` shows `Evicted`, `OOMKilling` and `FailedScheduling` events for the CoreDNS and metrics-server pods.
- `kubectl describe node` shows `MemoryPressure`.
- `kubectl get pods -A -o custom-columns=NS:.metadata.namespace,QOS:.status.qosClass` shows a large BestEffort count in the tenant namespace.
- Check which priority CoreDNS really runs with (`.spec.template.spec.priorityClassName`); don't assume it.

**2. Production architectural fix**

1. **Add a dedicated system pool now.**
   - Mode System, three nodes across zones, tainted `CriticalAddonsOnly=true:NoSchedule`.
   - Learn's minimum is two nodes, with three recommended for production. The VM needs at least 4 vCPUs and 4 GB of memory, and B-series sizes aren't supported.
   - For large clusters with several CoreDNS replicas and add-ons, Learn recommends three nodes of 8 vCPUs or two of 16.
2. **Move the add-ons yourself.** Adding a system pool doesn't move system pods that are already running. Switch the old pool to User mode, then restart the add-on Deployments so they reschedule onto the tainted nodes, which they tolerate.
3. **Fence tenants with namespace guardrails.**
   - A LimitRange with default requests and limits.
   - A ResourceQuota on `requests.cpu`, `requests.memory` and `pods`. Once a namespace has a compute quota, a pod without requests is rejected unless a LimitRange supplies the defaults. So request-less storms stop at admission.
4. **Set priorities.** A tenant PriorityClass with a low value is the default for tenant namespaces. A ResourceQuota `scopeSelector` gives tenants zero quota for the `system-*` classes.
5. **Isolate noisy tenants.** Give large tenants their own tainted user pools, each with autoscaler bounds, so one tenant's storm scales its own pool.
6. **Guardrails.**
   - An admission policy denies tolerations for `CriticalAddonsOnly` outside `kube-system`.
   - Alert on kube-system restarts and Pending pods, and on DNS error rate.
   - Keep CoreDNS's replica autoscaling as AKS ships it (check the current docs before you tune it).

```bash
# 1. Dedicated, tainted, zone-spread system pool
az aks nodepool add -g rg-saas --cluster-name aks-saas-prod -n sysnp \
  --mode System --node-count 3 --zones 1 2 3 --node-vm-size Standard_D8ds_v5 \
  --node-taints CriticalAddonsOnly=true:NoSchedule \
  --enable-cluster-autoscaler --min-count 3 --max-count 6
# 2. Demote the old shared pool; running add-on pods do not move by themselves
az aks nodepool update -g rg-saas --cluster-name aks-saas-prod -n nodepool1 --mode User
kubectl -n kube-system rollout restart deploy/coredns deploy/metrics-server
```

**3. Key trade-offs**

- **Cost.** Three dedicated system nodes (for example 3 × 8 vCPU) cost money even on quiet days. Treat that as the price of keeping DNS up.
- **Friction for tenants.** Quotas reject deployments that worked yesterday. Ship LimitRange defaults first, then enforce quota.
- **Taint discipline.** A tainted system pool can't absorb overflow, so size its autoscaler bounds for add-on growth, not tenant growth.
- **When to choose differently.** A small single-tenant dev cluster can live with one untainted pool; a multi-tenant production cluster can't.

#### Follow-up question and quick answer

> **Follow-up:** A tenant's DaemonSet now fails to run on the system nodes, and they say they need it there for log shipping. What do you do?
>
> **Quick answer:** Platform-owned agents such as log shippers and security sensors get the `CriticalAddonsOnly` toleration through a reviewed, platform-owned manifest. Tenant DaemonSets never do. Tenants get logs through the platform's agent, and the admission policy keeps the toleration out of tenant namespaces.

> 🔗 **Go deeper:** [System and user node pools](#k8s-control-plane/h-system-and-user-node-pools) · [Priority classes, limits and quotas](#k8s-control-plane/h-2-priority-classes-limits-and-quotas-for-every-namespace) · [Namespace guardrails](#k8s-pod-lifecycle/h-3-namespace-guardrails-defaults-so-nobody-ships-nothing)

### Q53. Azure Linux 2.0 pools cannot scale out

> **Scenario.** An insurer's node pool scale-out fails at 02:00 during month-end claims processing with an image-not-found error, even though nothing was deployed for weeks. The pool still runs Azure Linux 2.0. What is the root cause, and how do you migrate 14 pools without a change freeze?

#### Architectural answer

**1. Root cause / core challenge**

Nothing changed in the cluster; the platform underneath it did.

- **The retirement.** AKS support for Azure Linux 2.0 ended on 30 November 2025, and its node image was frozen at `202512.06.0`.
- **The image removal.** The Azure Updates retirement notice set the image removal for 31 March 2026, and said "This will cause scaling operations to fail". A current AKS OS-version page gives 31 October 2026. Either way, the date has passed.
- **Why it broke at 02:00.** A scale-out has to build a new VM from the node image. At month-end the cluster autoscaler asked for nodes for the first time in weeks, and the image was gone.

The hidden trap is that **every existing 2.0 node is now irreplaceable**. Reimage, repair and scale all need the same image. Each hardware fault or eviction permanently shrinks the pool.

Why the pool is still on 2.0: the `AzureLinux` OS SKU means 2.0 on Kubernetes 1.27–1.31 and 3.0 from 1.32. So these pools are on 1.31 or older, even though the control plane may be up to three minors ahead. Nobody upgraded the pools themselves.

How to prove it:

- List `osSku`, `orchestratorVersion` and `nodeImageVersion` for every pool (snippet below).
- Read the autoscaler's scale-up failure events.
- Check the cluster's Service Health retirement notices.

**2. Production architectural fix**

1. **Tonight: route around the dead pool.** Add a new Azure Linux 3.0 pool with the same labels and taints, so the Pending claims pods schedule there. Creating a pool doesn't need the removed image.
   - `--os-sku AzureLinux3` is supported on Kubernetes 1.28–1.36.
   - On 1.32 or later, plain `AzureLinux` already gives you 3.0.
2. **Inventory and rank the 14 pools.** Use three tiers:
   - Tier 3: dev and test pools.
   - Tier 2: stateless and batch pools.
   - Tier 1: claims, payments and stateful pools.

   Ranking is how you avoid a change freeze: every wave is small, reversible and inside a normal maintenance window.
3. **Choose a path per pool.**
   - **Tiers 3 and 2: in-place OS SKU update.** `az aks nodepool update --os-sku AzureLinux3` reimages the pool to the equivalent 3.0 image without a Kubernetes upgrade. Set upgrade settings first: max surge (33% is a sensible default for production), drain timeout and node soak time. Check that each PDB allows at least one disruption.
   - **Tier 1: blue/green pools.** Add a 3.0 pool, cordon the 2.0 nodes, drain them gradually while you watch claims SLOs, then delete the old pool. Rollback means uncordoning the old nodes, but only while they still exist.
   - **Pools you were upgrading anyway:** upgrade them to 1.32 or later with the `AzureLinux` SKU, and the OS moves with them.
4. **Test what actually changes.** Azure Linux 3.0 brings a newer kernel and containerd 2.x (2.0 on AKS 1.35; 2.2 on 1.36 and 1.37). Run the image smoke suite on a canary 3.0 pool first ([Q55](#sa-m02/h-q55-crash-loops-on-ubuntu-24-04-with-containerd-2) covers what containerd 2 breaks).
5. **Schedule the waves.** Run them in planned maintenance windows during business-as-usual weeks, never in month-end week:
   - Week 1: tier 3.
   - Week 2: tier 2.
   - Weeks 3–4: tier 1, one pool per night.
6. **Guardrails.**
   - Use the unversioned `AzureLinux` SKU, so the OS moves with Kubernetes upgrades.
   - Turn on a node OS upgrade channel.
   - Run a weekly Resource Graph report of node pool version and image age.
   - Route Service Health retirement notices to the platform on-call engineer, not to a shared mailbox.

```bash
# Which pools are still on Azure Linux 2.0? (2.0 is the AzureLinux default only up to 1.31)
az aks nodepool list -g rg-claims --cluster-name aks-claims-prod \
  --query "[].{pool:name, sku:osSku, k8s:orchestratorVersion, image:nodeImageVersion}" -o table
# Tonight: a fresh Azure Linux 3.0 pool takes the Pending claims pods
az aks nodepool add -g rg-claims --cluster-name aks-claims-prod -n claims3 \
  --os-sku AzureLinux3 --labels workload=claims --node-taints workload=claims:NoSchedule \
  --enable-cluster-autoscaler --min-count 3 --max-count 40
# Planned wave: set safe upgrade settings, then change the OS SKU in place
az aks nodepool update -g rg-claims --cluster-name aks-claims-prod -n batch1 \
  --max-surge 33% --drain-timeout 30 --node-soak-duration 5
az aks nodepool update -g rg-claims --cluster-name aks-claims-prod -n batch1 \
  --os-sku AzureLinux3
```

**3. Key trade-offs**

| Path | Gain | Cost or risk |
|---|---|---|
| In-place OS SKU update | One command; keeps the pool name and settings | Rollback is another reimage; needs surge quota |
| Blue/green pool | Gradual drain; fast cut-back while old nodes live | Double capacity for days; manifests must target new labels |
| Kubernetes upgrade to 1.32 or later | OS and version move together | Two changes at once, harder to tell which broke what |

Choose blue/green wherever a bad reimage would breach a claims SLA. Choose in place everywhere else.

#### Follow-up question and quick answer

> **Follow-up:** Why not move all 14 pools to Ubuntu instead, since the platform team knows it better?
>
> **Quick answer:** `az aks nodepool update` can switch between supported Linux SKUs, but Ubuntu changes more: packages, kernel line and hardening baseline all differ. Moving from 2.0 to 3.0 is the smallest change that ends the outage risk. Choose the OS later as a separate decision with its own test cycle.

> 🔗 **Go deeper:** [Planned maintenance, surge and upgrades](#k8s-control-plane/h-6-planned-maintenance-surge-and-upgrades) · [PodDisruptionBudgets](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) · [az aks node pool commands](#k8s-cheatsheet/h-node-pools)

### Q54. Forty clusters past 1.34 standard support

> **Scenario.** A UK retail bank still runs 40 AKS clusters on 1.34 after its standard support ended, and the regulator allows one change window a month. Do you buy Premium-tier LTS, try to jump straight to 1.37, or stage Fleet Manager update runs, and how do you sequence it?

#### Architectural answer

**1. Root cause / core challenge**

The constraint is arithmetic, not tooling.

- **Where 1.34 stands.** It reached end of life in November 2026. With 1.37 the newest GA version, 1.34 is now N-3, in *platform support*. That means no Kubernetes bug fixes or security patches, and no new clusters.
- **What happens if the bank waits.** After the 60-day grace period, AKS will upgrade the clusters itself. The calendar plans this for June 2027. Such an upgrade ignores maintenance windows, skips the deprecated-API check and can override PDBs, which no regulator will accept.

The three options interact:

- **Jump straight to 1.37 on the standard plan? Not allowed.** A supported non-LTS cluster must upgrade one minor at a time. An unsupported non-LTS cluster may only jump to the *lowest* supported community version, which is 1.35.
- **Hop by hop: 1.34 → 1.35 → 1.36 → 1.37 = 3 hops.**
  - Total work: 3 hops × 40 clusters = 120 cluster upgrades.
  - Time: at least three windows (Dec, Jan, Feb). There is no month of soak between non-production and production, and one slipped window lands you on 1.35, which reaches end of life in March 2027.
- **LTS changes the rules.** LTS needs the Premium tier and an explicit opt-in. Learn confirms you can enable it even after community support has ended, and enabling it is configuration-only, with no reimage. The 1.34 LTS end is November 2027.
  - An LTS cluster may skip minors to a higher LTS version, if version skew (N-3) and validation checks pass. 1.34 → 1.37 is exactly three minors.
  - The catch: if you want LTS on 1.33 or later, Learn says to first move Ubuntu 22.04 node pools to Ubuntu 24.04. Ubuntu 22.04 is the 1.34 default, so this is a node reimage.
  - Microsoft-managed Calico isn't supported with LTS (`LTSUnsupportedAddon`).

So the answer is all three options, in order: buy LTS as a bridge, use it to make the 1.34 → 1.37 jump a supported path, and deliver that jump through Fleet update runs.

**2. Production architectural fix**

1. **Before any window: the evidence pack.**
   - Inventory network policy engines, add-ons and OS SKUs.
   - Run `kubent` and the portal's deprecated-API view for 1.35–1.37.
   - Read the AKS breaking-changes table. For example, on 1.37 `ama-metrics` needs namespace-scoped secret access for `basicAuth` ServiceMonitors.
   - Rebuild staging on 1.37 and run the regression suite.
2. **December window (10 non-production clusters).** Move node pools to `--os-sku Ubuntu2404` (supported on 1.32–1.38), soak, then enable Premium plus LTS.
3. **January window (30 production clusters, plus non-production).**
   - Production: Ubuntu 24.04, then LTS. Every cluster is back in support, with up to 11 months of slack.
   - Non-production in the same window: a Fleet update run, 1.34 LTS → 1.37 LTS.
4. **February window (production to 1.37).** A Fleet update run with stages:
   - 2 canaries;
   - an approval gate, plus `afterStageWaitInSeconds` for a soak;
   - 12 lower-risk clusters;
   - another gate;
   - the 16 most critical clusters.

   Update runs honour each member cluster's planned maintenance window, so the regulator's window is enforced by the platform. Use `--node-image-selection Consistent` so every region gets the same node image.
5. **March window: spare.** Use it to retry failed members. Leave `maxAllowedFailures` (preview) at zero for production.
6. **Afterwards.** 1.37 is in community support until October 2027, so you may drop LTS and return to Standard if Premium costs more than the slack is worth. You can't drop LTS while a cluster is still on 1.34.
7. **Guardrail.** Set a Fleet auto-upgrade profile on the stable channel, gated by the same strategy, so the estate never falls three versions behind again.

```bash
# Dec/Jan windows, per cluster, after node pools are on Ubuntu 24.04 (config-only, no reimage)
az aks update -g "$RG" -n "$AKS" --tier premium \
  --k8s-support-plan AKSLongTermSupport --auto-upgrade-channel patch
# Jan/Feb windows: one Fleet run per window, LTS-to-LTS skip (shape only — check the current docs)
az fleet updaterun create -g rg-fleet --fleet-name fleet-bank -n feb-prod-137 \
  --upgrade-type Full --kubernetes-version "$TARGET_137_PATCH" \
  --node-image-selection Consistent --update-strategy-name prod-rings
az fleet updaterun start -g rg-fleet --fleet-name fleet-bank -n feb-prod-137
```

```mermaid
flowchart LR
  D["Dec window<br/>10 non-prod to Ubuntu 24.04<br/>Premium plus LTS"] --> J["Jan window<br/>30 prod to Ubuntu 24.04 plus LTS<br/>non-prod 1.34 to 1.37"]
  J --> F1["Feb stage 1<br/>2 canary clusters"]
  F1 --> G1{"Soak and approval"}
  G1 --> F2["Feb stage 2<br/>12 lower-risk clusters"]
  F2 --> G2{"Soak and approval"}
  G2 --> F3["Feb stage 3<br/>16 critical clusters"]
  F3 --> M["Mar window<br/>spare, retry failures"]
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Hop by hop, no LTS | No Premium cost | 120 upgrades; no soak; out of support until December lands |
| LTS plus one skip to 1.37 | Supported within a window; 40 upgrades; a month of soak | Premium cost; three minors of API removals tested at once |
| Recreate clusters on 1.37 | Clean estate | 40 migrations; DNS and identity rework |

Patch auto-upgrades are changes too. Align their planned maintenance schedule with the regulator's window, or turn the channel off and patch in the window.

#### Follow-up question and quick answer

> **Follow-up:** Could Azure still upgrade one of these clusters outside the regulator's window?
>
> **Quick answer:** Yes, if a cluster stays on an unsupported version past the 60-day grace period. AKS's platform-initiated upgrades start in June 2027 and ignore maintenance windows. Enrolling in LTS keeps 1.34 supported until November 2027, so that path can't trigger. Record that in the regulator's risk register.

> 🔗 **Go deeper:** [The upgrade cadence](#k8s-control-plane/h-the-upgrade-cadence) · [Fleet Manager update run](#k8s-control-plane/h-7-fleet-manager-update-run-across-dev-staging-and-production) · [Versions, tiers and dates](#k8s-cheatsheet/h-versions-tiers-and-dates)

### Q55. Crash loops on Ubuntu 24.04 with containerd 2

> **Scenario.** After upgrading to 1.37, a media streaming platform sees 3% of pods crash-looping on new Ubuntu 24.04 nodes with containerd 2.x, while the same images ran cleanly on 1.35 nodes. Walk me through your triage, and how a pre-production gate would have caught it.

#### Architectural answer

**1. Root cause / core challenge**

The images didn't change; everything under them did.

| Layer | 1.35 nodes | 1.37 nodes |
|---|---|---|
| OS | Ubuntu 22.04 | Ubuntu 24.04 |
| containerd | 1.7.29 | 2.3.3 |
| runc | 1.3.3 | 1.4.3 |
| Kernel | 22.04 kernel | newer 24.04 kernel |

A 3% failure rate means a subset of images depends on a runtime default that moved. containerd's own 2.0 notes list the likely ones:

- **File-descriptor limit.** `LimitNOFILE` was removed from the reference `containerd.service`, and containers inherit the daemon's rlimits. If the effective soft limit is now lower, streaming servers that hold thousands of sockets die with `EMFILE` ("too many open files").
- **io_uring blocked by seccomp.** `io_uring_setup`, `io_uring_enter` and `io_uring_register` were removed from the default seccomp allowlist. Pods running with `seccompProfile: RuntimeDefault` (which every pod that meets the restricted Pod Security level must use) get `EPERM`. I/O libraries that don't fall back to another method crash on start.
- **Removed features that look different.** Docker Schema 1 image pulls are disabled, and the v1 runtime shims and the CRI v1alpha2 API are gone. These show up as `ErrImagePull` or node-level errors, not `CrashLoopBackOff`, so you can rule them out quickly.

The OS layer has suspects too, which you must confirm on the node:

- **AppArmor.** Ubuntu 24.04 tightened AppArmor around unprivileged user namespaces, which can break sandboxed tools such as headless browsers used for thumbnails.
- **cgroup version.** Check it on both pools with `stat -fc %T /sys/fs/cgroup`. If the old nodes were not `cgroup2fs`, old JVM or .NET runtimes may now misread their memory limit and get OOMKilled.

**2. Production architectural fix**

1. **Scope the failures.** List the crash-looping pods with their node, then join that with the node labels `kubernetes.azure.com/os-sku` and node image version, and with the image digest. If the failures are 100% on 24.04 nodes and the same digests are healthy elsewhere, the node is the variable.
2. **Read the signature.** `kubectl describe pod` gives the last state and exit code, and `kubectl logs --previous` gives the last output.
   - 137 with `OOMKilled` points to memory or cgroups.
   - 139 is a segmentation fault.
   - Exit code 1 with "too many open files" or "operation not permitted" points to rlimits or seccomp.
3. **Diff the runtime environment.** Run `kubectl debug node/<node> -it --image=<toolbox image>` on both OS versions, then compare:
   - `systemctl show containerd -p LimitNOFILE`;
   - `/proc/<pid>/limits` for the failing container's process;
   - `crictl inspect` for the seccomp profile;
   - `uname -r`, and the cgroup filesystem type.
4. **A/B test, diagnostics only.** In a test namespace, run the failing image with a Localhost seccomp profile that adds only the io_uring calls, or raise the soft `nofile` limit in the entrypoint (`ulimit -n` up to the hard limit). Whichever change stops the crash names the cause.
5. **Mitigate while you fix.** Pin the affected workloads to a pool on `--os-sku Ubuntu2204`. That SKU is supported up to 1.36, and a 1.36 pool is within the N-3 skew of a 1.37 control plane. Ubuntu 22.04 support on AKS ends on 30 June 2027, so this escape hatch has an expiry date.
6. **Durable fix.**
   - Make the application raise its own fd limit, or set the library's I/O back-end explicitly.
   - Ship a reviewed Localhost seccomp profile for the few workloads that genuinely need io_uring.
   - Upgrade old runtimes.
7. **The pre-production gate that would have caught it.**
   - **Canary pool first.** Add a tainted canary pool on `--os-sku Ubuntu2404` (supported on 1.32–1.38) in staging, and in production, *before* the Kubernetes upgrade. That separates "new OS and runtime" from "new Kubernetes".
   - **Image × node-image matrix.** Run every production image digest's smoke test on the canary pool with production security contexts, including `RuntimeDefault` seccomp. Also run it in CI on kind nodes that use containerd 2.x.
   - **Release diff checklist.** Read the AKS component table (containerd, runc and OS per version) and containerd's release notes before every upgrade.
   - **Gated Fleet rollout.** Use a canary stage, `afterStageWaitInSeconds` for a soak, and an approval that requires the restart rate by OS SKU to stay at baseline.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Pin to an Ubuntu 22.04 pool | Instant relief | Expires; blocks the 1.37 node baseline |
| Localhost seccomp profile with io_uring | Keeps performance | Wider kernel attack surface; profile to maintain |
| Raise fd limits in the app | Portable across runtimes | Code change and redeploy |
| Image × node-image matrix | Catches this class early | CI minutes and a standing canary pool |

#### Follow-up question and quick answer

> **Follow-up:** Why not set `seccompProfile: Unconfined` on the failing pods and move on?
>
> **Quick answer:** That removes the syscall filter entirely, for every syscall, and fails the restricted Pod Security level. A Localhost profile that adds only the three io_uring calls for that one workload, or turning io_uring off in the library, fixes the crash and keeps the control.

> 🔗 **Go deeper:** [containerd, the shim and runc](#k8s-containers/h-containerd-the-shim-and-runc-who-actually-starts-your-process) · [Exit codes](#k8s-cheatsheet/h-exit-codes) · [cgroups v2](#k8s-containers/h-cgroups-v2-what-a-process-can-use)

### Q56. Container platform choice for a 25-service start-up

> **Scenario.** A 30-person start-up with no platform team must host 25 microservices on containers. The CTO is choosing between AKS Automatic, AKS Standard with hand-picked add-ons, and Azure Container Apps. Which do you recommend, and what does each option lock in or give away?

#### Architectural answer

**1. Root cause / core challenge**

The scarce resource is not compute. It is the attention of engineers who also ship product. Every option runs the same OCI images, so the real question is who owns the day-2 work: upgrades, node images, ingress, policy, PDBs and the 03:00 pages.

- **AKS Standard** hands you all of it. The defaults are a Free tier cluster with no SLA, manual upgrades and a managed VNet on kubenet, which retires on 2028-03-31. You also pick the ingress, and the app routing add-on's managed NGINX stopped getting patches on 2026-11-30.
- **AKS Automatic** removes most of the toil. It preconfigures:
  - managed system node pools;
  - node auto-provisioning (NAP);
  - stable-channel cluster upgrades and the weekly NodeImage channel;
  - deployment safeguards and baseline Pod Security Standards in `Enforce`.

  It is still Kubernetes, though. Someone must understand probes, PDBs, Gateway API routes and why a pod is Pending.
- **Azure Container Apps** hides the Kubernetes API completely. Learn says plainly that ACA "doesn't provide direct access to the underlying Kubernetes APIs".

How to decide with evidence, not taste: list the 25 services against hard needs. Do any need CRDs, operators or DaemonSets? Windows? Privileged access? More than 4 vCPU per replica? Then count who would carry the pager.

**2. Production architectural fix**

My recommendation is **Azure Container Apps**, with written triggers for moving to AKS Automatic.

```mermaid
flowchart TD
  s["25 services, no platform team"] --> q1{"Need the Kubernetes API,<br/>CRDs, operators or DaemonSets?"}
  q1 -- "No" --> q2{"Windows or privileged<br/>workloads?"}
  q2 -- "No" --> aca["Azure Container Apps"]
  q2 -- "Yes" --> std["AKS Standard with<br/>separate pools"]
  q1 -- "Yes" --> q3{"Linux only, and can live<br/>with enforced safeguards?"}
  q3 -- "Yes" --> auto["AKS Automatic"]
  q3 -- "No" --> std
  aca --> rev["Review exit triggers each quarter"]
```

1. **One workload-profiles environment per stage.** Run most apps on the Consumption plan. Add a Dedicated D-series profile only if steady load makes per-instance billing cheaper.
2. **Use what ACA builds in.** It gives you:
   - KEDA-based scale rules, including scale to zero for queue workers;
   - Dapr for service invocation and pub/sub;
   - revisions with traffic splitting for canaries;
   - Container Apps jobs for batch work.
3. **Size within the limits.** On Consumption, an app's containers must use a fixed CPU and memory pair, up to 4 vCPU and 8 Gi. A Consumption-only environment caps an app at 2 vCPU and 4 Gi. Images must be Linux `amd64`, and privileged containers aren't allowed.
4. **Do the cost arithmetic honestly.** Take 25 services × 2 minimum replicas × 0.5 vCPU, which is 25 vCPU always on. Over 30 days that is 25 × 2,592,000 ≈ 64.8M vCPU-seconds. The monthly free grant is 180,000 vCPU-seconds (0.3%), so it is irrelevant at this size. The real levers are:
   - scale-to-zero for internal workers;
   - the reduced idle rate for replicas held at their minimum;
   - a Dedicated profile for the always-hot core.
5. **Keep the exit cheap.** Use plain images, configuration from environment variables and Key Vault, OpenTelemetry, and Bicep per app. If you adopt Dapr, its APIs carry over to open-source Dapr on AKS. The AKS Dapr *extension* isn't supported on Automatic, so you would self-install Dapr (check the current docs).
6. **Exit triggers to AKS Automatic.** Move when you need:
   - an operator or CRD (a database operator, for example);
   - a node-level agent;
   - a service mesh beyond ACA's built-in ingress and Dapr;
   - more than a handful of teams who need namespace-level tenancy.

   Automatic gives an API server uptime SLA of 99.95% and a pod readiness SLA (99.9% of qualifying pods ready within 5 minutes).

**3. Key trade-offs**

| | Container Apps | AKS Automatic | AKS Standard |
|---|---|---|---|
| Kubernetes API, CRDs | No | Yes | Yes |
| Who patches nodes | Platform | AKS, weekly NodeImage | You choose the channel |
| Guardrails | Platform-fixed | Safeguards and baseline PSS enforced | Optional |
| Windows nodes | No | No | Yes |
| Billing | Per second, scale to zero | Standard tier fee plus nodes | Tier fee plus nodes |
| People cost | Lowest | Low, needs Kubernetes literacy | Highest |

Choose **AKS Standard** only for Windows, unusual networking or deep node control, and staff it. Choose **Automatic** first if the product already depends on operators.

#### Follow-up question and quick answer

> **Follow-up:** Two years later you have 60 services and need an operator. Is ACA now technical debt?
>
> **Quick answer:** Only the deployment manifests are, because images, configuration and telemetry move unchanged. Move service by service into AKS Automatic behind the same Front Door, starting with the service that needs the operator. Keep scale-to-zero workers on ACA if they still fit.

> 🔗 **Go deeper:** [The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook) · [AKS Automatic](#k8s-control-plane/h-aks-automatic) · [AKS vs ACA quick matrix](#k8s-cheatsheet/h-aks-vs-aca-quick-matrix)

### Q57. EDR agent and node hardening on AKS Automatic

> **Scenario.** A logistics firm adopted AKS Automatic for speed, but its security team now needs a privileged DaemonSet for an EDR agent and a node hardening step, and the platform's guardrails block both. How do you resolve this without abandoning Automatic or weakening the security control?

#### Architectural answer

**1. Root cause / core challenge**

Two different guardrails are colliding with two different assumptions.

**The DaemonSet.** On Automatic, deployment safeguards and baseline Pod Security Standards run in `Enforce`. You can exclude namespaces, but you can't switch the cluster to `Warn`. Baseline denies:

- `privileged: true`;
- `hostPID`, `hostNetwork` and `hostIPC`;
- `hostPath` volumes;
- capabilities outside the baseline list.

That is exactly what most EDR agents request. The denial comes from the Gatekeeper webhook, as `validation.gatekeeper.sh denied the request`.

**The hardening step.** It assumes long-lived, mutable VMs, and Automatic nodes are neither:

- The node resource group is locked by a deny assignment, so you can't add VM extensions or run scripts on the scale set.
- The "Cannot Edit Individual Nodes" safeguard blocks per-node taints and labels.
- SSH keys can't be configured with `--sku automatic`, and Entra ID SSH isn't supported on Automatic.
- Nodes are reimaged on the weekly NodeImage channel, so any in-place change disappears within days.

There is also a blind spot nobody has mentioned. Managed system node pools run in AKS-owned subscriptions, and customer workloads can't be scheduled there. No customer DaemonSet, EDR included, will ever cover them.

How to prove it: run `kubectl apply --dry-run=server` on the vendor manifest, and list each denial message. Then ask the security team for the control objective behind each requirement, not the tool.

**2. Production architectural fix**

1. **Prefer the first-party sensor.** Learn documents installing the Defender for Containers sensor with Helm into `kube-system` on Automatic. It brings runtime workload detection, binary drift detection, antimalware, DNS detection and advanced hunting in Microsoft Defender XDR. Gated deployment is GA on AKS Automatic with that Helm install.

   Watch out: the support matrix I checked lists host operating systems only up to Azure Linux 2.0 and Ubuntu 22.04, while Automatic defaults to Azure Linux 3.0. Confirm that coverage with Microsoft before you sign it off.
2. **If a third-party EDR is mandated, give it one excluded namespace.** Run `az aks safeguards update ... --level Enforce --excluded-ns edr-system`. The flag takes the full list, so include any existing exclusions. An exclusion removes *all* safeguards and PSS checks in that namespace, so add compensating controls:
   - Your own `ValidatingAdmissionPolicy` that admits only the vendor's image, pinned by digest from your registry.
   - RBAC so that only the GitOps identity can write to `edr-system`.
   - A signed risk acceptance with an owner and an expiry date.
   - Defender alerts on any change in that namespace.

   This is a scoped, reviewed exception, not a weaker control. The baseline still applies to every other namespace.

```yaml
# shape only — check the current docs; binding scopes it to edr-system with Deny
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: edr-pinned-images-only
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
    - apiGroups: ["apps"]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["daemonsets"]
  validations:
  - expression: >-
      object.spec.template.spec.containers.all(c,
        c.image.startsWith('acrlogisec.azurecr.io/edr/') && c.image.contains('@sha256:'))
    message: "Only the approved EDR image, pinned by digest, may run in edr-system"
```

3. **Turn "harden the node" into "evidence the node".** Map each item in the hardening script to an existing control:
   - AKS publishes CIS alignment for its node images. The Ubuntu page tracks CIS Ubuntu 24.04 v1.0.0, and the Azure Linux page currently covers 2.0, so ask for the 3.0 evidence.
   - Defender's agentless node vulnerability assessment covers AKS nodes.
   - SSH is not configurable at create time on Automatic.

   Whatever is left becomes a documented gap. Close it with Microsoft through support, or carry it on the risk register. Never use a privileged "hardening DaemonSet" that rewrites the host: the next reimage undoes it, and it is itself the attack path you were trying to close.
4. **Break-glass node access.** `kubectl debug node` creates a pod with host namespaces, so baseline PSS will block it too. Pre-create a time-boxed excluded namespace that is reached through Privileged Identity Management (PIM) (check the current behaviour).
5. **Guardrails.**
   - Review the exclusion list each quarter.
   - Pin the vendor DaemonSet version and stage its upgrades with the weekly node image.
   - Alert on any new `--excluded-ns` entry through the Activity Log.

**3. Key trade-offs**

- **Defender sensor:** no exception is needed and it is supported on Automatic, but the SOC may have to integrate with Defender XDR rather than its existing console.
- **Excluded namespace:** it satisfies the mandate, but it is a powerful namespace. Its safety rests on the compensating policy and RBAC.
- **Evidence over scripts:** less control over exact host settings, in return for patching you don't operate.
- **Exit:** if the vendor needs host changes that Automatic can't host, migrating Automatic to Standard is supported (add a self-managed system pool, then `--sku base`). That is cleaner than fighting the platform.

#### Follow-up question and quick answer

> **Follow-up:** The auditor asks you to prove that the EDR runs on every node, including the system nodes.
>
> **Quick answer:** For user nodes, compare `kubectl get ds -n edr-system` desired against ready, and alert on any gap. For managed system nodes, state the shared-responsibility boundary: AKS runs them, customer pods are blocked there, and you rely on Microsoft's attestations. Record that in the control mapping rather than pretending to coverage you don't have.

> 🔗 **Go deeper:** [Azure Policy for AKS](#k8s-security/h-azure-policy-for-aks-the-inspector-for-the-whole-estate) · [Defender for Containers](#k8s-security/h-defender-for-containers-the-alarm-system) · [Pod Security Admission](#k8s-security/h-pod-security-admission-the-building-regulations)

### Q58. Windows pools, patch cadence and the exit plan

> **Scenario.** A public sector agency runs Windows containers for a legacy .NET Framework case system beside Linux services in one cluster, and Windows node patching now lags Linux by two months. How do you design pools, scheduling and the patch cadence, and when do you re-platform off Windows?

#### Architectural answer

**1. Root cause / core challenge**

Windows nodes are patched on a different clock, and several small delays add up.

- **The release clock.** Learn states that Linux node images are updated weekly and Windows node images monthly, and that each can take up to two weeks to reach every region.
- **No live patching.** Windows nodes don't apply Windows Update themselves; new patches arrive only through a node image upgrade. The `SecurityPatch` channel isn't supported on Windows, and `Unmanaged` behaves like `None` there.
- **The maintenance window.** If the `aksManagedNodeOSUpgradeSchedule` window is monthly, the arithmetic is roughly:

  > monthly image + up to 14 days of regional rollout + up to 30 days waiting for the window ≈ 6–7 weeks.

  One failed drain pushes that to about 10 weeks.
- **The failed drain.** It usually comes from the legacy app: a single replica with `minAvailable: 1`, or a slow-starting multi-GB `servercore` image.

There is a second, hidden coupling. **Windows Server 2022 isn't supported on Kubernetes 1.37 and later.** A team that keeps a 2022 pool also holds back that pool's version, and drifts further behind.

How to prove it:

- For each pool, compare `nodeImageVersion` with `latestNodeImageVersion` from `az aks nodepool get-upgrades`.
- Read the Activity Log for failed upgrade operations.
- Check `kubectl get events` for `reason=Drain` failures on Windows nodes.

**2. Production architectural fix**

1. **Separate the Windows pools and make them boring.**
   - Windows pool names have a six-character limit, and the first system pool must be Linux.
   - Use `--os-sku Windows2025`. It is supported from Kubernetes 1.32 and needs a FIPS-enabled image.
   - Spread the pool across zones.
   - Taint it, so that Linux charts without a `nodeSelector` never land there.
   - Windows pods use `nodeSelector` `kubernetes.io/os: windows` plus `kubernetes.azure.com/os-sku: Windows2025`, and a matching toleration.
2. **Make drains succeed.**
   - Run at least 2 replicas, with session state moved to SQL Server or Redis.
   - Use a PDB with `maxUnavailable: 1`.
   - Set `--max-surge 33%` and a drain timeout above the app's shutdown time.
3. **Move the patch clock to weekly.**
   - Keep the cluster node OS channel on `NodeImage`.
   - Use a weekly `aksManagedNodeOSUpgradeSchedule` window of at least four hours, so each monthly Windows image lands within about a week of reaching the region.
   - Check how your channel treats Windows pools. If it doesn't cover them, run `az aks nodepool upgrade --node-image-only` from a pipeline on the same weekly schedule.

```bash
az aks nodepool add --resource-group rg-case --cluster-name aks-case-prod \
  --name win25 --os-type Windows --os-sku Windows2025 --enable-fips-image \
  --node-count 3 --zones 1 2 3 --max-surge 33% --drain-timeout 60 \
  --node-taints os=windows:NoSchedule --labels workload=case-legacy

az aks maintenanceconfiguration add --resource-group rg-case \
  --cluster-name aks-case-prod --name aksManagedNodeOSUpgradeSchedule \
  --schedule-type Weekly --day-of-week Sunday --interval-weeks 1 \
  --duration 4 --start-time 01:00 --utc-offset +00:00

# Lag check per pool, run weekly and alert if behind
az aks nodepool get-upgrades --resource-group rg-case --cluster-name aks-case-prod \
  --nodepool-name win25 --query latestNodeImageVersion -o tsv
```

4. **Get off Windows Server 2022 before 1.37.** Rebuild the image `FROM` an `ltsc2025` .NET Framework base (shape only — check the current tags). Then either:
   - migrate the pool in place, which is a preview path for clusters on 1.32–1.36; or
   - create a new pool and switch the `nodeSelector`.

   Re-point the gMSA managed identity to the new pool, because that identity is configured per node pool.
5. **Guardrail.** Run a weekly lag report, and page someone when any pool is more than 14 days behind its latest image.

**When to re-platform.** Treat the Windows pool as a tax and measure it. The pool:

- keeps the whole cluster off AKS Automatic and NAP, neither of which supports Windows;
- gets no Defender runtime workload detection, which is Linux-only;
- needs HostProcess containers instead of privileged ones;
- brings Windows networking limits, such as roughly 500 services with `externalTrafficPolicy: Cluster` before port exhaustion, and a fixed four-minute TCP timeout.

Re-platform when **any** of these holds:

- it is one app;
- it holds the cluster on an older version;
- the agency wants Automatic.

There are two exits:

- **Modernise to .NET 10 on Linux** with a strangler fig, route by route.
- **Lift the app out of the cluster** to App Service on Windows (its Premium plans run Windows containers — check the current tier list) or to VMs. The platform then owns the patching, and the cluster becomes Linux-only.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Weekly window and surge | Lag drops from about 2 months to about 1–3 weeks | Weekly Windows reimages; surge quota |
| Stay on Windows in AKS | One deployment model | Blocks Automatic; licence cost in VM price |
| App Service on Windows | Platform patching; Linux-only cluster | Two hosting models; a networking rework |
| Port to .NET 10 | Removes Windows entirely | Months of work; WebForms and WCF rewrites |

#### Follow-up question and quick answer

> **Follow-up:** A critical Windows CVE lands mid-month. Do you wait for the image?
>
> **Quick answer:** Check the AKS release tracker and release notes for an expedited image, and run a manual `--node-image-only` upgrade the day it reaches your region. Meanwhile, add compensating controls in front of the app (WAF rules, network policy, restricted egress), because Windows nodes can't be live-patched in place.

> 🔗 **Go deeper:** [The upgrade cadence](#k8s-control-plane/h-the-upgrade-cadence) · [Planned maintenance, surge and upgrades](#k8s-control-plane/h-6-planned-maintenance-surge-and-upgrades) · [Strangler-fig modernisation from .NET Framework 4.8](#agentic-legacy/h-step-3-strangler-fig-modernisation-from-net-framework-4-8-to-modern-net)

### Q59. Game servers, big nodes and session-aware upgrades

> **Scenario.** A gaming studio moved game servers onto very large VMs to cut per-node overhead, but each upgrade surge now drains 200 live player sessions per node and takes 45 minutes per node. How do you rebalance node size, max surge, drain timeouts and session hand-off?

#### Architectural answer

**1. Root cause / core challenge**

A game server is a stateful process with a natural end: the match finishes. A web pod, by contrast, can be killed and retried. AKS drains a node by evicting its pods. So the drain time per node equals the **longest match still running**, about 45 minutes, whatever the VM size.

The surge setting then multiplies that wait. With the default max surge of 1, AKS cordons and drains one node at a time. Take an illustrative pool of 12 nodes:

> 12 × 45 min = 540 min = 9 hours.

That overruns any sensible maintenance window. AKS starts no new upgrade work after the window closes, so the upgrade spills into the next one.

There are three second-order traps:

- **The drain timeout.** It defaults to 30 minutes. A 45-minute match either holds the upgrade until the timeout or gets cut off. When the timeout passes with pods still running, the upgrade stops.
- **The blast radius.** One large VM failing involuntarily kills 200 sessions, not 50.
- **Quota.** Each surge node is a whole large VM, so it needs quota and regional capacity for that size.

How to prove it: `kubectl get events --field-selector reason=Drain` shows the time per node. Compare that with the match-length distribution from the matchmaker, and plot sessions killed against sessions completed per upgrade.

**2. Production architectural fix**

1. **Turn eviction into "stop allocating, finish the match".**
   - The allocator watches nodes and stops placing matches on any node that is `unschedulable`.
   - A `preStop` hook tells the matchmaker that the server is draining, then blocks until the match ends.
   - Set `terminationGracePeriodSeconds: 3000` (50 minutes), which covers a 45-minute match plus the time to save results.
   - Players never see a disconnect, because the process runs until the match ends.

```mermaid
sequenceDiagram
  participant U as AKS upgrader
  participant N as Old node
  participant M as Matchmaker
  participant G as Game server pod
  U->>N: cordon once surge capacity is Ready
  N-->>M: node marked unschedulable
  M->>M: stop allocating new matches on N
  U->>G: evict, grace period 50 min
  G->>M: preStop reports draining, waits for match end
  M-->>G: match over, players back to lobby
  G-->>U: process exits inside the grace period
  U->>N: reimage, node becomes next surge buffer
```

2. **Set the drain timeout above the grace period.** Use `--drain-timeout 60`; the allowed range is 5 minutes to 24 hours. A grace period longer than the remaining drain timeout is a documented cause of blocked drains. Keep `--node-soak-duration` at 0–5 minutes; its maximum is 30.
3. **Parallelise with max surge, sized from the arithmetic.** For a 4-hour window, the number of sequential batches must be 4 h ÷ 45 min ≈ 5 or fewer.
   - With 12 large nodes and `--max-surge 33%`, that is 4 nodes per batch, 3 batches and 135 minutes.
   - Percentages round up, and AKS recommends 33% for production.
4. **Rebalance node size, using surge granularity and blast radius rather than overhead.** Moving to a quarter-size VM means 48 nodes × 50 sessions.
   - `--max-surge 25%` gives 12 small nodes per batch, which is the same surge capacity as 3 large VMs.
   - That is 4 batches, or about 180 minutes, and a node crash now costs 50 sessions instead of 200.
   - Measure the real per-node overhead (DaemonSets and reserved memory) on both sizes before you decide.
5. **Or upgrade by attrition with blue/green node pools.**
   - Create a new pool on the new image, then cordon the whole old pool. All matches drain in parallel, so the swap takes about 45–60 minutes whatever the node count.
   - Double capacity costs you roughly one hour of compute.
   - AKS has a preview blue-green node pool strategy (drain batch size and soak settings); a scripted two-pool swap works today.
6. **Reduce how often you drain.**
   - The `SecurityPatch` node OS channel patches Linux nodes live, without draining, when no reimage is needed.
   - Set `aksManagedNodeOSUpgradeSchedule` to the lowest-traffic hours for each region.
   - Protect allocated servers from autoscaler consolidation with the do-not-disrupt or safe-to-evict annotation for your autoscaler (check the NAP docs).
7. **Guardrail.** Alert when sessions are killed during upgrades, and fail the release review if the computed batch count exceeds the window.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Large max surge | Fewer 45-minute batches | Quota and capacity for big VMs |
| Smaller nodes | 50-session blast radius; finer surge | More nodes, IPs and DaemonSet copies |
| Blue/green pools | About 1 hour total, clean rollback | Double capacity for an hour; preview or scripted |
| Long grace and drain timeout | Zero killed sessions | Upgrades take as long as the longest match |

Choose blue/green when match length dominates. Choose smaller nodes plus surge when quota for large SKUs is tight.

#### Follow-up question and quick answer

> **Follow-up:** A tournament match can run three hours. Does your design still hold?
>
> **Quick answer:** Don't stretch the grace period to three hours across the fleet. Run tournaments on a separate, tainted pool that you upgrade only between events, with node OS upgrades held there by `notAllowedDates`. Remember that AKS can still break windows for urgent, critical maintenance.

> 🔗 **Go deeper:** [The termination sequence](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors) · [Planned maintenance, surge and upgrades](#k8s-control-plane/h-6-planned-maintenance-surge-and-upgrades) · [Nodes: cordon, drain and taints](#k8s-cheatsheet/h-nodes-cordon-drain-and-taints)

### Q60. Enforcing sane PDBs across 50 teams

> **Scenario.** A platform team of six serves 50 product teams, and an audit shows a quarter of their PDBs either block every eviction or protect nothing, with selectors matching no pods. How do you enforce sane PDBs through policy while teams still own their availability targets?

#### Architectural answer

**1. Root cause / core challenge**

The API server accepts any PDB that parses. A PDB is only tested when something calls the eviction API, which is usually during an upgrade at 02:00. Teams therefore get no feedback when they write one.

**PDBs that block every eviction:**

- `maxUnavailable: 0`;
- `minAvailable` equal to the replica count, or `100%`;
- `minAvailable: 1` on a single replica;
- pods matched by two PDBs. Kubernetes disallows eviction of a pod that more than one PDB selects.

**PDBs that protect nothing:**

- selectors that drifted after a Helm refactor renamed the labels;
- a PDB in the wrong namespace;
- an empty selector `{}`, which matches every pod in the namespace and so creates overlaps.

There is also a crash-loop trap. Under the default `IfHealthyBudget`, running pods that aren't yet healthy can be evicted only while the budget is met. One crash-looping app can therefore pin a node drain.

How to prove the split, using PDB status:

- **Protects nothing:** `.status.expectedPods == 0`.
- **Blocks every eviction:** `.status.disruptionsAllowed == 0` while `currentHealthy >= desiredHealthy`. A healthy app with no slack is a broken budget, not a degraded app.

Run `kubectl get pdb -A -o json | jq` with both filters and publish the result per team.

**2. Production architectural fix**

1. **Week 1: a scorecard, not a ban.** Put the jq output on a per-team dashboard with the owning team label, and give teams two weeks to fix their PDBs.
2. **Shape rules at admission, with CEL.** `ValidatingAdmissionPolicy` is GA since Kubernetes 1.30, so it needs no webhook. It can only see the object being admitted, so use it for rules about the PDB's own fields.

```yaml
# shape only — check the current docs; bind with validationActions [Warn], then [Deny]
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: pdb-sane-shape
spec:
  matchConstraints:
    resourceRules:
    - apiGroups: ["policy"]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["poddisruptionbudgets"]
  validations:
  - expression: "!has(object.spec.maxUnavailable) || !(string(object.spec.maxUnavailable) in ['0', '0%'])"
    message: "maxUnavailable 0 blocks every eviction; use 1 or a percentage"
  - expression: "!has(object.spec.minAvailable) || string(object.spec.minAvailable) != '100%'"
    message: "minAvailable 100% blocks every eviction"
  - expression: "has(object.spec.selector.matchLabels) || has(object.spec.selector.matchExpressions)"
    message: "Empty selector matches every pod in the namespace"
  - expression: "has(object.spec.unhealthyPodEvictionPolicy) && object.spec.unhealthyPodEvictionPolicy == 'AlwaysAllow'"
    message: "Set unhealthyPodEvictionPolicy AlwaysAllow so crash-looping pods can't pin a drain"
```

   - `unhealthyPodEvictionPolicy` has been stable since 1.31. Azure Policy also has a preview built-in that mutates it to `AlwaysAllow`, if you would rather fix it than reject it.
   - The binding's `namespaceSelector` skips namespaces labelled as exempt. That label is granted only by a pull request to the platform repository, reviewed by its CODEOWNERS.
3. **Cross-object rules with Azure Policy.** The built-in "[Preview]: Kubernetes cluster should implement accurate Pod Disruption Budgets" (Audit or Deny) uses Gatekeeper data replication of Deployments, StatefulSets and PDBs. It rejects:
   - a PDB with no matching workload;
   - a PDB whose value would leave zero allowed disruptions against the current healthy pods.

   Start in Audit for two reasons. Replication syncs every object of those kinds, so watch Gatekeeper memory. And it denies a PDB applied before its Deployment, so add ordering, such as Flux `dependsOn`.
4. **A periodic audit for drift.** Admission sees a PDB once. A later label change or a lower HPA minimum can orphan it silently. Run the jq check nightly, or alert in Prometheus on `kube_poddisruptionbudget_status_expected_pods == 0`. You may need to add PDB metrics to the managed Prometheus keep-list (check the current docs).
5. **Teams own the number, platform owns the bounds.** For two or more replicas, the rule is at least one allowed disruption, preferably `maxUnavailable: 1` or 25%. A single-replica stateful app may keep `maxUnavailable: 0` only with an exemption and a named on-call owner who drains it by hand.
6. **Upgrade-time backstops.**
   - `--undrainable-node-behavior Cordon` with `--max-blocked-nodes` quarantines blocked nodes instead of failing the run.
   - The preview automatic PDB management extension temporarily scales Deployments up so that drains proceed.
   - From 2027-06-01, platform-initiated upgrades of unsupported clusters can override blocking PDBs. Broken PDBs then protect nothing at all.

**3. Key trade-offs**

| Control | Catches | Cost |
|---|---|---|
| CEL policy | Shape errors at commit time, with no webhook | Can't see replicas or pods |
| Azure Policy accurate PDB | No-match and zero-slack PDBs | Preview; Gatekeeper memory; ordering friction |
| Nightly audit | Drift after admission | Detection only, so someone must act |
| Exemption by pull request | Real single-replica cases | A review queue for six people |

#### Follow-up question and quick answer

> **Follow-up:** A team argues that `maxUnavailable: 0` is correct for their payments API during peak. Do you let them?
>
> **Quick answer:** No, because a budget that never allows eviction turns every upgrade into an incident. Give them enough replicas and `maxUnavailable: 1`, and use a maintenance window with `notAllowedDates` over peak. If they truly can't lose a pod, the fix is more replicas, not a blocking budget.

> 🔗 **Go deeper:** [PodDisruptionBudgets](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) · [The stuck-upgrade PDB question](#k8s-interview-tier3/h-q45-the-production-upgrade-has-been-stuck-for-40-minutes-on-one-node-kubectl-get-events-shows-cannot-evict-pod-as-it-would-violate-the-pod-s-disruption-budget-what-s-going-on-and-how-do-you-prevent-it) · [Azure Policy for AKS](#k8s-security/h-azure-policy-for-aks-the-inspector-for-the-whole-estate)

### Q61. Crash-looping pods stall a node image upgrade

> **Scenario.** A SaaS company's node image upgrade stalls at 60% for nine hours because two crash-looping pods leave their PDB with zero allowed disruptions, and an engineer force-drains the nodes. What is the root cause, and what PDB and upgrade settings prevent the stall safely?

#### Architectural answer

**1. Root cause / core challenge**

The upgrade was blocked by an application that was already broken, not by the upgrade itself. A PDB counts a pod as healthy only when its `Ready` condition is `True`. Take a six-replica Deployment with `maxUnavailable: 1`: the budget wants 5 healthy pods. Two pods in `CrashLoopBackOff` leave 4, so `ALLOWED DISRUPTIONS` is 0.

Now two rules bite at once:

- **Healthy pods can't be evicted**, because the budget is already spent.
- **The crashing pods can't be evicted either.** With no policy set, the default `unhealthyPodEvictionPolicy` is `IfHealthyBudget`: a running but unready pod can be evicted only while the app still meets its budget. Kubernetes' own docs name crash-looping pods as the case that blocks drains.

Every node that holds a replica of that app becomes undrainable, so AKS stops at the first one.

Nine hours, not 30 minutes, is the second clue. The default drain timeout is 30 minutes, after which the operation stops with `UpgradeFailed`. So either someone raised the pool's drain timeout (the maximum is 24 hours), or an auto-upgrade channel kept retrying inside the maintenance window. The force-drain (`kubectl drain --disable-eviction` deletes pods instead of evicting them and skips PDB checks) turned a stalled upgrade into an availability risk.

How to prove it:

- Run `kubectl get pdb -A` and look for `ALLOWED DISRUPTIONS` 0.
- Run `kubectl get events -A | grep -i drain` and look for "Eviction blocked by Too Many Requests (usually a pdb)".
- The `UpgradeFailed` message in the Activity Log names the PDB ("blocked by pdb ... with 0 unready pods").
- Run `az aks nodepool show --query upgradeSettings` to see the drain timeout.
- Check which nodes the crashing pods run on. If they crash only on upgraded nodes, the new image may be the cause, and pushing on would be wrong.

**2. Production architectural fix**

1. **Unblock without bypassing.** Roll back or fix the crashing release first; that alone restores the budget. If you can't, temporarily raise `replicas` so allowed disruptions rise above zero. Then rerun the same node image upgrade, which resumes it. Don't delete the PDB unless you have a backup of it and an owner on the call.
2. **Fix the PDB shape.**
   - Add `unhealthyPodEvictionPolicy: AlwaysAllow` (stable since Kubernetes 1.31), so unready pods can always be evicted.
   - Prefer `maxUnavailable: 1` to `minAvailable` equal to the replica count.
   - Be clear about the limit: `AlwaysAllow` frees the *crashing* pods, but healthy replicas stay protected while the budget is breached. Only fixing the app, or adding replicas, unblocks those nodes.
3. **Stop one app from holding the fleet hostage.** Set `--undrainable-node-behavior Cordon` with `--max-blocked-nodes`. AKS then labels the blocked node `kubernetes.azure.com/upgrade-status=Quarantined` and upgrades the rest. The default, `Schedule`, doesn't quarantine (Learn pages describe it differently, and some mark the setting as preview, so check the current docs for your version). Keep the drain timeout near the default, keep max surge at 33%, and clean up quarantined nodes by hand.
4. **Optional: automatic PDB management (preview).** This extension temporarily scales a Deployment so its budget allows the drain. It handles Deployments only, not StatefulSets.
5. **Guardrails.**
   - Alert when `kube_poddisruptionbudget_status_pod_disruptions_allowed == 0` for more than 30 minutes (kube-state-metrics; shape only — check the current docs).
   - Alert on any node carrying the quarantine label.
   - Enforce `AlwaysAllow` through admission policy (Q60).
   - Write the break-glass path down: `az aks upgrade --enable-force-upgrade` (CLI 2.79.0+) with a short `--upgrade-override-until`, used only with an approver. Never use an ad hoc `kubectl` force-drain.

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: billing-api, namespace: billing }
spec:
  maxUnavailable: 1
  unhealthyPodEvictionPolicy: AlwaysAllow
  selector: { matchLabels: { app: billing-api } }
---
# az aks nodepool update -g rg-saas -n apps --cluster-name aks-prod \
#   --max-surge 33% --drain-timeout 30 \
#   --undrainable-node-behavior Cordon --max-blocked-nodes 2
```

**3. Key trade-offs**

| Setting | Gain | Cost or risk |
|---|---|---|
| `AlwaysAllow` | Broken pods never block drains | A pod that was about to recover is evicted and restarts elsewhere |
| `Cordon` plus max blocked nodes | The fleet keeps moving | Old-image nodes linger, and surge nodes become permanent until cleanup |
| Long drain timeout | Long jobs finish | Hides blockers for hours, as here |
| Force upgrade | Always finishes | Can drain every replica at once; for emergencies only |

Choose a long drain timeout only for pools of genuinely long-running jobs, and give those pools their own maintenance window.

#### Follow-up question and quick answer

> **Follow-up:** Why not turn on force upgrade in the pipeline so upgrades always finish?
>
> **Quick answer:** Because it removes the one control that stops an upgrade from taking a whole service down, and it hides broken apps instead of surfacing them. Note too that, from June 2027, AKS platform-initiated upgrades of unsupported clusters can override a blocking PDB anyway. Staying on a supported version and keeping PDBs sane is the real protection.

> 🔗 **Go deeper:** [Q45. An upgrade stuck on a PDB](#k8s-interview-tier3/h-q45-the-production-upgrade-has-been-stuck-for-40-minutes-on-one-node-kubectl-get-events-shows-cannot-evict-pod-as-it-would-violate-the-pod-s-disruption-budget-what-s-going-on-and-how-do-you-prevent-it) · [PodDisruptionBudgets: how many may leave at once](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) · [Planned maintenance, surge and upgrades](#k8s-control-plane/h-6-planned-maintenance-surge-and-upgrades)

### Q62. Quorum lost despite a PDB during upgrade

> **Scenario.** A logistics firm's three-replica consensus store loses quorum during a node image upgrade, even though its PDB says minAvailable 2, because a zone blip killed one pod while another was draining. What do PDBs not protect against, and how do you redesign placement and the upgrade?

#### Architectural answer

**1. Root cause / core challenge**

A PDB governs **voluntary** disruptions only: evictions through the API, such as a drain. Kubernetes says plainly that involuntary disruptions (a node or zone failure, a kernel panic, a partition) cannot be prevented by PDBs, though they do count against the budget. With three members and `minAvailable: 2`, the budget allows one eviction. That eviction spends the cluster's entire failure tolerance. A majority of 3 is 2, so any second loss during the drain window breaks quorum, and the PDB can only watch.

Two things made the window long:

- **The replacement could not start quickly.** A StatefulSet member on an LRS Azure disk is pinned to that disk's zone. During a surge the zones of the surge nodes are unknown in advance, and Learn warns that zone-bound disks can cause downtime if the surge node lands elsewhere. The evicted member sat `Pending` until a node in its zone came back.
- **"Ready" lied.** If readiness means "process up" rather than "voting member, caught up", the PDB counts a member that is still replaying its log as healthy and allows the next drain early.

How to prove it:

- Line up the drain events (`kubectl get events --field-selector reason=Drain`) against the pod's `Pending` time and its scheduling reason (volume node affinity conflict).
- Line up the store's own membership and leader logs, and the zone health in the Activity Log, for the same minutes.

```mermaid
sequenceDiagram
  participant U as AKS upgrade
  participant A as Member A zone 1
  participant B as Member B zone 2
  participant C as Member C zone 3
  U->>A: Evict, PDB allows 1 of 3
  Note over A: Pending, disk pinned to zone 1, surge node in zone 2
  B--xB: Zone 2 blip kills the pod
  Note over C: Only C left, 1 of 3 is below majority
  C-->>U: Writes stall, quorum lost
```

**2. Production architectural fix**

1. **Restore first, carefully.** Follow the store's own recovery procedure. Don't bootstrap a fresh cluster over existing data. Freeze further node image rollouts on that pool until membership is whole.
2. **Buy real tolerance: go to 5 members.**
   - A majority of 5 is 3, so the store survives 2 losses: one drain plus one involuntary failure.
   - Set the PDB to `maxUnavailable: 1`, which is the same as `minAvailable: 4`.
   - Be honest about the limit. Spread 2/2/1 across zones, a whole-zone loss of 2 during a drain in another zone leaves 5 − 2 − 1 = 2, which is still below 3.
3. **Place deliberately.**
   - A zone `topologySpreadConstraints` rule with `maxSkew: 1` and `DoNotSchedule`.
   - A **required** pod anti-affinity rule on `kubernetes.io/hostname`.
   - A dedicated, tainted node pool, so no other workload's surge or PDB shapes this one.
4. **Make readiness mean "in quorum and caught up"** (for example, the member's own health endpoint plus a bound on log lag). Then the PDB blocks the next drain until the last member has truly rejoined.
5. **Shorten and order the window.**
   - Use ZRS disks, or one node pool per zone, so a replacement can start anywhere it is allowed to.
   - Otherwise set max surge to a multiple of three, as Learn advises for zone balance.
   - Add `--node-soak-duration` of 5–10 minutes (the maximum is 30) as a belt-and-braces pause between nodes.
   - Transfer leadership before the leader's node drains, if the operator supports it.
6. **Guardrails.**
   - Upgrade this pool in its own maintenance window, after the stateless pools.
   - Gate the start on "all members healthy, no zone advisory".
   - Alert when voting members drop below 5.
   - Learn's stateful upgrade guidance says the same: stop the upgrade if quorum or replication degrades.

```yaml
spec:
  replicas: 5
  template:
    spec:
      topologySpreadConstraints:
      - maxSkew: 1
        topologyKey: topology.kubernetes.io/zone
        whenUnsatisfiable: DoNotSchedule
        labelSelector: { matchLabels: { app: coord-store } }
      affinity:
        podAntiAffinity:
          requiredDuringSchedulingIgnoredDuringExecution:
          - topologyKey: kubernetes.io/hostname
            labelSelector: { matchLabels: { app: coord-store } }
      tolerations:
      - { key: dedicated, value: coord-store, effect: NoSchedule }
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| 5 members, not 3 | Survives a drain plus one failure | 67% more pods and disks; each commit waits for 3 acknowledgements, not 2 |
| `DoNotSchedule` zone spread | Real spread | A member stays `Pending` during a zone outage rather than doubling up |
| ZRS disks | Replacements can start in any zone | Higher price and write latency than LRS |
| Soak and a dedicated pool | Calm, observable upgrades | Slower upgrades, more nodes |

If the store is just a coordination dependency, a managed service may be cheaper than owning quorum maths on AKS.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `minAvailable: 3` on the three-replica store so nothing can ever be evicted?
>
> **Quick answer:** A PDB can't add availability; it can only refuse to remove it. `minAvailable: 3` on three replicas allows zero disruptions, so every upgrade stalls exactly as in Q61 until someone force-drains, which is worse. Add members and spread them instead.

> 🔗 **Go deeper:** [What a drain does to a stateful pod](#k8s-stateful-storage/h-what-a-drain-does-to-a-stateful-pod) · [How a zonal disk pins a pod](#k8s-stateful-storage/h-how-a-zonal-disk-pins-a-pod) · [Consensus in plain English](#sd-coordination/h-part-d-consensus-in-plain-english)

## Autoscaling: KEDA, Node Auto Provisioning and right-sizing (Q63–Q75)

### Q63. KEDA asks for 600 pods that stay Pending

> **Scenario.** A parcel carrier scales label-printing workers with KEDA on Service Bus queue length. At the 08:00 peak the queue reaches 400,000 messages, KEDA asks for 600 pods, and pods sit Pending for 12 minutes. Where is the bottleneck in the scaling chain, and how do you fix it end to end?

#### Architectural answer

**1. Root cause / core challenge**

The scaling chain has five links, and each has its own clock:

1. **KEDA** polls the queue every `pollingInterval` (default 30 s).
2. **The HPA** reconciles every 15 s. Its default scale-up allows the larger of +100% or +4 pods per 15 s, so 20 pods become 600 in about 75 seconds (20 → 40 → 80 → 160 → 320 → 600).
3. **The scheduler** finds no room.
4. **The cluster autoscaler or NAP** must create the nodes.
5. **The kubelet** pulls the image and starts the app.

Links 1 and 2 finished in under two minutes. "Pending for 12 minutes" puts the bottleneck in links 4 and 5.

The demand itself is the first problem. The Service Bus scaler's `messageCount` defaults to 5, so 400,000 / 5 = 80,000 pods, capped at `maxReplicaCount` 600. KEDA isn't sizing the work; it's slamming into the ceiling. At an illustrative 1 vCPU per pod, that's 600 vCPU, or roughly 40 new 16-vCPU nodes in one burst.

The usual node-layer blockers are:

- the pool's `max-count`;
- regional vCPU quota for the VM family;
- subnet IPs (with classic Azure CNI, 600 pods need 600 VNet IPs);
- `AllocationFailed` for one SKU in a zone.

Note that 12 minutes sits just under the autoscaler's default `max-node-provision-time` of 15 minutes, which is the signature of nodes that were requested but never became ready.

How to prove it:

- A `Pending` pod covers both "not scheduled" and "pulling images", so check the `PodScheduled` condition first.
- Run `kubectl get events --field-selector source=cluster-autoscaler,reason=NotTriggerScaleUp`.
- Read the `cluster-autoscaler-status` ConfigMap, and the `cluster-autoscaler` category in `AKSControlPlane`.
- For NAP, check NodeClaim events.
- In the Activity Log, look for quota, allocation and subnet errors.

```mermaid
flowchart LR
  Q["Service Bus<br/>400,000 messages"] --> K["KEDA poll<br/>up to 30 s"]
  K --> H["HPA 20 to 600 pods<br/>about 75 s"]
  H --> S["Scheduler: no room<br/>pods Pending"]
  S --> N["Autoscaler or NAP<br/>about 40 nodes"]
  N --> X{"Quota, max-count,<br/>IPs, allocation"}
  X -->|"Blocked"| W["Waits up to<br/>15 min, then retries"]
  X -->|"OK"| P["Image pull<br/>and app start"]
  P --> R["Workers drain<br/>the queue"]
```

**2. Production architectural fix**

1. **Size the demand from throughput, not from the default.** Say one worker prints 5 labels a second (illustrative) and the business wants the 08:00 backlog cleared in 20 minutes. Each pod then clears 5 × 1,200 = 6,000 messages, so set `messageCount: "6000"`. That gives 400,000 / 6,000 ≈ 67 pods. Set `maxReplicaCount` from what the downstream label service and Service Bus tier can absorb, not from hope.
2. **Pre-warm for a known peak.** Add a KEDA `cron` trigger (07:40–08:40) that holds a floor before the queue fills. The HPA takes the highest replica count any metric asks for.
3. **Keep spare capacity on hand.** Run a Deployment of pause pods under a `PriorityClass` with value −1. Real workers pre-empt them in seconds, and the autoscaler replaces the evicted placeholders in the background.
4. **Remove the node-layer blocker you found.**
   - Raise `max-count` and quota.
   - Move to Azure CNI Overlay so pod IPs don't come from the VNet.
   - Allow several VM sizes (NAP picks among them), so one SKU shortage doesn't stall everything.
5. **Cut start time.** Use a small image, plus Artifact Streaming from a Premium registry (Linux pools, pull by tag), or a pre-pull DaemonSet.
6. **Guardrails.**
   - Alert on `cluster_autoscaler_unschedulable_pods_count > 0` for 3 minutes.
   - Set an SLO on the age of the oldest message at 08:15.
   - Replay the 08:00 curve in a load test each month.

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata: { name: label-workers }
spec:
  scaleTargetRef: { name: label-workers }
  minReplicaCount: 4
  maxReplicaCount: 120
  triggers:
  - type: azure-servicebus
    metadata: { queueName: labels, namespace: sb-parcels, messageCount: "6000" }
    authenticationRef: { name: sb-workload-identity }
  - type: cron
    metadata: { timezone: Europe/London, start: "40 7 * * 1-6", end: "40 8 * * 1-6", desiredReplicas: "60" }
  advanced:
    horizontalPodAutoscalerConfig:
      behavior: { scaleDown: { stabilizationWindowSeconds: 600 } }
```

**3. Key trade-offs**

- **Headroom pods:** you pay for one wave of idle capacity every hour, in exchange for seconds instead of minutes at 08:00.
- **A cron floor:** cheap and predictable, but wrong on bank holidays and peak season unless you maintain the calendar.
- **A larger `messageCount`:** fewer pods and nodes, but each pod must really sustain the assumed rate. Measure it; don't guess it.
- **Overlay networking:** removes the IP ceiling, but migrating an existing cluster is a project in its own right.
- **When to choose differently:** for an unpredictable spike with a loose deadline, accept the node-provisioning lag and skip the headroom.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't AKS Automatic with NAP have avoided this?
>
> **Quick answer:** It removes VM-size guesswork, and Automatic's pod readiness SLA covers 99.9% of qualifying pod readiness operations within 5 minutes. That is still minutes, and still bounded by quota and capacity. For a peak you know is coming at 08:00, pre-warming beats any reactive autoscaler.

> 🔗 **Go deeper:** [A full spike, from metric to pod to node](#k8s-autoscaling/h-a-full-spike-from-metric-to-pod-to-node) · [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room) · [Size it with arithmetic, guard it in code](#messaging-dapr-keda/h-10-size-it-with-arithmetic-guard-it-in-code)

### Q64. Scale-to-zero cold start versus idle cost

> **Scenario.** A bank's KEDA-scaled fraud-scoring workers scale to zero overnight, so the first card authorisations after 06:00 wait 90 s for a pod. The risk team wants no cold start; finance wants no idle cost. What do you design, and how do you settle the argument with numbers?

#### Architectural answer

**1. Root cause / core challenge**

Scale-to-zero suits work that can wait. A card authorisation can't wait 90 seconds. The 90 s stacks up like this:

- **Detection:** up to 30 s, because at zero replicas KEDA's own `pollingInterval` (default 30 s) decides the 0 → 1 step, not the HPA.
- **Placement:** scheduling, plus a node boot if the pool also shrank.
- **Start-up:** image pull, runtime start and fraud-model load.
- **Readiness:** the first successful probe.

The hidden problem is bigger than 06:00. Cards authorise all night. With `cooldownPeriod` at its default of 300 s, every quiet five-minute gap overnight scales the workers back to zero. So the next authorisation also waits, and it either times out to a stand-in decision (approved unscored, or declined) or keeps the cardholder waiting at the till.

There is also a common misreading. `idleReplicaCount` is not a warm floor. Its only supported value is 0, and it must be lower than `minReplicaCount`. It means "drop to zero when idle, then jump straight to the minimum when active".

How to prove it:

- Count `KEDAScaleTargetActivated` events per night.
- Join them with authorisation latency and stand-in decisions by minute.
- Break the 90 s down from pod timestamps: created → scheduled → pulled → started → ready.

**2. Production architectural fix**

1. **Put a warm floor on the risk-critical path only.** Set `minReplicaCount: 2`, spread across zones, for fraud scoring, so one zone or one pod restart never means zero. Leave batch and back-office scorers at zero.
2. **Ramp before the morning, don't react to it.** Add a `cron` trigger from 05:45 to 09:00 with `desiredReplicas` for the morning curve. The queue trigger handles everything above it.
3. **Keep the node warm too.** Run the floor on a pool whose minimum count is at least 1 per zone, or the pod floor still waits for a VM.
4. **Shrink the cold start that remains.** Load the model once at start-up and gate readiness on it. Use a smaller image (Artifact Streaming helps). Consider ReadyToRun for .NET.
5. **Question the pattern.** If the scorer is called synchronously during authorisation, it is a request/response service. Run it as a Deployment with an HPA on CPU or RPS and a minimum of 2–3. Keep KEDA for the asynchronous re-scoring queue.
6. **Guardrails.**
   - Alert on any `KEDAScaleTargetActivated` for the fraud scorer during business hours; it should never be at zero.
   - Alert on p99 score latency and on the stand-in decision rate.

```yaml
spec:
  minReplicaCount: 2
  maxReplicaCount: 40
  cooldownPeriod: 300
  triggers:
  - type: cron
    metadata: { timezone: Europe/London, start: "45 5 * * *", end: "0 9 * * *", desiredReplicas: "8" }
  - type: azure-servicebus
    metadata: { queueName: fraud-score, namespace: sb-cards, messageCount: "50" }
    authenticationRef: { name: sb-workload-identity }
```

**Settling it with numbers** (all illustrative; use the bank's own rates):

- **Cost of the floor.** 2 pods × 1 vCPU overnight for 8 h × 365 nights = 5,840 vCPU-hours. If the floor also keeps one 4-vCPU node alive that would otherwise go, that's 2,920 node-hours. At £0.20 a node-hour, about £600 a year.
- **Cost of zero.** Say 20 cold starts a night each catch 15 authorisations: 300 a night go to stand-in. If stand-in approves them unscored and 0.5% are fraud at £150 average, that's 1.5 × £150 ≈ £225 a night, or about £82,000 a year. That is before declined good customers and complaint handling.

The floor costs well under 1% of the risk it removes. Finance usually signs at that ratio. Put both lines on one slide and let the CFO and the risk team read the same page.

**3. Key trade-offs**

| Option | Latency | Idle cost | Notes |
|---|---|---|---|
| Scale to zero | Up to 90 s, at random times all night | None | Only for asynchronous work |
| Floor of 2, all day | Warm | Small and constant | Zone-safe; the recommended option |
| Cron floor, business hours only | Cold at night | Lower | Acceptable only if night traffic uses another path |
| HPA service, minimum 3 | Warm, scales on RPS | Highest | Right if scoring is synchronous |

#### Follow-up question and quick answer

> **Follow-up:** Can't you just poll faster, say a 5 s `pollingInterval`, and keep scale-to-zero?
>
> **Quick answer:** That trims detection from up to 30 s to 5 s, but placement, image pull and model load remain, so you still wait tens of seconds. You also pay for more Service Bus management calls. It's a tuning knob, not a substitute for a warm pod on a path with a seconds-level deadline.

> 🔗 **Go deeper:** [Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in) · [KEDA: 0 to 500 order workers on queue depth](#k8s-autoscaling/h-keda-0-to-500-order-workers-on-queue-depth) · [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum)

### Q65. Dead KEDA scalers after pod identity removal

> **Scenario.** After the cluster moved to 1.37 and its KEDA 2.20 add-on, a retailer's scalers silently stopped scaling because their TriggerAuthentication still used pod identity. What happened, how do you migrate to workload identity, and how do you detect a dead scaler before customers do?

#### Architectural answer

**1. Root cause / core challenge**

KEDA 2.15 removed AAD Pod Identity as an authentication provider. The KEDA changelog lists it under breaking changes. A `TriggerAuthentication` with `podIdentity.provider: azure` can no longer get a token, so the Service Bus scaler can't read queue length.

The add-on version follows the cluster version. The AKS component table lists KEDA 2.14.1 on 1.31 and 1.32, 2.16.1 on 1.33, and 2.20.2 on 1.37. So the break actually happened at the first hop past 1.32, not at 1.37. Nobody noticed during the intermediate steps.

It was silent because nothing failed loudly:

- KEDA emits a `KEDAScalerFailed` warning event, and the ScaledObject's `Ready` condition goes `False`, but nobody alerted on either.
- The HPA that KEDA created can't fetch the external metric, so it keeps the current replica count.
- A ScaledObject that was at zero stays at zero, and the queue just grows.

There is a second trap. KEDA 2.17 also removed deprecated Prometheus metrics, so dashboards built on old metric names may have gone quiet at the same time. Between 2.14 and 2.20 there are other removals too: the CPU and memory trigger `type` field (2.18) and several scaler fields (2.20). Read every changelog in the jump, not just the last one.

How to prove it:

- `kubectl get scaledobject -A` shows `READY False`.
- `kubectl describe scaledobject <name>` shows `KEDAScalerFailed` events.
- `kubectl describe hpa keda-hpa-<name>` shows `ScalingActive False` with a failed external-metric message.
- The `keda-operator` logs in `kube-system` show token errors.

**2. Production architectural fix**

1. **Inventory.** Find every `TriggerAuthentication` and `ClusterTriggerAuthentication` whose provider is `azure`, and every app pod still labelled for pod identity. The apps need the same migration (Learn has a migrate-from-pod-identity guide).
2. **Enable the plumbing.** Turn on `--enable-oidc-issuer` and `--enable-workload-identity`. Then:
   - Create a user-assigned managed identity.
   - Add a federated credential with subject `system:serviceaccount:kube-system:keda-operator`. The scaler runs inside the operator, not in your app pod.
   - Grant it a Service Bus data role scoped to the namespace. Learn's walkthrough uses Azure Service Bus Data Owner; check the scaler docs for the least role that still reads counts.
3. **Wire the operator.** Annotate the `keda-operator` service account with `azure.workload.identity/client-id`, then run `kubectl rollout restart deploy keda-operator -n kube-system`. Confirm that `AZURE_FEDERATED_TOKEN_FILE` is injected.
4. **Switch the auth.** Use `provider: azure-workload` with `identityId` set per TriggerAuthentication, so different teams can use different identities.
5. **Fail safe, not frozen.** Add `fallback` (`failureThreshold`, `replicas`), so an unreadable trigger drives a known replica count. Fallback works for `Value` and `AverageValue` triggers, but not for CPU or memory triggers.
6. **Detect a dead scaler.**
   - Scrape the operator's metrics and alert on `keda_scaler_detail_errors_total` and `keda_scaled_object_errors_total` increasing for 5 minutes.
   - Alert on any ScaledObject with `Ready` set to `False`.
   - Add a black-box rule that catches every failure mode: Service Bus active messages rising for 10 minutes while replicas stay flat.
7. **Gate future upgrades.**
   - Run Fleet update runs with a staging stage first.
   - After each stage, a synthetic canary queue must scale 0 → 1 → 0 before the next stage starts.
   - A CI check rejects removed KEDA fields before the version moves.

```yaml
apiVersion: keda.sh/v1alpha1
kind: TriggerAuthentication
metadata: { name: sb-workload-identity, namespace: orders }
spec:
  podIdentity:
    provider: azure-workload
    identityId: 00000000-0000-0000-0000-000000000000   # UAMI client ID
---
# in each ScaledObject
spec:
  fallback:
    failureThreshold: 3
    replicas: 6
```

**3. Key trade-offs**

- **One shared operator identity vs one per team:** shared is simpler. Per-team `identityId` keeps the blast radius small, but means more federated credentials to manage.
- **Fallback replicas:** they keep the service alive when a scaler dies, but a static count can over-spend or under-serve. Size it to the normal daytime load.
- **The black-box queue alert:** catches every failure mode, but fires later than operator metrics. Run both.
- **Staged Fleet rollouts:** slower version adoption, which is why the canary must be automated.
- **When to choose differently:** if the team can't own add-on upgrades, put event-driven workers on Azure Container Apps, where scale rules with managed identity are the platform's job.

#### Follow-up question and quick answer

> **Follow-up:** Why not pin a self-managed KEDA 2.14 with Helm to buy time?
>
> **Quick answer:** You'd swap a supported add-on for an unsupported version that is missing years of fixes; the changelog shows a CVE fix in 2.17.3 and 2.18.3 alone. You'd also keep a retired identity model. The migration is a few federated credentials and one YAML field per TriggerAuthentication, so do it.

> 🔗 **Go deeper:** [KEDA on AKS, with workload identity](#messaging-dapr-keda/h-9-keda-on-aks-with-workload-identity) · [KEDA's identity, federated to the operator](#k8s-autoscaling/h-2-keda-s-identity-federated-to-the-operator) · [Fleet Manager: placement and a staged upgrade](#k8s-gitops/h-7-fleet-manager-placement-and-a-staged-upgrade)

### Q66. HPA and KEDA fight over one Deployment

> **Scenario.** An events platform has an HPA on CPU and a KEDA ScaledObject on Kafka consumer lag targeting the same Deployment, and replicas flap between 8 and 60 every two minutes. What is the root cause, and how do you design one coherent scaling policy with sensible stabilisation windows?

#### Architectural answer

**1. Root cause / core challenge**

A replica count can have only one owner. A ScaledObject doesn't scale pods itself; KEDA creates its own HPA (`keda-hpa-<name>`) and feeds it the lag metric. So the Deployment has two HPAs, each answering a different question:

- **The CPU HPA** sees consumers that mostly wait on I/O, so utilisation is low and it asks for about 8.
- **KEDA's HPA** divides total lag by `lagThreshold`, whose default is only 10, so any lag of 600 or more asks for 60. If the topic has 60 partitions, that is also the Kafka scaler's default ceiling: it won't exceed the partition count unless `allowIdleConsumers` is set.

Each resize then feeds the loop. Every pod that joins or leaves triggers a consumer-group rebalance, consumption pauses, lag jumps, and KEDA's side asks for 60 again.

Two guards should have stopped this, so find out why they didn't:

- KEDA's admission webhook rejects a ScaledObject whose target is already autoscaled by another HPA. But the webhook validates only KEDA resources, so an HPA applied *after* the ScaledObject (by a Helm chart, say) gets through, as does anything deployed while the webhook was disabled.
- Since Kubernetes 1.26, the HPA controller disables every HPA that selects the same pods, with the reason `AmbiguousSelector`. If you see that condition, both HPAs are frozen, and the flapping comes from a third writer of `spec.replicas`, such as a GitOps sync of a hard-coded replica count.

How to prove it:

- `kubectl get hpa -n events` shows two HPAs with the same `scaleTargetRef`.
- `kubectl describe hpa` shows alternating `SuccessfulRescale` events (CPU to 8, external metric to 60), or `ScalingActive False` with `AmbiguousSelector`.

```mermaid
flowchart LR
  C["CPU HPA<br/>wants 8"] --> D["Deployment<br/>spec.replicas"]
  K["KEDA HPA on lag<br/>wants 60"] --> D
  D --> R["Pods join or leave<br/>group rebalances"]
  R --> L["Consumption pauses<br/>lag jumps"]
  L --> K
```

**2. Production architectural fix**

1. **Pick one owner now.** Delete the plain HPA. Alternatively, let KEDA adopt it: set `horizontalPodAutoscalerConfig.name` to the existing HPA's name and add the `scaledobject.keda.sh/transfer-hpa-ownership: "true"` annotation. Remove any `replicas:` field from the GitOps manifest.
2. **Put both signals in one ScaledObject.** One HPA computes a desired count per metric and takes the largest, so CPU and lag stop competing and start agreeing. The CPU trigger needs resource requests on the pods.
3. **Size the lag target from throughput.** If one consumer handles 2,000 events a second (illustrative) and you accept 30 s of lag, set `lagThreshold` to 60,000, not 10.
4. **Shape the behaviour.** Scale up fast, with no window. Scale down slowly: a 10-minute window plus a percentage policy. That stops one quiet poll from triggering a rebalance.
5. **Make rebalances cheap.** Use the cooperative-sticky assignor and static membership (a unique `group.instance.id` per pod), so a resize moves a few partitions instead of stopping the whole group.
6. **Guardrails.** A Gatekeeper constraint with synced data rejects an HPA whose target already has a ScaledObject. Charts render either an HPA or a ScaledObject, never both. Alert on `AmbiguousSelector` events and on more than six rescales an hour.

```yaml
spec:
  scaleTargetRef: { name: event-consumer }
  minReplicaCount: 6
  maxReplicaCount: 60          # = partition count
  advanced:
    horizontalPodAutoscalerConfig:
      behavior:
        scaleUp:   { stabilizationWindowSeconds: 0 }
        scaleDown:
          stabilizationWindowSeconds: 600
          policies: [{ type: Percent, value: 20, periodSeconds: 120 }]
  triggers:
  - type: cpu
    metricType: Utilization
    metadata: { value: "70" }
  - type: kafka
    metadata: { bootstrapServers: kafka:9092, consumerGroup: events, topic: events, lagThreshold: "60000" }
```

If "largest wins" is wrong for you, KEDA's `scalingModifiers` combine triggers into one formula.

**3. Key trade-offs**

- **A long scale-down window:** stable, with fewer rebalances, but you pay for up to 10 minutes of extra pods after each burst.
- **Max of CPU and lag:** safe, but CPU can hold replicas up when lag is zero. If CPU is only a symptom of lag, drop the CPU trigger.
- **Static membership:** fewer rebalances, but a crashed pod's partitions wait for `session.timeout.ms` before moving.
- **When to choose differently:** for a latency-critical request/response API, keep a plain HPA on CPU or RPS, and keep KEDA for the queue consumers.

#### Follow-up question and quick answer

> **Follow-up:** HPA tolerance is stable in Kubernetes 1.37. Would a wider tolerance have fixed this?
>
> **Quick answer:** It would have damped small oscillations: the default is 10%, and per-direction `tolerance` lets you widen it. It can't reconcile two owners that want 8 and 60, though. Fix the ownership first, then tune tolerance, and check that your KEDA version passes the field through to its HPA.

> 🔗 **Go deeper:** [Q31. HPA vs KEDA vs VPA](#k8s-interview-tier2/h-q31-hpa-vs-keda-vs-vpa-what-does-each-scale-and-when-do-they-fight) · [KEDA versus the HPA](#k8s-autoscaling/h-keda-versus-the-hpa) · [Rebalancing: when the team changes](#messaging-kafka/h-rebalancing-when-the-team-changes)

### Q67. Event Hubs consumers capped by 32 partitions

> **Scenario.** A telecom's KEDA scaler on Event Hubs lag adds consumer pods up to 120, yet throughput stays flat at what 32 consumers deliver and lag keeps climbing. What hidden limit is the autoscaler ignoring, and how do you redesign both the scaling rule and the stream?

#### Architectural answer

**1. Root cause / core challenge**

Partitions set the ceiling on consumer parallelism. Within one consumer group, `EventProcessorClient` uses exclusive (epoch) ownership: one owner per partition. Kafka-protocol consumers work the same way. The hub has 32 partitions, which is the maximum per event hub on Basic and Standard. So 32 pods work and 88 sit idle, holding connections and joining every load-balancing cycle.

And on Standard, you can't change the partition count after the hub is created.

There's a second clue. KEDA's own Event Hubs scaler caps the lag it reports at partition count × `unprocessedEventThreshold`. That is in the scaler's source code, not on its docs page. Its demand therefore tops out at 32 pods. Reaching 120 means something else drove the scale-out: a CPU trigger in the same ScaledObject, or a custom lag metric from Prometheus or Azure Monitor that knows nothing about partitions.

The arithmetic (illustrative):

- Each consumer processes 1,500 events a second, one at a time.
- 32 × 1,500 = 48,000 events a second, the ceiling.
- Arrivals are 60,000 events a second, so lag grows by 12,000 every second, whatever KEDA does.

Also rule out the namespace. On Standard, each throughput unit gives 2 MB/s or 4,096 events a second of egress. Throttled requests or flat outgoing bytes mean you are short of TUs, not consumers.

How to prove it:

- Read the ownership blobs in the checkpoint container: at most 32 distinct owner IDs, however many pods run.
- Look for idle pods in the processor logs.
- Check per-partition lag: is it even (consumers are too slow) or skewed (a hot key)?
- Compare `OutgoingMessages` with `ThrottledRequests` and the TU count.

**2. Production architectural fix**

1. **Stop the waste.** Set `maxReplicaCount: 32`, remove the trigger that knows nothing about partitions, and use the native scaler with `checkpointStrategy: blobMetadata`. That is the right value for the current .NET, Java, Python and JavaScript SDKs; with the wrong one, KEDA misreads lag.
2. **Make each partition faster.** This is usually the cheapest win.
   - Raise `PrefetchCount` and `CacheEventCount`.
   - Process in batches (`EventProcessor<TPartition>` delivers batches; shape only — check the current docs).
   - Make downstream calls asynchronous and bulk.
   - Checkpoint every N events, not every event.
   - If order matters only per key, fan out inside a partition by key hash, and checkpoint at the lowest completed offset.
3. **Add partitions, which means changing tier.** Size them as the larger of ingress ÷ \~1 MB/s and egress ÷ \~2 MB/s per partition (Learn's Standard starting point), then load-test.
   - Premium allows up to 100 partitions per hub (200 per PU across the namespace).
   - Dedicated allows 1,024 per hub.
   - Both can add partitions later, but never remove them.
4. **Migrate without reordering.** Create the new hub, switch producers, let consumers drain the old hub to zero, then start on the new one. Adding partitions to a live hub changes the key-to-partition hash, so do it only if per-key order doesn't matter.
5. **Guardrails.** Admission policy checks that `maxReplicaCount` ≤ partition count. Alert on rising lag while replicas sit at the maximum.

```yaml
triggers:
- type: azure-eventhub
  metadata:
    eventHubNamespace: eh-telemetry
    eventHubName: cdr
    consumerGroup: rating
    storageAccountName: stckpt
    blobContainer: rating-checkpoints
    checkpointStrategy: blobMetadata
    unprocessedEventThreshold: "20000"   # from measured per-pod rate
  authenticationRef: { name: eh-workload-identity }
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Faster consumers | No migration | Engineering work; per-key fan-out needs careful checkpointing |
| Premium with more partitions | Higher ceiling, and room to add more later | Higher fixed cost; a one-off migration |
| Dedicated | Highest ceiling | Only worth it at very large, steady volume |
| More TUs | Fixes throttling | Useless if partitions are the limit |

#### Follow-up question and quick answer

> **Follow-up:** Why not create 32 extra consumer groups and split the work that way?
>
> **Quick answer:** Every consumer group sees *every* event, so each event would be processed twice, not shared. Consumer groups give independent views for different applications, not parallelism for one. Standard also caps you at 20 consumer groups per hub.

> 🔗 **Go deeper:** [The real ceilings: partitions, sessions, brokers and databases](#messaging-dapr-keda/h-the-real-ceilings-partitions-sessions-brokers-and-databases) · [Partition count: the number you can't take back](#messaging-kafka/h-partition-count-the-number-you-can-t-take-back) · [EventProcessorClient with Blob checkpoints](#messaging-kafka/h-4-the-event-hubs-native-way-eventprocessorclient-with-blob-checkpoints)

### Q68. Empty Prometheus query scales processors to zero

> **Scenario.** A manufacturing IoT team scales line-telemetry processors with a KEDA Prometheus scaler. During a shift change, Managed Prometheus ingestion lagged, the query returned empty, and KEDA scaled the processors to zero while 2 million readings queued. How do you make scaling fail safe?

#### Architectural answer

**1. Root cause / core challenge**

KEDA treated "no data" as "no work". The Prometheus scaler's `ignoreNullValues` defaults to `true`. With that setting, an empty result set comes back as the value 0, not as an error. That one default caused a chain of events:

1. Value 0 is at or below `activationThreshold`, so the ScaledObject goes inactive.
2. `minReplicaCount` defaults to 0. After `cooldownPeriod` (default 300 s), KEDA scales the target to zero.
3. A `fallback` block, if they had one, never fired. Fallback counts *errors*, and an empty result isn't one.
4. Once at zero, the HPA is inactive, and nothing scales the target back up until the metric returns.

The deeper design flaw: the processors scaled on a *derived* metric (telemetry about the backlog, scraped and ingested with its own delay), not on the backlog itself. When the monitoring pipeline stalled, the scaling pipeline stalled with it.

How to prove it:

- Run the same PromQL query in Grafana for the incident window and see the gap.
- Check KEDA events for `KEDAScaleTargetDeactivated` at the time of the gap.
- In the `keda-operator` logs, look for the scaler returning 0 with no errors.
- Check the broker's backlog for the same minutes.

```mermaid
flowchart TD
  Q["Prometheus query"] --> E{"Result empty?"}
  E -->|"ignoreNullValues true"| Z["Value 0<br/>trigger inactive"]
  Z --> S["After cooldown<br/>scale to zero"]
  E -->|"ignoreNullValues false"| F["Scaler error<br/>failure count rises"]
  F --> B["After failureThreshold<br/>fallback replicas"]
  B --> H["Floor of minReplicaCount<br/>still holds"]
```

**2. Production architectural fix**

1. **Scale on the source.** Assume the readings queue in Event Hubs. Make the native Event Hubs scaler the primary trigger, so the broker's own count drives scale. Keep Prometheus as a secondary signal, or remove it.
2. **Make "no data" an error.** Set `ignoreNullValues: "false"`, so an empty result fails the trigger. Make the query tolerate ingestion delay, for example `max(last_over_time(line_backlog[5m]))`, so a late sample still returns its last value.
3. **Add fallback, and make it reachable.** Set `failureThreshold: 3` and `replicas` sized for normal shift load. Fallback acts through the HPA, so keep `minReplicaCount` at 1 or more for critical processors; at zero there is no active HPA to raise. A floor of 2, one per zone, also stops one bad poll from emptying the line.
4. **Slow the way down.** Use a long `cooldownPeriod` and a scale-down window of 15 minutes or so. Losing work costs more than 15 minutes of spare pods.
5. **Guardrails.**
   - Alert when `keda_scaler_detail_errors_total` rises.
   - Alert when replicas fall while the broker backlog is above X.
   - Alert on Managed Prometheus data freshness.
   - Add a chaos test that blocks the query endpoint and asserts that replicas never fall below fallback.

```yaml
spec:
  minReplicaCount: 2
  cooldownPeriod: 900
  fallback: { failureThreshold: 3, replicas: 12 }
  advanced:
    horizontalPodAutoscalerConfig:
      behavior: { scaleDown: { stabilizationWindowSeconds: 900 } }
  triggers:
  - type: azure-eventhub
    metadata: { eventHubNamespace: eh-plant, eventHubName: line-telemetry, consumerGroup: processors,
                storageAccountName: stckpt, blobContainer: processors, checkpointStrategy: blobMetadata,
                unprocessedEventThreshold: "5000" }
    authenticationRef: { name: telemetry-wi }
  - type: prometheus
    metadata: { serverAddress: "https://amw-plant.<region>.prometheus.monitor.azure.com",
                query: "max(last_over_time(line_backlog[5m]))", threshold: "5000", ignoreNullValues: "false" }
    authenticationRef: { name: amw-wi }
```

**3. Key trade-offs**

- **A floor of 2:** small idle cost every hour, but zero is never an accident.
- **Fallback replicas:** a static guess. Too low under-serves at peak; too high over-spends during a long outage. Size it to normal shift load and review it each quarter.
- **`last_over_time`:** can scale on a five-minute-old value. That is fine for a backlog, but wrong for a fast-changing rate.
- **Scaling on the broker:** the most direct signal, but it needs broker read permissions and a checkpoint store the scaler can read.

#### Follow-up question and quick answer

> **Follow-up:** If KEDA scales on Event Hubs, why keep Prometheus at all?
>
> **Quick answer:** Only when the broker count doesn't capture the real cost of the work, for example when slow downstream writes make each reading expensive. Then scale on the larger of the two, and never let the derived metric be the only trigger.

> 🔗 **Go deeper:** [Consumer lag: four shapes, four different fixes](#messaging-operations/h-consumer-lag-four-shapes-four-different-fixes) · [Scaling down safely](#k8s-autoscaling/h-scaling-down-safely) · [Q65. Dead KEDA scalers after pod identity removal](#sa-m02/h-q65-dead-keda-scalers-after-pod-identity-removal)

### Q69. Java start-up CPU and 22% cluster utilisation

> **Scenario.** A healthcare-like appointment scheduling service's Java pods need 3 CPU for 90 s at start-up and 0.4 CPU afterwards, so requests are set high and the cluster runs at 22% utilisation. How do you use in-place pod resize, start-up probes and VPA to cut cost without slowing rollouts?

#### Architectural answer

**1. Root cause / core challenge**

The scheduler reserves capacity by *requests*. Requests sized for a 90-second peak are paid for every second of the pod's life. Take 40 pods (illustrative):

- Reserved: 40 × 3 = 120 vCPU.
- Used at steady state: 40 × 0.4 = 16 vCPU, which is 13% of what these pods reserve.
- The other 104 vCPU is paid for and idle, which is how the whole cluster ends up at 22%.

Where the burst comes from: the JVM does class loading, JIT compilation and framework start-up all at once. If the 3 CPU is also a *limit*, then cutting the request alone would get start-up throttled by CFS, so start-up would slow down and rollouts would drag.

There are two traps:

- **VPA.** AKS documents that VPA doesn't support JVM-based workloads, because it can't see real heap usage. Let it touch CPU only, never memory.
- **Learning the wrong number.** A VPA that learns from start-up spikes will recommend something near 3 CPU again.

How to prove it:

- Container Insights or Prometheus: `container_cpu_usage_seconds_total` per pod, compared with requests, from start to steady state.
- `container_cpu_cfs_throttled_periods_total` during start-up.
- Time-to-Ready per pod in the last rollout.

**2. Production architectural fix**

1. **Cheapest first: make the pod Burstable and borrow idle CPU.** Request 0.5 CPU, and remove the CPU limit (or set it to 3). Start-up then uses spare node CPU. Pin `-XX:ActiveProcessorCount` so the JVM doesn't size thread pools for every core on the node. Keep the memory request equal to the memory limit. The risk is a rollout where many pods start on the same node, so cap `maxSurge`.
2. **Where start-up must be guaranteed: boost, then shrink in place.** In-place pod resize is GA in Kubernetes 1.35. Use `resizePolicy` with CPU set to `NotRequired`, so lowering CPU doesn't restart the container. Kube Startup CPU Boost is an open-source controller (v0.21.x, alpha API, not an officially supported Google product) that does exactly this: it raises CPU at admission and restores it after `Ready`. Two rules to remember:
   - A resize can't change the pod's QoS class.
   - The scheduler still reserves the boosted value while the pod starts, so the surge needs headroom.
3. **Start-up probe instead of a long liveness delay.** Use `failureThreshold: 30`, `periodSeconds: 5` (150 s of grace). Readiness gates traffic until warm-up is done.
4. **VPA for steady state, CPU only.** Set `controlledResources: ["cpu"]` and `minAllowed: 0.4`. Use `updateMode: InPlaceOrRecreate`, which is available on AKS 1.34+ and GA from VPA 1.6. Run it in `Off` mode for a week first and compare. Don't combine it with an HPA on CPU; scale replicas on RPS instead.
5. **Shrink the burst itself.** Use CDS or AppCDS archives, or the JDK AOT cache (JDK 24+, JEP 483), and a smaller dependency graph. CRaC exists in some OpenJDK distributions (check your vendor).
6. **Guardrails.** Policy requires a start-up probe on JVM images. Alert when requested ÷ used CPU stays above 2 for a week.

```yaml
containers:
- name: scheduler-api
  resources:
    requests: { cpu: "500m", memory: 1Gi }
    limits:   { memory: 1Gi }          # no CPU limit: start-up borrows idle CPU
  resizePolicy:
  - { resourceName: cpu,    restartPolicy: NotRequired }
  - { resourceName: memory, restartPolicy: RestartContainer }
  env: [{ name: JAVA_TOOL_OPTIONS, value: "-XX:ActiveProcessorCount=3 -XX:SharedArchiveFile=/app/app.jsa" }]
  startupProbe:
    httpGet: { path: /actuator/health/liveness, port: 8080 }
    periodSeconds: 5
    failureThreshold: 30
```

**After** (illustrative): 40 × 0.5 = 20 vCPU reserved instead of 120. That frees about six 16-vCPU nodes, and utilisation measured against requests rises to about 80%.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Burstable, no CPU limit | Simplest; biggest saving | Start-up speed depends on neighbours; noisy-neighbour risk |
| Boost then resize | Guaranteed start-up CPU | An extra controller; surge needs headroom for 90 s |
| VPA, CPU only | Tracks drift over time | Must exclude start-up; can't run beside an HPA on CPU |
| JVM start-up work | Lowers the peak itself | Build pipeline changes, and archives per image |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep 3 CPU and just run fewer, bigger pods?
>
> **Quick answer:** Fewer pods still each reserve their 90-second peak, so the waste ratio barely moves, and each pod loss now takes a bigger share of capacity. The fix is to stop paying the peak at steady state, not to rearrange it.

> 🔗 **Go deeper:** [In-place pod resize: changing a pod without killing it](#k8s-autoscaling/h-in-place-pod-resize-changing-a-pod-without-killing-it) · [VPA: right-sizing the requests](#k8s-autoscaling/h-vpa-right-sizing-the-requests) · [QoS classes: who gets evicted first](#k8s-pod-lifecycle/h-qos-classes-who-gets-evicted-first)

### Q70. NAP picks big general-purpose SKUs for transcode

> **Scenario.** A media company replaced the cluster autoscaler with Node Auto Provisioning, and its compute bill rose 30% because NAP keeps choosing large general-purpose SKUs for small, spiky transcode pods. How do you shape NodePool constraints and consolidation to get the savings you expected?

#### Architectural answer

**1. Root cause / core challenge**

NAP (Karpenter on AKS) does what it is told, and it was told very little.

- **It picks only from what's allowed.** The default NodePool allows only the D family, on-demand. Compute-heavy transcode never gets offered the F (compute-optimised) family, or Spot.
- **It packs bursts onto big nodes.** Karpenter batches pending pods and simulates a tight bin-pack, using requests only. A spike of 40 pods at 2 vCPU each (illustrative) lands on one or two large VMs.
- **Big nodes outlive the burst.** When the spike ends, a handful of long transcodes keep each big node alive. Consolidation can't move them if the pods carry `karpenter.sh/do-not-disrupt`, if a PDB blocks eviction, or if the policy is `WhenEmpty`. Six pods × 2 vCPU on 128 vCPU is 9% use.
- **It can walk off your discounts.** If reservations were bought for the old fixed pool SKU, NAP's new sizes run at pay-as-you-go rates while the reservation goes unused. That can account for much of a 30% rise on its own.

How to prove it:

- `kubectl get nodeclaims -o wide` shows instance type, age and node pool.
- Compare requested with allocatable vCPU per node over a day.
- Check the Karpenter events: why was each node not consolidated?
- In Cost Management, group by meter and VM size, and check the reservation utilisation report.
- The AKS cost analysis add-on (Standard or Premium tier, built on OpenCost) shows *idle charges* per cluster.

**2. Production architectural fix**

1. **A dedicated transcode NodePool.** Allow the F and D families. Cap node size with `karpenter.azure.com/sku-cpu` `Lt 17` (16 vCPU or less), so a burst spreads across nodes that can each empty quickly. Allow `spot` plus `on-demand` if jobs checkpoint and retry; NAP prefers Spot when both are allowed. Taint the pool, so only transcode pods land there.
2. **Consolidate aggressively here.** Use `WhenEmptyOrUnderutilized` with a short `consolidateAfter`. Learn's NAP page says `consolidateAfter` works only with `WhenEmpty`, while upstream Karpenter v1 allows both, so check the current docs. Add a disruption budget (`nodes: "20%"`). Reserve `do-not-disrupt` for jobs longer than a few minutes; let short ones be moved.
3. **Spend the commitments first.** Add a higher-`weight` NodePool pinned to the reserved SKU, with `limits.cpu` equal to the reserved vCPU. NAP fills it first, then overflows to the flexible pool.
4. **Cap and size.** Set `limits.cpu` on each pool as a blast-radius and budget cap. Right-size transcode requests from measured usage, because Karpenter sizes nodes from requests alone.
5. **Prove the saving.** Take a two-week baseline of cost per transcoded hour (Cost Management, tagged by pool), make the change, then compare. Also track reservation utilisation and idle charges.

```yaml
apiVersion: karpenter.sh/v1
kind: NodePool
metadata: { name: transcode }
spec:
  weight: 10
  limits: { cpu: "800" }
  disruption:
    consolidationPolicy: WhenEmptyOrUnderutilized
    consolidateAfter: 2m          # shape only — check the current docs
    budgets: [{ nodes: "20%" }]
  template:
    spec:
      taints: [{ key: workload, value: transcode, effect: NoSchedule }]
      requirements:
      - { key: karpenter.azure.com/sku-family, operator: In, values: [F, D] }
      - { key: karpenter.azure.com/sku-cpu,    operator: Lt, values: ["17"] }
      - { key: karpenter.sh/capacity-type,     operator: In, values: [spot, on-demand] }
      nodeClassRef: { group: karpenter.azure.com, kind: AKSNodeClass, name: default }
```

**3. Key trade-offs**

- **Smaller nodes:** consolidate faster and lose less on Spot eviction, but carry more per-node overhead (DaemonSets and reserved resources) and add more node churn.
- **Aggressive consolidation:** lower idle cost, but more pod moves. Fine for retryable transcodes; wrong for the stateful parts of the pipeline.
- **Spot:** the deepest discount, but only for work that checkpoints. Keep a weighted on-demand fallback.
- **Reservation-first pool:** protects commitments, but pins you to a SKU. A compute savings plan is more flexible when sizes keep changing.

#### Follow-up question and quick answer

> **Follow-up:** Why not just pin NAP to a single SKU, like the old pool?
>
> **Quick answer:** Then you have rebuilt the cluster autoscaler with extra steps, and one SKU running out of capacity in a zone stalls scale-out. Constrain families and sizes, keep several options, and let consolidation pick the cheapest one that fits.

> 🔗 **Go deeper:** [Nodes: the cluster autoscaler versus Node Auto Provisioning](#k8s-autoscaling/h-nodes-the-cluster-autoscaler-versus-node-auto-provisioning) · [5. NAP NodePool and headroom](#k8s-autoscaling/h-5-nap-nodepool-and-headroom) · [Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans)

### Q71. Consolidation 502s during peak search

> **Scenario.** After enabling NAP consolidation, a travel booking platform sees a burst of 502s every 20 minutes during peak search as nodes are emptied and replaced. What is the root cause, and how do you tune consolidation policy, node disruption budgets and pod-level protections?

#### Architectural answer

**1. Root cause / core challenge**

Consolidation works as designed; the pods weren't designed to move. Three things line up:

- **NAP consolidates eagerly by default.** The `default` NodePool that AKS creates sets `consolidateAfter: 0s` and a budget of `nodes: "30%"`, and it sets no `consolidationPolicy`, so Karpenter's default, `WhenEmptyOrUnderutilized`, applies. A node is a candidate the moment it could be packed elsewhere or swapped for a cheaper SKU.
- **Peak traffic feeds it.** Every HPA scale-in during the search peak leaves half-empty nodes. Karpenter cordons them, evicts the pods and deletes or replaces the nodes, up to 30% of the pool at once. The 20-minute rhythm is the HPA scale-in cycle plus consolidation, not a timer you set.
- **The pods drop traffic on eviction.** A pod gets SIGTERM while the gateway still routes to its IP for a few seconds. With no pre-stop delay the app exits and the gateway returns 502. If the gateway's own pods sit on a consolidated node, every connection through them resets.

How to prove it:

- Overlay 502s per minute from the gateway logs on Karpenter's decisions: `kubectl get events -A --field-selector source=karpenter`, the `AKSControlPlane` category `karpenter-events`, and the `karpenter_voluntary_disruption_decisions_total` metric. Bursts should start seconds after an `Underutilized` disruption.
- Run `kubectl get pdb -A`. Missing PDBs, or PDBs with large `ALLOWED DISRUPTIONS`, confirm nothing slows the drain.

```mermaid
sequenceDiagram
  participant H as HPA
  participant K as Karpenter
  participant P as Search pod
  participant G as Gateway
  H->>H: Scale in after a peak burst
  K->>K: Node underutilised, wait 0 s
  K->>P: Cordon, drain, evict
  P->>P: SIGTERM, app exits at once
  G->>P: Still routing to the old pod IP
  P-->>G: Connection refused
  G-->>G: 502 to the customer
```

**2. Production architectural fix**

1. **Stop the bleeding with a time-boxed budget.** Add a budget that blocks only the `Underutilized` reason during peak hours. Leave `Empty` and `Drifted` allowed: an empty node carries no traffic, and drift must keep node images moving. Budget schedules are UTC only.
2. **Slow consolidation down.** Raise `consolidateAfter` to about 15 minutes. The timer resets whenever a pod lands on or leaves the node, so churning nodes are left alone. (Karpenter v1 applies it to both policies; one Learn comment says `WhenEmpty` only, so check with `kubectl explain`.) Lengthen the HPA scale-down stabilisation window too, so less churn reaches the node layer.
3. **Make every eviction graceful.**
   - Give each API a PDB with `maxUnavailable: 10%`. Karpenter doesn't evict pods whose PDB blocks it.
   - Add a pre-stop hook that sleeps 10–15 s, so endpoints drop the pod before it stops listening. The native `sleep` action is stable from Kubernetes 1.34, according to the KEP tracker.
   - Set `terminationGracePeriodSeconds` longer than the sleep plus the drain time.
   - Have the app fail readiness on SIGTERM and finish in-flight requests.
4. **Protect the front door.** Run gateway pods on the system pool, or on their own NodePool with `consolidationPolicy: WhenEmpty`. For short-lived protection, use `karpenter.sh/do-not-disrupt: "30m"`, which shields a pod for 30 minutes after it starts.
5. **Avoid one trap.** Don't set a short NodePool `terminationGracePeriod` to "speed things up". Once it elapses, Karpenter deletes pods even if PDBs or `do-not-disrupt` would block them.
6. **Guardrails.** Alert on any `Underutilized` decision inside the peak window. In each load test, delete a NAP node mid-run and assert zero 5xx.

```yaml
apiVersion: karpenter.sh/v1
kind: NodePool
metadata: { name: default }
spec:
  disruption:
    consolidationPolicy: WhenEmptyOrUnderutilized
    consolidateAfter: 15m
    budgets:
    - nodes: "10%"                     # normal pace
    - nodes: "0"                       # no repacking in peak search
      reasons: ["Underutilized"]
      schedule: "0 7 * * *"            # 07:00 UTC
      duration: 14h
---
# Pod template fragment for search-api (illustrative timings)
lifecycle: { preStop: { sleep: { seconds: 15 } } }
terminationGracePeriodSeconds: 45
```

**3. Key trade-offs**

- **Peak-hour freeze:** you pay for half-empty nodes for 14 hours; usually cheap next to lost bookings, but measure it.
- **Longer `consolidateAfter`:** fewer moves, slower savings after real scale-down.
- **Pre-stop sleep:** every rollout and drain takes about 15 s longer per pod.
- **`do-not-disrupt` everywhere:** this stops 502s, but it also stops consolidation and drift, so costs and stale images creep back. Use the duration form or budgets instead.
- **When to choose differently:** if pods already drain cleanly, keep consolidation on all day with `nodes: "1"`.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `consolidationPolicy: WhenEmpty` on the whole pool?
>
> **Quick answer:** That removes the 502s and most of the savings: NAP never repacks fragmented nodes or swaps in cheaper SKUs again. A reason-scoped, scheduled budget repacks in quiet hours and protects the hours that make money.

> 🔗 **Go deeper:** [The termination sequence: the race behind the 15-second errors](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors) · [Scaling down safely](#k8s-autoscaling/h-scaling-down-safely) · [Q61. Crash-looping pods stall a node image upgrade](#sa-m02/h-q61-crash-looping-pods-stall-a-node-image-upgrade)

### Q72. Spot batch and on-demand API in NAP

> **Scenario.** A risk-analytics team wants NAP to use Spot capacity for overnight Monte Carlo runs and on-demand nodes for its pricing API. Last week Spot evictions took out the API because both landed on the same nodes. How do you design NodePools, taints and capacity fallback?

#### Architectural answer

**1. Root cause / core challenge**

Nothing told NAP that the API must not run on Spot. The likely chain:

- **One NodePool allowed both capacity types.** Someone added `spot` to the `karpenter.sh/capacity-type` requirement (the AKS `default` pool ships with `on-demand` only) to cut the batch bill. When both are allowed, NAP prioritises Spot, so every pod scheduled through that pool, the API included, got Spot nodes.
- **No taint kept the API away.** With a cluster-autoscaler Spot pool, AKS adds the `kubernetes.azure.com/scalesetpriority=spot:NoSchedule` taint for you. A NodePool only carries the taints you write into it, so check `kubectl describe node` rather than assuming one.
- **Consolidation mixed them further.** Karpenter packs pods onto the fewest, cheapest nodes, so API pods ended up beside Monte Carlo workers.
- **Evictions are correlated.** When Azure reclaims Spot capacity for a SKU in a zone, several nodes go together, with only seconds of notice. PDBs don't govern this kind of involuntary loss, so several API replicas died at once.

How to prove it:

- Run `kubectl get nodes -L karpenter.sh/capacity-type,karpenter.sh/nodepool,topology.kubernetes.io/zone`.
- Map the API pods to nodes with `kubectl get pods -o wide`.
- Match the deleted NodeClaims in the Karpenter events against the Spot eviction entries in the Activity Log.

**2. Production architectural fix**

1. **Immediate.** Give the pricing API a required node affinity of `karpenter.sh/capacity-type In [on-demand]`, then restart the rollout. The scheduler moves it off Spot, and NAP provisions on-demand nodes for it.
2. **Make the NodePools mutually exclusive.** Learn advises NodePools whose requirements don't overlap.
   - `general`: on-demand only, untainted. This is where anything without a preference lands.
   - `spot-batch`: tainted `workload=batch:NoSchedule` and labelled `workload: batch`. Only the Monte Carlo Jobs tolerate the taint and select the label.
3. **Choose the fallback deliberately.**
   - If the batch must finish by morning, let `spot-batch` allow both `spot` and `on-demand`. Karpenter tries Spot first and falls back to on-demand, "generally within milliseconds", when Spot isn't available, and caches the failed offering for 3 minutes. Cap the cost with `limits.cpu`.
   - If cost matters more than the deadline, allow Spot only and let the run wait.
   - Either way, allow wide SKU flexibility (several families and generations, all three zones). More Spot pools means fewer simultaneous evictions.
4. **Make batch eviction-tolerant.**
   - Write each Monte Carlo chunk as an Indexed Job that checkpoints its results.
   - Add a `podFailurePolicy` that ignores failures with the `DisruptionTarget` condition (stable since Kubernetes 1.31), so Spot evictions don't burn `backoffLimit`.
   - Annotate running workers with `karpenter.sh/do-not-disrupt: "true"`, so consolidation never kills a half-finished chunk. Spot eviction still can.
5. **Guardrails.**
   - Add a `ValidatingAdmissionPolicy` that rejects pods tolerating `workload=batch` outside the batch namespace, and pricing pods without the on-demand affinity.
   - Alert on any pricing pod on a node labelled `karpenter.sh/capacity-type=spot`.

```yaml
apiVersion: karpenter.sh/v1
kind: NodePool
metadata: { name: spot-batch }
spec:
  limits: { cpu: "2000" }                 # illustrative cost ceiling
  disruption: { consolidationPolicy: WhenEmpty, consolidateAfter: 5m }
  template:
    metadata: { labels: { workload: batch } }
    spec:
      nodeClassRef: { group: karpenter.azure.com, kind: AKSNodeClass, name: default }
      taints: [{ key: workload, value: batch, effect: NoSchedule }]
      requirements:
      - { key: karpenter.sh/capacity-type, operator: In, values: [spot, on-demand] }
      - { key: karpenter.azure.com/sku-family, operator: In, values: [D, E, F] }
      - { key: topology.kubernetes.io/zone, operator: In, values: [uksouth-1, uksouth-2, uksouth-3] }
```

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Spot with on-demand fallback | The run finishes on time | Some nights cost on-demand prices; `limits.cpu` caps the total |
| Spot only | Lowest cost | The run may finish late or not at all |
| `WhenEmpty` on the batch pool | Never repacks running chunks | Half-used Spot nodes linger until their pods finish |
| A wide SKU list | Fewer correlated evictions | Uneven per-node performance; benchmark the model on each family |

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why the API can't use Spot too, if it has enough replicas.
>
> **Quick answer:** It can, but only above a floor. Run enough on-demand replicas to carry peak load alone, then add a second Deployment on Spot for extra headroom. A correlated eviction then costs spare capacity, not the service level.

> 🔗 **Go deeper:** [Spot node pools](#k8s-autoscaling/h-spot-node-pools) · [Taints, tolerations and node affinity](#k8s-control-plane/h-taints-tolerations-and-node-affinity) · [5. NAP NodePool and headroom](#k8s-autoscaling/h-5-nap-nodepool-and-headroom)

### Q73. Windows and IPv6 where NAP falls short

> **Scenario.** A retailer's platform team needs Windows node pools and IPv6 dual-stack in a new region and learns NAP supports neither. Do you run NAP beside cluster-autoscaler pools, stay on the cluster autoscaler, or split clusters, and what does each cost to operate?

#### Architectural answer

**1. Root cause / core challenge**

Correct the premise first: as of December 2026 the problem is "not GA", not "impossible", and part of it isn't NAP's fault at all.

- **NAP and Windows.** The NAP overview still lists Windows node pools as unsupported, while the `AKSNodeClass` page documents `Windows2022` and `Windows2025` image families in **preview**, neither of them working with the Cilium data plane.
- **NAP and dual-stack.** IPv4/IPv6 dual-stack with NAP is in **preview**; single-stack IPv6 isn't supported.
- **The hidden blocker is Windows plus IPv6, with or without NAP.** Azure CNI Overlay dual-stack went GA for **Linux only**. Windows node pools in a dual-stack Overlay cluster need the `AzureOverlayDualStackPreview` registration. So "stay on the cluster autoscaler" doesn't make Windows IPv6 GA either.
- **Networking coupling.** Cilium, which Learn recommends for NAP, is Linux-only, so a cluster hosting Windows can't use NAP's recommended networking.
- **Coexistence is a bridge.** The cluster autoscaler and NAP share a cluster only behind the `AllowClusterAutoscalerAndNAP` registration, with `cas-block` and `nap-block` taints. Learn warns that running both indefinitely "can cause unpredictable scaling behavior" and frames it as a migration path.

The first question to settle is where IPv6 is really needed:

- at the edge, for shoppers' devices;
- or inside the cluster, because pods must call IPv6-only services.

Then size the two populations: Windows and Linux vCPU at peak.

**2. Production architectural fix**

The three options, by the shape of the bill:

| Option | What it costs to run |
|---|---|
| **A. NAP beside autoscaled pools** | Preview flag, two scalers, migration taints on every workload, no Cilium, and Windows dual-stack still preview. Highest operational risk. |
| **B. One cluster on the cluster autoscaler** | Linux dual-stack is GA, but the Windows pools still need the Overlay dual-stack preview. Worse bin-packing: one VM size per pool, so more pools and VPA right-sizing. |
| **C. Split clusters** | Two control planes (two Standard tier charges), duplicated add-ons, ingress and observability, two upgrade trains. Fleet Manager update runs cut the upgrade work. |

**My pick is C, shaped by where IPv6 lives.**

1. **Windows cluster: IPv4, cluster autoscaler, Overlay without Cilium.** Every part of this is GA. Run it with the Q58 patch cadence.
2. **Edge IPv6.** Publish both clusters through Azure Front Door. Microsoft's networking guidance describes its global endpoints as dual-stack, in front of IPv4 origins (check the Front Door docs for your SKU). Shoppers get IPv6 without a single IPv6 pod.
3. **Linux cluster, if IPv6 is edge-only:** IPv4, NAP, Overlay plus Cilium. You get NAP's bin-packing where most of the compute is.
4. **Linux cluster, if pods need IPv6:** dual-stack on the cluster autoscaler (GA) until NAP dual-stack reaches GA. Then migrate with the coexistence taints, a CRD change rather than an app change.
5. **Keep workloads portable.** Pods select nodes by capability, never by pool name. Review when both previews reach GA.

Choose B only if the Windows estate is tiny, IPv6 is edge-only, and one platform team can't afford a second cluster.

```bash
# Windows cluster: GA path, IPv4, autoscaler, no Cilium
az aks create -g rg-retail-weu -n aks-retail-win --tier standard \
  --network-plugin azure --network-plugin-mode overlay \
  --enable-cluster-autoscaler --min-count 3 --max-count 6
az aks nodepool add -g rg-retail-weu --cluster-name aks-retail-win \
  -n win25 --os-type Windows --os-sku Windows2025 --enable-fips-image \
  --enable-cluster-autoscaler --min-count 2 --max-count 20 \
  --node-taints os=windows:NoSchedule
# Linux cluster when IPv6 is edge-only: NAP with Overlay and Cilium
az aks create -g rg-retail-weu -n aks-retail-lnx --tier standard \
  --node-provisioning-mode Auto --network-plugin azure \
  --network-plugin-mode overlay --network-dataplane cilium
```

**3. Key trade-offs**

- **A** saves one cluster but stacks previews on a feature flag. I would only use it as a short migration bridge.
- **B** gives one upgrade train, but it still leans on a preview for Windows IPv6 and gives up NAP everywhere.
- **C** doubles fixed platform overhead, but every production path is GA, and NAP's savings land on the Linux bulk. It pays off once the Linux fleet is more than a handful of nodes.
- **Edge-only IPv6** can't serve internal IPv6-only consumers.

#### Follow-up question and quick answer

> **Follow-up:** Could you keep Windows on a fixed-size pool inside the NAP cluster, with no autoscaler at all?
>
> **Quick answer:** Learn's migration path does leave existing pools at a fixed count with NAP enabled, so the coexistence flag isn't needed for that. But the NAP overview's "Windows node pools aren't supported" line doesn't clearly exclude manual Windows pools on a NAP cluster, and you would still lose Cilium. Get that confirmed by support first, and accept that someone owns Windows capacity by hand.

> 🔗 **Go deeper:** [Q58. Windows pools, patch cadence and the exit plan](#sa-m02/h-q58-windows-pools-patch-cadence-and-the-exit-plan) · [Nodes: the cluster autoscaler versus Node Auto Provisioning](#k8s-autoscaling/h-nodes-the-cluster-autoscaler-versus-node-auto-provisioning) · [Q33. Cluster autoscaler vs Node Auto Provisioning](#k8s-interview-tier2/h-q33-cluster-autoscaler-vs-node-auto-provisioning-what-s-the-difference)

### Q74. NAP nodes drifting into one zone

> **Scenario.** An insurer's NAP-provisioned nodes drift into a single availability zone over a month, and a zonal incident takes out 70% of claims API capacity at once. Why did provisioning skew, and how do you enforce zone spread across both pod scheduling and node provisioning?

#### Architectural answer

**1. Root cause / core challenge**

Karpenter optimises for price and fit, not for zones. Its docs say plainly that NodePools "do not attempt to balance or rebalance the availability zones for their nodes". Zone balance comes only from constraints on the pods. Over a month, several forces push in one direction:

- **Cheapest or available offering wins.** A launch goes to whichever SKU-zone offering fits and is available. When one zone returns an allocation failure, Karpenter caches that offering as unavailable for 3 minutes and launches elsewhere.
- **Consolidation never rebalances.** It deletes or replaces whichever nodes save the most money, wherever they are. Each pass is reasonable; the sum drifts.
- **Weak or broken spread rules.** `whenUnsatisfiable: ScheduleAnyway` is only a preference. A `labelSelector` that doesn't match the pod's own labels creates "ghost pods" that never count toward the spread. And a spread is checked only when a pod is scheduled. Kubernetes documents that scale-down can leave pods unbalanced.

The arithmetic of the outage: with 70% in one zone, losing it leaves 30%. With an even three-way spread, losing a zone leaves 67%. To keep 100% through a zone loss, each zone must carry half the peak, so you provision 150% (illustrative N+1-zone sizing).

How to prove it:

- Run `kubectl get nodes -L topology.kubernetes.io/zone,karpenter.sh/nodepool` and count the nodes per zone.
- Count the claims API pods per zone:

```kusto
// Shape only — check column names in your Container insights schema
KubePodInventory
| where Namespace == "claims" and ControllerName startswith "claims-api"
| summarize arg_max(TimeGenerated, Computer) by Name
| join kind=inner (KubeNodeInventory
    | summarize arg_max(TimeGenerated, Labels) by Computer
    | extend Zone = tostring(parse_json(Labels)[0]["topology.kubernetes.io/zone"])) on Computer
| summarize Pods = count() by Zone, bin(TimeGenerated, 1d)
```

**2. Production architectural fix**

1. **Put a hard spread on the workload.** Use `topologySpreadConstraints` on `topology.kubernetes.io/zone` with `maxSkew: 1`, `whenUnsatisfiable: DoNotSchedule` and `minDomains: 3`. Use `matchLabelKeys: [pod-template-hash]`, so each rollout spreads its own ReplicaSet. Karpenter supports the zone key and provisions nodes in the zone the pending pod needs.
2. **Let the NodePool offer every zone.** List all three zones in the `topology.kubernetes.io/zone` requirement, and keep the SKU list wide enough that every zone has capacity. Learn suggests `az vm list-skus --location <region> --zone` to confirm per-zone availability.
3. **Rebalance what is already skewed.** A new constraint doesn't move running pods. Do a `kubectl rollout restart` under the PDB, or run the descheduler's topology-spread strategy on a schedule.
4. **Size for the zone loss.** Set HPA minimum replicas from the 150% rule, not from the average. Use a PDB so consolidation can never take a zone's last replicas.
5. **Guardrails.**
   - Add an admission policy that rejects claims-tier Deployments without a `DoNotSchedule` zone spread.
   - Raise a daily alert when any zone holds more than 40% (illustrative) of a tier's pods.
   - Run a quarterly zone-down drill.

```yaml
topologySpreadConstraints:
- maxSkew: 1
  topologyKey: topology.kubernetes.io/zone
  whenUnsatisfiable: DoNotSchedule
  minDomains: 3
  labelSelector: { matchLabels: { app: claims-api } }
  matchLabelKeys: [pod-template-hash]
- maxSkew: 2
  topologyKey: kubernetes.io/hostname
  whenUnsatisfiable: ScheduleAnyway
  labelSelector: { matchLabels: { app: claims-api } }
```

**3. Key trade-offs**

- **`DoNotSchedule`:** if one zone has no capacity for any allowed SKU, new replicas stay Pending instead of piling into healthy zones. That is the right failure for durability, but alert on it.
- **150% sizing:** you pay for a third more compute than an evenly spread N, in exchange for surviving a zone loss without degradation.
- **Hard spreads reduce consolidation savings,** because Karpenter can't pack across zones as tightly.
- **When to choose differently:** for batch or regenerable workloads, keep `ScheduleAnyway` and take the cheaper packing.

#### Follow-up question and quick answer

> **Follow-up:** Why not create three zonal NodePools with equal `limits` instead?
>
> **Quick answer:** NodePool limits cap totals; they don't force balance. Karpenter would still fill the cheapest zone up to its cap first, and you would manage three sets of disruption and drift settings. The spread belongs on the pods that need durability, and the NodePool should simply offer every zone.

> 🔗 **Go deeper:** [5. Zone failure: shut down one zone of the AKS node pool](#sre-postmortems-chaos/h-5-zone-failure-shut-down-one-zone-of-the-aks-node-pool) · [Availability sets vs availability zones](#az-bcdr/h-availability-sets-vs-availability-zones) · [Q60. Enforcing sane PDBs across 50 teams](#sa-m02/h-q60-enforcing-sane-pdbs-across-50-teams)

### Q75. Confidential-only nodes for regulated pods

> **Scenario.** A bank's audit finds that NAP can create nodes from any VM family the subscription has quota for, including SKUs without confidential computing that regulated workloads must use. How do you make sure regulated pods only ever land on approved, compliant node types?

#### Architectural answer

**1. Root cause / core challenge**

Two separate gaps, and one fact that changes the design.

- **The fact.** Learn's CVM page states that Ubuntu and Azure Linux confidential VM node pools can't use NAP. `AKSNodeClass` has Trusted Launch and encryption-at-host settings but no confidential VM option. So NAP can never be the provider of compliant nodes. Regulated pods must land on AKS-managed CVM node pools, such as `Standard_DC4as_v5` (AMD SEV-SNP). AKS now also supports Intel TDX sizes, on Ubuntu 26.04 (preview), so check Learn's CVM sizes page for current names.
- **Gap 1: nothing pins the pods.** A pod without node constraints is fair game for any NodePool. The AKS `default` pool allows only the D family, but a team-written NodePool without a `sku-family` requirement can choose anything the quota allows.
- **Gap 2: nothing governs the NodePools.** `NodePool` and `AKSNodeClass` are ordinary CRDs. Anyone with write access can widen a SKU list or stamp a label such as `compliance: cvm` onto ordinary nodes, so NAP node labels are only as trustworthy as NodePool RBAC.

How to prove it:

- Join `kubectl get pods -n <regulated-ns> -o wide` to `kubectl get nodes -L node.kubernetes.io/instance-type,karpenter.sh/nodepool`. Any regulated pod on a NAP node is a finding.
- Run `kubectl auth can-i create nodepools.karpenter.sh --as=<team-identity>` for each team group.

```mermaid
flowchart TD
  A["Regulated pod submitted"] --> B{"Admission policy:<br/>CVM affinity and<br/>toleration present"}
  B -->|"No"| R["Rejected at the API server"]
  B -->|"Yes"| S{"Scheduler: node matches<br/>CVM pool and not NAP"}
  S -->|"CVM pool has room"| C["CVM node pool<br/>DCasv5 or ECasv5"]
  S -->|"No room"| P["Pod Pending, alert"]
  N["NAP NodePools<br/>approved families only"] -.->|"No NodePool matches,<br/>NAP never provisions"| P
  G["RBAC and GitOps own<br/>NodePool and AKSNodeClass"] --> N
```

**2. Production architectural fix**

1. **Build the compliant pool outside NAP.** Use `az aks nodepool add` with an approved CVM size, the taint `compliance=confidential:NoSchedule` and the label `compliance=confidential`. Agent-pool labels and taints are set through ARM, under Azure RBAC and Azure Policy. On a NAP cluster, keep this pool fixed-size with planned headroom, because autoscaling it needs the `AllowClusterAutoscalerAndNAP` registration (Q73). A separate regulated cluster without NAP is often simpler to defend.
2. **Pin regulated pods with rules a NodePool can't fake.**
   - Require `kubernetes.azure.com/agentpool In [cvmpool]`.
   - Require `karpenter.sh/nodepool DoesNotExist`, so no NAP node ever qualifies.
   - Tolerate the compliance taint.
   - Because no NodePool can satisfy these rules, NAP leaves the pod alone instead of inventing a node (shape only; prove this in a test cluster).
3. **Enforce it at admission.** A `ValidatingAdmissionPolicy` (GA since 1.30, as used in Q60), bound to namespaces labelled `data-class=regulated`, rejects pods without that affinity and toleration. Add Azure Policy in Audit mode for estate-wide reporting.
4. **Govern NAP itself.**
   - Only the platform GitOps identity may write `nodepools.karpenter.sh` and `aksnodeclasses.karpenter.azure.com`. Remove the verbs from team roles.
   - A second admission policy rejects any NodePool without a `karpenter.azure.com/sku-family` requirement from the approved list, or with the `compliance` label or taint.
   - The `default` NodePool needn't be disabled; bring it under GitOps. If you switch `--node-provisioning-default-pools` to `None`, the existing pools aren't deleted, and you must replace `system-surge` capacity yourself.
5. **Use quota as a backstop, not a control.** Request quota only for approved families; it fails loudly but doesn't decide placement.
6. **Detect continuously.** Alert daily on any regulated pod whose node's instance type is outside the CVM allow-list.

```yaml
# Regulated pod template fragment (shape only — test before enforcing)
tolerations:
- { key: compliance, value: confidential, effect: NoSchedule }
affinity:
  nodeAffinity:
    requiredDuringSchedulingIgnoredDuringExecution:
      nodeSelectorTerms:
      - matchExpressions:
        - { key: kubernetes.azure.com/agentpool, operator: In, values: [cvmpool] }
        - { key: karpenter.sh/nodepool, operator: DoesNotExist }
        - { key: node.kubernetes.io/instance-type, operator: In, values: [Standard_DC4as_v5, Standard_DC8as_v5] }
```

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Fixed-size CVM pool on a NAP cluster | Simple, auditable | Paid-for headroom; manual scaling |
| Separate regulated cluster | Clean audit boundary, autoscaler allowed | A second control plane and upgrade train |
| Admission policies | Wrong placement is impossible to submit | Policy drift; needs tests in CI |
| Quota limits | Hard stop on unapproved families | Blunt: blocks legitimate growth too |

#### Follow-up question and quick answer

> **Follow-up:** All pods on a CVM node share one trust boundary. Is that enough for the regulator?
>
> **Quick answer:** CVMs protect against the host and the operator, not against other pods on the same node. Keep the pool tainted to regulated workloads, and add network policy and workload identity. If the regulator wants per-pod isolation, that is a separate design: Learn lists both pod sandboxing and confidential containers as unsupported on CVM node pools.

> 🔗 **Go deeper:** [Azure Policy for AKS: the inspector for the whole estate](#k8s-security/h-azure-policy-for-aks-the-inspector-for-the-whole-estate) · [Authorisation: Kubernetes RBAC and Azure RBAC for Kubernetes](#k8s-security/h-authorisation-kubernetes-rbac-and-azure-rbac-for-kubernetes) · [Q60. Enforcing sane PDBs across 50 teams](#sa-m02/h-q60-enforcing-sane-pdbs-across-50-teams)

## Pod networking: Azure CNI, Overlay and Cilium (Q76–Q83)

### Q76. Flat CNI subnet exhausted at 900 pods

> **Scenario.** A UK retail bank's cluster on flat Azure CNI exhausts its subnet at 900 pods during a Black Friday scale-out, and new pods hang in ContainerCreating. Do you grow the VNet, move to Azure CNI Overlay, or use dynamic pod IP allocation, and what breaks with each?

#### Architectural answer

**1. Root cause / core challenge**

Flat (legacy node subnet) Azure CNI spends addresses on **nodes**, not pods. Every node reserves `maxPods` IPs up front, plus one for itself, whether or not the pods arrive. The default `maxPods` is 30, so each node costs 31 addresses.

Take an illustrative /22 node subnet: 1,024 addresses minus Azure's 5 reserved = 1,019 usable.

- 32 nodes × 31 = 992 addresses, leaving 27.
- The 33rd node, or a single surge node for an upgrade, needs 31 more. It doesn't fit.
- 32 nodes give 960 pod slots, but CPU requests pack about 28 pods per node, so the cluster tops out near 900 real pods. About 60 slots sit empty and the subnet is still "full". Learn's formula is `(nodes + surge) + ((nodes + surge) × maxPods)`.

How to prove it:

- `kubectl get events -A --field-selector reason=FailedCreatePodSandBox` for IP allocation errors; autoscaler events and the Activity Log for scale-out failures naming the subnet.

**2. Production architectural fix**

| Option | Fixes | Breaks or costs |
|---|---|---|
| Grow the VNet | Tonight's outage, within hours | Still 31 IPs per node; needs new non-overlapping space, peering sync, NSG and route updates. A live subnet can't be resized while it holds NICs. |
| Dynamic IP allocation (pod subnet) | Pods take IPs in batches of 16 from a separate subnet | One CNI type per cluster, so a **new cluster**. Pods still burn VNet IPs, and dynamic-IP clusters can't move in place to Overlay later. |
| Overlay | The subnet holds only nodes, and pods come from a private CIDR | One-way. Pods are no longer reachable from the VNet, and pod egress is SNATed to the node IP. |

1. **Tonight: add a node pool on a new subnet.** Add VNet address space, a fresh /22 and `az aks nodepool add --vnet-subnet-id`. Don't change the networking model during a trading freeze.
2. **After peak: rehearse Overlay in staging, then run it in place.**
   - It needs Kubernetes 1.27 or later and **no network policy engine installed**. Uninstalling Calico or NPM opens a policy gap, so plan the window or use blue-green.
   - Every pool is reimaged at once, in January rather than November.
   - The pod CIDR must overlap nothing (VNet, peerings, on-premises, service CIDR). Each node takes a /24, so a /16 caps the cluster at 256 nodes; use a /14.
3. **First, find everything that reached pods directly:** on-premises allow-lists, custom `azure-ip-masq-agent` ranges (Learn warns these break) and callers using pod IPs instead of Services. See Q77.
4. **Guardrail.** Add a pipeline check that fails any pool change where `(max-count + surge) × (maxPods + 1)` exceeds 80% of usable subnet IPs, and alert on subnet IP usage.

```bash
# Tonight: more VNet space, a new subnet, a new pool (shape only — check the current docs)
az network vnet update -g rg-net -n vnet-aks --add addressSpace.addressPrefixes 10.60.4.0/22
az network vnet subnet create -g rg-net --vnet-name vnet-aks -n snet-aks-2 --address-prefixes 10.60.4.0/22
az aks nodepool add -g rg-bank -n peak2 --cluster-name aks-retail \
  --vnet-subnet-id "$SNET2_ID" --node-count 3 --enable-cluster-autoscaler --min-count 3 --max-count 30

# Later, in a rehearsed window: flat CNI to Overlay (one-way; all pools reimaged)
az aks update -g rg-bank -n aks-retail \
  --network-plugin azure --network-plugin-mode overlay --pod-cidr 100.64.0.0/14
```

```mermaid
flowchart LR
  subgraph flat["Flat Azure CNI: node subnet /22"]
    N1["Node IP plus<br/>30 reserved pod IPs"]
    N2["32 nodes x 31<br/>= 992 of 1,019 IPs"]
    N3["Node 33 or surge:<br/>subnet full"]
  end
  subgraph ovl["Azure CNI Overlay"]
    O1["Node subnet:<br/>1 IP per node"]
    O2["Private pod CIDR:<br/>a /24 per node"]
    O3["Pod egress SNAT<br/>to node IP"]
  end
  N1 --> N2 --> N3
  O1 --> O2 --> O3
```

**3. Key trade-offs**

- **Growing the VNet** is cheapest today and costs again at the next peak: a mitigation, not a design.
- **Overlay** frees the VNet: the same /22 holds about 1,000 nodes (minus surge). You lose direct pod reachability and per-pod source IPs outside the cluster.
- **A pod subnet** keeps pods routable, with the pod IP as source even across VNets. Choose it only when on-premises must see real pod IPs, accepting the rebuild.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise `maxPods` to 110 on the existing pool so each node packs more pods?
>
> **Quick answer:** `maxPods` can't change on an existing pool, and on flat CNI a higher value reserves *more* IPs per node (111 instead of 31), so the subnet fills with fewer nodes. Density only helps once pod IPs stop coming from the VNet, which is what Overlay does.

> 🔗 **Go deeper:** [Where 256 addresses went](#k8s-networking/h-where-256-addresses-went) · [Choosing: the CNI chooser](#k8s-networking/h-choosing-the-cni-chooser) · [Q63. KEDA asks for 600 pods that stay Pending](#sa-m02/h-q63-keda-asks-for-600-pods-that-stay-pending)

### Q77. Kubenet to Overlay with on-premises allow-lists

> **Scenario.** A SaaS provider must move 12 kubenet clusters to Azure CNI Overlay before kubenet retires in 2028, and two of them depend on on-premises firewalls that allow-list pod IP ranges. What is your migration path, and how do you handle pod IPs that are no longer routable from the network?

#### Architectural answer

**1. Root cause / core challenge**

The hard part is a hidden dependency in two clusters. By default, kubenet already SNATs pod traffic to the node's IP. So if on-premises firewalls see *pod* IPs, someone configured that deliberately, usually with two things together:

- a custom `azure-ip-masq-agent` config that exempts on-premises ranges from SNAT;
- the pod CIDR routed back through the kubenet route table and advertised over ExpressRoute or VPN.

Microsoft's Overlay migration page warns that such custom ranges break, because "Pod IPs from the overlay space are unreachable by anything outside the cluster nodes". After the move, traffic leaving the pod CIDR is SNATed to the node IP, which isn't on the on-premises allow-list.

Facts that shape the plan:

- kubenet retires on **2028-03-31**, about 16 months away; aim to finish by the end of 2027.
- The in-place move is supported, **one-way**, and reimages every pool at once.
- It detaches the kubenet route table, which needs a **user-assigned** managed identity.
- Kubenet can't go straight to Cilium; the dataplane is a separate, later operation.

Prove the dependency first: `kubectl get cm -n kube-system | grep ip-masq` for a custom config, on-premises firewall logs with pod-CIDR sources, and ExpressRoute routes advertising the pod CIDR.

**2. Production architectural fix**

1. **Inventory all 12** with Resource Graph: version, identity type, route table, policy engine, ip-masq-agent config. Swap system-assigned identities first.
2. **Network policy first.** Learn's update page requires *no* policy engine during the move, so a Calico cluster faces an enforcement gap. For clusters whose policies matter, prefer blue-green, or a short window with compensating NSG rules. Then move the dataplane to Cilium and port the policies (see Q78).
3. **Waves for the 10 plain clusters.** Do one non-production cluster, then 3, then 6, with a week's soak between waves. Use PDBs and surge as for any reimage (Q61).
4. **For the 2 on-premises clusters, give the firewall a stable identity *before* the move.**
   - **Preferred:** a Static Egress Gateway with **private** IPs (Kubernetes 1.34 or later). It uses a gateway node pool (`--mode gateway`, `VirtualMachines` VM set type) and a `StaticGatewayConfiguration` with `provisionPublicIps: false` in each namespace. Annotated pods leave from a small, fixed set of private IPs. Route the gateway subnet to on-premises through the hub firewall or ExpressRoute.
   - **Simpler:** a dedicated node pool in its own subnet, allow-listed as a whole. Coarser, but no new moving parts.
   - Run **dual allow-lists**: add the new IPs on-premises, migrate, prove the traffic, and only then remove the pod ranges.
5. **Inbound from on-premises.** Anything that called pods directly must move to an internal `LoadBalancer` Service or an ingress. Overlay pods can't be reached from outside the cluster.
6. **Clean up the routing.** Withdraw the old pod-CIDR advertisement, and pick an Overlay pod CIDR that overlaps nothing on-premises. Learn warns that an overlapping on-premises host becomes unreachable.

```bash
# Per cluster: user-assigned identity first, then the one-way move
az aks update -g $RG -n $AKS --assign-identity $UAMI_ID
az aks update -g $RG -n $AKS --network-plugin azure --network-plugin-mode overlay --pod-cidr 100.72.0.0/14

# The two on-premises clusters: fixed private egress IPs per namespace
az aks update -g $RG -n $AKS --enable-static-egress-gateway
az aks nodepool add -g $RG --cluster-name $AKS -n egw --mode gateway \
  --vm-set-type VirtualMachines --node-count 2 --gateway-prefix-size 30 --vnet-subnet-id $EGW_SNET
# then a StaticGatewayConfiguration { gatewayNodepoolName: egw, provisionPublicIps: false }
# and annotate pods: kubernetes.azure.com/static-gateway-configuration: <name>
```

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Static Egress Gateway (private) | Per-namespace, stable source IPs on-premises can allow-list | Gateway pool doesn't autoscale; Kubernetes network policies don't apply to traffic it carries; not supported with pod subnet; IPv4 only |
| Dedicated pool and subnet | Simple and supported | Allow-list is per pool, not per workload |
| Hub firewall IP only | No AKS change | Every cluster looks identical on-premises, so identity moves to mTLS or tokens |
| Blue-green rebuild | No policy gap, easy rollback | Double capacity, plus DNS and data cut-over |

Choose a pod subnet only if on-premises must *initiate* connections to pod IPs; that means a rebuild, since kubenet migrates only to Overlay.

#### Follow-up question and quick answer

> **Follow-up:** Can you run this with Fleet Manager update runs across all 12?
>
> **Quick answer:** Fleet update runs orchestrate Kubernetes and node image upgrades; as far as the current docs show, they don't drive network-plugin changes, so drive the IPAM change from your own pipeline in waves. Use Fleet afterwards to keep the 12 clusters' versions in step, which makes the later Cilium dataplane move consistent.

> 🔗 **Go deeper:** [Q19. kubenet retires on 2028-03-31](#k8s-interview-tier2/h-q19-kubenet-retires-on-2028-03-31-how-do-you-migrate-a-kubenet-cluster-and-why-does-it-matter) · [2. Migrating the old cluster in place](#k8s-networking/h-2-migrating-the-old-cluster-in-place) · [Egress: how traffic leaves the cluster](#k8s-networking/h-egress-how-traffic-leaves-the-cluster)

### Q78. Calico policies silently ignored after Cilium switch

> **Scenario.** A healthcare-like scheduling platform switched to Azure CNI Powered by Cilium, and its old Calico GlobalNetworkPolicies were silently ignored, leaving a PII service open to every namespace for three weeks. How did this get through, and how do you migrate and continuously verify policy?

#### Architectural answer

**1. Root cause / core challenge**

Three facts lined up:

1. **Switching the dataplane to Cilium uninstalls Calico.** Learn says the existing engine "is uninstalled and replaced by Cilium", and that this "may impact network policy behavior".
2. **Uninstalling Calico leaves its objects in place.** The CRDs and CRs (`*.projectcalico.org`) stay in the API, but they're "no longer enforced". So `kubectl get globalnetworkpolicies` still lists them, and GitOps still reports *Synced*. Every signal the team watched said "present". None said "enforced".
3. **Cilium on AKS enforces Kubernetes `NetworkPolicy`, L3/L4 `CiliumNetworkPolicy` and `CiliumClusterwideNetworkPolicy` (CCNP).** It doesn't read Calico kinds. AKS-managed Calico officially supported only `networking.k8s.io` policies anyway, so the GlobalNetworkPolicies were already outside the support boundary.

The design flaw behind it: the PII namespace had **no namespaced default-deny of its own**. All of its isolation lived in one cluster-wide, engine-specific object. When that object stopped working, nothing failed closed.

How to prove it:

- `az aks show --query networkProfile` shows `networkPolicy: cilium`.
- `kubectl get networkpolicy,cnp,ccnp -n pii` shows nothing that applies.
- A probe pod in another namespace connects to the PII service.
- Container network logs, if ACNS was on, show *forwarded* flows from foreign namespaces. If no logs were kept, that gap goes in the incident report too.

**2. Production architectural fix**

1. **Contain now.** Apply a namespaced default-deny plus explicit allows to the PII namespace. Prove it from a probe pod.
2. **Treat it as a data incident.** Pull the application access logs for the three weeks, look for any caller from outside the expected namespaces, and bring in the data-protection lead.
3. **Translate every Calico object, not just the global ones.**
   - GlobalNetworkPolicy becomes CCNP, which AKS supports without ACNS.
   - Calico namespaced policies become `NetworkPolicy` or `CiliumNetworkPolicy`.
   - GlobalNetworkSets become CIDR rules.
   - Calico's `order` and explicit `Deny` actions have no one-to-one mapping. Redesign as default-deny plus allow-lists, which needs no ordering. Cilium has deny rules upstream, but check AKS support before you rely on them.
   - Watch two AKS gotchas: `ipBlock` can't select pod or node IPs, and `hostNetwork` pods get no policy.
4. **Migrate in the right order.** The two engines can't run side by side. Merge the translated policies to Git first, switch staging, and run a **connectivity test matrix**: for each sensitive service, list who must connect and who must not. Then repeat on production. Cilium enforces only after *every* node has been reimaged.
5. **Delete the Calico CRDs** once Calico is gone. After that, an old manifest *fails to apply* instead of silently doing nothing.
6. **Guardrails.**
   - Use admission control to reject Calico kinds on Cilium clusters.
   - Require a default-deny in every namespace labelled `data-class=pii`, enforced in CI and at admission (the same pattern as Q60).
   - Run a **canary prober**: a pod in a neutral namespace tries the PII service every 5 minutes and alerts on *success*.
   - Use ACNS metrics and logs to alert on unexpected forwarded flows.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny, namespace: pii }
spec: { podSelector: {}, policyTypes: [Ingress, Egress] }
---
apiVersion: admissionregistration.k8s.io/v1   # shape only — check the current docs
kind: ValidatingAdmissionPolicy
metadata: { name: no-calico-kinds }
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
    - apiGroups: ["crd.projectcalico.org", "projectcalico.org"]
      apiVersions: ["*"]
      operations: ["CREATE", "UPDATE"]
      resources: ["*"]
  validations:
  - expression: "false"
    message: "Calico policy kinds are not enforced on Cilium clusters; use NetworkPolicy, CNP or CCNP."
# plus a ValidatingAdmissionPolicyBinding (shape only)
```

**3. Key trade-offs**

- **Namespaced default-deny everywhere:** survives any engine change, but every team must declare its flows, including DNS. Expect a few days of broken calls during roll-out (Q28 in the tier-2 bank).
- **CCNP for platform-wide rules:** one place to change, but it's engine-specific again. Keep it for baselines, and never make it the *only* protection for sensitive data.
- **The canary prober:** cheap, and it tests behaviour rather than configuration. But it covers only the paths you thought of.
- **ACNS logs:** strong evidence for auditors, but it's a paid add-on, and log ingestion costs scale with volume, so filter at source.

#### Follow-up question and quick answer

> **Follow-up:** Could you have caught this in the change review itself?
>
> **Quick answer:** Yes. Make "list every policy object by API group" a pre-flight step for any dataplane change, and block the change if any kind exists that the target engine doesn't enforce. Then gate the cut-over on the connectivity test matrix passing in staging, not on the `az aks update` succeeding.

> 🔗 **Go deeper:** [Q28. Network policies: rolling out default-deny](#k8s-interview-tier2/h-q28-network-policies-what-s-the-default-and-how-do-you-roll-out-default-deny-without-an-outage) · [6. Network policies: default-deny, DNS, the real flows and IMDS](#k8s-security/h-6-network-policies-default-deny-dns-the-real-flows-and-imds) · [Q60. Enforcing sane PDBs across 50 teams](#sa-m02/h-q60-enforcing-sane-pdbs-across-50-teams)

### Q79. FQDN egress control for payment pods

> **Scenario.** A fintech must restrict egress from payment pods to three partner FQDNs, and the security team rejects IP-based rules because partner IPs rotate weekly. Do you use ACNS FQDN filtering on Cilium, a central firewall, or a mesh egress gateway, and why?

#### Architectural answer

**1. Root cause / core challenge**

Allowing egress "by name" is easy. The hard question is: **who is asking?** Each option sees a different identity:

- **ACNS FQDN filtering** runs on the node and knows the *pod* (its Cilium identity from labels). The ACNS Security Agent proxies the pod's DNS lookups, then tells the Cilium agent which IPs those names resolved to. Rotating partner IPs are learned automatically.
- **Azure Firewall application rules** match the HTTPS **SNI** through a transparent proxy, so they don't depend on IPs either, and they can tell apart two FQDNs on the same IP. But under Overlay, pod traffic leaving the cluster is SNATed to the **node IP**. The firewall therefore sees "node 10.40.16.7", not "payment pod". Any pod on that node gets the same treatment.
- **A mesh egress gateway** sees mesh identity. But it controls only traffic that *chooses* to go through it. Without a network policy blocking direct egress, a pod can simply bypass it.

So no single layer gives you both per-pod identity and a central control the security team owns.

**2. Production architectural fix**

Use two independent layers, plus default-deny underneath.

1. **Default-deny egress** for the `payments` namespace, allowing only DNS.
2. **Inner layer: ACNS FQDN policy** (Cilium dataplane, Kubernetes 1.29 or later, ACNS enabled).
   - Write a `CiliumNetworkPolicy` with a DNS rule plus `toFQDNs` for exactly the three names on 443. Use `matchName`, not wildcards.
   - Note the documented limits. FQDN-filtered pods may degrade above about 1,000 requests per second, so load-test the payment path. Kubernetes Service names aren't supported. Alpine images need extra DNS patterns because of how musl handles search domains.
   - The policy shape is already in the networking chapter; link to it, don't re-invent it.
3. **Outer layer: Azure Firewall in the hub** (UDR outbound type).
   - Pin payment pods to a **dedicated node pool on its own subnet**, using a taint and node affinity. Overlay allows a subnet per pool.
   - Write an application rule: source = that subnet, target = the three FQDNs, `Https:443`. Everything else from that subnet is denied.
   - The security team owns this rule, and its logs are central.
   - Use Firewall Premium TLS inspection only if you must see inside the TLS session (for example, to counter domain fronting). It adds certificate handling and cost.
4. **Skip the mesh egress gateway** unless you already run Istio: it adds sidecars and latency, and is only as strong as the policy forcing traffic through it.
5. **Guardrails.**
   - Policy tests in CI: from a payment pod, `curl` a fourth domain must fail and the partners must succeed.
   - Alert on firewall denies from the payment subnet.
   - Use admission policy so only approved images and service accounts can carry `app.kubernetes.io/part-of: payments` labels. Otherwise a label can buy egress.

```bash
# Outer layer: hub firewall rule keyed to the payment pool's subnet (shape only — check the current docs)
az network firewall policy rule-collection-group collection add-filter-collection \
  -g rg-hub --policy-name fwp-hub --rcg-name rcg-aks -n payments-partners \
  --collection-priority 200 --action Allow --rule-type ApplicationRule \
  --rule-name partners --source-addresses 10.40.24.0/24 --protocols Https=443 \
  --target-fqdns api.partner-a.example api.partner-b.example api.partner-c.example
```

```mermaid
flowchart LR
  P["Payment pod<br/>dedicated pool and subnet"] --> C{"ACNS FQDN policy<br/>pod identity"}
  C -->|"Not one of 3 names"| D["Dropped on node"]
  C -->|"Allowed name, 443"| F["Azure Firewall<br/>SNI app rule"]
  F -->|"Source subnet and<br/>FQDN match"| X["Partner APIs"]
  F -->|"Anything else"| L["Denied and logged<br/>centrally"]
```

**3. Key trade-offs**

| Option | Identity | Strengths | Weaknesses |
|---|---|---|---|
| ACNS FQDN | Per pod | Least privilege, no IP upkeep | Paid; Cilium only; enforced on the node; about 1,000 RPS caveat |
| Azure Firewall | Per subnet (node IP under Overlay) | Central, owned by security, rich logs | Can't see pods without a dedicated pool or fixed egress IPs |
| Mesh egress gateway | Mesh identity | L7 telemetry | Bypassable alone; sidecar cost |

If the payment pods must share nodes with other workloads, swap the dedicated subnet for a Static Egress Gateway. But remember that Kubernetes network policies don't apply to traffic routed through it, so the ACNS layer can't protect that path.

#### Follow-up question and quick answer

> **Follow-up:** What happens to payments if the ACNS security agent or Cilium agent restarts mid-transaction?
>
> **Quick answer:** Learn states that DNS resolution continues and policies remain enforced if the Cilium agent goes down. Existing connections keep their datapath state, but test agent restarts under load in staging and set client retries with idempotency keys. Payment calls should survive a brief blip whatever the filter.

> 🔗 **Go deeper:** [7. Egress by name with ACNS (Cilium only)](#k8s-networking/h-7-egress-by-name-with-acns-cilium-only) · [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control) · [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access)

### Q80. kube-proxy iptables cost at 8,000 Services

> **Scenario.** A telecom's latency-sensitive signalling pods gain 2 ms of p99 per hop as the cluster grows past 8,000 Services, and node CPU in kernel networking keeps rising. How do you prove kube-proxy's iptables rules are the cause, and what does moving to Cilium's eBPF dataplane change and risk?

#### Architectural answer

**1. Root cause / core challenge**

In iptables mode, kube-proxy creates "a few iptables rules for every Service, and a few iptables rules for each endpoint IP address". At 8,000 Services that's tens of thousands of rules. Two costs grow with the count:

- **The first-packet path.** A new connection to a ClusterIP walks the `KUBE-SERVICES` chain until it hits its Service; conntrack short-cuts the rest of the flow. The cost lands on **new** connections, which short-lived signalling transactions create, so it shows in p99 rather than the mean.
- **The sync path.** Every Service or EndpointSlice change rewrites rules. Since Kubernetes 1.28, iptables mode updates only what changed, but at this scale churn still burns softirq and system CPU on every node.

How to prove it (each test isolates one link):

1. **A/B the hop.** From a signalling pod, call the same backend by **pod IP** and by **ClusterIP**. If the 2 ms disappears on the pod IP, it's service translation, not the app or the network.
2. **Count the rules.** On a node (`kubectl debug node/...`, then `chroot /host`), run `iptables-save | wc -l` and count the `KUBE-SVC` chains. Plot both against the Service count over time.
3. **Profile the kernel.** `perf top` showing `ipt_do_table` and `nf_*` near the top, and `mpstat` showing `%soft` climbing.
4. **Check conntrack.** `conntrack -S` (`insert_failed`, `drop`), and `nf_conntrack_count` against the max.
5. **Check sync time.** kube-proxy's `sync_proxy_rules_duration_seconds` metric. The docs flag an average well above 1 s as a problem.

**2. Production architectural fix**

1. **Relieve it now.**
   - Delete dead Services: 8,000 usually hides abandoned ones.
   - Pool and keep alive connections between signalling hops, so fewer connections pay the first-packet cost.
   - Check that nobody pinned an old, large `minSyncPeriod`. Since 1.28 the default of 1 s is recommended.
2. **Choose the dataplane, honestly.**
   - **IPVS:** no. It's deprecated since Kubernetes 1.35, disabled by default from 1.40, and removed in 1.43.
   - **nftables kube-proxy:** stable upstream since 1.33, and recommended upstream as the replacement for IPVS. Its packet-path gain, though, "only becomes noticeable in clusters with tens of thousands of services". On AKS, setting `mode: NFTABLES` is still a **preview** (`KubeProxyConfigurationPreview`), so it's not a production answer today.
   - **Cilium dataplane (recommended):** `az aks update --network-dataplane cilium` removes kube-proxy entirely. Services live in eBPF hash maps, so the lookup doesn't grow with the Service count. For pod-originated traffic, socket-level load balancing picks the backend at `connect()`, so there's no per-packet DNAT at all.
3. **Run it as a project.** Replay production signalling load on a canary cluster with 8,000 Services, port network policies first (Q78), then switch staging and production in a window.
4. **Guardrails.** Alert on Service count per cluster, set an SLO on per-hop p99, and update the runbook: `kubectl -n kube-system exec ds/cilium -- cilium-dbg service list` replaces `iptables-save`.

```bash
# Prove: pod IP vs ClusterIP from the same client pod (illustrative)
for ip in 10.244.3.17 10.0.142.9; do   # backend pod IP, then its ClusterIP
  kubectl exec -n sig deploy/sip-proxy -- curl -so /dev/null -w "$ip %{time_connect}\n" http://$ip:8080/healthz
done
# Count rules on a node
kubectl debug node/aks-sig-12345678-vmss000004 -it --image=mcr.microsoft.com/azurelinux/base/core:3.0 -- \
  chroot /host sh -c 'iptables-save | wc -l; iptables-save -t nat | grep -c "^:KUBE-SVC"'
# Move (one-way; all pools reimaged; Linux only; disable NAP first if enabled)
az aks update -g rg-tel -n aks-sig --network-dataplane cilium
```

**3. Key trade-offs**

| Change | Gain | Risk |
|---|---|---|
| Cilium dataplane | No kube-proxy, flat lookup cost, and eBPF policy | One-way; all pools reimaged at once; no Windows pools; NAP off during the update; Calico or NPM replaced, so policy semantics change |
| AKS-managed Cilium | Microsoft supports it | Only label exclusion can be changed in `cilium-config`, so you can't retune limits such as the BPF LB map size (65,536 entries upstream); check the AKS defaults at your scale |
| Stay on iptables | Nothing changes | Cost keeps rising with every Service |

Also check the 65,535 Cilium identity cap against label churn, and, if signalling uses **SCTP**, confirm AKS Cilium supports it (unconfirmed here; check the current docs).

#### Follow-up question and quick answer

> **Follow-up:** After the move, how do you show the CFO and the network team that the 2 ms is really gone?
>
> **Quick answer:** Rerun the same pod-IP versus ClusterIP A/B test. The gap should fall to noise, and node `%soft` should drop at the same Service count. Keep the canary replay as a regression test, so the next 2,000 Services are measured before they ship, not after.

> 🔗 **Go deeper:** [Q20. kube-proxy modes: iptables, IPVS, nftables and eBPF](#k8s-interview-tier2/h-q20-what-does-kube-proxy-actually-do-and-how-do-iptables-ipvs-nftables-and-ebpf-modes-differ) · [kube-proxy: turning a virtual IP into a real one](#k8s-networking/h-kube-proxy-turning-a-virtual-ip-into-a-real-one)

### Q81. DNS stalls from conntrack races and ndots

> **Scenario.** A media streaming company's pods fail about 5% of DNS lookups under load, with 5 s stalls on calls to external APIs, while CoreDNS CPU looks healthy. Walk me through the likely root causes and the cluster-level design fix, not just a bigger CoreDNS.

#### Architectural answer

**1. Root cause / core challenge**

A 5 s stall is a fingerprint, not a capacity signal. The Linux resolver waits 5 seconds by default before retrying an unanswered query. So packets are being **dropped**, not served slowly, which is why CoreDNS CPU looks fine. Three suspects usually act together:

1. **The conntrack race.** glibc sends the A and AAAA queries in parallel from one UDP socket. Both hit kube-proxy's DNAT to the `kube-dns` ClusterIP at once, the second loses the race to insert its conntrack entry, and the kernel drops it. NodeLocal DNSCache exists largely to avoid this.
2. **ndots:5 amplification.** `api.partner.example.com` has three dots, fewer than five, so the resolver first tries `<ns>.svc.cluster.local`, `svc.cluster.local`, `cluster.local` and the VNet suffix, each for A and AAAA. One lookup becomes up to 10 queries, 8 of them NXDOMAIN, and each one is another chance to hit the race.
3. **The per-VM limit upstream.** CoreDNS forwards external names to 168.63.129.16, which allows 1,000 queries per second **per VM** and drops the excess. Two CoreDNS replicas on two nodes give the cluster about 2,000 QPS of upstream budget, and the fan-out spends it.

```mermaid
sequenceDiagram
    participant P as Pod with glibc
    participant K as Node conntrack
    participant C as CoreDNS
    participant A as Azure DNS 168.63.129.16
    P->>K: A and AAAA on one socket, first search suffix
    K-->>P: AAAA dropped, insert_failed plus 1
    P->>C: three more suffixes, all NXDOMAIN
    C->>A: forward the real name, VM over 1000 QPS
    A-->>C: dropped, no answer
    Note over P: resolver waits 5 s, then retries
```

How to prove it:

- Inspektor Gadget's `trace_dns` with a latency filter shows which names are slow and which queries to 168.63.129.16 never get an answer.
- `conntrack -S` on a node (through `kubectl debug node/...`): `insert_failed` climbing with the stalls confirms the race.
- CoreDNS metrics: compare `coredns_forward_requests_total` with `coredns_forward_responses_total`, and check the NXDOMAIN share of `coredns_dns_responses_total`. Then divide each CoreDNS node's forwarded QPS by 1,000.

**2. Production architectural fix**

1. **Cut the fan-out today.** On the streaming pods, set `ndots: 2` in `dnsConfig` and write external endpoints as FQDNs with a trailing dot. Add `single-request-reopen` for glibc images; musl (Alpine) ignores it.
2. **Turn on LocalDNS for each node pool.** This is AKS's node-local DNS proxy: a systemd service on every node, listening on 169.254.10.10 and .11.
   - Pods reach it without creating conntrack entries, it talks to CoreDNS over TCP, and it caches (with `serveStale`), so repeat lookups never leave the node.
   - On 1.31–1.36, enable it with `--localdns-config` and mode `Required`. From 1.37, AKS Standard defaults eligible pools to `Preferred`, which turns it on only when compatibility checks pass.
   - Prerequisites: 4+ vCPU nodes, Azure Linux or Ubuntu 22.04+, and TCP and UDP 53 open to any custom DNS. Cilium policies must allow the LocalDNS IPs.
   - Enabling it reimages the pool, so check your PDBs first ([Q60](#sa-m02/h-q60-enforcing-sane-pdbs-across-50-teams)).
3. **Spread the upstream load.** Point the `kubeDNSOverrides` root zone at `VnetDNS`. Each node then spends its own 1,000 QPS budget, instead of funnelling every query through two CoreDNS nodes.
4. **Size CoreDNS for what's left.** Tune the `coredns-autoscaler` ladder so replicas follow node and core counts, and keep the tainted system pool from [Q52](#sa-m02/h-q52-tenant-storm-starves-coredns-on-one-pool). Don't run upstream NodeLocal DNSCache alongside LocalDNS.
5. **Guardrails.** Scrape LocalDNS metrics on port 9253, alert on DNS p99 and SERVFAIL rate, and set `ndots` defaults on new Deployments through admission policy.

```json
{ "mode": "Required",
  "kubeDNSOverrides": {
    ".": { "protocol": "PreferUDP", "forwardDestination": "VnetDNS",
           "cacheDurationInSeconds": 300, "serveStale": "Immediate",
           "serveStaleDurationInSeconds": 3600 },
    "cluster.local": { "protocol": "ForceTCP",
                       "forwardDestination": "ClusterCoreDNS" } } }
```

Shape only — check the current docs: Learn's template lists every field for both override blocks.

**3. Key trade-offs**

- **Stale answers.** `serveStale` can hand out a dead IP while a partner fails over. Use short caches for names that move.
- **Node churn.** Every LocalDNS profile change reimages the pool, or drift-replaces NAP nodes.
- **TCP to custom DNS.** LocalDNS holds long-lived TCP connections upstream. A DNS server with a low TCP connection cap can reject them and break the whole cluster.
- **Bypassing CoreDNS.** Sending the root zone straight to `VnetDNS` skips `coredns-custom` forward rules. Keep `ClusterCoreDNS` for zones that need them.
- **ndots:2.** In-cluster short names still resolve, sometimes at the cost of one extra query.

#### Follow-up question and quick answer

> **Follow-up:** Half the services are Alpine-based and ignore `single-request-reopen`. What now?
>
> **Quick answer:** LocalDNS removes the race at the node, whatever libc the pod uses, so it is the real fix. Until it is rolled out, cut packets with trailing-dot FQDNs and a lower `ndots`, and move hot services to glibc-based images such as chiseled Ubuntu.

> 🔗 **Go deeper:** [ndots:5: the setting that multiplies your queries](#k8s-networking/h-ndots-5-the-setting-that-multiplies-your-queries) · [A Deployment with DNS tuned](#k8s-networking/h-5-a-deployment-with-dns-tuned) · [Q21. Why is DNS slow in Kubernetes?](#k8s-interview-tier2/h-q21-why-is-dns-slow-in-kubernetes-explain-coredns-and-ndots-5)

### Q82. Private subnets break a new cluster's egress

> **Scenario.** A retailer builds a new AKS cluster in a freshly created VNet for a new region, and nodes cannot pull images or reach required endpoints, while an identical older cluster works. What changed in Azure networking defaults, and how do you choose the cluster's outbound type?

#### Architectural answer

**1. Root cause / core challenge**

The cluster template is identical, but the network isn't. Default outbound access was retired on 31 March 2026. With API versions released after that date, subnets in **new** VNets are private by default (`defaultOutboundAccess = false`), and the portal already defaulted to private subnets. Existing VNets were left alone, so the old region still hands every VM an implicit, Microsoft-owned outbound IP. Anything that leaned on that IP worked by accident.

AKS's own outbound types are explicit egress. Learn says BYO-VNet clusters in supported configurations need no action, so a cluster on `loadBalancer` or a NAT gateway isn't affected. When nodes fail anyway, look for an egress path that was never really configured:

- **`userDefinedRouting` with `0.0.0.0/0` to next hop `Internet`.** Teams use this to avoid a public load balancer IP. In the old VNet, that "Internet" hop quietly rode default outbound access. In a private subnet it goes nowhere.
- **Firewall bypass routes.** The default route goes to the firewall, plus service-tag routes with next hop `Internet` that skip inspection. Learn lists exactly this pattern as one that breaks in private subnets.

Nodes then can't reach `mcr.microsoft.com`, `*.data.mcr.microsoft.com`, `packages.aks.azure.com`, `login.microsoftonline.com` or `management.azure.com`, so image pulls and add-ons stall.

How to prove it:

- `az network vnet subnet show ... --query defaultOutboundAccess` returns `false` on the new subnet and `null` on the old one.
- `az aks show --query networkProfile.outboundType` shows the outbound type.
- The effective routes on a node's NIC show where `0.0.0.0/0` really goes.
- From a node debug pod, `curl -v https://mcr.microsoft.com/v2/` resolves but times out: routing, not DNS.

**2. Production architectural fix**

1. **Choose an explicit egress on purpose:**
   - **Inspection or allow-listing required:** use `userDefinedRouting` to a regional Azure Firewall. Allow the AKS required FQDNs (the `AzureKubernetesService` FQDN tag plus the documented network rules), and remove every next-hop-`Internet` route. Send "bypass" traffic through the firewall or through Private Endpoints instead.
   - **No inspection:** use `userAssignedNATGateway` on the BYO subnet. StandardV2 is zone-redundant by default, and partners get stable egress IPs.
   - **Small or simple clusters:** use `loadBalancer`, the AKS default. AKS creates the public IP and outbound rules. Watch SNAT ports as node counts grow.
   - **Regulated, no internet at all:** use `none` or `block` with a network-isolated cluster that pulls through a private ACR cache.
2. **Change it in place.** `outboundType` can be updated after creation. On a BYO VNet, moving from `userDefinedRouting` to `userAssignedNATGateway` is a supported path. It disrupts connections and changes the egress IP, so update the API server's authorised IP ranges and partner allow-lists in the same change.
3. **Don't "fix" it by making the subnet non-private again.** It's allowed, but it brings back an IP you don't own that can change without notice, and the VMs must be deallocated for the setting to take effect.
4. **Guardrails.** The IaC module declares `outboundType` explicitly, pipeline lint rejects `nextHopType: Internet` on AKS route tables, a post-create smoke test pulls from MCR, and Advisor's "Add explicit outbound method" recommendation is watched.

```bash
# BYO VNet, no inspection: explicit NAT gateway (shape only — check the current docs)
az network nat gateway create -g rg-net-uks -n ng-aks-uks --sku StandardV2 \
  --public-ip-addresses pip-ng-aks-uks
az network vnet subnet update -g rg-net-uks --vnet-name vnet-uks -n snet-aks \
  --nat-gateway ng-aks-uks
az aks update -g rg-aks-uks -n aks-uks --outbound-type userAssignedNATGateway
# Prove nothing still relies on an implicit hop
az network route-table route list -g rg-net-uks --route-table-name rt-aks \
  --query "[?nextHopType=='Internet']"
```

**3. Key trade-offs**

| Outbound type | Gain | Cost or risk |
|---|---|---|
| `loadBalancer` | Zero setup | Public IP on the LB, SNAT port planning |
| NAT gateway | Stable IPs, scales SNAT, no inspection hop | Hourly and data charges; no FQDN control |
| `userDefinedRouting` to firewall | FQDN allow-list, central logs | Firewall cost, latency, and an outage if a rule is missing |
| `none` / `block` | No internet path at all | Private ACR, Private Endpoints and per-feature planning |

Choose the firewall path when policy demands inspection. Otherwise a NAT gateway is the simplest explicit default.

#### Follow-up question and quick answer

> **Follow-up:** The security team wants the firewall, but image pulls through it are slow and costly. Can MCR bypass it?
>
> **Quick answer:** Not with a next-hop-`Internet` route in a private subnet. That is exactly what broke. Use a network-isolated cluster or an ACR cache with a Private Endpoint, so pulls stay private and never touch the firewall. Or allow the MCR FQDNs on the firewall and accept the cost.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Egress: how traffic leaves the cluster](#k8s-networking/h-egress-how-traffic-leaves-the-cluster) · [Q33. Outbound access and SNAT](#az-interview-tier2/h-q33-how-does-outbound-internet-access-work-in-azure-what-is-snat-port-exhaustion-and-why-use-nat-gateway)

### Q83. Forty plant clusters in fixed /24 VNets

> **Scenario.** A manufacturer must run 40 small AKS clusters, one per plant, and each plant's VNet is a /24 that the central network team will not enlarge or renumber. How do you design pod, service and node addressing so plants can still talk to the central cluster, and which CNI do you pick?

#### Architectural answer

**1. Root cause / core challenge**

A /24 holds 256 addresses, and Azure reserves 5 in every subnet. Flat Azure CNI or a pod subnet would put every pod, and every surge pod during upgrades, into those 251 addresses, so one busy plant would run dry. The constraint is really **"only routable things may use routable addresses"**. Nodes, internal load balancer frontends and Private Endpoints must be unique and routable. Pods and Services need not be.

That points to **Azure CNI Overlay**. Nodes take one VNet IP each. Pods get IPs from a private CIDR, with a /24 of it per node, and traffic leaving the cluster is SNATed to the node's IP. Learn states that the same pod CIDR can be used on multiple clusters, and that external endpoints can't reach a pod directly. Those two facts make 40 identical plants possible.

Two traps remain:

- **The pod CIDR must not overlap any directly connected network.** If a plant's SD-WAN already routes, say, 100.64.0.0/10, pods calling it are pulled back into the overlay and never reach it.
- **Application Gateway for Containers needs its own delegated /24.** It can't live inside a plant at all.

How to prove the budget: `az network vnet subnet list` for each plant VNet, and the effective routes from the hub for every range you plan to reuse.

**2. Production architectural fix**

1. **Pick the CNI.** Use Azure CNI Overlay powered by Cilium. You get the eBPF dataplane and network policy without Azure NPM, which ends on Linux in September 2028. You also stay clear of kubenet, which retires on 31 March 2028.
2. **Split each /24.** The numbers are illustrative.
   - **Node subnet /25:** 128 − 5 = 123 usable. Peak need is 3 system nodes, plus 15 user nodes, plus surge at 33% (about 5 for user nodes and 1 for the system pool), so about 24. That leaves room for NAP or a GPU pool later.
   - **Internal LB subnet /26:** 64 − 5 = 59 usable, for internal LB and Gateway frontends that the central cluster calls. Put them there with `service.beta.kubernetes.io/azure-load-balancer-internal-subnet`.
   - **/27 for Private Endpoints** (27 usable), and **/27 spare.**
3. **Reuse the cluster-local ranges in all 40 plants.**
   - Pod CIDR `100.64.0.0/16` (RFC 6598 shared space, which Learn supports). That gives 256 node /24s per cluster.
   - Service CIDR `172.20.0.0/16`, with DNS service IP `172.20.0.10`.
   - Register both with the network team as "never routed", and check them against every SD-WAN and partner range first.
4. **Flows.**
   - **Plant to central:** pod traffic is SNATed to the plant node IP and routed over the hub to the central cluster's internal Gateway. The central firewall allow-lists each plant's /25.
   - **Central to plant:** to the plant's internal LB IPs in the /26, never to pod IPs.
   - **Egress:** `userDefinedRouting` to the hub firewall, or a NAT gateway (no subnet IPs used).
5. **Allow pod CIDR traffic in subnet NSGs.** Overlay pod-to-pod traffic isn't encapsulated, so NSG deny rules can hit it.
6. **Guardrails.** Keep one Bicep module with these ranges baked in, use Fleet Manager update runs across the 40 clusters, and alert when node-subnet use passes 70%.

```mermaid
flowchart LR
    subgraph plant["Plant VNet 10.40.7.0/24"]
        N["Node subnet /25<br/>123 usable"]
        I["ILB subnet /26<br/>internal Gateway IPs"]
        P["Overlay pods 100.64.0.0/16<br/>not routed, reused"]
    end
    H["Azure Firewall<br/>hub"]
    subgraph central["Central VNet"]
        G["Internal Gateway<br/>central cluster"]
    end
    P -->|"SNAT to node IP"| N
    N --> H --> G
    G -->|"calls plant services"| H
    H --> I
```

**3. Key trade-offs**

- **No direct pod reachability.** Central tools that scrape pod IPs must go through an internal LB or Gateway, or push metrics outward.
- **A shared pod CIDR is a promise.** The day someone routes 100.64/16, all 40 plants break in the same way. Document it as reserved.
- **A /24 caps growth.** With up to 250 pods per node, pod density isn't the limit. Node count, surge and LB IPs are.
- **Ingress choice.** AGC is out inside a plant. Use app routing's Gateway API with internal LBs.
- **When to choose differently.** If OT systems must allow-list pod IPs, you need routable pod ranges and a bigger network. Overlay can't fake that.

#### Follow-up question and quick answer

> **Follow-up:** A plant's PLC network uses 100.64.10.0/24 and is reachable over the plant VPN. What breaks, and what do you do?
>
> **Quick answer:** Pods calling a PLC in that range are routed into the overlay and never reach it. Give that plant a different pod CIDR that the network team reserves. Better, check the shared pod CIDR against every plant's OT ranges before rollout.

> 🔗 **Go deeper:** [IP planning inside the hub and spoke](#k8s-networking/h-ip-planning-inside-the-hub-and-spoke) · [Choosing: the CNI chooser](#k8s-networking/h-choosing-the-cni-chooser) · [Q50. AKS spokes out of IP addresses](#az-interview-tier3/h-q50-aethercorp-s-aks-spokes-have-run-out-of-ip-addresses-and-the-ranges-overlap-with-leeds-recover-without-a-rebuild-weekend)

## Ingress, Gateway API and service mesh (Q84–Q92)

### Q84. Moving 300 Ingresses off retired managed NGINX

> **Scenario.** A global e-commerce marketplace still runs the app routing add-on's managed NGINX, which stopped getting patches after 30 November 2026, and an unpatched CVE now blocks its next release. How do you migrate 300 Ingress objects to Gateway API without a big-bang cutover?

#### Architectural answer

**1. Root cause / core challenge**

The release gate will never clear by waiting. Upstream Ingress-NGINX stopped shipping fixes in March 2026, and Microsoft's patches for the add-on's NGINX ended on 30 November 2026. There are really two problems with different clocks:

- **Exposure now.** How reachable is the CVE? Is it triggered by a crafted request from the internet, or does it need in-cluster access, as the 2025 admission-webhook CVEs did?
- **The migration.** 300 Ingresses aren't 300 identical objects. Most are plain host, path and TLS. A minority carry annotations whose behaviour doesn't map one to one (Q85). Some upstream system, such as a Front Door origin, a Traffic Manager endpoint or a partner allow-list, may pin the NGINX IP.

The big-bang risk comes from one shared fact: the new data plane gets **new load balancer IPs**. AKS deletes managed public IPs with their Service, so there is no in-place IP swap. Every hostname moves by DNS or by origin change.

How to size it:

- `kubectl get nginxingresscontrollers` lists every class.
- `kubectl get ingress -A -o json` piped through `jq` gives a count per annotation key.
- The CVE advisory tells you the attack vector.

**2. Production architectural fix**

1. **Contain the CVE this week.**
   - If it is request-borne, add a WAF custom rule at Front Door or Application Gateway.
   - If it is in-cluster, use a NetworkPolicy so only the API server reaches the controller's admission port (check that the add-on doesn't reconcile it away).
   - Use an admission policy that rejects risky annotations, such as snippets.
   - Get a time-boxed risk exception for the release, with this plan as the exit.
2. **Pick the target.**
   - The default is **app routing Gateway API on Istio** (`approuting-istio`, GA in AKS release v20260428).
   - Choose **Application Gateway for Containers** where you need WAF at the gateway (Q86).
   - Choose **Gateway API on the Istio add-on** only for routes that need rate limits or body-size limits, through `EnvoyFilter`, which is outside Azure support.
3. **Run both side by side.** Run `az aks update --enable-gateway-api`, then `--enable-app-routing-istio`. NGINX keeps serving while the new proxies come up on their own IPs.
4. **Translate in tiers.**
   - Run `ingress2gateway --providers=ingress-nginx --ingress-nginx-ingress-class=webapprouting.kubernetes.azure.com` once per class. Without the class flag it reads only class `nginx`.
   - Tier A (host, path, TLS, redirects) is bulk-converted and reviewed.
   - Tier B (rewrites, affinity, rate limits, snippets) is hand-mapped and owned by the app team.
   - Use a few **shared Gateways** per domain or zone with `allowedRoutes`, not one Gateway per Ingress. 300 Gateways would mean 300 load balancers (Q87).
5. **Cut over in waves by hostname.**
   - Lower TTLs to 60 s and wait out the old TTL.
   - Probe each route with `curl --resolve host:443:$GW_IP`.
   - Flip DNS in waves of 10, then 50, then the rest.
   - Where Front Door fronts the site, add the Gateway as a weighted origin and shift traffic 5%, then 25%, then 100%.
   - Leave the Ingress objects in place, so rollback is a DNS flip.
6. **Decommission.** Run `az aks approuting update --nginx None`, then delete the `NginxIngressController` resources. The scanner finding goes with them.
7. **Guardrails.** An admission policy denies new Ingresses on the old class, and every HTTPRoute ships with a contract test (Q85).

**3. Key trade-offs**

| Target | Gain | Gap or cost |
|---|---|---|
| App routing Gateway API | Managed, GA, HPA and PDB built in | No rate limits, body limits, Lua or `EnvoyFilter`; no egress management |
| Application Gateway for Containers | WAF (DRS 2.1), outside the cluster | Delegated /24 subnet, per-unit cost, its own CRDs |
| Istio add-on Gateway API | `EnvoyFilter` escape hatch | Canary upgrades are yours; filters are unsupported |
| Self-managed controller | Any feature | You own patching again; no AKS support |

Waves cost weeks of dual running and two sets of load balancers. That is cheap compared with a 300-route flag day.

#### Follow-up question and quick answer

> **Follow-up:** Why not install upstream ingress-nginx yourself to buy six months?
>
> **Quick answer:** Upstream is retired and has had no CVE fixes since March 2026. You would swap a supported-but-ended component for an unsupported, unpatched one, and still have to migrate. The only real time-buyers are compensating controls in front of the existing controller.

> 🔗 **Go deeper:** [On AKS: app routing with Gateway API on Istio](#k8s-ingress-gateway/h-on-aks-app-routing-with-gateway-api-on-istio) · [Runbook: migrating an Ingress to an HTTPRoute](#k8s-ingress-gateway/h-9-runbook-migrating-an-ingress-to-an-httproute) · [Ingress and Gateway chooser](#k8s-cheatsheet/h-ingress-and-gateway-chooser)

### Q85. Annotations with no Gateway API equivalent

> **Scenario.** During a move from Ingress-NGINX to Gateway API, a SaaS company finds its rewrite annotations, sticky sessions and per-route rate limits have no direct equivalents, and 15% of routes behave differently in testing. How do you map, test and cut over those routes safely?

#### Architectural answer

**1. Root cause / core challenge**

Ingress-NGINX annotations are NGINX configuration fragments. Gateway API standardises only the portable part. The 15% of routes that differ are usually not translation bugs. They expose behaviour the old controller had that **nobody wrote down**:

- **Regex leaks across the host.** If `use-regex` or `rewrite-target` appears on *any* Ingress for a host, Ingress-NGINX treats **all** paths on that host as case-insensitive regular expressions. It orders them by descending length and takes the first match. Gateway API's `PathPrefix` is case-sensitive and matches whole path elements, so `/api` no longer matches `/API` or `/apiv2`. And `rewrite-target: /$2` with capture groups has no equivalent: the `URLRewrite` filter, an Extended feature, offers only `ReplacePrefixMatch` and `ReplaceFullPath`.
- **Sticky sessions.** Gateway API's `sessionPersistence` is still Experimental, and AKS's managed Gateway API CRDs install the Standard channel only. `approuting-istio` also doesn't support Istio's `DestinationRule`. So there is no supported cookie affinity on that path.
- **Rate limits.** `limit-rps` counts requests per client IP *per controller replica*, so three replicas silently tripled the limit. App routing Gateway API supports no local or global rate limiting.

How to prove which mechanism each failing route hits:

- Diff the requests the backend actually *receives* on each path. Echo-server logs show the rewritten path, the case and any `Set-Cookie`.
- Group the failing routes by annotation key.

**2. Production architectural fix**

1. **Classify every route:**
   - **portable:** host, path and header matches, redirects, prefix rewrites, weights;
   - **implementation policy:** affinity, WAF, timeouts;
   - **moves elsewhere:** rate limits;
   - **retire:** snippets, Lua.
2. **Map each mechanism:**
   - **Rewrites:** turn the regex into explicit `PathPrefix` rules plus `ReplacePrefixMatch`. Add the case variants clients really send, found from logs. If the backend can accept the original path, delete the rewrite.
   - **Affinity:** the durable fix is to move session state to Redis, so any replica can serve any request. Where that can't happen yet, put those hosts on Application Gateway for Containers and use a `RoutePolicy` with `sessionAffinity`, or on the Istio add-on with a `DestinationRule` consistent hash.
   - **Rate limits:** move them to the edge. Use Front Door WAF rate-limit rules for per-IP abuse, and APIM `rate-limit-by-key` for per-tenant quotas. Re-derive each number from the old *effective* rate: `limit-rps` × replicas, plus the burst multiplier (default 5).
3. **Generate, then review.** ingress2gateway v1.0 converts common NGINX annotations and flags the rest as warnings. Every warning becomes a ticket with an owner.
4. **Test by contract, not by eye.**
   - Build a request matrix for each host from 7 days of access logs, plus synthetic edges: trailing slash, upper case, encoded characters, query strings and long paths.
   - Replay it against both IPs with `--resolve`, and compare status, the path the upstream received, headers and cookies.
   - The gate is zero diffs, or diffs the app owner accepts and signs off.
5. **Cut over by risk.**
   - Portable routes go first, in DNS waves.
   - Changed routes go one host at a time behind Front Door weighted origins at 5%, watching 4xx and 5xx rates and session-loss metrics, with rollback by weight.
6. **Guardrails.** CI rejects new Ingress objects and any implementation-specific policy that has no owner annotation, and the contract suite runs on every Gateway upgrade.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: orders, namespace: shop }
spec:
  parentRefs: [{ name: public-gw, namespace: gateways }]
  hostnames: ["shop.example.com"]
  rules:
  - matches: [{ path: { type: PathPrefix, value: /api/orders } }]
    filters:
    - type: URLRewrite
      urlRewrite: { path: { type: ReplacePrefixMatch, replacePrefixMatch: /orders } }
    backendRefs: [{ name: orders-api, port: 8080 }]
```

**3. Key trade-offs**

- **Explicit routes are verbose.** Replacing one regex with five prefixes is more YAML, but behaviour becomes predictable and testable.
- **Splitting implementations** (app routing for most, AGC or Istio add-on for sticky hosts) means two control planes to run. Keep the split small and time-boxed.
- **Edge rate limiting** isn't global either. Front Door WAF keeps separate counts at each edge location, and APIM counts per gateway, so size thresholds from per-location traffic.
- **Externalising session state** costs a Redis tier and app changes. It also removes the reason sticky sessions existed.

#### Follow-up question and quick answer

> **Follow-up:** A route passes every contract test, then breaks for one customer after cutover. Why?
>
> **Quick answer:** The customer sends something the matrix lacked, often mixed-case paths or a double slash that the old case-insensitive regex matched. Add their requests to the matrix from the access logs, then fix the route or ask them to change their client. Keep the old data plane until a full business cycle has passed.

> 🔗 **Go deeper:** [Runbook: migrating an Ingress to an HTTPRoute](#k8s-ingress-gateway/h-9-runbook-migrating-an-ingress-to-an-httproute) · [Gateway API: one object per role](#k8s-ingress-gateway/h-gateway-api-one-object-per-role) · [Canary weights in HTTPRoute](#k8s-ingress-gateway/h-canary-weights-in-httproute)

### Q86. WAF and client certificates for bank APIs

> **Scenario.** A bank must choose between app routing's Gateway API on Istio and Application Gateway for Containers with WAF for internet-facing APIs that need OWASP protection and client certificate validation. Which do you pick, and what protection gaps must you cover elsewhere?

#### Architectural answer

**1. Root cause / core challenge**

This is a requirements check, not a taste contest. Test both must-haves against each option:

- **App routing Gateway API (`approuting-istio`)** has no WAF. It doesn't support `EnvoyFilter` or Istio CRDs, so you can't bolt one on. For client certificates, Istio's own Gateway API v1.5 conformance report (Istio 1.30) marks "Gateway Frontend Client Certificate Validation" as unsupported. Without Istio CRDs you also lose the classic `MUTUAL` gateway mode. So it fails **both** requirements on its own.
- **Application Gateway for Containers (AGC)** meets both. Its WAF went GA in November 2025. Frontend mTLS uses a `FrontendTLSPolicy` that points at a CA bundle Secret. The data plane runs outside the cluster.

The gaps hide in the fine print of AGC's WAF:

- It runs **DRS 2.1 only**, while Application Gateway and Front Door already run DRS 2.2.
- It has no HTTP DDoS ruleset and no custom block response.
- It has no XFF variable in custom rules.
- It has no Bot Manager 0.1, and no JavaScript or CAPTCHA challenge actions.

And no WAF covers the OWASP *API* Top 10 risks, such as broken object-level authorisation.

How to prove it:

- Replay an OWASP test corpus and your own API traffic against both candidates in detection mode.
- Run `kubectl get frontendtlspolicy -A -o yaml` to check the `Accepted` status.
- Use `curl` without a client certificate. You should get a TLS "certificate required" alert.

**2. Production architectural fix**

1. **Pick AGC for the internet-facing API hosts.** Keep app routing for internal traffic. That split is also the default for the 300-route migration ([Q84](#sa-m02/h-q84-moving-300-ingresses-off-retired-managed-nginx)).
2. **Attach WAF and mTLS per listener.** A `WebApplicationFirewallPolicy` can target a `Gateway`, a listener (`sectionNames`) or an `HTTPRoute`. That lets the payments routes carry a stricter policy than the public ones. Start in Detection mode, review the logs for two weeks, then switch to Prevention.
3. **Choose Front Door Premium in front only for a specific reason:**
   - you need a global edge;
   - you need DRS 2.2 or the HTTP DDoS ruleset;
   - you need OCSP revocation checks at the edge. Front Door mTLS is GA on Premium and checks OCSP by default.

   If you do, Front Door terminates mTLS and forwards `X-Azure-ClientCertificate`. Lock the origin to Front Door, or attackers bypass mTLS. AGC's revocation support isn't shown in its how-to, so check the current docs before relying on it.
4. **Cover the gaps elsewhere:**
   - **API authorisation:** APIM `validate-jwt` plus object-level checks in code.
   - **Per-client quotas:** APIM `rate-limit-by-key`, because AGC's WAF has no HTTP DDoS ruleset.
   - **Schema validation:** in APIM.
   - **Network DDoS:** Azure DDoS Protection where you own the public IPs.
5. **Guardrails:**
   - Alert on WAF block-rate anomalies and on CA bundle expiry.
   - Use an admission policy that rejects `approuting-istio` Gateways with public IPs in the API namespaces.

```yaml
apiVersion: alb.networking.azure.io/v1
kind: WebApplicationFirewallPolicy
metadata: { name: payments-waf, namespace: edge }
spec:
  targetRef: { group: gateway.networking.k8s.io, kind: HTTPRoute, name: payments, namespace: edge }
  webApplicationFirewall:
    id: /subscriptions/.../applicationGatewayWebApplicationFirewallPolicies/payments-prevention
---
apiVersion: alb.networking.azure.io/v1
kind: FrontendTLSPolicy
metadata: { name: partner-mtls, namespace: edge }
spec:
  targetRef: { group: gateway.networking.k8s.io, kind: Gateway, name: api-gw, namespace: edge, sectionNames: [mtls] }
  default:
    verify:
      caCertificateRef: { name: partner-ca-bundle, group: "", kind: Secret, namespace: edge }
```

**3. Key trade-offs**

| Option | Gains | Costs |
|---|---|---|
| AGC with WAF | Both must-haves, outside the cluster, per-route policy | Delegated subnet, per-unit cost, DRS 2.1 only, its own CRDs |
| Front Door Premium in front | Global edge, DRS 2.2, OCSP, mTLS at the edge | A second hop, origin lock-down, the backend sees only a header |
| App routing alone | Cheapest and simplest | Fails both requirements |

Choose Front Door only if the bank needs a global edge or richer rules. Otherwise AGC is one fewer hop to run.

#### Follow-up question and quick answer

> **Follow-up:** In week one the WAF blocks 2% of genuine payment requests. What do you do?
>
> **Quick answer:** Put that route back in Detection mode through its own `HTTPRoute`-scoped policy, not the whole Gateway. Find the exact rule ID and request field in the logs, then add a narrow exclusion for that field on that route. Never disable a rule group across the Gateway. Re-enable Prevention once a replay of the traffic shows no false positives.

> 🔗 **Go deeper:** [On AKS: Application Gateway for Containers](#k8s-ingress-gateway/h-on-aks-application-gateway-for-containers) · [Front Door in front of AGC, or of any gateway](#k8s-ingress-gateway/h-front-door-in-front-of-agc-or-of-any-gateway) · [Q24. AGC or app routing Gateway API?](#k8s-interview-tier2/h-q24-when-would-you-choose-application-gateway-for-containers-over-app-routing-gateway-api-on-istio)

### Q87. Forty team Gateways consolidated with ListenerSets

> **Scenario.** A platform team gave each of 40 product teams its own Gateway, and the cluster now has 40 load balancers, 40 public IPs and certificate renewals failing weekly. How do you redesign ownership with shared Gateways, ListenerSets and ReferenceGrants without losing team autonomy?

#### Architectural answer

**1. Root cause / core challenge**

In Gateway API, the `Gateway` is the *infrastructure* object. Handing one to every team handed out infrastructure. On app routing, each Gateway gets three things:

- its own Envoy `Deployment`, with an HPA whose minimum is 2;
- a `PodDisruptionBudget`;
- a `LoadBalancer` Service.

AKS gives each such Service its own frontend IP on the cluster's Standard Load Balancer. So the "40 load balancers" are really 40 frontends, 40 public IPs and **at least 80 Envoy pods**, plus 40 separate certificate pipelines.

The weekly renewal failures are the second-order effect. Forty pipelines means 40 sets of DNS records, identities and solver routes that drift. If the teams use Let's Encrypt, its limits apply across all accounts:

- 50 new certificates per registered domain every 7 days;
- 5 per exact set of names.

Teams that reissue on every redeploy will hit them.

How to prove it:

- `kubectl get certificaterequests,orders,challenges -A` and their events show rate-limit or challenge errors.
- `kubectl get svc -A --field-selector spec.type=LoadBalancer` shows the IP sprawl.

**2. Production architectural fix**

1. **Stop the renewal failures this week.** Pick one of these:
   - Issue one wildcard certificate per team subdomain centrally through DNS-01.
   - Let the app routing operator pull certificates from Key Vault. Set two listener TLS options: `kubernetes.azure.com/tls-cert-keyvault-uri` (an unversioned URI, so rotations flow through) and `kubernetes.azure.com/tls-cert-service-account`.
2. **Create a few shared Gateways per trust zone,** such as public, partner and internal, in a platform-owned `gateways` namespace.
   - Listeners use `allowedRoutes.namespaces.from: Selector` on a label that only onboarding can set.
   - Each listener's `hostname` (for example `*.payments.example.com`) stops one team from claiming another team's host.
3. **Delegate listeners with ListenerSets.** ListenerSet is Standard in Gateway API v1.5. The AKS managed CRDs install bundle v1.5.1 on 1.36 and v1.6.1 on 1.37. Istio's v1.5 conformance report passes ListenerSet, but confirm it on the Istio minor that app routing runs on your cluster.
   - The Gateway opts in with `allowedListeners`. The default is `None`.
   - Each team owns a `ListenerSet` in its own namespace, with its hostnames and its certificate Secret. A same-namespace Secret needs no ReferenceGrant.
   - This also gets past the 64-listener ceiling on one Gateway.
4. **Use ReferenceGrant narrowly.** You need one only for a *cross-namespace* reference, such as a route that targets a shared Service. Create it in the target namespace, name the exact object in `to.name`, and never use wildcards.
5. **Migrate team by team.**
   - Attach the routes to the shared Gateway.
   - Test with `curl --resolve`.
   - Flip DNS.
   - Delete the old Gateway, which releases its IP. The wave mechanics are in [Q84](#sa-m02/h-q84-moving-300-ingresses-off-retired-managed-nginx).
6. **Guardrails.**
   - A `ValidatingAdmissionPolicy` denies `Gateway` objects outside `gateways`.
   - Alert when any certificate has less than 21 days left.

```mermaid
flowchart LR
    subgraph plat["Namespace gateways, platform-owned"]
        GW["Gateway public<br/>allowedListeners: Selector"]
    end
    subgraph pay["Namespace payments"]
        LS["ListenerSet<br/>*.payments.example.com"]
        S1["TLS Secret<br/>same namespace"]
        R1["HTTPRoute"]
    end
    subgraph shared["Namespace shared-svc"]
        SV["Service geo-lookup"]
        RG["ReferenceGrant<br/>from payments HTTPRoute"]
    end
    LS -->|"parentRef"| GW
    LS --> S1
    R1 -->|"parentRef kind ListenerSet"| LS
    R1 -->|"backendRef, allowed by"| RG
    RG --> SV
```

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: { name: public, namespace: gateways }
spec:
  gatewayClassName: approuting-istio
  allowedListeners:
    namespaces: { from: Selector, selector: { matchLabels: { gw-public: "true" } } }
  listeners: [{ name: http, port: 80, protocol: HTTP }]
---
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata: { name: payments, namespace: payments }
spec:
  parentRef: { name: public, namespace: gateways, kind: Gateway, group: gateway.networking.k8s.io }
  listeners:
  - name: https
    hostname: "*.payments.example.com"
    port: 443
    protocol: HTTPS
    tls: { mode: Terminate, certificateRefs: [{ kind: Secret, group: "", name: payments-wildcard }] }
```

**3. Key trade-offs**

- **Footprint.** Three shared Gateways need about 6 Envoy pods at the HPA minimum, against 80. They need 3 IPs against 40.
- **Blast radius.** One bad listener or a config push now touches many teams. Split by zone and criticality, raise the HPA minimum, and contract-test every change.
- **Autonomy.** Teams still own their hostnames, certificates and routes. The platform owns ports, IPs and the data plane.
- **Maturity.** ListenerSet support varies by implementation and version. Until it is proven, platform-owned listeners plus team routes give 80% of the benefit.

#### Follow-up question and quick answer

> **Follow-up:** One team needs a partner IP allow-list that nobody else wants. Does it get its own Gateway again?
>
> **Quick answer:** Yes, because `loadBalancerSourceRanges` applies to the whole Gateway Service. That is a real reason for a separate data plane. Give it a "partner" zone Gateway that other teams with the same need can share, not a one-off.

> 🔗 **Go deeper:** [Gateway API: one object per role](#k8s-ingress-gateway/h-gateway-api-one-object-per-role) · [ReferenceGrant: a route in one namespace, a Service in another](#k8s-ingress-gateway/h-5-referencegrant-a-route-in-one-namespace-a-service-in-another) · [Key Vault certificates](#k8s-ingress-gateway/h-key-vault-certificates-when-the-certificate-must-live-in-azure)

### Q88. WebSocket drops during ingress rollouts

> **Scenario.** An airline's ingress controller pods restart during every rolling update, and long-lived WebSocket connections for 60,000 gate agents drop at the same moment. What is the root cause, and how do you design ingress rollouts, connection draining and client reconnection?

#### Architectural answer

**1. Root cause / core challenge**

A WebSocket is a TCP connection pinned to one proxy pod for hours. Nothing can move it. Draining works for HTTP because a proxy can send `Connection: close` or GOAWAY and the next request goes elsewhere. An upgraded WebSocket has no such signal. When the proxy exits, every socket on it resets. Istio's `terminationDrainDuration` defaults to **5 s**. On Azure Standard Load Balancer, a failed probe stops only *new* flows, and existing flows continue, but they lead to a pod that is gone. So there is no load-balancer draining to rescue you.

"Restarts during every rolling update" usually hides a feedback loop:

1. The app rollout closes backend sockets.
2. 60,000 clients reconnect at the same moment. That means a TLS handshake plus an upgrade each, in about one second.
3. Gateway CPU and memory spike, liveness probes fail or pods are OOM-killed, and the controller restarts.
4. That restart triggers a second wave.

How to prove it:

- `lastState.terminated.reason` on the gateway pods shows OOMKilled or Error, alongside events such as "Liveness probe failed".
- Overlay `envoy_server_total_connections` per pod on the rollout timestamps.
- Clients log close code 1006 (abnormal), never 1001 (going away).

```mermaid
sequenceDiagram
    participant C as 60000 agents
    participant G as Gateway pods
    participant A as App pods
    A->>G: rollout closes backend sockets
    G-->>C: sockets reset, code 1006
    C->>G: all reconnect within 1 s
    Note over G: TLS CPU spike, liveness fails, restart
    G-->>C: second wave of resets
```

**2. Production architectural fix**

1. **Break the loop on the client first.** Reconnect with exponential backoff and **full jitter**, plus a server-sent "reconnect after N s" hint. With jitter, 60,000 clients reconnecting uniformly over 60 s means about 1,000 handshakes per second instead of 60,000 in one second (illustrative).
2. **Give the gateway room.** The managed allow list permits:
   - CPU and memory `resources`;
   - an HPA minimum (never below 2);
   - `topologySpreadConstraints`;
   - `terminationGracePeriodSeconds`.

   Size for reconnect bursts, not for steady state.
3. **Drain slowly on purpose.**
   - Set a long grace period, such as 600 s.
   - Raise `terminationDrainDuration` through the pod annotation `proxy.istio.io/config`. Pod annotations are on the allow list (shape only — check that the managed gateway honours it).
   - During the drain, the backend sends WebSocket close 1001 with a jittered retry hint, so clients leave gradually.
4. **Make app rollouts gentle.**
   - Use `maxUnavailable: 0` and a small `maxSurge`.
   - On SIGTERM, the app closes its sockets in batches across the grace period.
5. **Separate the ingress lifecycle.** App routing upgrades Istio in place with AKS releases, so put cluster upgrades in a planned maintenance window outside shift changes.
6. **Durable fix: move sockets off the cluster.**
   - Azure SignalR Service holds the client connections.
   - Its graceful shutdown mode `MigrateClients` reroutes them when an app server stops. `WaitForClientsClose` lets your code decide.
   - App-pod and gateway rollouts then stop touching agents.
7. **Hygiene.**
   - Turn on TCP reset on idle on the load-balancer rule.
   - Send app-level pings inside the 4-minute default idle timeout. The configurable range is 4 to 100 minutes.
   - Run a load test that kills a gateway pod under 60,000 simulated sockets before every platform change.

```yaml
apiVersion: v1
kind: ConfigMap
metadata: { name: agents-gw-options, namespace: gateways }
data:
  deployment: |
    spec:
      template:
        metadata:
          annotations:
            proxy.istio.io/config: '{"terminationDrainDuration":"540s"}'
        spec:
          terminationGracePeriodSeconds: 600
  horizontalPodAutoscaler: |
    spec:
      minReplicas: 6
```

**3. Key trade-offs**

- **Long grace periods** slow node drains and upgrades. A 600 s drain on 6 pods can add up to an hour to a serial node rotation. Budget for it in the maintenance window.
- **Client jitter** delays some agents by up to a minute after a deploy. Tell operations, and show a "reconnecting" banner.
- **SignalR Service** adds a managed dependency and unit cost. It also means you are no longer running a 60,000-socket tier yourself.
- **More gateway replicas** cost money, but they shrink each pod's share of the herd: 60,000 ÷ 6 = 10,000 sockets per pod restart.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `externalTrafficPolicy: Local` and rely on the load balancer health probe?
>
> **Quick answer:** It stops new connections reaching a draining node faster, but established WebSocket flows still end when the pod dies. Only the application protocol, by closing with 1001 and a jittered hint, or an external connection broker can move a live socket.

> 🔗 **Go deeper:** [The termination sequence: the race behind the 15-second errors](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors) · [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter)

### Q89. Native sidecars for meshed Jobs and init containers

> **Scenario.** After a retailer injected Istio sidecars, its batch Jobs never complete because the proxy keeps running after the main container exits, and init containers cannot reach the network. How do native sidecar containers fix both problems, and what do you check before switching?

#### Architectural answer

**1. Root cause / core challenge**

Both failures come from one design. The classic `istio-proxy` is an ordinary container:

- **Jobs never finish.** A pod reaches `Completed` only when *every* container exits. The main container finishes, the proxy doesn't, and the Job sits at `1/2 NotReady` until its deadline.
- **Init containers get no network.** `istio-init` installs iptables rules that redirect outbound traffic to the proxy. But ordinary containers start only after *all* init containers finish. So a user init container's traffic is redirected to port 15001, where nothing is listening yet.

Native sidecars fix both. A native sidecar is an init container with `restartPolicy: Always`, and the feature has been Stable since Kubernetes 1.33. The kubelet starts it and waits for its `started` status before running the next init container. Istio places the proxy before user init containers, so they now go through the mesh. A Job with a native sidecar completes when the main container exits. At pod termination, sidecars are stopped *after* the app.

How to prove the cluster isn't using native mode yet:

- `istio-proxy` appears under `.spec.containers`, not `.spec.initContainers`.
- `ENABLE_NATIVE_SIDECARS` is missing from the `istiod` deployment in `aks-istio-system`.

**2. Production architectural fix**

1. **Unblock today.**
   - Jobs that don't need the mesh get `sidecar.istio.io/inject: "false"`.
   - Jobs that do can call the proxy's `quitquitquit` endpoint on exit, as a stopgap.
   - Init containers can be excluded from redirection with `traffic.sidecar.istio.io/excludeOutboundIPRanges`.
   - Delete all three once native mode is live.
2. **Meet the prerequisites.** On the AKS Istio add-on, native mode is the default for `asm-1-29` and later on AKS 1.33+. For `asm-1-27` and `asm-1-28` it was on only for *new* installs, and upgrades didn't enable it. `asm-1-29` reaches end of life around December 2026, so canary-upgrade to `asm-1-30` or `asm-1-31`. Every node pool must run 1.33+ and be in the running state, or native mode isn't enabled.
3. **Check before switching.**
   - **Webhooks and controllers.** Istio flags the move of the proxy into init containers as a breaking change for other mutating webhooks. Test any agent injector or operator that looks for `istio-proxy` in `containers`.
   - **Policies.** Gatekeeper or Azure Policy rules that inspect only `containers` stop seeing the proxy. Rules that inspect `initContainers` may now reject it.
   - **Quotas and scheduling.** The sidecar's requests are now counted with the init phase as well as the app. Re-check `ResourceQuota` headroom.
   - **Leftover workarounds.** Remove `quitquitquit` calls. A killed native sidecar is simply restarted. `holdApplicationUntilProxyStarts` becomes redundant.
   - **Dashboards and alerts** keyed on container lists.
4. **Roll out by namespace.**
   - Restart workloads to re-inject. Existing pods keep the old shape.
   - Test the matrix: a Job completes, a CronJob completes, an init container calls a meshed service, and shutdown order (the app stops before the proxy).
   - Opt individual pods out with the Alpha annotation `sidecar.istio.io/nativeSidecar` from Istio's annotations reference. Istio's 1.27 change notes name it differently, so check your version.
5. **Guardrail.** Alert on Jobs active longer than twice their usual run time. Keep schema migrations as Jobs, not init containers.

```yaml
# Abridged shape of what injection produces in native mode
apiVersion: batch/v1
kind: Job
metadata: { name: settle-batch, namespace: orders }
spec:
  template:
    spec:
      restartPolicy: Never
      initContainers:
      - name: istio-init          # iptables redirect, runs and exits
      - name: istio-proxy         # injected native sidecar
        restartPolicy: Always
      - name: fetch-config        # user init container, now has the mesh
      containers:
      - name: settle              # Job completes when this exits
```

**3. Key trade-offs**

- **Native sidecars** fix the life cycle but keep the per-pod proxy cost (Q90).
- **Excluding Jobs from the mesh** is simplest, but they lose mTLS identity. Under STRICT `PeerAuthentication` they can't call meshed services at all.
- **Ambient mode** removes the problem entirely, but the AKS Istio add-on doesn't support it yet. That means self-managed Istio and no Azure support.
- **The upgrade itself** is a canary revision change. Schedule it like any mesh upgrade, not as a flag flip.

#### Follow-up question and quick answer

> **Follow-up:** After the switch, a CronJob pod sits in `Init` for minutes. Why?
>
> **Quick answer:** The proxy's startup probe hasn't passed, often because istiod is unreachable or the pod's identity certificate isn't issued yet. Every later init container waits on it. Check `istio-proxy` logs and its xDS connection before blaming the Job.

> 🔗 **Go deeper:** [Native sidecars: the helper that starts first and leaves last](#k8s-pod-lifecycle/h-native-sidecars-the-helper-that-starts-first-and-leaves-last) · [Migrations as a Job, not an init container](#k8s-pod-lifecycle/h-4-migrations-as-a-job-not-an-init-container)

### Q90. Sidecar mesh tax on a nine-hop chain

> **Scenario.** An insurer adopted a sidecar service mesh for mTLS, and p99 on a nine-hop claims call chain rose from 120 ms to 410 ms while proxies took 35% of cluster memory. Do you tune it, move to Istio ambient mode, switch to Linkerd, or drop the mesh?

#### Architectural answer

**1. Root cause / core challenge**

Start with the arithmetic. Each synchronous hop crosses two sidecars, the caller's outbound proxy and the callee's inbound proxy:

- 9 hops × 2 = **18 proxy traversals**;
- 410 − 120 = 290 ms;
- 290 ÷ 18 ≈ **16 ms per traversal at p99**.

That isn't an intrinsic mTLS cost. It is a tail being amplified. With nine serial hops, 1 − 0.99⁹ ≈ 8.6% of requests meet at least one hop's p99. So the chain's p99 is really set by each hop's p99.9 stalls.

The usual causes:

- CFS throttling on tightly limited `istio-proxy` containers;
- worker threads sized from a tiny CPU request;
- connections that aren't reused, so mTLS handshakes repeat;
- protocol sniffing on unnamed ports.

The 35% memory has one usual cause: **every proxy holds the config for every service in the mesh**, and every change pushes it all again.

How to prove it:

- Compare `istio_request_duration_milliseconds` with reporter source against reporter destination and the app's own span.
- Check `container_cpu_cfs_throttled_periods_total{container="istio-proxy"}`.
- Measure the config size per proxy with `istioctl proxy-config all <pod> -o json | wc -c`.

**2. Production architectural fix**

1. **Tune first. It takes days and stays supported.**
   - Scope discovery with `discoverySelectors`, which the AKS MeshConfig lists as Supported.
   - Add a namespace `Sidecar` resource with explicit egress hosts.
   - Give proxies CPU requests without tight limits, and set `concurrency` deliberately (Supported).
   - Name ports or set `appProtocol`.
   - Turn on connection pooling in `DestinationRule`.
   - Trim verbose access logs.
   - Re-measure the per-traversal p99 before deciding anything else.
2. **Ambient mode** is GA upstream since Istio 1.24. Istio's own 1.24 benchmark at 1,000 rps shows:
   - ztunnel at about 0.06 vCPU and 12 MB;
   - a sidecar at about 0.20 vCPU and 60 MB.

   But the AKS Istio add-on **doesn't support ambient** yet. Adopting it means self-managed Istio and losing Azure support. Any L7 policy or retry also brings a waypoint hop back.
3. **Linkerd** has a lighter per-pod proxy, but it is still a sidecar on every hop and isn't an AKS add-on. Open source stable releases ended with 2.15. Stable builds now come from a vendor distribution with its own licence terms (check them for your organisation's size), or you run edge releases. That is a re-platforming cost for a smaller saving than step 1.
4. **Drop the mesh, if mTLS was the only requirement.** ACNS Cilium mTLS uses SPIRE identities and a per-node ztunnel, enrolled by namespace. It is in **preview**. It currently supports no L4 or L7 policy alongside mTLS, and it can't coexist with Istio or WireGuard. ACNS WireGuard encrypts only traffic between nodes, has no workload identity and isn't FIPS-compliant, so auditors who want *authentication* won't accept it.
5. **Pick:** tune now; move retries and timeouts into app resilience libraries; and plan a move to Cilium mTLS once it is GA. Meanwhile, attack the real tax: a nine-hop synchronous chain. Collapse hops, or go asynchronous.

```yaml
apiVersion: v1
kind: ConfigMap
metadata: { name: istio-shared-configmap-asm-1-31, namespace: aks-istio-system }
data:
  mesh: |-
    discoverySelectors:
    - matchLabels: { istio-discovery: enabled }
    defaultConfig:
      concurrency: 2
---
apiVersion: networking.istio.io/v1
kind: Sidecar
metadata: { name: default, namespace: claims }
spec:
  egress:
  - hosts: ["./*", "policy/*", "aks-istio-system/*"]
```

**3. Key trade-offs**

| Path | Latency and memory | Risk and operations |
|---|---|---|
| Tune sidecars | Large config and memory cut; tail fixed if throttling was the cause | Supported; scoping must track new dependencies |
| Ambient, self-managed | Lowest per-pod cost | No Azure support; you own upgrades |
| Linkerd | Lighter proxy, same hop count | Re-platform; vendor terms for stable releases |
| Cilium mTLS | No per-pod proxy | Preview; no policy with mTLS yet |

#### Follow-up question and quick answer

> **Follow-up:** Security says a preview feature can't protect claims data. What now?
>
> **Quick answer:** Keep tuned Istio sidecars with STRICT mTLS. They are supported and auditable. Shrink the mesh to the namespaces that need workload identity, and set a revisit date tied to Cilium mTLS reaching GA.

> 🔗 **Go deeper:** [Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh) · [The service mesh that wasn't needed](#sec-zero-trust/h-the-service-mesh-that-wasn-t-needed) · [Q48. Sidecar, shared library or service mesh?](#dp-interview-principal/h-q48-nine-services-in-c-node-and-python-need-retries-mtls-and-secrets-sidecar-shared-library-or-service-mesh)

### Q91. Permissive mTLS to strict across 120 services

> **Scenario.** An auditor finds that a payments namespace in a meshed cluster still accepts plaintext traffic because mTLS was left in permissive mode after the migration. How do you move 120 services to strict mTLS without an outage, and how do you prove the result to the auditor?

#### Architectural answer

**1. Root cause / core challenge**

PERMISSIVE is Istio's default: a mesh-wide policy with no mode set behaves as PERMISSIVE. Clients that have a sidecar already upgrade to mTLS automatically, so most payments traffic is probably encrypted today. The finding is about the *server* side. Anything without a sidecar can still connect in plaintext and unauthenticated, and `AuthorizationPolicy` rules based on principals can't identify it.

The outage risk in switching to STRICT is the set of plaintext callers nobody has listed:

- Jobs and CronJobs in namespaces that were never injected. On the AKS Istio add-on, the `istio-injection=enabled` label is ignored. Only `istio.io/rev=asm-X-Y` works, so pods silently miss injection.
- An ingress controller that sits outside the mesh, or a metrics scraper.
- Ports excluded from interception with `traffic.sidecar.istio.io/excludeInboundPorts`.

Kubelet probes are not a problem, because Istio rewrites them to the sidecar agent by default.

The second, hidden gap: STRICT is enforced by the **server's sidecar**. A payments pod that missed injection has no proxy, so it accepts plaintext even under a mesh-wide STRICT policy.

How to prove the scope (Azure Monitor managed Prometheus works with the add-on):

```promql
sum by (source_workload_namespace, source_workload, destination_workload) (
  rate(istio_requests_total{reporter="destination",
       destination_workload_namespace="payments",
       connection_security_policy!="mutual_tls"}[1h]))
```

Run the same query on `istio_tcp_connections_opened_total` for TCP traffic. Also list every pod in payments that has no `istio-proxy` container. Cover a full business cycle, including month-end batch runs.

**2. Production architectural fix**

1. **Inventory first.** Spend 2–4 weeks producing a list of plaintext flows (caller, callee, port), each with an owner.
2. **Fix the callers, not the servers.**
   - Label the missed namespaces with the revision and restart their workloads.
   - Use native sidecars for Jobs (Q89).
   - Move ingress onto a meshed gateway.
   - For a caller that truly can't join the mesh, add a workload-level `portLevelMtls` exception on that one port, with an owner and an expiry date.
3. **Enforce workload by workload.** Give each service a STRICT `PeerAuthentication` with a `selector` once its plaintext count has been zero for 7 days. Watch the callers' error rates. Rollback means deleting one object, with no restarts.
4. **Widen the scope.** Once all 120 are done, apply a namespace `default` policy in payments, then a mesh-wide policy in the root namespace, `aks-istio-system` on the add-on.
5. **Add authorisation.** STRICT proves *who* is calling. A deny-by-default `AuthorizationPolicy` with ALLOW rules on `cluster.local/ns/<ns>/sa/<sa>` principals decides *whether* they may.
6. **Guardrails.**
   - A `ValidatingAdmissionPolicy` rejects any `PeerAuthentication` in payments with PERMISSIVE or DISABLE unless it carries an approved exception label.
   - Alert on the PromQL query above going above zero, and on any payments pod without a sidecar.

```yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata: { name: default, namespace: payments }
spec:
  mtls: { mode: STRICT }
---
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata: { name: allow-checkout, namespace: payments }
spec:
  action: ALLOW
  rules:
  - from: [{ source: { principals: ["cluster.local/ns/checkout/sa/checkout-api"] } }]
```

**Evidence for the auditor:**

- The policies as code, with their Git history.
- Thirty days of the query above at zero.
- A weekly pipeline test in which a non-meshed pod's request to a payments service is refused.
- A report showing 100% injection coverage.
- The admission policy that blocks a return to PERMISSIVE.

The coverage report matters because the metric only sees traffic that passes through a sidecar.

**3. Key trade-offs**

- **Workload-by-workload rollout** takes weeks, but each step has a blast radius of one service and a one-object rollback.
- **Port exceptions** are tempting permanent holes. Time-box them and report them to the auditor rather than hiding them.
- **Sidecar cost** grows with injection coverage. If proxy memory is already a concern (Q90), ambient mode is the alternative, but the add-on doesn't support it yet.
- **Mesh mTLS doesn't replace NetworkPolicy.** Keep both: a policy blocks a non-meshed pod even if someone adds a PERMISSIVE exception.

#### Follow-up question and quick answer

> **Follow-up:** Does STRICT mean the payments service's calls to Azure SQL are now encrypted and authenticated by the mesh?
>
> **Quick answer:** No. Mesh mTLS covers pod-to-pod traffic inside the mesh. Egress to PaaS relies on the service's own TLS and identity, so enforce the minimum TLS version and Entra authentication on Azure SQL, and use a private endpoint. Show the auditor these as separate controls.

> 🔗 **Go deeper:** [mTLS: when it beats managed identity](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill) · [Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh) · [Network policy: keycard doors](#k8s-security/h-network-policy-from-open-plan-office-to-keycard-doors)

### Q92. Cross-region spill when three pods fail

> **Scenario.** A SaaS provider runs Istio across two AKS clusters in different regions. When three pods fail in one region, the mesh shifts 30% of traffic cross-region, tripling latency and inter-region data charges. What is missing in locality and outlier detection settings, and how do you fix it?

#### Architectural answer

**1. Root cause / core challenge**

The mesh did exactly what Envoy's priority arithmetic says it should.

- Istio's default mesh configuration enables locality load balancing, and adding `outlierDetection` to a `DestinationRule` switches on locality failover.
- Envoy groups endpoints into priorities: the local locality first, then the failover region.
- Each priority receives traffic equal to its healthy percentage × the **overprovisioning factor of 1.4**, capped at 100%.
- Outlier-ejected hosts are marked unhealthy.

Say region A has 6 endpoints at the local priority and 3 are ejected. Then 50% × 1.4 = **70% stays local and 30% spills** to region B, which is the scenario's number exactly. Spill starts whenever fewer than 1/1.4 ≈ 71.4% of endpoints are healthy, so even 2 failures out of 6 send about 7% across regions.

```mermaid
flowchart LR
  C["Caller sidecar<br/>region A"] -->|"70 percent"| P0["Priority 0: region A<br/>3 healthy, 3 ejected"]
  C -->|"30 percent"| EW["East-west gateway"]
  EW --> P1["Priority 1: region B<br/>6 healthy"]
```

What's missing:

- **Headroom.** There is no capacity headroom in each region.
- **Outlier settings.** They were probably copied from Istio's failover tutorial: `consecutive5xxErrors: 1` and `baseEjectionTime: 1m`. One error ejects a pod.
- **Readiness.** The failing pods stayed Ready. A pod that fails readiness leaves the endpoint list and the region simply rebalances. A Ready pod that returns 5xx is ejected instead, and counts against locality health.
- **Locality rules.** No per-service decision on what may cross regions at all.
- **Support.** The AKS Istio add-on doesn't yet support multi-cluster, so this mesh is self-managed, and its support and upgrades are yours.

How to prove it:

- Run `istioctl proxy-config endpoint <pod> --cluster "outbound|8080||orders.app.svc.cluster.local"` during an incident. It shows each endpoint's health and outlier status.
- Chart `istio_requests_total` by `source_cluster` and `destination_cluster` per minute against pod failures.

**2. Production architectural fix**

1. **Restore headroom now.** To tolerate *f* failures with no spill, each region needs N ≥ f ÷ (1 − 1/1.4) ≈ 3.5f. For f = 3 that's N ≥ 10.5, so **11 pods** per region. Raise the HPA minimum, and spread pods across zones with topology spread constraints and a PDB.
2. **Make outlier detection deliberate.**
   - Use `consecutiveGatewayErrors` (502, 503 and 504) rather than any 5xx.
   - Set `interval: 10s` and `baseEjectionTime: 30s`.
   - Cap `maxEjectionPercent`, so a shared-dependency failure that makes every pod return 5xx doesn't eject the whole region and send all traffic to a region that depends on the same thing.
3. **Fix readiness** so a pod that can't serve leaves the pool. Then the HPA replaces it locally. Don't make readiness depend on shared downstreams, or the whole region goes unready at once.
4. **Decide what may cross regions.** Services bound to regional data become `clusterLocal` through `MeshConfig.serviceSettings`. Stateless services keep an explicit `failover` rule.
5. **Move region failover to the edge.** Front Door health probes handle a whole-region loss. The mesh handles pods and zones within a region. That also removes the need for a multi-cluster mesh, which reopens the managed add-on as an option.
6. **Guardrails.** Alert when the cross-cluster request ratio goes above an agreed level (5% is an illustrative starting point). Run a monthly chaos test that kills 3 pods in each region.

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata: { name: orders, namespace: app }
spec:
  host: orders.app.svc.cluster.local
  trafficPolicy:
    loadBalancer:
      localityLbSetting:
        enabled: true
        failover: [{ from: uksouth, to: ukwest }]
    outlierDetection:
      consecutiveGatewayErrors: 5
      interval: 10s
      baseEjectionTime: 30s
      maxEjectionPercent: 30
```

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| 11 pods instead of 6 | No spill at 3 failures | About 80% more baseline compute per region |
| Capped ejection | Spill stays bounded | Failing pods keep some traffic, so rely on retries |
| `clusterLocal` | No surprise cross-region calls | A regional outage needs edge failover |
| Edge-only region failover | Simpler mesh, add-on possible | Coarser: the whole region moves, not single services |

The overprovisioning factor isn't a `DestinationRule` field. Changing it means an `EnvoyFilter`, which I would avoid.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `minHealthPercent` so outlier detection stops before too many pods are ejected?
>
> **Quick answer:** Below that threshold Istio *disables* outlier detection, so failing pods get traffic again. That's a panic valve, not a spill limit. Use headroom and `maxEjectionPercent` to bound spill, and keep `minHealthPercent` for the case where most pods are bad at once.

> 🔗 **Go deeper:** [Multi-region AKS: active-active or active-passive](#k8s-interview-tier3/h-q48-mahesh-asks-for-multi-region-aks-active-active-or-active-passive-and-how-do-you-decide) · [Gateways, meshes and BFFs](#sd-load-balancing/h-gateways-meshes-and-bffs) · [Traffic Manager vs Front Door](#sd-networking/h-traffic-manager-vs-front-door)

## Azure Container Apps (Q93–Q100)

### Q93. Store-opening cold starts on the Consumption plan

> **Scenario.** A retail chain's checkout API on the Container Apps Consumption plan scales to zero overnight, and 8 s cold starts at store opening back up tills in 300 shops. Do you set minimum replicas, move to a Dedicated workload profile, or rethink the start-up path, and what does each cost?

#### Architectural answer

**1. Root cause / core challenge**

Container Apps defaults to 0–10 replicas with an HTTP rule, so a quiet night scales the checkout API to zero. The first request then waits while the platform provisions a replica, pulls the image and starts the code.

Store opening makes it worse, because 300 shops open at once:

- The HTTP rule recalculates concurrency every 15 seconds.
- Replicas are added in steps (1, then 4, 8, 16 and so on).
- The default `concurrentRequests` is 10.

So the first replica is cold, and the burst then queues behind several more scale-out steps. The 8 s is usually start-up work inside the app (image size, JIT, EF model building, Key Vault and connection-pool warm-up) more than the platform itself. This is the same argument as Q64, on a managed platform.

How to prove it:

- Plot the replica count metric against till timeouts from 07:45 to 08:30.
- Log timestamps for container start, port open and first 200 response.
- Separate pull time from start-up time by running the same image locally.

**2. Production architectural fix**

1. **Warm floor.** Set `minReplicas: 2` so one replica restart never means zero.
   - **Cost:** a revision running at its minimum is eligible for **idle rates**. A replica counts as idle when it serves no HTTP requests, uses under 0.01 vCPU and receives under 1,000 bytes/s.
   - **Arithmetic:** 2 replicas × 1 vCPU × 10 h × 3,600 s ≈ 72,000 vCPU-s a night, or about 2.2 million vCPU-s a month (memory GiB-s follow the same pattern). Price those at the idle vCPU-s and GiB-s rates on the Container Apps pricing page, less the free grant (180,000 vCPU-s and 360,000 GiB-s per subscription each month). Daytime cost doesn't change, because the API is busy anyway.
2. **Pre-scale for the opening burst.** Add a KEDA `cron` custom rule, for example 07:30–09:00 at 12 replicas (illustrative: size it from peak RPS ÷ per-replica capacity). Container Apps acts on whichever rule asks for more.
3. **Shrink the start-up path.**
   - Use a chiseled .NET image and ReadyToRun.
   - Use an ACR in the same region.
   - Warm the connection pools and caches before the port opens.
   - Add a readiness probe so traffic arrives only once warm.
4. **Make the tills tolerant.** Use a short timeout plus a retry with jitter, and an offline basket queue, so one slow call never blocks a till.
5. **Guardrail.** Alert if the replica count is 0 between 06:00 and 22:00, or if p99 at opening goes above the SLO.

```bicep
scale: {
  minReplicas: 2
  maxReplicas: 40
  rules: [
    { name: 'http', http: { metadata: { concurrentRequests: '50' } } }
    { name: 'opening', custom: { type: 'cron', metadata: {
        timezone: 'Europe/London', start: '30 7 * * *', end: '0 9 * * *', desiredReplicas: '12' } } }
  ]
}
```

**3. Key trade-offs**

| Option | Cold start | Cost shape |
|---|---|---|
| Scale to zero (today) | 8 s at opening, plus burst queueing | No overnight compute |
| `minReplicas` 2 + cron | None at opening | Idle-rate overnight plus a pre-scale window; small |
| Dedicated profile | Replica start remains; no shared-capacity wait | Per-instance 24×7 plus the Dedicated plan management fee; worth it only if other apps share the instances |
| Flexible profile (preview) | No scale to zero | Consumption-style billing plus the management fee; preview, so not for tills |
| Start-up work only | 8 s reduced, not removed | Engineering time |

I'd do floor + cron + start-up fixes. A Dedicated profile solves a different problem: noisy neighbours or larger replicas.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why not just schedule a job at 07:25 to wake the app, as the Container Apps docs suggest.
>
> **Quick answer:** A wake-up call brings one replica up, but it can scale back to zero after the 300 s cooldown if the tills start late. It also doesn't pre-scale for the burst. The cron rule holds a known replica count for the whole window, and the floor covers late-night tills.

> 🔗 **Go deeper:** [A request's journey, including scale from zero](#k8s-aks-vs-aca/h-a-request-s-journey-including-scale-from-zero) · [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum) · [Q64: scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost)

### Q94. GPU model-load cold start and a locked environment

> **Scenario.** A document-processing SaaS runs OCR inference on Container Apps serverless GPUs; cost is fine, but the first request after idle takes 40 s while the model loads. The team then finds it cannot add a Dedicated GPU profile to the existing environment. What do you do?

#### Architectural answer

**1. Root cause / core challenge**

There are two separate facts here.

**The 40 s.** Serverless GPUs scale to zero and bill per second, which is why cost is fine. But each cold replica must:

- get a GPU replica;
- pull a CUDA image that is often several GB;
- download or read the model;
- load the model into GPU memory and warm up CUDA.

Downloading the model from the internet or from Blob Storage at start-up is usually the largest part.

**The locked environment.** This is documented, not a bug. **GPU-enabled Dedicated profiles must be configured when the environment is created.** They are offered only in select regions (the profile table lists West US 3 and North Europe), and capacity is granted per case through a support ticket. So a Dedicated GPU means a **new environment**, and possibly a new region.

How to prove it:

- Instrument start-up stages: container start, image ready, model on disk, model in VRAM, first inference.
- Check the environment's Quota page and the region table before anyone promises a Dedicated GPU.

**2. Production architectural fix**

1. **Cut the start-up path first (days, low cost).**
   - Enable **artifact streaming** on a Premium ACR.
   - Move the model out of the image and off the network onto a **storage mount** (Azure Files) in the same region, with mount options tuned for large reads.
   - Slim the image to inference-only dependencies.
   - Add a startup probe long enough for the load, so the platform doesn't kill a replica that is still loading.
2. **Change the contract, not just the platform.** OCR on uploaded documents rarely needs a synchronous answer.
   - Accept the upload, return 202 and queue the job.
   - Let a queue-scaled GPU app or a Container Apps job (serverless GPU supports both apps and jobs) absorb the 40 s, then notify by webhook or polling.
   - Only an interactive "scan now" path needs a warm GPU.
3. **Warm only where needed.** Put `minReplicas: 1` on the interactive app, or use a cron rule for business hours. Idle rates **don't apply to serverless GPU**, so a warm replica is billed as active.
   - **Arithmetic:** 1 replica × 86,400 s ≈ 2.6 million GPU-s a month, or about 1 million for a 9-hour weekday window (illustrative).
   - Compare that with today's GPU-s from the bill before deciding. Prefer T4 over A100 if the OCR model fits.
4. **Dedicated GPU only if the numbers say so.** If sustained utilisation makes a reserved NC A100 cheaper than per-second serverless:
   - Raise the capacity ticket.
   - Create a **new** workload-profiles environment with the GPU profile in a supported region. Check data residency first.
   - Recreate secrets, Dapr components, managed identities and VNet integration with Bicep.
   - Shift traffic with Front Door weighted origins.
5. **Guardrail.** Alert on first-inference latency per replica start, and on GPU-s per document. Keep the environment definition, including any GPU profile, in IaC, so "add later" constraints are visible at design time.

```bicep
template: {
  containers: [ {
    name: 'ocr'
    image: 'myacr.azurecr.io/ocr:1.8'   // Premium ACR with artifact streaming
    volumeMounts: [ { volumeName: 'models', mountPath: '/models' } ]
  } ]
  volumes: [ { name: 'models', storageType: 'AzureFile', storageName: 'modelshare' } ]
  scale: { minReplicas: 0, maxReplicas: 4 }
}
```

*Shape only — check the current docs for the GPU workload profile and resource settings.*

**3. Key trade-offs**

- **Async redesign** removes the user-visible wait at almost no compute cost. It changes the API contract and the client UX.
- **A warm serverless GPU** is simple but billed at the active rate around the clock. It's justified only for the interactive path.
- **A new Dedicated environment** gives predictable latency, but means a migration, a support ticket for capacity, a region constraint and per-instance billing even when idle.
- **AKS GPU node pools or Foundry managed compute** fit if you already run them. Don't add a platform just for one model.

#### Follow-up question and quick answer

> **Follow-up:** Can't you bake the model into the image so it's local?
>
> **Quick answer:** Sometimes, for small models. A multi-GB model makes every pull slower and every model update a full image release. Artifact streaming helps, but a regional storage mount keeps the image small and lets you update the model independently. Measure both against the 40 s breakdown.

> 🔗 **Go deeper:** [Workload profiles and plans](#k8s-aks-vs-aca/h-workload-profiles-and-plans) · [ACA hard boundaries and costs](#k8s-aks-vs-aca/h-hard-boundaries-and-costs)

### Q95. Dapr orders lost on Container Apps scale-in

> **Scenario.** A retailer's Dapr-enabled order processor on Container Apps loses about 0.3% of orders whenever it scales in, because replicas are stopped while still handling messages. What is the root cause, and how do you make scale-in and shutdown safe on Container Apps?

#### Architectural answer

**1. Root cause / core challenge**

A message is lost only if something **acknowledges it without a durable result**. Service Bus peek-lock alone would redeliver an unfinished message. On scale-in, the sequence is:

- Container Apps removes 100% of the surplus replicas in one step.
- It sends SIGTERM, and SIGKILLs after 30 s by default.
- The Dapr sidecar receives SIGTERM too. It closes pub/sub subscriptions and waits for in-flight requests for at most `graceful-shutdown-seconds`, which **defaults to 5**. Container Apps doesn't expose that annotation.

Any handler step after the sidecar exits fails, such as saving state, publishing `OrderAccepted` or calling an output binding.

There are three usual ways that becomes loss:

1. **Early acknowledgement.** The handler pushes the order onto an in-memory `Channel<T>` and returns 200. Dapr completes the message, then SIGKILL wipes the queue.
2. **Swallowed errors.** A failed Dapr call after shutdown is caught and logged, then the handler returns success.
3. **Silent dead-lettering.** The Dapr component buffers up to `maxActiveMessages` (default 1,000) locked messages. Each kill expires their locks, so redeliveries climb until `maxDeliveryCount` dead-letters them, and nobody watches the DLQ.

```mermaid
sequenceDiagram
  participant ACA as Container Apps
  participant D as Dapr sidecar
  participant A as Order app
  ACA->>D: SIGTERM
  ACA->>A: SIGTERM
  D->>D: Close subscription, wait up to 5 s
  A->>D: Publish OrderAccepted after 5 s
  D-->>A: Connection refused
  A->>A: Logs error, order marked handled
  ACA->>A: SIGKILL at 30 s
```

How to prove it:

- Reconcile order IDs accepted at the API against orders processed.
- Bucket the missing ones by minute against replica stop events in the Container Apps system logs.
- Check DLQ counts and delivery counts on the subscription.
- Grep the app logs for Dapr call failures after `ApplicationStopping`.

A 0.3% loss that lines up with scale-in minutes settles the cause.

**2. Production architectural fix**

1. **Acknowledge honestly.** Return SUCCESS only after the durable write. Return RETRY on any failure, and never swallow an error. Remove in-memory hand-off queues.
2. **Make handlers idempotent** on the order ID, with an upsert or a processed-messages table, because redelivery becomes the normal path.
3. **Fit work inside the windows.**
   - Bound in-flight work with `maxConcurrentHandlers` and a smaller `maxActiveMessages`, so shutdown has little to drain.
   - Keep each handler well under the 5 s sidecar window, or split long work into steps that each acknowledge separately.
   - Set the template's `terminationGracePeriodSeconds` above your worst handler time. A Microsoft sample states a 600 s maximum; check the current docs.
4. **Handle SIGTERM in .NET.** On `ApplicationStopping`, stop starting new work and finish or abandon in-flight work explicitly.
5. **Publish through an outbox.** Use Dapr's outbox, so the order write and `OrderAccepted` commit together.
6. **Reduce churn.** A sensible `minReplicas` floor stops the processor cycling to zero. Dapr isn't supported on Container Apps jobs, so moving to jobs means dropping Dapr.
7. **Guardrails.**
   - Alert on DLQ depth above 0, and on the reconciliation gap.
   - Before every release, run a staging chaos test that scales from max to min under load and compares counts.

**3. Key trade-offs**

- **Idempotency and an outbox** cost a table, a few milliseconds per message and design effort. They are the only fix that also covers crashes, not just scale-in.
- **Lower prefetch** lowers peak throughput per replica, so you may need more replicas.
- **A long grace period** delays scale-in and revision swaps, and you pay for draining replicas.
- **Dropping Dapr for the Service Bus SDK** would give you lock renewal and settlement control directly. Consider it if the sidecar's 5 s window keeps constraining the design.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't Service Bus sessions or exactly-once delivery solve this?
>
> **Quick answer:** No. Sessions give ordering, and duplicate detection drops duplicate *sends*. Neither makes a consumer's side effects exactly-once. Delivery stays at-least-once, so the fix is honest acknowledgement plus idempotent handlers.

> 🔗 **Go deeper:** [Graceful scale-in in .NET](#messaging-dapr-keda/h-11-graceful-scale-in-in-net) · [Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps) · [The Dapr outbox](#messaging-outbox/h-8-variant-c-the-dapr-outbox)

### Q96. Canary revisions for exam submissions

> **Scenario.** An education platform's Container Apps service uses single revision mode, so a bad release went to 100% of traffic at once and broke exam submissions for 18 minutes. How do you redesign revisions, traffic splitting, health checks and rollback so the next bad build reaches 5% of users at most?

#### Architectural answer

**1. Root cause / core challenge**

Single revision mode did exactly what Learn says it does. A new revision takes traffic once its replicas are running and have passed their startup and readiness probes. If provisioning fails, traffic stays on the old revision. So the only gate was "the container starts and answers its probe", not "submissions work". The bug passed that gate, and single mode has one active revision, so there was nothing smaller than 100%.

Three things were missing:

- **Partial exposure.** Only multiple revision mode can split traffic.
- **A functional check before users arrive.** Production traffic was the first caller.
- **An automated judge.** The 18 minutes were humans noticing, deciding and redeploying.

The default probes didn't help: with ingress on and none defined, the portal adds TCP probes that only prove a socket is open.

How to prove it:

- Split the `Requests` metric by Revision and Status Code Category. The 4xx or 5xx step should line up with the revision switch in the Activity Log.
- If submissions failed with HTTP 200, the metric stays flat, so you also need a business signal.

**2. Production architectural fix**

```mermaid
flowchart LR
  ci["Pipeline: build, suffix = commit SHA"] --> green["New revision, label green, 0%"]
  green --> smoke{"Synthetic submission<br/>on the green label URL"}
  smoke -- "fail" --> off["Deactivate green"]
  smoke -- "pass" --> c5["Weights: blue 95, green 5"]
  c5 --> gate{"Green 5xx and<br/>submission success OK?"}
  gate -- "no" --> back["Weights: blue 100, green 0"]
  gate -- "yes" --> step["25, 50, then 100"]
  alert["Azure Monitor alert"] --> back
```

1. **Switch to multiple mode, and pin the traffic.** Run `az containerapp revision set-mode --mode multiple`. Then route by label or revision name, never by `latestRevision: true`. With that flag, even multiple mode moves traffic to the newest revision as soon as it is ready. Use `--revision-suffix <sha>` so revision names are predictable.
2. **Make the probes mean something.** Use an HTTP readiness probe that checks the submission store and the database. Size the startup probe to the real start time. Probes catch broken starts, not broken logic.
3. **Smoke-test at 0%.** Deploy the new revision with the `green` label and no traffic. Run a synthetic exam submission against `https://<app>---green.<env-domain>`, and check that it is stored and graded. If it fails, deactivate green and stop.
4. **Canary in steps.** Send 5% for a bake period (15 minutes is illustrative; make it longer during exam windows), then 25%, 50% and 100%. Gate each step on:
   - green's 5xx rate against blue's, from `Requests` split by Revision;
   - a custom `submission_succeeded` metric in Application Insights, tagged with `CONTAINER_APP_REVISION` (injected by the platform).
5. **Automate the rollback.** Add a metric alert on `Requests` where Revision is green and the status code category is 5xx. Its action group calls a webhook that sets the weights back to blue. Changing traffic is an application-scope change, so no new revision is created. Keep blue active with its minimum replicas for a bake period after 100%, so a rollback doesn't land on a cold revision.
6. **Guardrails.**
   - Schema changes are expand-contract, because blue and green write to the same database.
   - No releases during scheduled exams.
   - The pipeline fails any template whose traffic block contains `latestRevision`.

```bash
az containerapp update -n exam-api -g rg-exam --image $IMG --revision-suffix $SHA
az containerapp revision label add -n exam-api -g rg-exam \
  --label green --revision exam-api--$SHA
# smoke tests on the label URL, then:
az containerapp ingress traffic set -n exam-api -g rg-exam --label-weight blue=95 green=5
# rollback (also what the alert's webhook runs):
az containerapp ingress traffic set -n exam-api -g rg-exam --label-weight blue=100 green=0
```

**3. Key trade-offs**

- **Two revisions are billed** while the canary runs: small next to an 18-minute exam outage.
- **Weights split requests, not users.** One student can hit both revisions in a single exam.
- **Label URLs are reachable** by anyone on external ingress who guesses them. Use test-only accounts, or put authentication in front.
- **Metric alerts lag** by the evaluation window: affordable at 5%, not at 100%.
- **Deployment labels mode** (`--mode labels`) automates some of this but is in preview.

#### Follow-up question and quick answer

> **Follow-up:** "5% of users" matters for fairness. How do you keep each student on one version for a whole exam?
>
> **Quick answer:** Container Apps weights work per request, so they can't promise that. Ship the change to all replicas behind an Azure App Configuration feature flag with a targeting filter keyed on 5% of student IDs. Alternatively, have APIM route a stable hash of the student ID to the green label URL.

> 🔗 **Go deeper:** [Canary release with automatic rollback](#services-interview-senior/h-q37-how-do-you-run-a-canary-release-with-automatic-rollback) · [Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) · [Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code)

### Q97. Plain-text database passwords and console access

> **Scenario.** A clinic appointment-booking SaaS on Container Apps copies database passwords into plain environment variables from its pipeline, and a debug console session exposed one in a shared screen recording. How do you redesign secrets with Key Vault references and managed identity, and control console access?

#### Architectural answer

**1. Root cause / core challenge**

The password lives in three places, and each needs a different fix:

1. **The pipeline.** It sits in variables, logs and deployment history.
2. **The resource.** Plain `env` values sit in `properties.template`. Anyone who can read the app can see them.
3. **The process environment.** The console showed it here.

Key Vault references fix 1 and 2, but **not 3**. An env var that uses `secretRef` is still a plain environment variable inside the container, so `printenv` in a console prints it.

Console access is also more powerful than it looks:

- `az containerapp exec` fetches a session token through the app's `getAuthToken` operation.
- The Container Apps Contributor and Operator roles carry `Microsoft.App/containerApps/*/action`. That wildcard also matches `listSecrets`, which returns secret values in plain text.
- The debug console runs as root and can read the app's file system through `/proc/1/cwd`.
- Inside the container, `IDENTITY_ENDPOINT` hands out tokens for every managed identity available to it.

So **console access is credential access**, whatever you do with secrets.

How to prove it:

- `az containerapp show --query "properties.template.containers[].env"` shows the plain values.
- List role assignments down to the app.
- Search the Activity Log for `getAuthToken` and `listSecrets` calls (confirm they are logged).

**2. Production architectural fix**

1. **Contain it today.**
   - Rotate the leaked password, and end existing sessions.
   - Check database audit logs for unexpected logins since the recording.
   - Purge copies of the recording.
   - Pass passwords as `@secure()` parameters, so ARM deployment history doesn't keep them.
2. **Interim: Key Vault references.**
   - Give the app a user-assigned identity with **Key Vault Secrets User** on the vault.
   - Define the secret as `keyvaultref:` with a *versionless* URI. Learn says new versions are picked up within 30 minutes, and revisions that reference the secret in an env var restart automatically.
   - Prefer a secret volume mount to an env var. A file doesn't appear in `env` output, though a console can still read it.
   - Set that identity's `identitySettings` lifecycle to `None`. The platform uses it to resolve secrets, but app code can't request tokens with it.
3. **Durable fix: go passwordless.** Use Microsoft Entra authentication to Azure SQL or Azure Database for PostgreSQL flexible server.
   - Map a database user to the app's managed identity, with least-privilege roles.
   - Disable password authentication where the engine allows it.
   - The token lives in memory, expires on its own, and never appears in configuration.
4. **Control the console.**
   - Remove standing Contributor and Operator roles from engineers in production.
   - Give engineers a custom read role with no `*/action` wildcard.
   - Make Operator **PIM-eligible**, with approval and a short duration.
   - Use chiseled images, so `exec` has no shell. The debug console still works, so PIM is the real control.
   - Alert on `getAuthToken` and `listSecrets` in the Activity Log.
5. **Guardrails.**
   - Set the built-in policy *Managed Identity should be enabled for Container Apps* to `Deny`.
   - Add a CI or custom-policy check that rejects env names that look like secrets (`*PASSWORD*`, `*KEY*`) unless they use `secretRef`. Shape only — check the current docs.
   - Turn on secret scanning in the repository.

```bash
az containerapp identity assign -n booking-api -g rg-book --user-assigned $KV_READER_ID
az role assignment create --assignee $KV_READER_PRINCIPAL_ID \
  --role "Key Vault Secrets User" --scope $VAULT_ID
az containerapp secret set -n booking-api -g rg-book --secrets \
  "db-password=keyvaultref:https://kv-book.vault.azure.net/secrets/db-password,identityref:$KV_READER_ID"
az containerapp update -n booking-api -g rg-book \
  --set-env-vars "DB_PASSWORD=secretref:db-password"
```

**3. Key trade-offs**

| Option | Removes the leak path | Cost |
|---|---|---|
| Key Vault reference | Pipeline and template | The value is still in the process, and rotation can take up to 30 minutes |
| Secret volume | Also casual `env` dumps | App reads a file; a console can still read it |
| Entra auth (managed identity) | No password to leak | Driver and connection-string changes; database user mapping |
| PIM for console | Standing access | Slower break-glass, and approval latency during an incident |

Key Vault references remain for secrets that can't go passwordless, such as third-party API keys.

#### Follow-up question and quick answer

> **Follow-up:** After you go passwordless, an engineer with console access can still mint a database token from inside the container. What did you actually gain?
>
> **Quick answer:** Nothing long-lived can leak any more. A token expires and is bound to that identity, while a password works from anywhere until someone rotates it. The remaining risk is access *through* the running app, which PIM, approval, alerts on `getAuthToken` and per-identity database auditing control.

> 🔗 **Go deeper:** [The identity endpoint on Container Apps](#sec-managed-identity/h-app-service-functions-and-container-apps-the-identity-endpoint) · [Managed identity vs a password](#services-interview-junior/h-q18-managed-identity-vs-connection-string-with-a-password-why-prefer-managed-identity) · [Rotation without downtime](#sec-interview-tier3/h-q47-design-key-and-secret-rotation-across-vaultpay-so-that-nothing-goes-down-when-a-key-changes)

### Q98. Nine-hour nightly job draining Service Bus

> **Scenario.** A logistics company's nightly Container Apps job processes 2 million shipment events from Service Bus, but now runs for 9 hours and overlaps the morning peak because its parallelism and replica settings were never revisited. Do you tune the job, split the work, or move it to AKS?

#### Architectural answer

**1. Root cause / core challenge**

Start with the arithmetic: 2,000,000 events ÷ 32,400 s (9 hours) ≈ **62 events per second** for the whole job.

Learn's examples (and templates copied from them) set `parallelism` and `replicaCompletionCount` to 1. One replica then does all the work. If it receives, processes, writes and completes one message at a time, about 16 ms per event gives exactly this rate. The job isn't short of CPU. It is **latency-bound**, waiting on one database round trip after another. Volume grew, and the settings didn't.

There are two hidden risks:

- **Maintenance can kill it.** Learn warns that platform maintenance can interrupt long-running job replicas, and advises a retry limit of at least 1 and at-least-once processing.
- **The timeout is close.** `replicaTimeout` has to exceed the run. If it was set at 10 hours "to be safe", the job is one bad night from being killed mid-run.

How to prove it:

- Replica CPU stays low, while Service Bus *Outgoing Messages* is flat at about 3,700 a minute.
- Database waits per call are around 16 ms.

**2. Production architectural fix**

**Tune first, split second, and leave AKS out.** Nothing here needs the Kubernetes API.

1. **Add concurrency inside each replica.**
   - Use `ServiceBusProcessor` with `MaxConcurrentCalls` (say 16), and keep `PrefetchCount` modest. Prefetched messages' locks are already ticking.
   - Batch the database writes, for example 100 upserts per round trip.
   - Make every write idempotent, keyed by the event ID, because peek-lock redelivers after a crash.
   - With sessions (per-shipment ordering), concurrency is capped by active sessions; tune `MaxConcurrentSessions`.
2. **Add parallelism across replicas.** Set `parallelism` and `replicaCompletionCount` to the same N. Each replica is a competing consumer on the same queue. It drains until it has received nothing for a minute, then exits with code 0.
3. **Size it with arithmetic, then let the database decide** (all figures illustrative).
   - To finish in 3 hours you need 2,000,000 ÷ 10,800 ≈ **185 events per second**, three times today's rate.
   - Four replicas at today's per-replica rate give about 250 per second, which finishes in about 2.2 hours, before any gain from in-replica concurrency.
   - Raise N in steps and watch database CPU and log I/O. The database is the real ceiling.
4. **Make long runs safe.**
   - `replicaRetryLimit` of 1 or more.
   - `replicaTimeout` at about twice the expected run.
   - Alert if an execution is still running at 05:00, or if *Active Messages* is above a threshold at that time.
5. **Split the work if the nightly batch is only habit.**
   - An **event-driven job** with an `azure-servicebus` scale rule starts executions while the backlog exists. Each execution takes a fixed slice and exits. `maxExecutions` caps concurrency, which protects the database.
   - If nothing requires a cut-off, a continuously running **worker app** with a KEDA Service Bus rule and `minReplicas` 0 processes events through the day, and the nightly peak disappears.

```bash
# Tune the scheduled job: 4 competing replicas, safe retries (shape only)
az containerapp job update -n shipment-nightly -g rg-ship \
  --parallelism 4 --replica-completion-count 4 \
  --replica-timeout 21600 --replica-retry-limit 2 \
  --set-env-vars MAX_CONCURRENT_CALLS=16 PREFETCH=32 DB_BATCH=100
# Or event-driven: executions follow the backlog, capped for the database
az containerapp job create -n shipment-events -g rg-ship --environment env-ship \
  --trigger-type Event --replica-timeout 3600 --replica-retry-limit 1 \
  --min-executions 0 --max-executions 8 --polling-interval 30 \
  --scale-rule-name sb --scale-rule-type azure-servicebus \
  --scale-rule-metadata "queueName=shipments" "namespace=sb-ship" "messageCount=5000" \
  --mi-user-assigned $UAMI_ID --scale-rule-identity $UAMI_ID \
  --image $IMG --cpu 1 --memory 2Gi
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Tune the scheduled job | Smallest change, keeps the cut-off | Burst load on the database at night |
| Event-driven job | Work follows the backlog, capped by `maxExecutions` | Ordering across executions; per-execution start-up cost |
| Continuous worker | No nightly peak at all | Always-on monitoring; it changes the business process |
| Move to AKS | KEDA `ScaledJob` and indexed Jobs | Same mechanics that ACA already wraps, plus a cluster to run |

Learn itself describes event-driven ACA jobs as similar to KEDA scaling jobs. AKS would only buy you operational load.

#### Follow-up question and quick answer

> **Follow-up:** You raise parallelism to 16 and throughput goes *down*. Why?
>
> **Quick answer:** The bottleneck moved to the database or to Service Bus. Lock contention, log-write limits or throttling start returning errors, and retries consume capacity. Prefetch on 16 replicas can also expire locks and redeliver work. Back off to the knee of the curve and cap concurrency explicitly.

> 🔗 **Go deeper:** [Prefetch: the hidden lock timer](#messaging-service-bus/h-prefetch-the-hidden-lock-timer) · [KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps) · [Tracing scheduled jobs](#sre-async-tracing/h-6-scheduled-jobs-a-root-with-links-and-a-flush-before-exit)

### Q99. Admin apps exposed by an ingress default

> **Scenario.** A gaming company's Container Apps environment exposed three internal admin apps to the internet because an infrastructure template defaulted ingress to external, and it went unnoticed for two months. How do you fix the exposure and stop template defaults from deciding your attack surface?

#### Architectural answer

**1. Root cause / core challenge**

Two settings decide whether an app is on the internet, and the template defaulted both to open:

- **The environment's accessibility level.** An *external* environment has a public virtual IP. An *internal* one has only an internal load balancer and no public endpoint. You choose this at creation and can't change it afterwards.
- **The app's ingress visibility.** `external: true` means "published at the environment's inbound IP". It doesn't literally mean "internet". On an external environment, though, it does.

Learn is explicit that the app setting is relative to the *environment*, not the internet. A template author who read "external" as "reachable from our network" built a public admin surface.

Two months unnoticed means no inventory, no policy and no exposure review in pipeline diffs. Treat it as a security incident.

How to prove it:

- Run the Resource Graph query below.
- `curl` each FQDN from outside the corporate network.
- Read the admin apps' own request logs for unfamiliar client IPs.

**2. Production architectural fix**

1. **Close it now.**
   - Run `az containerapp ingress update --type internal` on each admin app. Use `ingress disable` if nothing calls it.
   - If staff need access before step 3 lands, use the stop-gap instead: IP *allow* rules for the VPN egress ranges (allow and deny rules can't be mixed), plus Easy Auth with Microsoft Entra ID, with user assignment required so only the admin group can sign in.
2. **Investigate.**
   - Rotate every credential the admin apps hold.
   - Review admin actions taken over the two months, such as player balances and bans.
   - Decide with the security lead whether you must notify anyone.
3. **Durable fix: give admin tools their own internal environment.**
   - Create it with `--internal-only true` on a dedicated subnet. Because accessibility can't be changed later, this means a new environment and a redeploy.
   - Set each app's ingress to *external*, which publishes it at the internal load balancer for VPN and ExpressRoute users. Keep Easy Auth on as a second layer.
   - Leave internal ingress for app-to-app backends. Check that no environment-level HTTP route targets them, because a route can still expose an internal app.
   - If an existing external environment hosts *only* private apps, there is a quicker alternative. Set `publicNetworkAccess` to `Disabled` and use private endpoints. That setting can be changed after creation.
4. **Policy guardrails.**
   - *Container Apps environment should disable public network access*: `Deny`. Assign it at the internal-tools subscription. It checks `vnetConfiguration.internal`.
   - *Container Apps should disable external network access*: `Deny`. Assign it where apps must stay environment-only. Don't assign it to the internal environment, where external ingress is how the VNet reaches apps.
   - *Authentication should be enabled on Container Apps*: `AuditIfNotExists`, for visibility.
   - Run in `Audit` for a week first. Public game APIs get scoped exemptions with an owner and an expiry date.
5. **Templates with no default for exposure.** Make the module's `exposure` parameter required, with `@allowed(['environment','vnet','internet'])`. Choosing `internet` requires an approval tag, and any change to `ingress.external` in a `what-if` diff needs a security reviewer.
6. **Detection.** Schedule this query (a Logic App will do) and page on any row.

```kusto
// shape only — check the current property names
resources
| where type =~ 'microsoft.app/containerapps'
| where tobool(properties.configuration.ingress.external) == true
| extend envId = tolower(tostring(coalesce(properties.environmentId, properties.managedEnvironmentId)))
| join kind=leftouter (
    resources | where type =~ 'microsoft.app/managedenvironments'
    | project envId = tolower(id),
              internalVip = coalesce(tobool(properties.vnetConfiguration.internal), false),
              pna = tostring(properties.publicNetworkAccess)) on envId
| where internalVip == false and pna != 'Disabled'
| project name, resourceGroup, fqdn = tostring(properties.configuration.ingress.fqdn), tags
```

**3. Key trade-offs**

- **A second environment costs money:** another subnet (at least /27 for workload profiles) and possibly a private Application Gateway or VPN path. Admin traffic is small, so use the Consumption profile.
- **`Deny` policies break pipelines.** That is the point, but start in `Audit` so the first casualty isn't a legitimate release.
- **IP restrictions** are IPv4 CIDR lists, and they rot as VPN egress ranges change. Keep them as a stop-gap, not the design.
- **Easy Auth alone** keeps attackers out of the app but not off the endpoint. Use network isolation and identity together.

#### Follow-up question and quick answer

> **Follow-up:** The policy now blocks a legitimate public webhook receiver. How do you allow it without weakening the control?
>
> **Quick answer:** Give that one app a resource-scoped policy exemption, with an owner, an expiry date and compensating controls: Front Door WAF in front, and webhook signature validation in the code. Better, host public receivers in an edge environment outside the policy's scope.

> 🔗 **Go deeper:** [All eleven Azure Policy effects](#az-governance-policy/h-all-eleven-effects) · [Resource Graph and KQL](#az-cost/h-resource-graph-and-kql-find-the-orphans) · [What an ACA environment is made of](#k8s-aks-vs-aca/h-what-an-aca-environment-is-made-of)

### Q100. Outgrowing Container Apps for mTLS and DaemonSets

> **Scenario.** A fintech with 25 services on Container Apps now needs per-service mTLS policy, custom network policies and a DaemonSet-based security agent. When does Container Apps stop being the right platform, and how do you move to AKS one service at a time without a second platform team?

#### Architectural answer

**1. Root cause / core challenge**

All three requirements sit in the layer that Container Apps deliberately hides:

- **Per-service mTLS policy.** ACA's peer-to-peer encryption is one switch for the whole **environment**, with certificates the platform manages. Learn says the runtime "doesn't support authorization for access control between applications" using that encryption. Client-certificate mode at an app's ingress covers clients outside the environment, and your code must parse `X-Forwarded-Client-Cert`. Neither gives you "service A may call service B, and nothing else may".
- **Custom network policies.** There is no NetworkPolicy API. Your segmentation tools are the environment's subnet with its NSG and UDRs, each app's ingress visibility, and IPv4 IP restrictions. Inside one environment, any app with ingress is reachable by its neighbours.
- **The DaemonSet agent.** There is no node access, privileged containers aren't allowed, and the Kubernetes API isn't exposed.

These are the exit triggers written down in [Q56](#sa-m02/h-q56-container-platform-choice-for-a-25-service-start-up): a node-level agent, and a mesh beyond ACA's built-in features.

**The clear line.** ACA stays right while every control can be expressed at the **environment or ingress boundary**. It stops being right once a control must be enforced **per workload identity, east-west, or on the node**.

How to prove it: agree each requirement with the auditor as a control objective, then map it to an ACA feature. If the gap list still contains "workload-identity authz", "L4 segmentation inside a zone" or "host sensor", you have crossed the line.

**2. Production architectural fix**

1. **Check the cheap answers first.**
   - Entra tokens between services (managed identity plus app roles, validated in code) give per-service authorisation without a mesh.
   - Two or three environments split by trust zone give subnet-level segmentation.

   If the auditor accepts these, stay on ACA. If mTLS identity and a host EDR are non-negotiable, move.
2. **Target AKS Automatic.** It gives you managed nodes, upgrades and safeguards, so there is no second platform team. It defaults to Azure CNI powered by Cilium, which enforces NetworkPolicy.
   - **mTLS:** add the Istio add-on, with `PeerAuthentication` set to `STRICT` and an `AuthorizationPolicy` for each service. On Automatic, the add-on is **not** upgraded when the cluster auto-upgrades, and an outdated mesh revision can block the cluster's upgrade. Put the mesh canary upgrade in the release calendar.
   - **The agent:** use the Defender sensor, or an excluded namespace with compensating controls ([Q57](#sa-m02/h-q57-edr-agent-and-node-hardening-on-aks-automatic)).
3. **Share the network and the names.**
   - Put AKS in its own subnet of the VNet that hosts the internal ACA environment.
   - Callers use platform-neutral names in a private DNS zone, such as `payments.svc.internal`, which point at ACA ingress or the AKS internal gateway. Moving a service is then a redeploy plus a DNS flip.
   - Public services shift with Front Door weighted origins.
4. **Move by call-graph cluster.** Start with the services that fall under the mTLS requirement and their tight callers.
   - While callers still run on ACA, use `PERMISSIVE` mode with temporary `ipBlocks` rules.
   - Switch to `STRICT` once every caller is in the mesh.
   - Each move has exit criteria: two weeks at SLO parity, then delete the ACA app.
5. **One team, one toolchain.**
   - Same images and repository, and one Helm chart for all services, delivered by the Flux extension.
   - ACA scale rules map almost one to one onto KEDA `ScaledObject`s.
   - Dapr, if used, is self-installed open source.
6. **Keep on ACA:** jobs, scale-to-zero workers and internal tools outside the regulated zone.

```mermaid
flowchart LR
  fd["Azure Front Door"] --> aca["Azure Container Apps<br/>internal environment"]
  fd --> aks["Azure Kubernetes Service<br/>Automatic, Istio add-on"]
  dns["Private DNS: service.svc.internal"] --> aca
  dns --> aks
  aca -- "PERMISSIVE during move" --> aks
  aks --> kv["Key Vault"]
  aca --> kv
```

**3. Key trade-offs**

| | Stay on ACA, multi-environment | AKS Automatic for the regulated zone |
|---|---|---|
| Per-service mTLS authz | No, only tokens in app code | Yes, Istio policy |
| East-west policy | Per environment, NSG | Per pod, Cilium |
| Host security agent | No | Yes, with an exception or the Defender sensor |
| Day-2 load | Lowest | Kubernetes literacy, and mesh upgrades are yours |

Running both is the steady state, not a failure: move only what the control demands.

#### Follow-up question and quick answer

> **Follow-up:** Why not run an Envoy sidecar in each ACA app and build the mesh yourself?
>
> **Quick answer:** ACA supports sidecars, but transparent interception needs network privileges the platform doesn't grant (check the current docs). You would also be hand-rolling certificate issuance, rotation and policy distribution with no support. That is a second platform team in disguise.

> 🔗 **Go deeper:** [Running ACA and AKS side by side](#k8s-aks-vs-aca/h-running-both-side-by-side) · [Network policy: keycard doors](#k8s-security/h-network-policy-from-open-plan-office-to-keycard-doors) · [Sidecar, library or service mesh](#dp-interview-principal/h-q48-nine-services-in-c-node-and-python-need-retries-mtls-and-secrets-sidecar-shared-library-or-service-mesh)

> **Module 2 is complete.** The answers continue in [Module 3 answers · Enterprise Cloud Networking & Hybrid Connectivity](#sa-m03).

## Sources

- [AKS system node pools](https://learn.microsoft.com/en-us/azure/aks/use-system-pools)
- [AKS long-term support](https://learn.microsoft.com/en-us/azure/aks/long-term-support)
- [AKS supported Kubernetes versions](https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions)
- [AKS control plane upgrade](https://learn.microsoft.com/azure/aks/upgrade-aks-control-plane)
- [AKS: upgrade the node OS version](https://learn.microsoft.com/azure/aks/upgrade-os-version)
- [Fleet Manager update orchestration](https://learn.microsoft.com/azure/kubernetes-fleet/update-orchestration)
- [Azure Linux 2.0 on AKS retirement notice (AZ500645)](https://mc.merill.net/message/AZ500645)
- [AKS issue 4988: Azure Linux 2.0 image frozen](https://github.com/Azure/AKS/issues/4988)
- [containerd 2.0 breaking changes](https://github.com/containerd/containerd/blob/main/docs/containerd-2.0.md)
- [Kubernetes v1.34: PSI metrics beta](https://kubernetes.io/blog/2025/09/04/kubernetes-v1-34-introducing-psi-metrics-beta/)
- [Kubernetes v1.36: PSI metrics GA](https://kubernetes.io/blog/2026/05/12/kubernetes-v1-36-psi-metrics-ga/)
- [Understand PSI metrics](https://kubernetes.io/docs/reference/instrumentation/understand-psi-metrics/)
- [Kubernetes releases](https://kubernetes.io/releases/)
- [Azure Linux support cycle](https://learn.microsoft.com/en-us/azure/azure-linux/support-cycle)
- [AKS Automatic introduction](https://learn.microsoft.com/azure/aks/intro-aks-automatic)
- [AKS deployment safeguards](https://learn.microsoft.com/azure/aks/deployment-safeguards)
- [AKS Automatic managed system node pools](https://learn.microsoft.com/azure/aks/automatic/aks-automatic-managed-system-node-pools-about)
- [Migrate between AKS Automatic and Standard](https://learn.microsoft.com/azure/aks/automatic/aks-automatic-sku-migration)
- [AKS node resource group lockdown](https://learn.microsoft.com/azure/aks/node-resource-group-lockdown)
- [Manage SSH access on AKS nodes](https://learn.microsoft.com/azure/aks/manage-ssh-node-access)
- [Rolling upgrades for AKS node pools](https://learn.microsoft.com/azure/aks/upgrade-aks-node-pools-rolling)
- [AKS upgrade options](https://learn.microsoft.com/azure/aks/upgrade-options)
- [AKS planned maintenance](https://learn.microsoft.com/azure/aks/planned-maintenance)
- [AKS node OS image auto-upgrade](https://learn.microsoft.com/azure/aks/auto-upgrade-node-os-image)
- [AKS node image upgrade](https://learn.microsoft.com/azure/aks/node-image-upgrade)
- [AKS automatic PDB management (preview)](https://learn.microsoft.com/azure/aks/automatic-pod-disruption-budget-management)
- [Built-in Azure Policy definitions for AKS](https://learn.microsoft.com/azure/aks/policy-reference)
- [Azure Policy template: disallow bad PDBs](https://store.policy.core.windows.net/kubernetes/disallowed-bad-pod-disruption-budgets/v2/template.yaml)
- [Windows container considerations on AKS](https://learn.microsoft.com/azure/aks/windows-vs-linux-containers)
- [Windows Server on AKS FAQ](https://learn.microsoft.com/azure/aks/windows-faq)
- [Upgrade the Windows OS version on AKS](https://learn.microsoft.com/azure/aks/upgrade-windows-os)
- [AKS Ubuntu image CIS alignment](https://learn.microsoft.com/azure/aks/cis-ubuntu)
- [AKS Azure Linux CIS benchmark](https://learn.microsoft.com/azure/aks/cis-azure-linux)
- [Defender for Containers sensor with Helm](https://learn.microsoft.com/azure/defender-for-cloud/deploy-helm)
- [Defender for Containers support matrix](https://learn.microsoft.com/azure/defender-for-cloud/support-matrix-defender-for-containers)
- [Compare Container Apps with other container options](https://learn.microsoft.com/azure/container-apps/compare-options)
- [Containers in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/containers)
- [Azure Container Apps billing](https://learn.microsoft.com/azure/container-apps/billing)
- [Azure Container Apps quotas](https://learn.microsoft.com/azure/container-apps/quotas)
- [Kubernetes: configure a PodDisruptionBudget](https://kubernetes.io/docs/tasks/run-application/configure-pdb/)
- [Kubernetes: ValidatingAdmissionPolicy](https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/)
- [Ingress-NGINX update on AKS](https://blog.aks.azure.com/2025/11/13/ingress-nginx-update)
- [AKS legacy CNI and kubenet retirement](https://learn.microsoft.com/azure/aks/concepts-network-legacy-cni)
- [AKS blue-green node pool upgrades (preview)](https://learn.microsoft.com/azure/aks/blue-green-node-pool-upgrade)
- [AKS cluster upgrade options](https://learn.microsoft.com/en-us/azure/aks/upgrade-cluster)
- [How AKS cluster upgrades work](https://learn.microsoft.com/en-us/azure/aks/upgrade-conceptual)
- [Troubleshoot UpgradeFailed from PDB eviction failures](https://learn.microsoft.com/en-us/troubleshoot/azure/azure-kubernetes/create-upgrade-delete/error-code-poddrainfailure)
- [Stateful workload upgrade patterns for AKS](https://learn.microsoft.com/en-us/azure/aks/stateful-workload-upgrades)
- [AKS cluster autoscaler](https://learn.microsoft.com/en-us/azure/aks/cluster-autoscaler)
- [AKS Node Auto Provisioning](https://learn.microsoft.com/en-us/azure/aks/node-auto-provisioning)
- [Artifact Streaming on AKS](https://learn.microsoft.com/en-us/azure/aks/artifact-streaming)
- [KEDA add-on with workload identity on AKS](https://learn.microsoft.com/en-us/azure/aks/keda-workload-identity)
- [Kubernetes: disruptions](https://kubernetes.io/docs/concepts/workloads/pods/disruptions/)
- [Kubernetes: Horizontal Pod Autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/)
- [Kubernetes: pod lifecycle](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [kubectl drain reference](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_drain/)
- [KEDA ScaledObject specification](https://keda.sh/docs/2.20/reference/scaledobject-spec/)
- [KEDA Azure Service Bus scaler](https://keda.sh/docs/2.20/scalers/azure-service-bus/)
- [KEDA Prometheus metrics](https://keda.sh/docs/2.20/integrations/prometheus/)
- [KEDA events reference](https://keda.sh/docs/2.20/reference/events/)
- [KEDA changelog](https://github.com/kedacore/keda/blob/main/CHANGELOG.md)
- [KEDA admission webhooks](https://keda.sh/docs/2.20/concepts/admission-webhooks/)
- [KEDA scaling deployments](https://keda.sh/docs/2.20/concepts/scaling-deployments/)
- [KEDA CPU scaler](https://keda.sh/docs/2.20/scalers/cpu/)
- [KEDA Apache Kafka scaler](https://keda.sh/docs/2.20/scalers/apache-kafka/)
- [KEDA Azure Event Hubs scaler](https://keda.sh/docs/2.20/scalers/azure-event-hub/)
- [KEDA Prometheus scaler](https://keda.sh/docs/2.20/scalers/prometheus/)
- [KEDA source: Event Hubs scaler partition cap](https://github.com/kedacore/keda/blob/main/pkg/scalers/azure_eventhub_scaler.go)
- [KEDA source: Prometheus scaler empty-result handling](https://github.com/kedacore/keda/blob/main/pkg/scalers/prometheus_scaler.go)
- [KEDA source: scale executor and fallback at zero](https://github.com/kedacore/keda/blob/main/pkg/scaling/executor/scale_scaledobjects.go)
- [Kubernetes 1.26 changelog: HPA AmbiguousSelector](https://github.com/kubernetes/kubernetes/blob/master/CHANGELOG/CHANGELOG-1.26.md)
- [Kubernetes: resize container resources in place](https://kubernetes.io/docs/tasks/configure-pod-container/resize-container-resources/)
- [Kubernetes v1.35: in-place pod resize GA](https://kubernetes.io/blog/2025/12/19/kubernetes-v1-35-in-place-pod-resize-ga)
- [Event Hubs features and terminology](https://learn.microsoft.com/azure/event-hubs/event-hubs-features)
- [Event Hubs quotas and limits](https://learn.microsoft.com/azure/event-hubs/event-hubs-quotas)
- [Event Hubs: dynamically add partitions](https://learn.microsoft.com/azure/event-hubs/dynamically-add-partitions)
- [EventProcessorClientOptions (.NET)](https://learn.microsoft.com/dotnet/api/azure.messaging.eventhubs.eventprocessorclientoptions)
- [AKS Vertical Pod Autoscaler](https://learn.microsoft.com/azure/aks/vertical-pod-autoscaler)
- [VPA features: InPlaceOrRecreate](https://github.com/kubernetes/autoscaler/blob/master/vertical-pod-autoscaler/docs/features.md)
- [Kube Startup CPU Boost](https://github.com/google/kube-startup-cpu-boost)
- [AKS NAP node pools](https://learn.microsoft.com/azure/aks/node-auto-provisioning-node-pools)
- [AKS NAP disruption policies](https://learn.microsoft.com/azure/aks/node-auto-provisioning-disruption)
- [Karpenter disruption](https://karpenter.sh/docs/concepts/disruption/)
- [Karpenter scheduling](https://karpenter.sh/docs/concepts/scheduling/)
- [AKS cost analysis add-on](https://learn.microsoft.com/azure/aks/cost-analysis)
- [Configure AKSNodeClass resources for NAP](https://learn.microsoft.com/en-us/azure/aks/node-auto-provisioning-aksnodeclass)
- [Networking configurations for NAP](https://learn.microsoft.com/en-us/azure/aks/node-auto-provisioning-networking)
- [Enable or disable NAP, and NAP monitoring](https://learn.microsoft.com/en-us/azure/aks/use-node-auto-provisioning)
- [Migrate from cluster autoscaler to NAP](https://learn.microsoft.com/en-us/azure/aks/migrate-from-autoscaler-to-node-auto-provisioning)
- [Use Confidential VMs in AKS](https://learn.microsoft.com/en-us/azure/aks/use-cvm)
- [Azure CNI Powered by Cilium](https://learn.microsoft.com/en-us/azure/aks/azure-cni-powered-by-cilium)
- [Configure dual-stack networking in AKS](https://learn.microsoft.com/en-us/azure/aks/configure-dual-stack)
- [Azure CNI Overlay (dual-stack with Windows preview)](https://learn.microsoft.com/azure/aks/azure-cni-overlay)
- [GA: Azure CNI Overlay dual-stack in AKS (Linux only)](https://azure.microsoft.com/updates/generally-available-azure-cni-overlay-dual-stack-support-in-aks-linux-only/)
- [Add an Azure Spot node pool to AKS](https://learn.microsoft.com/azure/aks/spot-node-pool)
- [Delivering web applications over IPv6 (Azure Networking blog)](https://techcommunity.microsoft.com/blog/azurenetworkingblog/delivering-web-applications-over-ipv6/4469638)
- [Karpenter NodePools](https://karpenter.sh/docs/concepts/nodepools/)
- [Pod topology spread constraints](https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/)
- [KEP-3960 Pod lifecycle sleep action](https://www.kubernetes.dev/resources/keps/3960/)
- [Update Azure CNI IPAM mode and data plane](https://learn.microsoft.com/en-us/azure/aks/update-azure-cni)
- [IP address planning in AKS](https://learn.microsoft.com/en-us/azure/aks/concepts-network-ip-address-planning)
- [Azure CNI Pod Subnet: dynamic IP allocation](https://learn.microsoft.com/en-us/azure/aks/configure-azure-cni-dynamic-ip-allocation)
- [Azure CNI Overlay overview](https://learn.microsoft.com/en-us/azure/aks/concepts-network-azure-cni-overlay)
- [Configure kubenet networking](https://learn.microsoft.com/en-us/azure/aks/configure-kubenet)
- [Add, change, or delete a subnet](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-manage-subnet)
- [Configure Static Egress Gateway in AKS](https://learn.microsoft.com/en-us/azure/aks/configure-static-egress-gateway)
- [Network policies in AKS](https://learn.microsoft.com/en-us/azure/aks/use-network-policies)
- [Advanced Container Networking Services overview](https://learn.microsoft.com/en-us/azure/aks/advanced-container-networking-services-overview)
- [ACNS FQDN filtering](https://learn.microsoft.com/en-us/azure/aks/container-network-security-fqdn-filtering-concepts)
- [Azure Firewall FQDN filtering in network rules](https://learn.microsoft.com/en-us/azure/firewall/fqdn-filtering-network-rules)
- [Istio add-on egress gateway for AKS](https://learn.microsoft.com/en-us/azure/aks/istio-deploy-egress)
- [Configure kube-proxy on AKS (preview)](https://learn.microsoft.com/en-us/azure/aks/configure-kube-proxy)
- [Kubernetes: Virtual IPs and Service Proxies](https://kubernetes.io/docs/reference/networking/virtual-ips/)
- [Kubernetes blog: NFTables mode for kube-proxy](https://kubernetes.io/blog/2025/02/28/nftables-kube-proxy/)
- [Kubernetes blog: Scheduling the removal of the kube-proxy IPVS backend](https://kubernetes.io/blog/2026/11/16/ipvs-removal/)
- [Cilium: Kubernetes without kube-proxy](https://docs.cilium.io/en/stable/network/kubernetes/kubeproxy-free/)
- [AKS: Configure LocalDNS](https://learn.microsoft.com/en-us/azure/aks/localdns-custom)
- [AKS: DNS concepts and LocalDNS](https://learn.microsoft.com/en-us/azure/aks/dns-concepts)
- [AKS: Autoscale CoreDNS](https://learn.microsoft.com/azure/aks/coredns-autoscale)
- [AKS: Troubleshoot DNS failures in real time (Inspektor Gadget)](https://learn.microsoft.com/en-us/troubleshoot/azure/azure-kubernetes/connectivity/dns/troubleshoot-dns-failures-across-an-aks-cluster-in-real-time)
- [Azure subscription and service limits: Azure-provided DNS resolver VM limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Azure VNet name resolution and DNS client retries](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-name-resolution-for-vms-and-role-instances)
- [Kubernetes: NodeLocal DNSCache](https://kubernetes.io/docs/tasks/administer-cluster/nodelocaldns/)
- [AKS: Outbound types](https://learn.microsoft.com/en-us/azure/aks/egress-outboundtype)
- [Azure: Default outbound access and private subnets](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access)
- [AKS: Outbound network and FQDN rules](https://learn.microsoft.com/en-us/azure/aks/outbound-rules-control-egress)
- [AKS: Internal load balancer and subnet annotation](https://learn.microsoft.com/en-us/azure/aks/internal-lb)
- [Application Gateway for Containers: container networking and /24 subnet](https://learn.microsoft.com/en-us/azure/application-gateway/for-containers/container-networking)
- [AKS: App routing with Gateway API (limitations)](https://learn.microsoft.com/en-us/azure/aks/app-routing-gateway-api)
- [AKS: Migrate app routing NGINX to Gateway API](https://learn.microsoft.com/en-us/azure/aks/app-routing-nginx-to-gateway-api-migration)
- [AKS: Managed Gateway API CRDs (standard channel only)](https://learn.microsoft.com/en-us/azure/aks/managed-gateway-api)
- [Tech Community: App routing's next chapter, Gateway API with Istio](https://techcommunity.microsoft.com/blog/appsonazureblog/aks-app-routings-next-chapter-gateway-api-with-istio/4512729)
- [ingress2gateway (kubernetes-sigs)](https://github.com/kubernetes-sigs/ingress2gateway)
- [Kubernetes blog: Ingress-NGINX retirement](https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/)
- [Kubernetes blog: Ingress-NGINX CVE-2025-1974](https://kubernetes.io/blog/2025/03/24/ingress-nginx-cve-2025-1974/)
- [Ingress-NGINX annotations (rate limits per replica, affinity)](https://kubernetes.github.io/ingress-nginx/user-guide/nginx-configuration/annotations/)
- [Ingress-NGINX path matching (use-regex applies to the whole host)](https://kubernetes.github.io/ingress-nginx/user-guide/ingress-path-matching/)
- [Gateway API GEP-1619: Session Persistence](https://gateway-api.sigs.k8s.io/geps/gep-1619/)
- [Gateway API: HTTP redirects and rewrites](https://gateway-api.sigs.k8s.io/guides/http-redirect-rewrite/)
- [Application Gateway for Containers: session affinity](https://learn.microsoft.com/en-us/azure/application-gateway/for-containers/session-affinity)
- [Application Gateway for Containers: WAF](https://learn.microsoft.com/azure/application-gateway/for-containers/web-application-firewall)
- [Front Door WAF rate limiting](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-rate-limit)
- [APIM rate-limit-by-key policy](https://learn.microsoft.com/en-us/azure/api-management/rate-limit-by-key-policy)
- [AKS: Azure DNS and Key Vault TLS with app routing Gateway API](https://learn.microsoft.com/en-us/azure/aks/app-routing-gateway-api-dns-tls)
- [AKS: Istio add-on Gateway API (customisation allow lists)](https://learn.microsoft.com/en-us/azure/aks/istio-gateway-api)
- [AKS: Istio-based service mesh add-on (limitations, no ambient)](https://learn.microsoft.com/en-us/azure/aks/istio-about)
- [AKS: Istio add-on native sidecar mode](https://learn.microsoft.com/en-us/azure/aks/istio-native-sidecar)
- [AKS: Istio add-on support policy and release calendar](https://learn.microsoft.com/en-us/azure/aks/istio-support-policy)
- [AKS: Istio add-on MeshConfig allowed and supported fields](https://learn.microsoft.com/en-us/azure/aks/istio-meshconfig)
- [AKS: Public Standard Load Balancer (one frontend IP per Service)](https://learn.microsoft.com/en-us/azure/aks/load-balancer-standard)
- [Application Gateway for Containers overview](https://learn.microsoft.com/en-us/azure/application-gateway/for-containers/overview)
- [Application Gateway for Containers: frontend mTLS with Gateway API](https://learn.microsoft.com/en-us/azure/application-gateway/for-containers/how-to-frontend-mtls-gateway-api)
- [Azure Front Door: mutual TLS authentication](https://learn.microsoft.com/en-us/azure/frontdoor/mutual-tls)
- [Azure Load Balancer health probes (probe-down behaviour)](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-custom-probe-overview)
- [Azure Load Balancer TCP reset and idle timeout](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-tcp-reset)
- [Azure SignalR Service: graceful server shutdown](https://learn.microsoft.com/en-us/azure/azure-signalr/server-graceful-shutdown)
- [ACNS: Cilium mTLS encryption (preview)](https://learn.microsoft.com/en-us/azure/aks/container-network-security-cilium-mutual-tls-concepts)
- [ACNS: WireGuard encryption](https://learn.microsoft.com/en-us/azure/aks/container-network-security-wireguard-encryption-concepts)
- [Gateway API v1.5 implementation conformance (Istio row)](https://gateway-api.sigs.k8s.io/implementations/v1.5/)
- [Gateway API GEP-1713: ListenerSet](https://gateway-api.sigs.k8s.io/geps/gep-1713/)
- [Kubernetes: Sidecar containers](https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/)
- [Kubernetes v1.33 release (native sidecars stable)](https://kubernetes.io/blog/2025/04/23/kubernetes-v1-33-release/)
- [Istio: Kubernetes native sidecars in Istio](https://istio.io/latest/blog/2023/native-sidecars/)
- [Istio 1.27 upgrade notes (native sidecars by default)](https://istio.io/latest/news/releases/1.27.x/announcing-1.27/upgrade-notes/)
- [Istio 1.27 change notes](https://istio.io/latest/news/releases/1.27.x/announcing-1.27/change-notes/)
- [Istio: Resource annotations](https://istio.io/latest/docs/reference/config/annotations/)
- [Istio: MeshConfig and ProxyConfig reference](https://istio.io/latest/docs/reference/config/istio.mesh.v1alpha1/)
- [Istio: pilot-agent environment variables](https://istio.io/latest/docs/reference/commands/pilot-agent/)
- [Istio: Sidecar resource](https://istio.io/latest/docs/reference/config/networking/sidecar/)
- [Istio: Performance and scalability](https://istio.io/latest/docs/ops/deployment/performance-and-scalability/)
- [Istio: Ambient mode overview](https://istio.io/latest/docs/ambient/overview/)
- [Istio: Ambient mode reaches GA in 1.24](https://istio.io/latest/blog/2024/ambient-reaches-ga/)
- [Linkerd: Announcing Linkerd 2.15](https://linkerd.io/2024/02/21/announcing-linkerd-2.15/index.html)
- [Let's Encrypt rate limits](https://letsencrypt.org/docs/rate-limits/)
- [Istio: mutual TLS migration](https://istio.io/latest/docs/tasks/security/authentication/mtls-migration/)
- [Istio security concepts: peer authentication modes](https://istio.io/latest/docs/concepts/security/)
- [Istio PeerAuthentication reference](https://istio.io/latest/docs/reference/config/security/peer_authentication/)
- [Istio standard metrics](https://istio.io/latest/docs/reference/config/metrics/)
- [Istio: health checking of services under mTLS](https://istio.io/latest/docs/ops/configuration/mesh/app-health-check/)
- [Istio locality load balancing](https://istio.io/latest/docs/tasks/traffic-management/locality-load-balancing/)
- [Istio locality failover task](https://istio.io/latest/docs/tasks/traffic-management/locality-load-balancing/failover/)
- [Istio DestinationRule reference](https://istio.io/latest/docs/reference/config/networking/destination-rule/)
- [Istio multicluster traffic management (clusterLocal)](https://istio.io/latest/docs/ops/configuration/traffic-management/multicluster/)
- [Envoy priority levels and overprovisioning factor](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/priority)
- [Envoy outlier detection](https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/outlier)
- [Deploy the AKS Istio add-on](https://learn.microsoft.com/azure/aks/istio-deploy-addon)
- [Scaling in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/scale-app)
- [Reducing cold-start time on Azure Container Apps](https://learn.microsoft.com/azure/container-apps/cold-start)
- [Configure time-based scaling in Azure Container Apps](https://techcommunity.microsoft.com/blog/appsonazureblog/configure-time-based-scaling-in-azure-container-apps/4398327)
- [Workload profiles in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/workload-profiles-overview)
- [Serverless GPUs in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/gpu-serverless-overview)
- [Application lifecycle management in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/application-lifecycle-management)
- [Microsoft.App containerApps template reference](https://learn.microsoft.com/azure/templates/microsoft.app/containerapps)
- [Graceful shutdown on Java Container Apps (sample)](https://azure-samples.github.io/java-on-aca/docs/10_lab_reliable_application/1001.html)
- [Dapr in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/dapr-overview)
- [Configure Dapr on a container app](https://learn.microsoft.com/azure/container-apps/enable-dapr)
- [Dapr arguments and annotations](https://docs.dapr.io/reference/arguments-annotations-overview/)
- [Dapr shutdown API](https://docs.dapr.io/reference/api/shutdown_api/)
- [Dapr Azure Service Bus topics component](https://docs.dapr.io/reference/components-reference/supported-pubsub/setup-azure-servicebus-topics/)
- [Container Apps revisions and revision modes](https://learn.microsoft.com/en-us/azure/container-apps/revisions)
- [Container Apps traffic splitting](https://learn.microsoft.com/en-us/azure/container-apps/traffic-splitting)
- [Blue-green deployment in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/blue-green-deployment)
- [Container Apps health probes](https://learn.microsoft.com/en-us/azure/container-apps/health-probes)
- [Container Apps metrics](https://learn.microsoft.com/en-us/azure/container-apps/metrics)
- [az containerapp revision CLI reference](https://learn.microsoft.com/en-us/cli/azure/containerapp/revision)
- [Container Apps built-in environment variables](https://learn.microsoft.com/en-us/azure/container-apps/environment-variables)
- [Manage secrets in Container Apps (Key Vault references, listSecrets roles)](https://learn.microsoft.com/en-us/azure/container-apps/manage-secrets)
- [Managed identities in Container Apps (identity availability)](https://learn.microsoft.com/en-us/azure/container-apps/managed-identity)
- [Connect to a container console](https://learn.microsoft.com/en-us/azure/container-apps/container-console)
- [Container debug console](https://learn.microsoft.com/en-us/azure/container-apps/container-debug-console)
- [Container Apps REST API: Get Auth Token](https://learn.microsoft.com/en-us/rest/api/resource-manager/containerapps/container-apps/get-auth-token)
- [Azure CLI source: containerapp exec uses getAuthToken](https://github.com/Azure/azure-cli/blob/dev/src/azure-cli/azure/cli/command_modules/containerapp/_ssh_utils.py)
- [Container Apps with managed identity to PostgreSQL (tutorial)](https://learn.microsoft.com/en-us/azure/container-apps/tutorial-java-quarkus-connect-managed-identity-postgresql-database)
- [Service Connector passwordless connections](https://learn.microsoft.com/en-us/azure/service-connector/tutorial-passwordless)
- [Jobs in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/jobs)
- [az containerapp job CLI reference](https://learn.microsoft.com/en-us/cli/azure/containerapp/job)
- [Ingress in Container Apps (external vs internal)](https://learn.microsoft.com/en-us/azure/container-apps/ingress-overview)
- [Networking in a Container Apps environment (public network access)](https://learn.microsoft.com/en-us/azure/container-apps/networking)
- [Container Apps IP ingress restrictions](https://learn.microsoft.com/en-us/azure/container-apps/ip-restrictions)
- [Built-in Azure Policy definitions for Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/policy-reference)
- [Azure Policy source: Container Apps environment should disable public network access](https://github.com/Azure/azure-policy/blob/master/built-in-policies/policyDefinitions/Container%20Apps/EnvironmentInternal_Audit.json)
- [Azure Policy source: Container Apps should disable external network access](https://github.com/Azure/azure-policy/blob/master/built-in-policies/policyDefinitions/Container%20Apps/ContainerAppInternal_Audit.json)
- [Container Apps environment ingress and peer-to-peer encryption](https://learn.microsoft.com/en-us/azure/container-apps/ingress-environment-configuration)
- [Use mTLS in Container Apps (client certificates)](https://learn.microsoft.com/en-us/azure/container-apps/mtls)
