---
title: Module 2 answers · Kubernetes (AKS) & Container Orchestration (Q51–Q100)
track: Solution Architect Interview Encyclopedia
date: 2026-12-06
summary: Full architectural answers to the Module 2 scenarios on AKS node pools, upgrades, disruption budgets, autoscaling, pod networking, ingress and Azure Container Apps, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 2 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover AKS node pools, upgrades and disruption budgets; autoscaling with KEDA and Node Auto Provisioning; pod networking; ingress, Gateway API and service mesh; and Azure Container Apps.

**Answers so far: Q51–Q85.** Q86–Q100 follow in the next batch. You can see all the remaining titles in [Index Part 1](#sa-index-1/h-module-2-kubernetes-aks-container-orchestration-q51-q100). Module 1 (compute and serverless) is answered in full in [Module 1 answers](#sa-m01).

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
3. **Add partitions, which means changing tier.** Size them as the larger of ingress ÷ ~1 MB/s and egress ÷ ~2 MB/s per partition (Learn's Standard starting point), then load-test.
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

> **Coming next:** Q86–Q92 finish this section, then Azure Container Apps (Q93–Q100).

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
