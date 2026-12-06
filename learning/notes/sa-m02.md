---
title: Module 2 answers · Kubernetes (AKS) & Container Orchestration (Q51–Q100)
track: Solution Architect Interview Encyclopedia
date: 2026-12-06
summary: Full architectural answers to the Module 2 scenarios on AKS node pools, upgrades, disruption budgets, autoscaling, pod networking, ingress and Azure Container Apps, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 2 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover AKS node pools, upgrades and disruption budgets; autoscaling with KEDA and Node Auto Provisioning; pod networking; ingress, Gateway API and service mesh; and Azure Container Apps.

**Answers so far: Q51–Q65.** Q66–Q85 follow in the next batch. You can see all the remaining titles in [Index Part 1](#sa-index-1/h-module-2-kubernetes-aks-container-orchestration-q51-q100). Module 1 (compute and serverless) is answered in full in [Module 1 answers](#sa-m01).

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

> **Coming next:** Q66–Q75 finish this section, then pod networking, ingress and Container Apps.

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
