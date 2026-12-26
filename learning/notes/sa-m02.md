---
title: Module 2 answers · Kubernetes (AKS) & Container Orchestration (Q51–Q100)
track: Solution Architect Interview Encyclopedia
date: 2026-12-06
summary: Full architectural answers to the Module 2 scenarios on AKS node pools, upgrades, disruption budgets, autoscaling, pod networking, ingress and Azure Container Apps, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

This page answers 50 interview cases about running containers on Azure. They matter because small cluster settings can decide whether apps stay up during scaling and upgrades.

## Learning objectives

After reading this page, you'll be able to:

- Explain how node pools, disruption budgets and upgrades affect each other
- Find the slow step or wrong signal in a pod or node autoscaling setup
- Choose a networking and ingress design for an AKS cluster
- Decide when Azure Container Apps fits, and when AKS is better

## In short

This page holds the full answers to Module 2 of the [Solution Architect Interview Encyclopedia](#sa-index-1).

The questions cover:

- AKS node pools (groups of servers), upgrades and disruption budgets.
- Autoscaling with KEDA and Node Auto Provisioning.
- Pod networking.
- Ingress (incoming traffic), Gateway API and service mesh.
- Azure Container Apps.

**All 50 answers are here: Q51–Q100.** The titles are also listed in [Index Part 1](#sa-index-1/h-module-2-kubernetes-aks-container-orchestration-q51-q100). The next module continues in [Module 3 answers](#sa-m03). Module 1 (compute and serverless) is answered in full in [Module 1 answers](#sa-m01).

We checked product behaviour, settings and limits against Microsoft Learn, kubernetes.io and the KEDA docs in December 2026. The pages we used are listed under Sources. Anything we could not confirm is marked "check the current docs" or "shape only". All companies and numbers in the scenarios are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening. The hidden limit or link. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the damage. Then the lasting fix. Then the guardrail (a rule that stops it happening again). It gives the exact Azure settings, and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose differently. |
| **Follow-up** | The bar-raiser's (the tough interviewer's) next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, in order. Spend 30 seconds on trade-offs. Interviewers notice when you suggest a bigger server size (SKU) before you name the real limit.

## Node pools, upgrades and disruption budgets (Q51–Q62)

AKS runs your containers in **pods**, on servers called **nodes**, grouped into **node pools**. These cases cover sharing those pools and upgrading them safely.

### Q51. Payment p99 spikes on a shared pool

> **Scenario.** A global ticket-selling site runs payment APIs and nightly re-pricing jobs on one shared user node pool (group of servers). Every evening, payment p99 jumps from 180 ms to 4 s. Yet every pod has the CPU it requested. What are they really fighting over? How do you redesign pools, taints and limits?

> **The idea:** A CPU request reserves a share of a node. It doesn't protect memory, disk or network from neighbours. So pods can get their CPU and still be slowed by other work.

#### Architectural answer

**1. Root cause / core challenge**

A CPU request (the CPU a pod asks for) does only two things:

- It reserves room when the pod is scheduled (placed on a node).
- It sets the pod's cgroup weight (its share) when the CPU is busy.

"Requests are met" only proves that the payments pods get their share of CPU time. It tells you nothing about the other resources that the re-pricing jobs use up on the same nodes (servers):

- **CPU limits and CFS throttling (the Linux CPU scheduler pausing you).** A payments container may have a CPU limit. Then the kernel (the core of the operating system) gives it a fixed CPU quota in each 100 ms period.
  - Under batch load, each request runs slower, because caches are cold and cores are busy.
  - So it uses up its quota earlier in the period. Then it is paused until the next period.
  - A few 50–80 ms pauses per request turn 180 ms into seconds.
- **Shared hardware that no request covers.** Examples are L3 cache and memory bandwidth. Others are the node's network card (NIC) bandwidth and its conntrack table (the list of open connections). Another is the OS disk's IOPS cap (limit on disk operations per second).
  - Batch jobs that stream data and write temporary files to `emptyDir` share that disk.
  - containerd (the program that runs containers) writes every container's stdout log to the same disk.
- **Memory reclaim.** Batch fills the page cache (memory used to hold file data). The kernel frees memory under pressure, and payment threads stall while it does this.
- **Node agents.** kubelet (the Kubernetes agent on each node) and containerd compete for CPU. So health probes time out, and pods drop in and out of the service list.

To prove it, compare the evening period with a quiet hour:

- **Throttle ratio** for each payments container: `rate(container_cpu_cfs_throttled_periods_total[5m]) / rate(container_cpu_cfs_periods_total[5m])`.
- **Pressure stall information (PSI, how long tasks wait).** The kubelet's PSI metrics (beta in 1.34, GA in 1.36) show CPU, memory and I/O waiting for each container. Check the exact metric names on your node's `/metrics/cadvisor` scrape.
- **Disk.** The OS disk IOPS consumed percentage of the scale set (the group of VMs behind the pool), in Azure Monitor.
- **Placement.** Count batch pods on each node, and plot p99 for each node. The slow pods are on the busy nodes.

**2. Production architectural fix**

1. **Tonight: move batch off the shared nodes.**
   - Add a batch pool with its own taint (a mark that keeps other pods away).
   - Give the re-pricing CronJobs (scheduled jobs) a matching toleration (permission to run there) and a *required* node affinity (a rule that says which nodes to use).
   - A toleration alone only *allows* a pod onto a node. Affinity *keeps* it there.
2. **Give payments its own pool.**
   - Taint it `workload=payments:NoSchedule` and label it.
   - Spread it over three zones.
   - Set autoscaler limits that cover the evening peak.
   - Payments Deployments tolerate the taint and require the label.
3. **Fix the QoS (quality of service class) of payments.**
   - Set requests equal to limits for CPU and memory. This makes the pods Guaranteed. They have the lowest OOM (out of memory) score, so they are removed last.
   - You can also use whole-CPU requests with the kubelet's static CPU manager policy. You set it through AKS custom node configuration (shape only — check the current docs). Then each pod gets its own cores, and no neighbour disturbs the cache on those cores.
4. **Run batch on Spot (cheap VMs that Azure can take back).**
   - AKS adds the taint `kubernetes.azure.com/scalesetpriority=spot:NoSchedule` to Spot pools. So batch pods must tolerate it, as well as `workload=batch`.
   - Make the jobs save their progress (checkpoint) and retry, because Spot nodes can be evicted (removed).
5. **Priorities and caps.**
   - A high PriorityClass for payments.
   - A low one for batch with `preemptionPolicy: Never`, so batch never pushes other pods out.
   - In the batch namespace: a ResourceQuota (total cap), a LimitRange with default requests, and `concurrencyPolicy: Forbid` on the CronJobs.
6. **Disk.**
   - Use ephemeral OS disks (disks on the VM's own local storage) on both pools. The VM size must have a large enough cache or temp disk.
   - Put batch temporary data on a generic ephemeral volume backed by a managed disk, not on the OS disk.
7. **Guardrails.**
   - An admission policy (a check when objects are created) rejects pods without requests. Use Azure Policy for AKS or a `ValidatingAdmissionPolicy`.
   - It also rejects pods in the batch namespace that lack the batch toleration and affinity.
   - Alert on throttle ratio and PSI for payments, together with the p99 SLO (target) burn rate (how fast you use up the allowed errors).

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
| Dedicated payments pool | Removes the noisy neighbour | Spare capacity sits idle. More pools to upgrade |
| Guaranteed QoS plus static CPU manager | Steady response times, own cores | Whole-CPU sizing wastes some capacity. A CPU limit throttles short bursts |
| Spot batch pool | Large saving on a job that can wait | Evictions. Jobs must checkpoint |
| Burstable payments with no CPU limit | No throttling at all | Only safe once the pool is dedicated |

Choose differently if payments traffic is small. A shared pool can be enough, with no CPU limits on payments and strict quotas on batch.

#### Follow-up question and quick answer

> **Follow-up:** Why not just remove the CPU limits from payments and keep the shared pool?
>
> **Quick answer:** That removes CFS throttling. It does not remove the fight for cache, memory bandwidth, disk and network card, which requests never covered. You would also lose Guaranteed QoS. So when memory is short, payments could be evicted before a batch pod that stays within its request.

> 🔗 **Go deeper:** [CFS throttling](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle) · [QoS classes](#k8s-pod-lifecycle/h-qos-classes-who-gets-evicted-first) · [Taints, tolerations and node affinity](#k8s-control-plane/h-taints-tolerations-and-node-affinity)

### Q52. Tenant storm starves CoreDNS on one pool

> **Scenario.** A software company's cluster loses CoreDNS and metrics-server for 20 minutes. A customer workload with no taints or tolerations fills the only node pool during a sudden scale-out. What was wrong in the system pool design? How do you protect key add-ons from customer load?

> **The idea:** A system pool only *prefers* system pods unless a **taint** (a "keep out" mark) protects it. Without that fence, customer pods can crowd out add-ons such as CoreDNS.

#### Architectural answer

**1. Root cause / core challenge**

The cluster has a system pool in name only.

- AKS labels system-pool nodes `kubernetes.azure.com/mode: system`.
- The scheduler *prefers* them for system pods. A preference is not a fence.
- There is one pool and no `CriticalAddonsOnly=true:NoSchedule` taint. So CoreDNS (the cluster's DNS server) and metrics-server compete with tenant (customer) pods as equals.

The storm then causes a chain of failures:

1. **Pods with no requests overfill the nodes.** The tenant pods have no requests, so they are BestEffort (the lowest class). To the scheduler they cost nothing. It keeps placing them until it reaches `maxPods`. Real memory use goes far past what the scheduler thinks is free.
2. **The node runs out of memory.** The kernel OOM killer and the kubelet's eviction manager start killing pods. CoreDNS is usually Burstable (the middle class). Under a flood of queries it uses more than it asked for. That puts it high on the list to evict, next to the tenant pods.
3. **The add-ons cannot come back.** Evicted CoreDNS copies stay Pending (waiting for a node), because every node is full. The cluster autoscaler needs minutes to add nodes. The tenant's pods race for those new nodes.
4. **The outage feeds itself.** With metrics-server down, the HPA (Horizontal Pod Autoscaler) cannot see anything. DNS failures make every client retry, which adds load. A few autoscaler cycles plus image downloads take about twenty minutes.

To prove it:

- `kubectl get events -n kube-system` shows `Evicted`, `OOMKilling` and `FailedScheduling` events for the CoreDNS and metrics-server pods.
- `kubectl describe node` shows `MemoryPressure`.
- `kubectl get pods -A -o custom-columns=NS:.metadata.namespace,QOS:.status.qosClass` shows many BestEffort pods in the tenant namespace.
- Check which priority CoreDNS really runs with (`.spec.template.spec.priorityClassName`). Do not assume it.

**2. Production architectural fix**

1. **Add a dedicated system pool now.**
   - Mode System, three nodes across zones, tainted `CriticalAddonsOnly=true:NoSchedule`.
   - Microsoft Learn says at least two nodes, and recommends three for production.
   - The VM needs at least 4 vCPUs and 4 GB of memory. B-series sizes are not supported.
   - For large clusters with several CoreDNS copies and add-ons, Learn recommends three nodes of 8 vCPUs or two of 16.
2. **Move the add-ons yourself.**
   - Adding a system pool does not move system pods that are already running.
   - Switch the old pool to User mode.
   - Then restart the add-on Deployments. They move to the tainted nodes, because they tolerate the taint.
3. **Limit tenants with namespace guardrails.**
   - A LimitRange with default requests and limits.
   - A ResourceQuota on `requests.cpu`, `requests.memory` and `pods`.
   - Once a namespace has a compute quota, a pod without requests is rejected, unless a LimitRange gives the defaults. So a storm of pods with no requests stops at the door.
4. **Set priorities.** A tenant PriorityClass with a low value is the default for tenant namespaces. A ResourceQuota `scopeSelector` gives tenants zero quota for the `system-*` classes.
5. **Keep noisy tenants apart.** Give large tenants their own tainted user pools, each with autoscaler limits. Then one tenant's storm only grows its own pool.
6. **Guardrails.**
   - An admission policy refuses tolerations for `CriticalAddonsOnly` outside `kube-system`.
   - Alert on kube-system restarts, Pending pods and DNS error rate.
   - Keep CoreDNS's copy autoscaling as AKS ships it. Check the current docs before you tune it.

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
- **Harder for tenants.** Quotas reject deployments that worked yesterday. Ship LimitRange defaults first, then enforce the quota.
- **Taint discipline.** A tainted system pool cannot take extra pods from elsewhere. So set its autoscaler limits for add-on growth, not tenant growth.
- **When to choose differently.** A small dev cluster with one tenant can live with one pool and no taint. A production cluster with many tenants cannot.

#### Follow-up question and quick answer

> **Follow-up:** A tenant's DaemonSet (one pod on every node) now fails to run on the system nodes. They say they need it there to send logs. What do you do?
>
> **Quick answer:** Agents owned by the platform team, such as log senders and security sensors, get the `CriticalAddonsOnly` toleration. It goes in a reviewed manifest that the platform team owns. Tenant DaemonSets never get it. Tenants get their logs through the platform's agent, and the admission policy keeps the toleration out of tenant namespaces.

> 🔗 **Go deeper:** [System and user node pools](#k8s-control-plane/h-system-and-user-node-pools) · [Priority classes, limits and quotas](#k8s-control-plane/h-2-priority-classes-limits-and-quotas-for-every-namespace) · [Namespace guardrails](#k8s-pod-lifecycle/h-3-namespace-guardrails-defaults-so-nobody-ships-nothing)

### Q53. Azure Linux 2.0 pools cannot scale out

> **Scenario.** An insurer adds nodes at 02:00 during month-end claims work. It fails with an image-not-found error, though nothing was deployed for weeks. The pool still runs Azure Linux 2.0. What is the root cause? How do you move 14 pools without a change freeze?

> **The idea:** A node image is the system that new nodes start from. When a version is retired and its image removed, scaling fails, even if you changed nothing.

#### Architectural answer

**1. Root cause / core challenge**

Nothing changed in the cluster. The platform under it changed.

- **The retirement.** AKS support for Azure Linux 2.0 ended on 30 November 2025. Its node image was frozen at `202512.06.0`.
- **The image removal.** The Azure Updates retirement notice set the image removal for 31 March 2026. It said "This will cause scaling operations to fail". A current AKS OS-version page gives 31 October 2026. Either way, the date has passed.
- **Why it broke at 02:00.** To scale out, AKS must build a new VM from the node image. At month-end, the cluster autoscaler asked for nodes for the first time in weeks. The image was gone.

There is a hidden trap: **you can no longer replace any existing 2.0 node**. Reimage, repair and scale all need the same image. So every hardware fault or eviction makes the pool smaller for good.

Why is the pool still on 2.0?

- The `AzureLinux` OS SKU (OS choice) means 2.0 on Kubernetes 1.27–1.31, and 3.0 from 1.32.
- So these pools are on 1.31 or older.
- The control plane (the cluster's management part) may be up to three minor versions ahead. Nobody upgraded the pools themselves.

To prove it:

- List `osSku`, `orchestratorVersion` and `nodeImageVersion` for every pool (snippet below).
- Read the autoscaler's events about failed scale-up.
- Check the cluster's Service Health retirement notices.

**2. Production architectural fix**

1. **Tonight: go around the dead pool.** Add a new Azure Linux 3.0 pool with the same labels and taints. The Pending claims pods can then run there. Creating a pool does not need the removed image.
   - `--os-sku AzureLinux3` is supported on Kubernetes 1.28–1.36.
   - On 1.32 or later, plain `AzureLinux` already gives you 3.0.
2. **List and rank the 14 pools.** Use three tiers:
   - Tier 3: dev and test pools.
   - Tier 2: stateless and batch pools.
   - Tier 1: claims, payments and stateful pools (pools that hold data).

   Ranking is how you avoid a change freeze. Every wave is small, can be undone, and fits in a normal maintenance window.
3. **Choose a method for each pool.**
   - **Tiers 3 and 2: change the OS SKU in place.** `az aks nodepool update --os-sku AzureLinux3` reimages the pool to the matching 3.0 image. It does this without a Kubernetes upgrade.
     - Set the upgrade settings first. Set max surge (extra nodes during the upgrade; 33% is a sensible default for production). Set drain timeout and node soak time (a wait after each node).
     - Check that each PDB (Pod Disruption Budget) allows at least one disruption.
   - **Tier 1: blue/green pools.** Add a 3.0 pool. Cordon the 2.0 nodes (stop new pods going there). Drain them (move pods off) slowly while you watch claims SLOs. Then delete the old pool. To go back, uncordon the old nodes. This only works while they still exist.
   - **Pools you were upgrading anyway:** upgrade them to 1.32 or later with the `AzureLinux` SKU. The OS moves with them.
4. **Test what really changes.** Azure Linux 3.0 has a newer kernel and containerd 2.x (2.0 on AKS 1.35; 2.2 on 1.36 and 1.37). First run the image smoke tests (quick basic tests) on a canary (small trial) 3.0 pool. [Q55](#sa-m02/h-q55-crash-loops-on-ubuntu-24-04-with-containerd-2) covers what containerd 2 breaks.
5. **Plan the waves.** Run them in planned maintenance windows during normal weeks, never in month-end week:
   - Week 1: tier 3.
   - Week 2: tier 2.
   - Weeks 3–4: tier 1, one pool per night.
6. **Guardrails.**
   - Use the `AzureLinux` SKU without a version number, so the OS moves with Kubernetes upgrades.
   - Turn on a node OS upgrade channel.
   - Run a weekly Resource Graph report of node pool version and image age.
   - Send Service Health retirement notices to the platform on-call engineer, not to a shared mailbox.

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
| In-place OS SKU update | One command. Keeps the pool name and settings | To go back you reimage again. Needs surge quota |
| Blue/green pool | Slow, controlled drain. Quick switch back while old nodes live | Double capacity for days. Manifests must target new labels |
| Kubernetes upgrade to 1.32 or later | OS and version move together | Two changes at once, so it is harder to tell which one broke things |

Choose blue/green where a bad reimage would break a claims SLA (service promise). Choose in place everywhere else.

#### Follow-up question and quick answer

> **Follow-up:** The platform team knows Ubuntu better. Why not move all 14 pools to Ubuntu instead?
>
> **Quick answer:** `az aks nodepool update` can switch between supported Linux SKUs. But Ubuntu changes more: the packages, the kernel line and the security hardening baseline are all different. Moving from 2.0 to 3.0 is the smallest change that ends the outage risk. Choose the OS later, as a separate decision with its own tests.

> 🔗 **Go deeper:** [Planned maintenance, surge and upgrades](#k8s-control-plane/h-6-planned-maintenance-surge-and-upgrades) · [PodDisruptionBudgets](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) · [az aks node pool commands](#k8s-cheatsheet/h-node-pools)

### Q54. Forty clusters past 1.34 standard support

> **Scenario.** A UK retail bank still runs 40 AKS clusters on 1.34 after its standard support ended. The regulator allows one change window a month. Do you buy Premium tier LTS, try to jump straight to 1.37, or plan staged Fleet Manager update runs? In what order do you do it?

> **The idea:** Kubernetes versions have a support end date. Falling behind means no fixes. You must plan how many version steps fit into your change windows.

#### Architectural answer

**1. Root cause / core challenge**

The limit here is simple maths, not tools.

- **Where 1.34 stands.** It reached end of life in November 2026. The newest GA (generally available) version is 1.37. So 1.34 is now N-3 (three versions behind), in *platform support*. That means no Kubernetes bug fixes or security patches, and no new clusters.
- **What happens if the bank waits.** After the 60-day grace period, AKS will upgrade the clusters itself. The calendar plans this for June 2027. Such an upgrade ignores maintenance windows and skips the check for deprecated (old, soon removed) APIs. It can also override PDBs. No regulator will accept that.

The three options affect each other:

- **Jump straight to 1.37 on the standard plan? Not allowed.** A supported cluster without LTS (long-term support) must upgrade one minor version at a time. An unsupported cluster without LTS may only jump to the *lowest* supported community version, which is 1.35.
- **One step at a time: 1.34 → 1.35 → 1.36 → 1.37 = 3 hops.**
  - Total work: 3 hops × 40 clusters = 120 cluster upgrades.
  - Time: at least three windows (Dec, Jan, Feb).
  - There is no month of soak (waiting and watching) between non-production and production.
  - If one window slips, you end on 1.35, which reaches end of life in March 2027.
- **LTS changes the rules.**
  - LTS needs the Premium tier, and you must turn it on.
  - Learn confirms you can turn it on even after community support has ended. Turning it on only changes configuration. There is no reimage.
  - LTS for 1.34 ends in November 2027.
  - An LTS cluster may skip minor versions to a higher LTS version. The version skew (allowed gap, N-3) and validation checks must pass. 1.34 → 1.37 is exactly three minor versions.
  - The catch: for LTS on 1.33 or later, Learn says to first move Ubuntu 22.04 node pools to Ubuntu 24.04. Ubuntu 22.04 is the 1.34 default, so this is a node reimage.
  - Microsoft-managed Calico is not supported with LTS (`LTSUnsupportedAddon`).

So the answer is to use all three options, in this order:

1. Buy LTS as a bridge.
2. Use it to make the 1.34 → 1.37 jump a supported path.
3. Do that jump with Fleet update runs (planned upgrades across many clusters).

**2. Production architectural fix**

1. **Before any window: collect the facts.**
   - List network policy engines, add-ons and OS SKUs.
   - Run `kubent` and the portal's deprecated-API view for 1.35–1.37.
   - Read the AKS table of breaking changes. For example, on 1.37 `ama-metrics` needs secret access for each namespace for `basicAuth` ServiceMonitors.
   - Rebuild staging on 1.37 and run the regression tests (tests that old features still work).
2. **December window (10 non-production clusters).** Move node pools to `--os-sku Ubuntu2404` (supported on 1.32–1.38). Soak. Then turn on Premium plus LTS.
3. **January window (30 production clusters, plus non-production).**
   - Production: Ubuntu 24.04, then LTS. Every cluster is back in support, with up to 11 months of spare time.
   - Non-production in the same window: a Fleet update run, 1.34 LTS → 1.37 LTS.
4. **February window (production to 1.37).** A Fleet update run in these stages:
   - 2 canaries (first trial clusters).
   - An approval step, plus `afterStageWaitInSeconds` for a soak.
   - 12 lower-risk clusters.
   - Another approval step.
   - The 16 most critical clusters.

   Update runs obey each member cluster's planned maintenance window. So the platform enforces the regulator's window. Use `--node-image-selection Consistent`, so every region gets the same node image.
5. **March window: spare.** Use it to retry clusters that failed. Keep `maxAllowedFailures` (preview) at zero for production.
6. **Afterwards.** Community support for 1.37 runs until October 2027. So if Premium costs more than the spare time is worth, you may drop LTS and return to Standard. You cannot drop LTS while a cluster is still on 1.34.
7. **Guardrail.** Set a Fleet auto-upgrade profile on the stable channel, with the same stages and approvals. Then the clusters never fall three versions behind again.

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
| One version at a time, no LTS | No Premium cost | 120 upgrades. No soak. Out of support until December's work is done |
| LTS plus one skip to 1.37 | Supported within one window. 40 upgrades. A month of soak | Premium cost. Three versions of removed APIs tested at once |
| Build new clusters on 1.37 | Clean set of clusters | 40 migrations. DNS and identity work to redo |

Automatic patch upgrades are changes too. Set their planned maintenance schedule to match the regulator's window. Or turn the channel off and patch inside the window.

#### Follow-up question and quick answer

> **Follow-up:** Could Azure still upgrade one of these clusters outside the regulator's window?
>
> **Quick answer:** Yes, if a cluster stays on an unsupported version after the 60-day grace period. AKS starts its own forced upgrades in June 2027, and they ignore maintenance windows. LTS keeps 1.34 supported until November 2027, so those upgrades cannot start on these clusters. Write that in the regulator's risk register (list of known risks).

> 🔗 **Go deeper:** [The upgrade cadence](#k8s-control-plane/h-the-upgrade-cadence) · [Fleet Manager update run](#k8s-control-plane/h-7-fleet-manager-update-run-across-dev-staging-and-production) · [Versions, tiers and dates](#k8s-cheatsheet/h-versions-tiers-and-dates)

### Q55. Crash loops on Ubuntu 24.04 with containerd 2

> **Scenario.** A media streaming service upgrades to 1.37. Now 3% of pods keep crashing on new Ubuntu 24.04 nodes with containerd 2.x. The same images ran fine on 1.35 nodes. Explain how you investigate it, and how a test gate before production would have caught it.

> **The idea:** Your images can stay the same while everything under them changes: the operating system, container runtime and kernel. Test upgrades on real workloads before production.

#### Architectural answer

**1. Root cause / core challenge**

The images did not change. Everything under them did.

| Layer | 1.35 nodes | 1.37 nodes |
|---|---|---|
| OS | Ubuntu 22.04 | Ubuntu 24.04 |
| containerd | 1.7.29 | 2.3.3 |
| runc | 1.3.3 | 1.4.3 |
| Kernel | 22.04 kernel | newer 24.04 kernel |

Only 3% of pods fail. So some images depend on a default setting that has changed. containerd's own 2.0 notes list the likely ones:

- **Limit on open files.** `LimitNOFILE` was removed from the reference `containerd.service`. Containers take the limits (rlimits) of the containerd service. The real soft limit may now be lower. Then streaming servers that hold thousands of connections die with `EMFILE` ("too many open files").
- **io_uring (a fast I/O method in Linux) blocked by seccomp.**
  - seccomp is a filter on which system calls a program may use.
  - `io_uring_setup`, `io_uring_enter` and `io_uring_register` were removed from the default allow list.
  - Pods with `seccompProfile: RuntimeDefault` now get `EPERM` (not permitted). Every pod that meets the restricted Pod Security level must use that setting.
  - I/O libraries that cannot switch to another method crash on start.
- **Removed features that look different.** Docker Schema 1 image downloads are turned off. The v1 runtime shims and the CRI v1alpha2 API are gone. These appear as `ErrImagePull` or node errors, not `CrashLoopBackOff`. So you can rule them out quickly.

The OS may also be the cause. You must confirm this on the node:

- **AppArmor (Linux security rules).** Ubuntu 24.04 made AppArmor stricter for user namespaces without privileges. This can break sandboxed tools, such as headless browsers that make thumbnails.
- **cgroup version.** Check it on both pools with `stat -fc %T /sys/fs/cgroup`. If the old nodes were not `cgroup2fs`, old JVM or .NET runtimes may now read their memory limit wrongly and get OOMKilled.

**2. Production architectural fix**

1. **Find out which pods fail.**
   - List the crash-looping pods with their node.
   - Join that with the node labels `kubernetes.azure.com/os-sku` and node image version, and with the image digest (the image's exact ID).
   - Suppose 100% of the failures are on 24.04 nodes, and the same digests are healthy elsewhere. Then the node is the cause.
2. **Read the error pattern.** `kubectl describe pod` gives the last state and exit code. `kubectl logs --previous` gives the last output.
   - 137 with `OOMKilled` points to memory or cgroups.
   - 139 is a segmentation fault (a memory access crash).
   - Exit code 1 with "too many open files" or "operation not permitted" points to rlimits or seccomp.
3. **Compare the runtime setup.** Run `kubectl debug node/<node> -it --image=<toolbox image>` on both OS versions. Then compare:
   - `systemctl show containerd -p LimitNOFILE`.
   - `/proc/<pid>/limits` for the failing container's process.
   - `crictl inspect` for the seccomp profile.
   - `uname -r`, and the type of cgroup file system.
4. **Run an A/B test, only to find the cause.** In a test namespace, try one of these on the failing image:
   - A Localhost seccomp profile (your own profile file) that adds only the io_uring calls.
   - A higher soft `nofile` limit in the start script (`ulimit -n`, up to the hard limit).

   The change that stops the crash shows you the cause.
5. **Reduce the damage while you fix.** Keep the affected workloads on a pool with `--os-sku Ubuntu2204`. That SKU is supported up to 1.36. A 1.36 pool is within the N-3 skew of a 1.37 control plane. Ubuntu 22.04 support on AKS ends on 30 June 2027, so this way out has an end date.
6. **Lasting fix.**
   - Make the application raise its own limit on open files, or set the library's I/O method yourself.
   - Ship a reviewed Localhost seccomp profile for the few workloads that really need io_uring.
   - Upgrade old runtimes.
7. **The test gate that would have caught it before production.**
   - **Canary pool first.** Add a tainted canary pool with `--os-sku Ubuntu2404` (supported on 1.32–1.38) in staging and in production, *before* the Kubernetes upgrade. That separates "new OS and runtime" from "new Kubernetes".
   - **Test every image on every node image.** Run the smoke test of every production image digest on the canary pool. Use production security settings, including `RuntimeDefault` seccomp. Also run it in CI on kind nodes that use containerd 2.x.
   - **Release checklist.** Before every upgrade, read the AKS component table (containerd, runc and OS for each version) and containerd's release notes.
   - **Fleet rollout with approvals.** Use a canary stage and `afterStageWaitInSeconds` for a soak. Require an approval that checks the restart rate for each OS SKU is still normal.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Keep on an Ubuntu 22.04 pool | Fast relief | It expires. It blocks the 1.37 node standard |
| Localhost seccomp profile with io_uring | Keeps the speed | More of the kernel is open to attack. A profile to maintain |
| Raise file limits in the app | Works on any runtime | Code change and new deployment |
| Test every image on every node image | Catches this type of problem early | CI minutes, and a canary pool that always exists |

#### Follow-up question and quick answer

> **Follow-up:** Why not set `seccompProfile: Unconfined` on the failing pods and move on?
>
> **Quick answer:** That removes the filter completely, for every system call. It also fails the restricted Pod Security level. Instead, use a Localhost profile that adds only the three io_uring calls for that one workload. Or turn io_uring off in the library. Both fix the crash and keep the security control.

> 🔗 **Go deeper:** [containerd, the shim and runc](#k8s-containers/h-containerd-the-shim-and-runc-who-actually-starts-your-process) · [Exit codes](#k8s-cheatsheet/h-exit-codes) · [cgroups v2](#k8s-containers/h-cgroups-v2-what-a-process-can-use)

### Q56. Container platform choice for a 25-service start-up

> **Scenario.** A 30-person start-up with no platform team must run 25 microservices in containers. The CTO is choosing between AKS Automatic, AKS Standard with chosen add-ons, and Azure Container Apps. Which do you recommend? What does each option lock in or give up?

> **The idea:** All these platforms run the same container images. The real difference is who does the daily running work, and how much control you keep.

#### Architectural answer

**1. Root cause / core challenge**

The thing you are short of is not compute. It is the time and focus of engineers who also build the product. Every option runs the same OCI (standard format) images. So the real question is who does the daily running work: upgrades, node images, ingress, policy, PDBs and the alerts at 03:00.

- **AKS Standard** gives you all of that work.
  - The defaults are a Free tier cluster with no SLA, manual upgrades, and a managed VNet on kubenet. kubenet retires on 2028-03-31.
  - You also choose the ingress. The app routing add-on's managed NGINX stopped getting patches on 2026-11-30.
- **AKS Automatic** removes most of the routine work. It already sets up:
  - Managed system node pools.
  - Node auto-provisioning (NAP, which picks and creates nodes for you).
  - Cluster upgrades on the stable channel and the weekly NodeImage channel.
  - Deployment safeguards and baseline Pod Security Standards in `Enforce`.

  It is still Kubernetes. Someone must understand probes (health checks), PDBs, Gateway API routes and why a pod is Pending.
- **Azure Container Apps** (ACA) hides the Kubernetes API completely. Learn says clearly that ACA "doesn't provide direct access to the underlying Kubernetes APIs".

Decide with facts, not personal taste. List what the 25 services must have:

- Do any need CRDs (custom resource types), operators (programs that manage an app) or DaemonSets?
- Windows?
- Privileged access?
- More than 4 vCPU for each copy?

Then count who would be on call.

**2. Production architectural fix**

I recommend **Azure Container Apps**, with written rules for when to move to AKS Automatic.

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

1. **One workload-profiles environment for each stage** (dev, test, production). Run most apps on the Consumption plan (pay for what you use). Add a Dedicated D-series profile only if steady load makes it cheaper than paying for each copy.
2. **Use what ACA already includes:**
   - Scale rules based on KEDA, including scale to zero for queue workers.
   - Dapr (a helper layer) for calls between services and pub/sub (publish and subscribe messaging).
   - Revisions (versions of an app) with traffic splitting for canaries.
   - Container Apps jobs for batch work.
3. **Stay within the limits.**
   - On Consumption, an app's containers must use a fixed pair of CPU and memory, up to 4 vCPU and 8 Gi.
   - An environment that only has Consumption limits an app to 2 vCPU and 4 Gi.
   - Images must be Linux `amd64`. Privileged containers are not allowed.
4. **Work out the cost honestly.**
   - 25 services × 2 minimum copies × 0.5 vCPU = 25 vCPU always on.
   - Over 30 days that is 25 × 2,592,000 ≈ 64.8M vCPU-seconds.
   - The monthly free amount is 180,000 vCPU-seconds (0.3%). At this size it does not matter.

   The things that really cut cost are:
   - Scale to zero for internal workers.
   - The lower idle rate for copies kept at their minimum.
   - A Dedicated profile for the services that are always busy.
5. **Keep it cheap to leave.** Use plain images, settings from environment variables and Key Vault, OpenTelemetry, and Bicep for each app. If you use Dapr, its APIs also work with open-source Dapr on AKS. The AKS Dapr *extension* is not supported on Automatic, so you would install Dapr yourself (check the current docs).
6. **When to move to AKS Automatic.** Move when you need:
   - An operator or CRD (a database operator, for example).
   - An agent on each node.
   - A service mesh beyond ACA's built-in ingress and Dapr.
   - More than a few teams that each need their own namespace.

   Automatic gives an uptime SLA of 99.95% for the API server. It also gives a pod readiness SLA (99.9% of qualifying pods ready within 5 minutes).

**3. Key trade-offs**

| | Container Apps | AKS Automatic | AKS Standard |
|---|---|---|---|
| Kubernetes API, CRDs | No | Yes | Yes |
| Who patches nodes | The platform | AKS, weekly NodeImage | You choose the channel |
| Guardrails | Fixed by the platform | Safeguards and baseline PSS enforced | Optional |
| Windows nodes | No | No | Yes |
| Billing | Per second, scale to zero | Standard tier fee plus nodes | Tier fee plus nodes |
| People cost | Lowest | Low, needs some Kubernetes knowledge | Highest |

Choose **AKS Standard** only for Windows, unusual networking or deep control of nodes, and give it enough staff. Choose **Automatic** first if the product already depends on operators.

#### Follow-up question and quick answer

> **Follow-up:** Two years later you have 60 services and need an operator. Is ACA now technical debt (an old choice you must now pay for)?
>
> **Quick answer:** Only the deployment files are, because images, settings and monitoring data move without changes. Move one service at a time into AKS Automatic behind the same Front Door. Start with the service that needs the operator. Keep scale-to-zero workers on ACA if they still fit.

> 🔗 **Go deeper:** [The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook) · [AKS Automatic](#k8s-control-plane/h-aks-automatic) · [AKS vs ACA quick matrix](#k8s-cheatsheet/h-aks-vs-aca-quick-matrix)

### Q57. EDR agent and node hardening on AKS Automatic

> **Scenario.** A delivery company chose AKS Automatic to move fast. Now the security team needs a privileged DaemonSet (an agent on every node) for threat detection. It also needs a node hardening step. The platform's safety rules block both. How do you solve this without leaving Automatic or weakening security?

> **The idea:** AKS Automatic refuses risky settings, such as privileged pods, by design. An agent that needs those rights meets a safety rule. So you need a supported path, not a weaker rule.

#### Architectural answer

**1. Root cause / core challenge**

Two different safety rules conflict with two different assumptions.

**The DaemonSet.** EDR (endpoint detection and response) is a security agent that watches for attacks. On Automatic, deployment safeguards and baseline Pod Security Standards run in `Enforce` (bad objects are refused). You can leave out some namespaces, but you cannot switch the cluster to `Warn`. Baseline refuses:

- `privileged: true`.
- `hostPID`, `hostNetwork` and `hostIPC`.
- `hostPath` volumes.
- Capabilities (extra Linux rights) outside the baseline list.

Most EDR agents ask for exactly these. The refusal comes from the Gatekeeper webhook (a policy check), as `validation.gatekeeper.sh denied the request`.

**The hardening step.** It assumes VMs that live a long time and that you can change. Automatic nodes are neither:

- A deny assignment locks the node resource group. So you cannot add VM extensions or run scripts on the scale set.
- The "Cannot Edit Individual Nodes" safeguard blocks taints and labels on a single node.
- You cannot set up SSH keys with `--sku automatic`, and Entra ID SSH is not supported on Automatic.
- Nodes are reimaged on the weekly NodeImage channel. So any change made on a node disappears within days.

There is also a gap that nobody has mentioned. Managed system node pools run in subscriptions that AKS owns. Customer workloads cannot run there. No customer DaemonSet, EDR included, will ever cover those nodes.

To prove it, run `kubectl apply --dry-run=server` on the vendor's manifest, and list each refusal message. Then ask the security team for the security goal behind each requirement, not the tool.

**2. Production architectural fix**

1. **Use Microsoft's own sensor first.**
   - Learn describes installing the Defender for Containers sensor with Helm into `kube-system` on Automatic.
   - It detects threats while workloads run.
   - It also brings binary drift detection (finding programs that were not in the image), antimalware and DNS detection.
   - It adds advanced hunting in Microsoft Defender XDR.
   - Gated deployment is GA on AKS Automatic with that Helm install.

   Be careful: the support table I checked lists host operating systems only up to Azure Linux 2.0 and Ubuntu 22.04. Automatic uses Azure Linux 3.0 by default. Confirm with Microsoft that it is covered before you approve it.
2. **If a third-party EDR is required, give it one excluded namespace.** Run `az aks safeguards update ... --level Enforce --excluded-ns edr-system`. The flag takes the full list, so include any namespaces you already exclude. An excluded namespace loses *all* safeguards and PSS (Pod Security Standards) checks. So add other controls to make up for it:
   - Your own `ValidatingAdmissionPolicy` that allows only the vendor's image, fixed by digest, from your registry.
   - RBAC (access rules) so that only the GitOps identity can write to `edr-system`. GitOps means changes are applied from Git.
   - A signed risk acceptance with an owner and an end date.
   - Defender alerts on any change in that namespace.

   This is a small, reviewed exception, not a weaker control. The baseline still applies to every other namespace.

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

3. **Change "harden the node" into "show proof about the node".** Match each item in the hardening script to a control that already exists:
   - AKS publishes how its node images match CIS (a security benchmark). The Ubuntu page follows CIS Ubuntu 24.04 v1.0.0. The Azure Linux page currently covers 2.0, so ask for the 3.0 proof.
   - Defender's node vulnerability check, which needs no agent, covers AKS nodes.
   - SSH cannot be set up at create time on Automatic.

   Anything left over becomes a written gap. Close it with Microsoft through support, or put it on the risk register. Never use a privileged "hardening DaemonSet" that rewrites the host. The next reimage undoes it. It is also the very attack path you were trying to close.
4. **Emergency (break-glass) node access.** `kubectl debug node` creates a pod that uses the host's namespaces, so baseline PSS will block it too. Create an excluded namespace in advance, open only for a limited time. Reach it through Privileged Identity Management (PIM, temporary admin rights). Check the current behaviour.
5. **Guardrails.**
   - Review the list of excluded namespaces each quarter.
   - Fix the vendor DaemonSet version, and roll out its upgrades in stages with the weekly node image.
   - Alert on any new `--excluded-ns` entry through the Activity Log.

**3. Key trade-offs**

- **Defender sensor:** no exception is needed, and it is supported on Automatic. But the security team (SOC) may have to use Defender XDR, not their current console.
- **Excluded namespace:** it meets the requirement, but it is a powerful namespace. Its safety depends on the extra policy and RBAC.
- **Proof instead of scripts:** you control less of the exact host settings. In return, you do not have to run patching.
- **Way out:** the vendor may need host changes that Automatic cannot allow. Moving from Automatic to Standard is supported: add a system pool you manage, then `--sku base`. That is cleaner than fighting the platform.

#### Follow-up question and quick answer

> **Follow-up:** The auditor asks you to prove that the EDR runs on every node, including the system nodes.
>
> **Quick answer:** For user nodes, run `kubectl get ds -n edr-system`, compare desired with ready, and alert on any gap. For managed system nodes, explain who is responsible for what. AKS runs them, customer pods are blocked there, and you rely on Microsoft's signed statements. Write that in the control mapping. Do not claim coverage you do not have.

> 🔗 **Go deeper:** [Azure Policy for AKS](#k8s-security/h-azure-policy-for-aks-the-inspector-for-the-whole-estate) · [Defender for Containers](#k8s-security/h-defender-for-containers-the-alarm-system) · [Pod Security Admission](#k8s-security/h-pod-security-admission-the-building-regulations)

### Q58. Windows pools, patch cadence and the exit plan

> **Scenario.** A government agency runs Windows containers for an old .NET Framework case system, next to Linux services in one cluster. Windows node patching is now two months behind Linux. How do you design pools, scheduling and the patch timing? When do you move off Windows?

> **The idea:** Windows and Linux nodes are patched on different schedules. Small delays add up. Plan pools and patch timing for each operating system separately.

#### Architectural answer

**1. Root cause / core challenge**

Windows nodes are patched on a different schedule, and several small delays add up.

- **The release schedule.** Learn says Linux node images are updated weekly, and Windows node images monthly. Each can take up to two weeks to reach every region.
- **No live patching.** Windows nodes do not run Windows Update themselves. New patches arrive only with a node image upgrade. The `SecurityPatch` channel is not supported on Windows, and `Unmanaged` acts like `None` there.
- **The maintenance window.** Suppose the `aksManagedNodeOSUpgradeSchedule` window is monthly. Then the maths is roughly:

  > monthly image + up to 14 days to reach your region + up to 30 days waiting for the window ≈ 6–7 weeks.

  One failed drain (moving pods off a node) makes that about 10 weeks.
- **The failed drain.** It usually comes from the old application. For example, one copy only with `minAvailable: 1`, or a large `servercore` image of several GB that starts slowly.

There is a second, hidden link. **Windows Server 2022 is not supported on Kubernetes 1.37 and later.** A team that keeps a 2022 pool must also keep that pool on an old version. So it falls further behind.

To prove it:

- For each pool, compare `nodeImageVersion` with `latestNodeImageVersion` from `az aks nodepool get-upgrades`.
- Read the Activity Log for failed upgrades.
- Check `kubectl get events` for `reason=Drain` failures on Windows nodes.

**2. Production architectural fix**

1. **Keep Windows pools separate and simple.**
   - Windows pool names can have at most six characters, and the first system pool must be Linux.
   - Use `--os-sku Windows2025`. It is supported from Kubernetes 1.32, and needs a FIPS-enabled image (one that meets a US security standard).
   - Spread the pool across zones.
   - Taint it, so that Linux charts without a `nodeSelector` never run there.
   - Windows pods use the `nodeSelector` values `kubernetes.io/os: windows` and `kubernetes.azure.com/os-sku: Windows2025`, plus a matching toleration.
2. **Make drains succeed.**
   - Run at least 2 copies, with session data moved to SQL Server or Redis.
   - Use a PDB with `maxUnavailable: 1`.
   - Set `--max-surge 33%`, and a drain timeout longer than the app's shutdown time.
3. **Patch weekly, not monthly.**
   - Keep the cluster node OS channel on `NodeImage`.
   - Use a weekly `aksManagedNodeOSUpgradeSchedule` window of at least four hours. Then each monthly Windows image is applied within about a week of reaching the region.
   - Check how your channel treats Windows pools. If it does not cover them, run `az aks nodepool upgrade --node-image-only` from a pipeline, on the same weekly schedule.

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

4. **Leave Windows Server 2022 before 1.37.** Rebuild the image `FROM` an `ltsc2025` .NET Framework base image (shape only — check the current tags). Then either:
   - Upgrade the pool in place. This is a preview path for clusters on 1.32–1.36.
   - Or create a new pool and switch the `nodeSelector`.

   Point the gMSA managed identity (the Windows domain account setup) to the new pool, because it is set up for each node pool.
5. **Guardrail.** Run a weekly report of how far pools are behind. Alert the on-call person when any pool is more than 14 days behind its latest image.

**When to move off Windows.** Treat the Windows pool as an extra cost, and measure it. The pool:

- Keeps the whole cluster off AKS Automatic and NAP, which do not support Windows.
- Gets no Defender threat detection while workloads run, because that is for Linux only.
- Needs HostProcess containers instead of privileged ones.
- Has Windows networking limits. For example, ports run out at roughly 500 services with `externalTrafficPolicy: Cluster`, and there is a fixed four-minute TCP timeout.

Move off Windows when **any** of these is true:

- It is only one app.
- It keeps the cluster on an older version.
- The agency wants Automatic.

There are two ways out:

- **Modernise to .NET 10 on Linux** with a strangler fig (replace the old app one route at a time).
- **Move the app out of the cluster** to App Service on Windows or to VMs. App Service Premium plans run Windows containers (check the current tier list). The platform then does the patching, and the cluster becomes Linux only.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Weekly window and surge | The delay drops from about 2 months to about 1–3 weeks | Weekly Windows reimages. Surge quota |
| Stay on Windows in AKS | One way to deploy | Blocks Automatic. Licence cost is in the VM price |
| App Service on Windows | The platform patches. Linux-only cluster | Two hosting models. Networking must be reworked |
| Move to .NET 10 | Removes Windows completely | Months of work. WebForms and WCF must be rewritten |

#### Follow-up question and quick answer

> **Follow-up:** A critical Windows CVE (security flaw) appears in the middle of the month. Do you wait for the image?
>
> **Quick answer:** Check the AKS release tracker and release notes for an early image. Run a manual `--node-image-only` upgrade the day it reaches your region. Until then, add protection around the app: WAF rules (web firewall), network policy and limited outbound traffic. Windows nodes cannot be patched while they run.

> 🔗 **Go deeper:** [The upgrade cadence](#k8s-control-plane/h-the-upgrade-cadence) · [Planned maintenance, surge and upgrades](#k8s-control-plane/h-6-planned-maintenance-surge-and-upgrades) · [Strangler-fig modernisation from .NET Framework 4.8](#agentic-legacy/h-step-3-strangler-fig-modernisation-from-net-framework-4-8-to-modern-net)

### Q59. Game servers, big nodes and session-aware upgrades

> **Scenario.** A game company moved game servers to very large VMs to reduce overhead per node. Now each upgrade must move 200 live player sessions off each node, and it takes 45 minutes per node. How do you balance node size, max surge, drain timeouts and moving sessions?

> **The idea:** A game server holds live state and can't simply be stopped and retried. Draining a node therefore takes as long as the longest match on it.

#### Architectural answer

**1. Root cause / core challenge**

A game server holds state (live data), and its work has a natural end: the match finishes. A web pod is different, because you can stop it and retry. AKS drains a node by evicting its pods.

So the drain time for each node equals the **longest match still running**, about 45 minutes, whatever the VM size.

The surge setting then multiplies that wait. With the default max surge of 1, AKS cordons and drains one node at a time. Take an example pool of 12 nodes:

> 12 × 45 min = 540 min = 9 hours.

That is longer than any sensible maintenance window. AKS starts no new upgrade work after the window closes. So the upgrade continues in the next window.

There are three further traps:

- **The drain timeout.** The default is 30 minutes. A 45-minute match either holds the upgrade until the timeout, or gets cut off. When the timeout passes with pods still running, the upgrade stops.
- **The damage from one failure.** If one large VM fails unexpectedly, 200 sessions end, not 50.
- **Quota.** Each surge node is a whole large VM. So it needs quota and free capacity in the region for that size.

To prove it, `kubectl get events --field-selector reason=Drain` shows the time for each node. Compare that with the match lengths from the matchmaker. Plot the sessions cut off against the sessions finished for each upgrade.

**2. Production architectural fix**

1. **Change eviction into "stop giving new matches, finish this one".**
   - The allocator (the service that assigns matches) watches nodes. It stops placing matches on any node marked `unschedulable`.
   - A `preStop` hook (a step that runs before the pod stops) tells the matchmaker the server is draining. Then it waits until the match ends.
   - Set `terminationGracePeriodSeconds: 3000` (50 minutes). That covers a 45-minute match plus the time to save results.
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

2. **Set the drain timeout longer than the grace period.** Use `--drain-timeout 60`. The allowed range is 5 minutes to 24 hours. Microsoft documents that a grace period longer than the remaining drain timeout can block drains. Keep `--node-soak-duration` at 0–5 minutes. Its maximum is 30.
3. **Drain several nodes at once with max surge, sized from the maths.** Batches run one after another. For a 4-hour window, you can have 4 h ÷ 45 min ≈ 5 or fewer.
   - With 12 large nodes and `--max-surge 33%`, that is 4 nodes for each batch, 3 batches and 135 minutes.
   - Percentages round up, and AKS recommends 33% for production.
4. **Think again about node size. Look at surge steps and failure damage, not only overhead.** A VM a quarter of the size means 48 nodes × 50 sessions.
   - `--max-surge 25%` gives 12 small nodes for each batch. That is the same surge capacity as 3 large VMs.
   - That is 4 batches, or about 180 minutes. A node crash now costs 50 sessions instead of 200.
   - Before you decide, measure the real overhead on each node (DaemonSets and reserved memory) for both sizes.
5. **Or swap whole pools (blue/green node pools).**
   - Create a new pool on the new image, then cordon the whole old pool. All matches finish at the same time. So the swap takes about 45–60 minutes, however many nodes there are.
   - Double capacity costs you about one hour of compute.
   - AKS has a preview blue-green node pool method (drain batch size and soak settings). A scripted swap of two pools works today.
6. **Drain less often.**
   - The `SecurityPatch` node OS channel patches Linux nodes while they run, without draining, when no reimage is needed.
   - Set `aksManagedNodeOSUpgradeSchedule` to the hours with least traffic in each region.
   - Stop the autoscaler from removing servers that hold matches. Use the do-not-disrupt or safe-to-evict annotation for your autoscaler (check the NAP docs).
7. **Guardrail.** Alert when sessions are cut off during upgrades. Fail the release review if the number of batches you calculate does not fit the window.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Large max surge | Fewer 45-minute batches | Quota and capacity for big VMs |
| Smaller nodes | One failure costs 50 sessions. Smaller surge steps | More nodes, IPs and DaemonSet copies |
| Blue/green pools | About 1 hour in total, easy to go back | Double capacity for an hour. Preview or scripted |
| Long grace and drain timeout | No sessions cut off | Upgrades take as long as the longest match |

Choose blue/green when match length matters most. Choose smaller nodes plus surge when quota for large VM sizes is tight.

#### Follow-up question and quick answer

> **Follow-up:** A tournament match can run for three hours. Does your design still work?
>
> **Quick answer:** Do not set a three-hour grace period on all servers. Run tournaments on a separate, tainted pool that you upgrade only between events. Use `notAllowedDates` to hold node OS upgrades there. Remember that AKS can still ignore windows for urgent, critical maintenance.

> 🔗 **Go deeper:** [The termination sequence](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors) · [Planned maintenance, surge and upgrades](#k8s-control-plane/h-6-planned-maintenance-surge-and-upgrades) · [Nodes: cordon, drain and taints](#k8s-cheatsheet/h-nodes-cordon-drain-and-taints)

### Q60. Enforcing sane PDBs across 50 teams

> **Scenario.** A platform team of six supports 50 product teams. An audit shows that a quarter of their PDBs (rules that limit how many pods go down at once) are broken. They either block every eviction or protect nothing, because they match no pods. How do you enforce good PDBs with policy while teams still own their uptime targets?

> **The idea:** A **PodDisruptionBudget (PDB)** limits how many pods may be taken down at once on purpose. A wrong one is only noticed during an eviction, often at night.

#### Architectural answer

**1. Root cause / core challenge**

The API server accepts any PDB (Pod Disruption Budget) that is written correctly. A PDB is only tested when something asks to evict a pod. That is usually during an upgrade at 02:00. So teams get no feedback when they write one.

**PDBs that block every eviction:**

- `maxUnavailable: 0`.
- `minAvailable` equal to the number of copies (replicas), or `100%`.
- `minAvailable: 1` when there is only one copy.
- Pods matched by two PDBs. Kubernetes does not allow eviction of a pod that more than one PDB selects.

**PDBs that protect nothing:**

- Selectors (label filters) that no longer match after a Helm change renamed the labels.
- A PDB in the wrong namespace.
- An empty selector `{}`. It matches every pod in the namespace, so PDBs overlap.

There is also a crash-loop trap. The default is `IfHealthyBudget`. It allows eviction of running pods that are not yet healthy only while the budget is met. So one app that keeps crashing can stop a node drain.

To see which PDB is which, use the PDB status:

- **Protects nothing:** `.status.expectedPods == 0`.
- **Blocks every eviction:** `.status.disruptionsAllowed == 0` while `currentHealthy >= desiredHealthy`. A healthy app with no room to spare has a broken budget. The app itself is not broken.

Run `kubectl get pdb -A -o json | jq` with both filters, and publish the result for each team.

**2. Production architectural fix**

1. **Week 1: a scorecard, not a ban.** Put the jq results on a dashboard for each team, with the owning team label. Give teams two weeks to fix their PDBs.
2. **Check the form at admission, with CEL (a small rule language).** `ValidatingAdmissionPolicy` is GA since Kubernetes 1.30, so it needs no webhook. It can only see the object being created. So use it for rules about the PDB's own fields.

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

   - `unhealthyPodEvictionPolicy` is stable since 1.31. Azure Policy also has a preview built-in that changes it to `AlwaysAllow`, if you prefer to fix it and not reject it.
   - The binding's `namespaceSelector` skips namespaces labelled as exempt. That label is only given through a pull request to the platform repository, reviewed by its CODEOWNERS.
3. **Rules that look at several objects, with Azure Policy.** There is a built-in policy: "[Preview]: Kubernetes cluster should implement accurate Pod Disruption Budgets" (Audit or Deny). Gatekeeper copies Deployments, StatefulSets and PDBs, so the policy can compare them. It rejects:
   - A PDB with no matching workload.
   - A PDB whose value would allow zero disruptions with the current healthy pods.

   Start in Audit (report only), for two reasons:
   - The copy includes every object of those kinds, so watch Gatekeeper memory.
   - It refuses a PDB applied before its Deployment. So control the order, for example with Flux `dependsOn`.
4. **A regular check for later changes.** Admission sees a PDB only once. A later label change or a lower HPA minimum can leave it matching nothing, with no warning. Run the jq check every night. Or alert in Prometheus on `kube_poddisruptionbudget_status_expected_pods == 0`. You may need to add PDB metrics to the managed Prometheus keep-list (check the current docs).
5. **Teams choose the number, the platform team sets the limits.**
   - With two or more copies, the rule is at least one allowed disruption. Prefer `maxUnavailable: 1` or 25%.
   - A stateful app with one copy may keep `maxUnavailable: 0`. It needs an exemption, and a named on-call owner who drains it by hand.
6. **Safety nets during upgrades.**
   - `--undrainable-node-behavior Cordon` with `--max-blocked-nodes` puts blocked nodes aside and does not fail the whole run.
   - The preview automatic PDB management extension adds copies to a Deployment for a short time, so drains can continue.
   - From 2027-06-01, forced platform upgrades of unsupported clusters can ignore blocking PDBs. Then broken PDBs protect nothing at all.

**3. Key trade-offs**

| Control | Catches | Cost |
|---|---|---|
| CEL policy | Form errors when the PDB is applied, with no webhook | Cannot see copies or pods |
| Azure Policy accurate PDB | PDBs with no match or no room to spare | Preview. Gatekeeper memory. Ordering problems |
| Nightly check | Changes after admission | It only finds them, so someone must act |
| Exemption by pull request | Real cases with one copy | A review queue for six people |

#### Follow-up question and quick answer

> **Follow-up:** A team says `maxUnavailable: 0` is right for their payments API during peak hours. Do you allow it?
>
> **Quick answer:** No. A budget that never allows eviction turns every upgrade into an incident. Give them enough copies and `maxUnavailable: 1`. Use a maintenance window with `notAllowedDates` over the peak. If they really cannot lose a pod, the fix is more copies, not a blocking budget.

> 🔗 **Go deeper:** [PodDisruptionBudgets](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) · [The stuck-upgrade PDB question](#k8s-interview-tier3/h-q45-the-production-upgrade-has-been-stuck-for-40-minutes-on-one-node-kubectl-get-events-shows-cannot-evict-pod-as-it-would-violate-the-pod-s-disruption-budget-what-s-going-on-and-how-do-you-prevent-it) · [Azure Policy for AKS](#k8s-security/h-azure-policy-for-aks-the-inspector-for-the-whole-estate)

### Q61. Crash-looping pods stall a node image upgrade

> **Scenario.** A software company's node image upgrade stops at 60% for nine hours. Two crash-looping pods leave their PDB with zero allowed disruptions, and an engineer force-drains the nodes. What is the root cause? Which PDB and upgrade settings safely stop upgrades getting stuck?

> **The idea:** A PDB counts only **Ready** pods as healthy. If pods are already crashing, the budget allows no evictions, and the upgrade waits.

#### Architectural answer

**1. Root cause / core challenge**

The upgrade was blocked by an application that was already broken, not by the upgrade itself. A PDB counts a pod as healthy only when its `Ready` condition is `True`.

Take a Deployment with six copies and `maxUnavailable: 1`:

- The budget wants 5 healthy pods.
- Two pods in `CrashLoopBackOff` (crashing and restarting) leave 4.
- So `ALLOWED DISRUPTIONS` is 0.

Now two rules apply at the same time:

- **Healthy pods cannot be evicted**, because the budget is already used up.
- **The crashing pods cannot be evicted either.** With no policy set, the default `unhealthyPodEvictionPolicy` is `IfHealthyBudget`. A running but not ready pod can be evicted only while the app still meets its budget. Kubernetes' own docs name crash-looping pods as the case that blocks drains.

So AKS cannot drain any node that holds a copy of that app. It stops at the first one.

The second clue is the time: nine hours, not 30 minutes. The default drain timeout is 30 minutes. After that, the operation stops with `UpgradeFailed`. So one of two things happened:

- Someone raised the pool's drain timeout (the maximum is 24 hours).
- Or an auto-upgrade channel kept retrying inside the maintenance window.

Then came the force-drain. `kubectl drain --disable-eviction` deletes pods instead of evicting them, and skips PDB checks. That turned a stuck upgrade into a risk to availability.

To prove it:

- Run `kubectl get pdb -A` and look for `ALLOWED DISRUPTIONS` 0.
- Run `kubectl get events -A | grep -i drain` and look for "Eviction blocked by Too Many Requests (usually a pdb)".
- The `UpgradeFailed` message in the Activity Log names the PDB ("blocked by pdb ... with 0 unready pods").
- Run `az aks nodepool show --query upgradeSettings` to see the drain timeout.
- Check which nodes the crashing pods run on. If they crash only on upgraded nodes, the new image may be the cause. Then pushing on would be wrong.

**2. Production architectural fix**

1. **Unblock without going around the rules.** First roll back or fix the crashing release. That alone restores the budget. If you cannot, raise `replicas` for a while, so allowed disruptions rise above zero. Then run the same node image upgrade again, and it continues. Do not delete the PDB unless you have a backup of it and an owner on the call.
2. **Fix the PDB settings.**
   - Add `unhealthyPodEvictionPolicy: AlwaysAllow` (stable since Kubernetes 1.31). Then pods that are not ready can always be evicted.
   - Prefer `maxUnavailable: 1` to `minAvailable` equal to the number of copies.
   - Know the limit. `AlwaysAllow` frees the *crashing* pods. Healthy copies stay protected while the budget is not met. Only fixing the app, or adding copies, unblocks those nodes.
3. **Stop one app from blocking all the nodes.**
   - Set `--undrainable-node-behavior Cordon` with `--max-blocked-nodes`.
   - AKS then labels the blocked node `kubernetes.azure.com/upgrade-status=Quarantined` (set aside) and upgrades the rest.
   - The default, `Schedule`, does not set nodes aside. Learn pages describe it differently, and some mark the setting as preview, so check the current docs for your version.
   - Keep the drain timeout near the default, keep max surge at 33%, and clean up the set-aside nodes by hand.
4. **Optional: automatic PDB management (preview).** This extension adds copies to a Deployment for a short time, so its budget allows the drain. It only works with Deployments, not StatefulSets.
5. **Guardrails.**
   - Alert when `kube_poddisruptionbudget_status_pod_disruptions_allowed == 0` for more than 30 minutes (kube-state-metrics; shape only — check the current docs).
   - Alert on any node with the quarantine label.
   - Require `AlwaysAllow` through admission policy (Q60).
   - Write down the emergency path. Use `az aks upgrade --enable-force-upgrade` (CLI 2.79.0+) with a short `--upgrade-override-until`, and only with an approver. Never use an unplanned `kubectl` force-drain.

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
| `AlwaysAllow` | Broken pods never block drains | A pod that was about to recover is evicted and starts again elsewhere |
| `Cordon` plus max blocked nodes | The upgrade keeps moving | Nodes with the old image stay. Surge nodes stay until you clean up |
| Long drain timeout | Long jobs can finish | Hides blocks for hours, as happened here |
| Force upgrade | Always finishes | Can drain every copy at once. For emergencies only |

Use a long drain timeout only for pools that really run long jobs. Give those pools their own maintenance window.

#### Follow-up question and quick answer

> **Follow-up:** Why not turn on force upgrade in the pipeline, so upgrades always finish?
>
> **Quick answer:** Because it removes the one control that stops an upgrade from taking down a whole service. It also hides broken apps and does not show them. Also, from June 2027, AKS forced upgrades of unsupported clusters can ignore a blocking PDB anyway. The real protection is to stay on a supported version and keep PDBs correct.

> 🔗 **Go deeper:** [Q45. An upgrade stuck on a PDB](#k8s-interview-tier3/h-q45-the-production-upgrade-has-been-stuck-for-40-minutes-on-one-node-kubectl-get-events-shows-cannot-evict-pod-as-it-would-violate-the-pod-s-disruption-budget-what-s-going-on-and-how-do-you-prevent-it) · [PodDisruptionBudgets: how many may leave at once](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) · [Planned maintenance, surge and upgrades](#k8s-control-plane/h-6-planned-maintenance-surge-and-upgrades)

### Q62. Quorum lost despite a PDB during upgrade

> **Scenario.** A delivery company runs a data store with three copies that must agree (quorum). During a node image upgrade it loses quorum, though its PDB says minAvailable 2. A short zone problem killed one pod while another was draining. What do PDBs not protect against? How do you redesign placement and the upgrade?

> **The idea:** A PDB only controls planned (**voluntary**) removals, such as a drain. It can't stop a zone failure or crash, although those losses still count.

#### Architectural answer

**1. Root cause / core challenge**

A PDB controls **voluntary** disruptions only. Those are evictions requested through the API, such as a drain. Kubernetes says clearly that PDBs cannot prevent involuntary disruptions. Examples are a node or zone failure, a kernel crash or a network split. These still count against the budget.

- The store has three members, and the PDB says `minAvailable: 2`. So the budget allows one eviction.
- That one eviction uses up all the failures the cluster can survive.
- A majority of 3 is 2. So any second loss during the drain breaks quorum, and the PDB can only watch.

Two things made the risky period long:

- **The new copy could not start quickly.** A StatefulSet member on an LRS Azure disk (copies kept in one data centre) is tied to that disk's zone. During a surge, you do not know in advance which zones the new nodes will be in. Learn warns that disks tied to a zone can cause downtime if the surge node lands elsewhere. The evicted member stayed `Pending` until a node in its zone came back.
- **"Ready" was not true.** Suppose readiness means "the process is running", not "voting member that has caught up". Then the PDB counts a member that is still replaying its log as healthy. It allows the next drain too early.

To prove it:

- Put the drain events (`kubectl get events --field-selector reason=Drain`) next to the pod's `Pending` time and its scheduling reason (volume node affinity conflict).
- Add the store's own membership and leader logs, and the zone health in the Activity Log, for the same minutes.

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

1. **First restore, carefully.** Follow the store's own recovery steps. Do not start a new cluster on top of existing data. Stop further node image rollouts on that pool until all members are back.
2. **Survive more failures: use 5 members.**
   - A majority of 5 is 3. So the store survives 2 losses: one drain plus one unexpected failure.
   - Set the PDB to `maxUnavailable: 1`, which is the same as `minAvailable: 4`.
   - Be honest about the limit. Say the members are spread 2/2/1 across zones. A whole zone with 2 members fails during a drain in another zone. Then 5 − 2 − 1 = 2 are left, which is still below 3.
3. **Choose where members run.**
   - A zone `topologySpreadConstraints` rule (spread across zones) with `maxSkew: 1` and `DoNotSchedule`.
   - A **required** pod anti-affinity rule on `kubernetes.io/hostname`, so two members never share a node.
   - A dedicated, tainted node pool. Then no other workload's surge or PDB affects this one.
4. **Make readiness mean "in quorum and caught up".** For example, use the member's own health endpoint plus a limit on log delay. Then the PDB blocks the next drain until the last member has really rejoined.
5. **Make the risky period shorter and ordered.**
   - Use ZRS disks (copies across zones), or one node pool per zone. Then a new copy can start anywhere it is allowed to.
   - Otherwise set max surge to a multiple of three, as Learn advises for zone balance.
   - Add `--node-soak-duration` of 5–10 minutes (the maximum is 30) as an extra pause between nodes.
   - Move leadership before the leader's node drains, if the operator supports it.
6. **Guardrails.**
   - Upgrade this pool in its own maintenance window, after the stateless pools.
   - Start only when all members are healthy and there is no zone warning.
   - Alert when voting members drop below 5.
   - Learn's guide for stateful upgrades says the same: stop the upgrade if quorum or replication gets worse.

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
| 5 members, not 3 | Survives a drain plus one failure | 67% more pods and disks. Each write waits for 3 confirmations, not 2 |
| `DoNotSchedule` zone spread | Real spread | During a zone outage a member stays `Pending`, and does not share a zone |
| ZRS disks | New copies can start in any zone | Higher price and slower writes than LRS |
| Soak and a dedicated pool | Calm upgrades you can watch | Slower upgrades, more nodes |

If the store is only used for coordination, a managed service may be cheaper than looking after quorum on AKS yourself.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `minAvailable: 3` on the store with three copies, so nothing can ever be evicted?
>
> **Quick answer:** A PDB cannot add availability. It can only refuse to remove it. `minAvailable: 3` with three copies allows zero disruptions. So every upgrade gets stuck, exactly as in Q61, until someone force-drains, which is worse. Add members and spread them.

> 🔗 **Go deeper:** [What a drain does to a stateful pod](#k8s-stateful-storage/h-what-a-drain-does-to-a-stateful-pod) · [How a zonal disk pins a pod](#k8s-stateful-storage/h-how-a-zonal-disk-pins-a-pod) · [Consensus in plain English](#sd-coordination/h-part-d-consensus-in-plain-english)

## Autoscaling: KEDA, Node Auto Provisioning and right-sizing (Q63–Q75)

**Autoscaling** adds or removes pods and nodes for you. Most problems here come from a wrong signal, a slow step or too few limits.

### Q63. KEDA asks for 600 pods that stay Pending

> **Scenario.** A parcel company scales label printing workers with KEDA, based on Service Bus queue length. At the 08:00 peak, the queue reaches 400,000 messages. KEDA asks for 600 pods, and pods wait in Pending for 12 minutes. Where is the slow step in the scaling chain? How do you fix it from start to end?

> **The idea:** Scaling is a chain: check the queue, add pods, add nodes, then start them. Each step takes time. Find the slow step before you ask for more pods.

#### Architectural answer

**1. Root cause / core challenge**

The scaling chain has five steps, and each takes its own time:

1. **KEDA** checks the queue every `pollingInterval` (default 30 s). KEDA is a tool that scales apps based on events.
2. **The HPA** (Horizontal Pod Autoscaler) checks every 15 s. By default, each 15 s it can add the larger of +100% or +4 pods. So 20 pods become 600 in about 75 seconds (20 → 40 → 80 → 160 → 320 → 600).
3. **The scheduler** finds no room.
4. **The cluster autoscaler or NAP** (Node Auto Provisioning) must create the nodes.
5. **The kubelet** downloads the image and starts the app.

Steps 1 and 2 finished in under two minutes. "Pending for 12 minutes" means the slow part is in steps 4 and 5.

The demand itself is the first problem. The Service Bus scaler's `messageCount` (messages per pod) defaults to 5. So 400,000 / 5 = 80,000 pods, limited by `maxReplicaCount` 600.

KEDA is not sizing the work. It is simply hitting the upper limit. Say each pod uses 1 vCPU (an example).

Then that is 600 vCPU, or roughly 40 new 16-vCPU nodes at once.

The usual blocks at the node level are:

- The pool's `max-count`.
- The regional vCPU quota for the VM family.
- IP addresses in the subnet. With classic Azure CNI, 600 pods need 600 VNet IPs.
- `AllocationFailed` for one VM size in a zone.

Also, 12 minutes is just under the autoscaler's default `max-node-provision-time` of 15 minutes. That is the typical sign of nodes that were requested but never became ready.

To prove it:

- A `Pending` pod can mean "not scheduled" or "downloading images". So check the `PodScheduled` condition first.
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

1. **Size the demand from real speed, not from the default.**
   - Say one worker prints 5 labels a second (an example).
   - The business wants the 08:00 backlog cleared in 20 minutes.
   - Then each pod clears 5 × 1,200 = 6,000 messages. So set `messageCount: "6000"`.
   - That gives 400,000 / 6,000 ≈ 67 pods.
   - Set `maxReplicaCount` from what the label service and Service Bus tier behind it can handle, not from hope.
2. **Start early for a peak you know about.** Add a KEDA `cron` (time-based) trigger (07:40–08:40). It keeps a minimum number of pods before the queue fills. The HPA takes the highest pod count that any trigger asks for.
3. **Keep spare capacity ready.** Run a Deployment of pause pods (empty placeholder pods) with a `PriorityClass` value of −1. Real workers push them out in seconds. The autoscaler then replaces the placeholders in the background.
4. **Remove the node-level block you found.**
   - Raise `max-count` and quota.
   - Move to Azure CNI Overlay, so pod IPs do not come from the VNet.
   - Allow several VM sizes (NAP picks from them), so a shortage of one size does not stop everything.
5. **Cut start time.** Use a small image, plus Artifact Streaming from a Premium registry (Linux pools, pull by tag), or a DaemonSet that downloads the image in advance.
6. **Guardrails.**
   - Alert on `cluster_autoscaler_unschedulable_pods_count > 0` for 3 minutes.
   - Set an SLO (target) on the age of the oldest message at 08:15.
   - Replay the 08:00 traffic pattern in a load test each month.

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

- **Spare placeholder pods:** you pay for one wave of unused capacity every hour. In return you get seconds instead of minutes at 08:00.
- **A cron minimum:** cheap and predictable. It is wrong on bank holidays and in peak season unless you keep the calendar up to date.
- **A larger `messageCount`:** fewer pods and nodes. But each pod must really keep the speed you assumed. Measure it. Do not guess it.
- **Overlay networking:** removes the IP limit. But moving an existing cluster is a whole project.
- **When to choose differently:** for a sudden, unexpected peak with a relaxed deadline, accept the wait for new nodes and skip the spare capacity.

#### Follow-up question and quick answer

> **Follow-up:** Would AKS Automatic with NAP not have avoided this?
>
> **Quick answer:** It removes the guessing about VM sizes. Automatic's pod readiness SLA also says 99.9% of qualifying pods are ready within 5 minutes. That is still minutes, and still limited by quota and capacity. For a peak you know will come at 08:00, starting pods early beats any autoscaler that only reacts.

> 🔗 **Go deeper:** [A full spike, from metric to pod to node](#k8s-autoscaling/h-a-full-spike-from-metric-to-pod-to-node) · [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room) · [Size it with arithmetic, guard it in code](#messaging-dapr-keda/h-10-size-it-with-arithmetic-guard-it-in-code)

### Q64. Scale-to-zero cold start versus idle cost

> **Scenario.** A bank's fraud scoring workers use KEDA and scale to zero at night. So the first card checks after 06:00 wait 90 s for a pod. The risk team wants no cold start, and finance wants no idle cost. What do you design? How do you settle the argument with numbers?

> **The idea:** **Scale-to-zero** saves money on work that can wait. The first request after quiet time pays for detection, placement and start-up. A card check can't wait.

#### Architectural answer

**1. Root cause / core challenge**

Scale-to-zero is good for work that can wait. A card payment check cannot wait 90 seconds. The 90 s is made of these parts:

- **Detection:** up to 30 s. At zero copies, KEDA's own `pollingInterval` (default 30 s) controls the 0 → 1 step, not the HPA.
- **Placement:** scheduling, plus starting a node if the pool also shrank.
- **Start-up:** downloading the image, starting the runtime and loading the fraud model.
- **Readiness:** the first successful health check.

The hidden problem is bigger than 06:00. Card payments happen all night. `cooldownPeriod` defaults to 300 s.

So every quiet five-minute gap at night scales the workers back to zero. Then the next payment also waits. It either times out to a stand-in decision (approved without a score, or declined), or keeps the customer waiting at the till.

People also often misread one setting. `idleReplicaCount` does not keep pods warm. Its only supported value is 0, and it must be lower than `minReplicaCount`. It means "drop to zero when idle, then jump straight to the minimum when there is work".

To prove it:

- Count `KEDAScaleTargetActivated` events for each night.
- Match them with payment check latency and stand-in decisions for each minute.
- Split the 90 s using pod timestamps: created → scheduled → pulled → started → ready.

**2. Production architectural fix**

1. **Keep a warm minimum only on the path where risk matters.** Set `minReplicaCount: 2` for fraud scoring, spread across zones. Then the loss of one zone, or one pod restart, never means zero. Leave batch and back-office scorers at zero.
2. **Scale up before the morning, do not react to it.** Add a `cron` trigger from 05:45 to 09:00, with `desiredReplicas` to match the morning traffic. The queue trigger handles anything above that.
3. **Keep the node warm too.** Run the minimum on a pool whose minimum count is at least 1 for each zone. Otherwise the pods still wait for a VM.
4. **Make the remaining cold start shorter.** Load the model once at start-up, and report ready only after that. Use a smaller image (Artifact Streaming helps). Consider ReadyToRun for .NET.
5. **Ask if this is the right pattern.** Suppose the card check calls the scorer and waits for the answer. Then it is a request/response service. Run it as a Deployment with an HPA on CPU or RPS (requests per second), and a minimum of 2–3. Keep KEDA for the queue that re-scores later.
6. **Guardrails.**
   - Alert on any `KEDAScaleTargetActivated` for the fraud scorer during business hours. It should never be at zero.
   - Alert on p99 score latency and on the rate of stand-in decisions.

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

**Settle it with numbers.** These are all examples. Use the bank's own rates.

- **Cost of keeping a minimum.**
  - 2 pods × 1 vCPU at night, for 8 h × 365 nights = 5,840 vCPU-hours.
  - The minimum may also keep one 4-vCPU node running that would otherwise be removed. That is 2,920 node-hours.
  - At £0.20 for each node-hour, that is about £600 a year.
- **Cost of zero.**
  - Say there are 20 cold starts a night, and each one affects 15 payment checks. So 300 a night go to stand-in.
  - Say stand-in approves them without a score, and 0.5% are fraud at £150 on average.
  - That is 1.5 × £150 ≈ £225 a night, or about £82,000 a year.
  - This does not count good customers who are declined, or complaint handling.

The warm minimum costs well under 1% of the risk it removes. Finance usually approves at that ratio. Put both numbers on one slide, so the CFO and the risk team read the same page.

**3. Key trade-offs**

| Option | Latency | Idle cost | Notes |
|---|---|---|---|
| Scale to zero | Up to 90 s, at any time of the night | None | Only for work that can happen later |
| Minimum of 2, all day | Warm | Small and fixed | Safe across zones. The recommended option |
| Cron minimum, business hours only | Cold at night | Lower | Only acceptable if night traffic uses another path |
| HPA service, minimum 3 | Warm, scales on RPS | Highest | Right if the caller waits for the score |

#### Follow-up question and quick answer

> **Follow-up:** Can you not just check the queue faster, say a 5 s `pollingInterval`, and keep scale-to-zero?
>
> **Quick answer:** That cuts detection from up to 30 s to 5 s. But placement, image download and model loading remain, so you still wait tens of seconds. You also pay for more Service Bus management calls. It is a small tuning setting. It does not replace a warm pod on a path with a deadline of seconds.

> 🔗 **Go deeper:** [Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in) · [KEDA: 0 to 500 order workers on queue depth](#k8s-autoscaling/h-keda-0-to-500-order-workers-on-queue-depth) · [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum)

### Q65. Dead KEDA scalers after pod identity removal

> **Scenario.** A shop's cluster moved to 1.37 with its KEDA 2.20 add-on. Its scalers silently stopped scaling, because their TriggerAuthentication still used pod identity. What happened? How do you move to workload identity? How do you spot a dead scaler before customers do?

> **The idea:** A KEDA **scaler** must sign in to read the queue length. If the old sign-in method is removed, it can't read the queue and stops scaling.

#### Architectural answer

**1. Root cause / core challenge**

KEDA 2.15 removed AAD Pod Identity (an old way for pods to sign in) as a sign-in provider. The KEDA changelog lists it as a breaking change. A `TriggerAuthentication` (the object that says how a scaler signs in) with `podIdentity.provider: azure` can no longer get a token.

So the Service Bus scaler cannot read the queue length.

The add-on version follows the cluster version. The AKS component table lists:

| AKS version | KEDA version |
|---|---|
| 1.31 and 1.32 | 2.14.1 |
| 1.33 | 2.16.1 |
| 1.37 | 2.20.2 |

So the break really happened at the first upgrade past 1.32, not at 1.37. Nobody noticed during the steps in between.

It was silent because nothing failed in an obvious way:

- KEDA sends a `KEDAScalerFailed` warning event, and the ScaledObject's `Ready` condition becomes `False`. But nobody had alerts on either.
- The HPA that KEDA created cannot read the external metric. So it keeps the current number of copies.
- A ScaledObject that was at zero stays at zero, and the queue just grows.

There is a second trap. KEDA 2.17 also removed old Prometheus metrics. So dashboards built on old metric names may have stopped showing data at the same time.

Between 2.14 and 2.20 other things were removed too: the `type` field of the CPU and memory triggers (2.18), and several scaler fields (2.20). Read every changelog in the jump, not only the last one.

To prove it:

- `kubectl get scaledobject -A` shows `READY False`.
- `kubectl describe scaledobject <name>` shows `KEDAScalerFailed` events.
- `kubectl describe hpa keda-hpa-<name>` shows `ScalingActive False`, with a message that the external metric failed.
- The `keda-operator` logs in `kube-system` show token errors.

**2. Production architectural fix**

1. **Make a list.** Find every `TriggerAuthentication` and `ClusterTriggerAuthentication` whose provider is `azure`. Find every app pod that still has a pod identity label. The apps need the same move (Learn has a guide to migrate from pod identity).
2. **Set up the basics.** Turn on `--enable-oidc-issuer` and `--enable-workload-identity` (workload identity is the newer way for pods to sign in). Then:
   - Create a user-assigned managed identity.
   - Add a federated credential (a trust link) with subject `system:serviceaccount:kube-system:keda-operator`. The scaler runs inside the operator, not in your app pod.
   - Give it a Service Bus data role, limited to the namespace. Learn's example uses Azure Service Bus Data Owner. Check the scaler docs for the smallest role that can still read counts.
3. **Connect the operator.**
   - Add the `azure.workload.identity/client-id` annotation to the `keda-operator` service account.
   - Run `kubectl rollout restart deploy keda-operator -n kube-system`.
   - Confirm that `AZURE_FEDERATED_TOKEN_FILE` is added to the pod.
4. **Switch the sign-in.** Use `provider: azure-workload`, with `identityId` set on each TriggerAuthentication. Then different teams can use different identities.
5. **Fail safely, do not freeze.** Add `fallback` (`failureThreshold`, `replicas`). Then a trigger that cannot be read gives a known number of copies. Fallback works for `Value` and `AverageValue` triggers, but not for CPU or memory triggers.
6. **Find a dead scaler.**
   - Collect the operator's metrics. Alert when `keda_scaler_detail_errors_total` and `keda_scaled_object_errors_total` keep rising for 5 minutes.
   - Alert on any ScaledObject with `Ready` set to `False`.
   - Add an outside check that catches every type of failure. Alert when Service Bus active messages rise for 10 minutes while the number of copies does not change.
7. **Control future upgrades.**
   - Run Fleet update runs with a staging stage first.
   - After each stage, a test canary queue must scale 0 → 1 → 0 before the next stage starts.
   - A CI check rejects removed KEDA fields before the version changes.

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

- **One shared operator identity or one for each team:** shared is simpler. A separate `identityId` for each team limits the damage if one is misused, but you manage more federated credentials.
- **Fallback copies:** they keep the service running when a scaler dies. But a fixed number can cost too much or serve too little. Set it for the normal daytime load.
- **The queue alert from outside:** it catches every type of failure, but fires later than operator metrics. Use both.
- **Staged Fleet rollouts:** new versions arrive more slowly. That is why the canary test must be automatic.
- **When to choose differently:** if the team cannot look after add-on upgrades, run event-driven workers on Azure Container Apps. There, the platform handles scale rules with managed identity.

#### Follow-up question and quick answer

> **Follow-up:** Why not install your own KEDA 2.14 with Helm and keep it fixed, to get more time?
>
> **Quick answer:** You would swap a supported add-on for an unsupported version that misses years of fixes. The changelog alone shows a CVE fix in 2.17.3 and 2.18.3. You would also keep an identity method that is retired. The move is a few federated credentials and one YAML field for each TriggerAuthentication, so do it.

> 🔗 **Go deeper:** [KEDA on AKS, with workload identity](#messaging-dapr-keda/h-9-keda-on-aks-with-workload-identity) · [KEDA's identity, federated to the operator](#k8s-autoscaling/h-2-keda-s-identity-federated-to-the-operator) · [Fleet Manager: placement and a staged upgrade](#k8s-gitops/h-7-fleet-manager-placement-and-a-staged-upgrade)

### Q66. HPA and KEDA fight over one Deployment

> **Scenario.** An events platform has two scalers on the same Deployment: an HPA on CPU and a KEDA ScaledObject on Kafka consumer lag. The number of copies jumps between 8 and 60 every two minutes. What is the root cause? How do you design one scaling policy with sensible stabilisation windows?

> **The idea:** The number of pod copies can have only one owner. KEDA creates its own HPA, so adding a second one gives two bosses for one Deployment.

#### Architectural answer

**1. Root cause / core challenge**

The number of copies can have only one owner. A ScaledObject (KEDA's scaling rule) does not scale pods itself. KEDA creates its own HPA (`keda-hpa-<name>`) and gives it the lag metric (the number of waiting messages). So the Deployment has two HPAs, and each answers a different question:

- **The CPU HPA** sees consumers that mostly wait on I/O. So CPU use is low, and it asks for about 8.
- **KEDA's HPA** divides total lag by `lagThreshold`. The default is only 10. So any lag of 600 or more asks for 60. If the topic has 60 partitions, that is also the Kafka scaler's default upper limit. It will not go above the partition count unless `allowIdleConsumers` is set.

Each change in size then makes the loop worse:

- Every pod that joins or leaves starts a rebalance (the consumer group shares out partitions again).
- Reading stops for a moment, and lag jumps.
- KEDA's side asks for 60 again.

Two protections should have stopped this. Find out why they did not:

- KEDA's admission webhook (a check when objects are created) rejects a ScaledObject whose target another HPA already scales. But the webhook only checks KEDA objects. So an HPA applied *after* the ScaledObject (by a Helm chart, say) gets through. So does anything deployed while the webhook was turned off.
- Since Kubernetes 1.26, the HPA controller disables every HPA that selects the same pods, with the reason `AmbiguousSelector`. If you see that, both HPAs are frozen. Then something else writes `spec.replicas`, such as a GitOps sync with a fixed number of copies.

To prove it:

- `kubectl get hpa -n events` shows two HPAs with the same `scaleTargetRef`.
- `kubectl describe hpa` shows `SuccessfulRescale` events that switch back and forth (CPU to 8, external metric to 60). Or it shows `ScalingActive False` with `AmbiguousSelector`.

```mermaid
flowchart LR
  C["CPU HPA<br/>wants 8"] --> D["Deployment<br/>spec.replicas"]
  K["KEDA HPA on lag<br/>wants 60"] --> D
  D --> R["Pods join or leave<br/>group rebalances"]
  R --> L["Consumption pauses<br/>lag jumps"]
  L --> K
```

**2. Production architectural fix**

1. **Choose one owner now.**
   - Delete the plain HPA.
   - Or let KEDA take it over: set `horizontalPodAutoscalerConfig.name` to the existing HPA's name, and add the `scaledobject.keda.sh/transfer-hpa-ownership: "true"` annotation.
   - Remove any `replicas:` field from the GitOps manifest.
2. **Put both signals in one ScaledObject.** One HPA works out a wanted number for each metric and takes the largest. So CPU and lag stop fighting and work together. The CPU trigger needs resource requests on the pods.
3. **Set the lag target from real speed.** Say one consumer handles 2,000 events a second (an example), and you accept 30 s of lag. Then set `lagThreshold` to 60,000, not 10.
4. **Shape how it moves.** Scale up fast, with no waiting window. Scale down slowly: a 10-minute window plus a percentage rule. Then one quiet check does not start a rebalance.
5. **Make rebalances cheap.** Use the cooperative-sticky assignor and static membership (a unique `group.instance.id` for each pod). Then a change in size moves a few partitions and does not stop the whole group.
6. **Guardrails.**
   - A Gatekeeper rule with synced data rejects an HPA whose target already has a ScaledObject.
   - Charts create either an HPA or a ScaledObject, never both.
   - Alert on `AmbiguousSelector` events, and on more than six size changes an hour.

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

If "the largest wins" is wrong for you, KEDA's `scalingModifiers` combine triggers into one formula.

**3. Key trade-offs**

- **A long scale-down window:** stable, with fewer rebalances. But you pay for up to 10 minutes of extra pods after each burst.
- **The larger of CPU and lag:** safe, but CPU can keep copies high when lag is zero. If high CPU only comes from lag, remove the CPU trigger.
- **Static membership:** fewer rebalances. But a crashed pod's partitions wait for `session.timeout.ms` before they move.
- **When to choose differently:** for a request/response API where speed matters most, keep a plain HPA on CPU or RPS. Keep KEDA for the queue consumers.

#### Follow-up question and quick answer

> **Follow-up:** HPA tolerance (how big a change must be before it acts) is stable in Kubernetes 1.37. Would a wider tolerance have fixed this?
>
> **Quick answer:** It would have reduced small swings. The default is 10%, and `tolerance` for each direction lets you widen it. But it cannot solve two owners that want 8 and 60. Fix the ownership first, then tune tolerance. Check that your KEDA version passes the field to its HPA.

> 🔗 **Go deeper:** [Q31. HPA vs KEDA vs VPA](#k8s-interview-tier2/h-q31-hpa-vs-keda-vs-vpa-what-does-each-scale-and-when-do-they-fight) · [KEDA versus the HPA](#k8s-autoscaling/h-keda-versus-the-hpa) · [Rebalancing: when the team changes](#messaging-kafka/h-rebalancing-when-the-team-changes)

### Q67. Event Hubs consumers capped by 32 partitions

> **Scenario.** A telecom's KEDA scaler on Event Hubs lag adds consumer pods up to 120. But the speed stays the same as with 32 consumers, and lag keeps growing. What hidden limit is the autoscaler ignoring? How do you redesign the scaling rule and the stream?

> **The idea:** An event stream is split into **partitions**. In one consumer group, each partition has one active owner. Extra consumers beyond that number add no speed.

#### Architectural answer

**1. Root cause / core challenge**

Partitions (the parts a stream is split into) set the upper limit on how many consumers can work at the same time.

- Within one consumer group, `EventProcessorClient` uses exclusive (epoch) ownership: one owner for each partition. Kafka-protocol consumers work the same way.
- The hub has 32 partitions. That is the maximum for each event hub on Basic and Standard.
- So 32 pods work, and 88 sit idle. The idle ones still hold connections and take part in every load-balancing round.

And on Standard, you cannot change the partition count after the hub is created.

There is a second clue. KEDA's own Event Hubs scaler limits the lag it reports to partition count × `unprocessedEventThreshold`. That is in the scaler's source code, not on its docs page.

So its demand stops at 32 pods. To reach 120, something else must have caused the scale-out. It could be a CPU trigger in the same ScaledObject.

Or a custom lag metric from Prometheus or Azure Monitor that knows nothing about partitions.

The maths (an example):

- Each consumer handles 1,500 events a second, one at a time.
- 32 × 1,500 = 48,000 events a second. That is the most they can do.
- 60,000 events arrive each second. So lag grows by 12,000 every second, whatever KEDA does.

Also check the namespace limit. On Standard, each throughput unit (TU, a block of capacity) gives 2 MB/s or 4,096 events a second of outgoing data. Throttled requests, or outgoing bytes that stay flat, mean you need more TUs, not more consumers.

To prove it:

- Read the ownership blobs in the checkpoint container (where progress is saved). There are at most 32 different owner IDs, however many pods run.
- Look for idle pods in the processor logs.
- Check lag for each partition. Is it even (consumers are too slow) or uneven (a hot key, one value with most of the traffic)?
- Compare `OutgoingMessages` with `ThrottledRequests` and the TU count.

**2. Production architectural fix**

1. **Stop the waste.**
   - Set `maxReplicaCount: 32`.
   - Remove the trigger that knows nothing about partitions.
   - Use the built-in scaler with `checkpointStrategy: blobMetadata`. That is the right value for the current .NET, Java, Python and JavaScript SDKs. With the wrong one, KEDA reads lag wrongly.
2. **Make each partition faster.** This is usually the cheapest gain.
   - Raise `PrefetchCount` and `CacheEventCount`.
   - Process events in batches (`EventProcessor<TPartition>` delivers batches; shape only — check the current docs).
   - Make calls to other services asynchronous and in bulk.
   - Save a checkpoint every N events, not after every event.
   - If order only matters for each key, split work inside a partition by key hash. Save the checkpoint at the lowest finished position.
3. **Add partitions, which means changing tier.** Work out two numbers for each partition: incoming data ÷ \~1 MB/s and outgoing data ÷ \~2 MB/s. Take the larger one (Learn's starting point for Standard). Then load test.
   - Premium allows up to 100 partitions for each hub (200 for each PU, processing unit, across the namespace).
   - Dedicated allows 1,024 for each hub.
   - Both can add partitions later, but never remove them.
4. **Move without changing the order.** Create the new hub, switch the producers, let consumers empty the old hub, then start on the new one. Adding partitions to a live hub changes which partition each key goes to. So only do it if order within a key does not matter.
5. **Guardrails.** Admission policy checks that `maxReplicaCount` ≤ partition count. Alert when lag rises while the copies are at the maximum.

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
| Faster consumers | No migration | Engineering work. Splitting by key needs careful checkpoints |
| Premium with more partitions | A higher limit, and you can add more later | Higher fixed cost. A one-time migration |
| Dedicated | The highest limit | Only worth it for very large, steady traffic |
| More TUs | Fixes throttling | No help if partitions are the limit |

#### Follow-up question and quick answer

> **Follow-up:** Why not create 32 extra consumer groups and split the work that way?
>
> **Quick answer:** Every consumer group sees *every* event. So events would be processed more than once, not shared. Consumer groups give separate views for different applications. They do not give more parallel work for one application. Standard also allows only 20 consumer groups for each hub.

> 🔗 **Go deeper:** [The real ceilings: partitions, sessions, brokers and databases](#messaging-dapr-keda/h-the-real-ceilings-partitions-sessions-brokers-and-databases) · [Partition count: the number you can't take back](#messaging-kafka/h-partition-count-the-number-you-can-t-take-back) · [EventProcessorClient with Blob checkpoints](#messaging-kafka/h-4-the-event-hubs-native-way-eventprocessorclient-with-blob-checkpoints)

### Q68. Empty Prometheus query scales processors to zero

> **Scenario.** A factory sensor team scales its data processors with a KEDA Prometheus scaler. During a shift change, Managed Prometheus fell behind and the query returned nothing. KEDA scaled the processors to zero while 2 million readings waited. How do you make scaling fail safely?

> **The idea:** "No data" isn't the same as "no work". If a scaler treats an empty query result as zero, it can remove every worker while work waits.

#### Architectural answer

**1. Root cause / core challenge**

KEDA treated "no data" as "no work". The Prometheus scaler's `ignoreNullValues` defaults to `true`. With that setting, an empty result counts as the value 0, not as an error. That one default caused a chain of events:

1. The value 0 is at or below `activationThreshold`, so the ScaledObject becomes inactive.
2. `minReplicaCount` defaults to 0. After `cooldownPeriod` (default 300 s), KEDA scales the target to zero.
3. A `fallback` block, if they had one, never ran. Fallback counts *errors*, and an empty result is not an error.
4. At zero, the HPA is inactive. Nothing scales the target up again until the metric returns.

The deeper design mistake is this. The processors scaled on a *second-hand* metric: monitoring data about the waiting work, which arrives with its own delay. They did not scale on the waiting work itself. When the monitoring system stopped, scaling stopped too.

To prove it:

- Run the same PromQL query in Grafana for the time of the incident, and see the gap.
- Check KEDA events for `KEDAScaleTargetDeactivated` at the time of the gap.
- In the `keda-operator` logs, look for the scaler returning 0 with no errors.
- Check the backlog on the broker (the message service) for the same minutes.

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

1. **Scale on the real source.** Assume the readings wait in Event Hubs. Make the built-in Event Hubs scaler the main trigger, so the broker's own count controls scale. Keep Prometheus as a second signal, or remove it.
2. **Make "no data" an error.** Set `ignoreNullValues: "false"`, so an empty result makes the trigger fail. Make the query allow for data that arrives late, for example `max(last_over_time(line_backlog[5m]))`. Then a late sample still returns its last value.
3. **Add fallback, and make sure it can work.**
   - Set `failureThreshold: 3`, and `replicas` sized for the normal load of a shift.
   - Fallback works through the HPA. So keep `minReplicaCount` at 1 or more for critical processors. At zero there is no active HPA to raise the number.
   - A minimum of 2, one in each zone, also stops one bad check from emptying the line.
4. **Scale down slowly.** Use a long `cooldownPeriod` and a scale-down window of about 15 minutes. Losing work costs more than 15 minutes of spare pods.
5. **Guardrails.**
   - Alert when `keda_scaler_detail_errors_total` rises.
   - Alert when copies drop while the broker backlog is above X.
   - Alert on how fresh the data in Managed Prometheus is.
   - Add a chaos test (break something on purpose) that blocks the query address. It checks that copies never fall below the fallback number.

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

- **A minimum of 2:** a small idle cost every hour, but you never reach zero by accident.
- **Fallback copies:** a fixed guess. Too low and you serve too little at peak. Too high and you overspend during a long outage. Set it to the normal shift load and review it each quarter.
- **`last_over_time`:** can scale on a value that is five minutes old. That is fine for a backlog, but wrong for a rate that changes fast.
- **Scaling on the broker:** the most direct signal. But it needs permission to read the broker, and a checkpoint store that the scaler can read.

#### Follow-up question and quick answer

> **Follow-up:** If KEDA scales on Event Hubs, why keep Prometheus at all?
>
> **Quick answer:** Only when the message count does not show the real cost of the work. For example, slow writes to another system may make each reading expensive. Then scale on the larger of the two. Never let the second-hand metric be the only trigger.

> 🔗 **Go deeper:** [Consumer lag: four shapes, four different fixes](#messaging-operations/h-consumer-lag-four-shapes-four-different-fixes) · [Scaling down safely](#k8s-autoscaling/h-scaling-down-safely) · [Q65. Dead KEDA scalers after pod identity removal](#sa-m02/h-q65-dead-keda-scalers-after-pod-identity-removal)

### Q69. Java start-up CPU and 22% cluster utilisation

> **Scenario.** An appointment booking service for health clinics has Java pods. They need 3 CPU for 90 s at start and 0.4 CPU after that. So requests are set high, and the cluster is only 22% used. How do you use in-place pod resize, start-up probes and VPA to cut cost without slowing rollouts?

> **The idea:** The scheduler reserves capacity by **requests**, not real use. Sizing requests for a short start-up peak means paying for that peak all day.

#### Architectural answer

**1. Root cause / core challenge**

The scheduler reserves capacity based on *requests*. You pay for requests sized for a 90-second peak every second the pod lives. Take 40 pods (an example):

- Reserved: 40 × 3 = 120 vCPU.
- Used in normal running: 40 × 0.4 = 16 vCPU. That is 13% of what these pods reserve.
- The other 104 vCPU is paid for and idle. That is how the whole cluster ends up at 22%.

Where the burst comes from: the JVM (Java virtual machine) loads classes, compiles code (JIT) and starts the framework all at once. Suppose the 3 CPU is also a *limit*. Then cutting only the request would get start-up slowed down by CFS. So start-up and rollouts would take longer.

There are two traps:

- **VPA** (Vertical Pod Autoscaler, which changes CPU and memory requests). AKS says VPA does not support workloads on the JVM, because it cannot see real heap (Java memory) use. Let it change CPU only, never memory.
- **Learning the wrong number.** A VPA that learns from start-up spikes will suggest about 3 CPU again.

To prove it:

- Container Insights or Prometheus: `container_cpu_usage_seconds_total` for each pod, compared with requests, from start to normal running.
- `container_cpu_cfs_throttled_periods_total` during start-up.
- Time to Ready for each pod in the last rollout.

**2. Production architectural fix**

1. **Cheapest first: make the pod Burstable and borrow idle CPU.**
   - Request 0.5 CPU, and remove the CPU limit (or set it to 3). Start-up then uses spare CPU on the node.
   - Set `-XX:ActiveProcessorCount`, so the JVM does not size its thread pools for every core on the node.
   - Keep the memory request equal to the memory limit.
   - The risk is a rollout where many pods start on the same node, so limit `maxSurge`.
2. **Where start-up must be guaranteed: give extra CPU, then shrink without restart.** In-place pod resize is GA in Kubernetes 1.35. Use `resizePolicy` with CPU set to `NotRequired`, so lowering CPU does not restart the container. Kube Startup CPU Boost is an open-source controller that does exactly this: it raises CPU when the pod is created, and restores it after `Ready`. It is v0.21.x with an alpha API, and it is not an officially supported Google product. Two rules to remember:
   - A resize cannot change the pod's QoS class.
   - The scheduler still reserves the higher value while the pod starts. So the surge needs spare room.
3. **Use a start-up probe (start-up check), not a long liveness delay.** Use `failureThreshold: 30` and `periodSeconds: 5` (150 s of grace). Readiness keeps traffic away until warm-up is done.
4. **VPA for normal running, CPU only.**
   - Set `controlledResources: ["cpu"]` and `minAllowed: 0.4`.
   - Use `updateMode: InPlaceOrRecreate`, which is available on AKS 1.34+ and GA from VPA 1.6.
   - First run it in `Off` mode (suggestions only) for a week and compare.
   - Do not use it together with an HPA on CPU. Scale the number of copies on RPS instead.
5. **Make the burst itself smaller.** Use CDS or AppCDS archives, or the JDK AOT cache (JDK 24+, JEP 483), and fewer libraries. These save start-up work in advance. CRaC exists in some OpenJDK builds (check your vendor).
6. **Guardrails.** A policy requires a start-up probe on JVM images. Alert when requested ÷ used CPU stays above 2 for a week.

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

**After** (an example): 40 × 0.5 = 20 vCPU reserved, not 120. That frees about six 16-vCPU nodes. Use measured against requests rises to about 80%.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Burstable, no CPU limit | Simplest. Biggest saving | Start-up speed depends on neighbours. Risk of a noisy neighbour |
| Extra CPU then resize | Guaranteed start-up CPU | One more controller. The surge needs spare room for 90 s |
| VPA, CPU only | Follows slow change over time | Must ignore start-up. Cannot run next to an HPA on CPU |
| Work on JVM start-up | Lowers the peak itself | Build pipeline changes, and an archive for each image |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep 3 CPU and just run fewer, bigger pods?
>
> **Quick answer:** Fewer pods still each reserve their 90-second peak, so the share of waste hardly changes. Also, losing one pod now takes away a bigger part of the capacity. The fix is to stop paying for the peak during normal running, not to arrange it differently.

> 🔗 **Go deeper:** [In-place pod resize: changing a pod without killing it](#k8s-autoscaling/h-in-place-pod-resize-changing-a-pod-without-killing-it) · [VPA: right-sizing the requests](#k8s-autoscaling/h-vpa-right-sizing-the-requests) · [QoS classes: who gets evicted first](#k8s-pod-lifecycle/h-qos-classes-who-gets-evicted-first)

### Q70. NAP picks big general-purpose SKUs for transcode

> **Scenario.** A media company replaced the cluster autoscaler with Node Auto Provisioning (NAP, which picks node sizes itself). Its compute bill rose 30%. NAP keeps choosing large general-purpose VM sizes for small, uneven video converting pods. How do you set NodePool limits and consolidation to get the expected savings?

> **The idea:** **Node Auto Provisioning** picks node sizes only from what your NodePool rules allow. If the rules are narrow or vague, you won't get the savings.

#### Architectural answer

**1. Root cause / core challenge**

NAP (Node Auto Provisioning, built on Karpenter) does what it is told, and it was told very little.

- **It picks only from what is allowed.** The default NodePool (a set of rules for new nodes) allows only the D family, on-demand. So the video converting work (transcode) is never offered the F family (compute-optimised, more CPU) or Spot.
- **It packs bursts onto big nodes.** Karpenter collects the waiting pods and works out a tight fit (bin-pack), using requests only. A burst of 40 pods at 2 vCPU each (an example) lands on one or two large VMs.
- **Big nodes stay after the burst.** When the burst ends, a few long transcode jobs keep each big node alive. Consolidation (moving pods onto fewer nodes) cannot move them if:
  - the pods carry `karpenter.sh/do-not-disrupt`, or
  - a PDB blocks eviction, or
  - the policy is `WhenEmpty`.

  Six pods × 2 vCPU on 128 vCPU is 9% use.
- **It can leave your discounts behind.** Reservations (paid in advance for a discount) may have been bought for the VM size of the old fixed pool. Then NAP's new sizes are billed at pay-as-you-go prices, while the reservation is not used. That alone can explain much of a 30% rise.

To prove it:

- `kubectl get nodeclaims -o wide` shows the VM type, age and node pool.
- Compare requested with allocatable vCPU for each node over a day.
- Check the Karpenter events: why was each node not consolidated?
- In Cost Management, group by meter and VM size, and check the report on reservation use.
- The AKS cost analysis add-on (Standard or Premium tier, built on OpenCost) shows *idle charges* for each cluster.

**2. Production architectural fix**

1. **A separate NodePool for transcode.**
   - Allow the F and D families.
   - Limit node size with `karpenter.azure.com/sku-cpu` `Lt 17` (16 vCPU or less). Then a burst spreads across nodes that can each empty quickly.
   - Allow `spot` plus `on-demand`, if jobs save progress and retry. NAP prefers Spot when both are allowed.
   - Taint the pool, so only transcode pods land there.
2. **Consolidate strongly here.**
   - Use `WhenEmptyOrUnderutilized` with a short `consolidateAfter`. Learn's NAP page says `consolidateAfter` works only with `WhenEmpty`. Upstream Karpenter v1 (the open-source project) allows both, so check the current docs.
   - Add a disruption budget (`nodes: "20%"`).
   - Keep `do-not-disrupt` for jobs longer than a few minutes. Let short jobs be moved.
3. **Use what you already paid for first.** Add a NodePool with a higher `weight`, fixed to the reserved VM size, with `limits.cpu` equal to the reserved vCPU. NAP fills it first, then moves extra work to the flexible pool.
4. **Set limits and sizes.** Set `limits.cpu` on each pool, to limit the damage and the budget. Set transcode requests from measured use, because Karpenter sizes nodes from requests only.
5. **Prove the saving.** Record two weeks of cost for each transcoded hour first (Cost Management, tagged by pool). Make the change, then compare. Also track reservation use and idle charges.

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

- **Smaller nodes:** they consolidate faster and lose less when Spot is taken back. But each node has fixed overhead (DaemonSets and reserved resources), and nodes change more often.
- **Strong consolidation:** lower idle cost, but pods move more often. That is fine for transcodes that can retry. It is wrong for parts of the system that hold state.
- **Spot:** the biggest discount, but only for work that saves progress. Keep a weighted on-demand fallback.
- **Reservation-first pool:** uses what you paid for, but ties you to one VM size. A compute savings plan is more flexible when sizes keep changing.

#### Follow-up question and quick answer

> **Follow-up:** Why not just fix NAP to one VM size, like the old pool?
>
> **Quick answer:** Then you have rebuilt the cluster autoscaler with extra steps. And when that size runs out in a zone, scale-out stops. Limit the families and sizes, keep several choices, and let consolidation pick the cheapest one that fits.

> 🔗 **Go deeper:** [Nodes: the cluster autoscaler versus Node Auto Provisioning](#k8s-autoscaling/h-nodes-the-cluster-autoscaler-versus-node-auto-provisioning) · [5. NAP NodePool and headroom](#k8s-autoscaling/h-5-nap-nodepool-and-headroom) · [Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans)

### Q71. Consolidation 502s during peak search

> **Scenario.** A travel booking site turns on NAP consolidation (moving pods onto fewer nodes). Every 20 minutes during busy search times, users see a burst of 502 errors as nodes are emptied and replaced. What is the root cause? How do you tune consolidation, node disruption budgets and pod protections?

> **The idea:** **Consolidation** moves pods so that fewer nodes are needed. It's safe only when pods are built to be moved without dropping requests.

#### Architectural answer

**1. Root cause / core challenge**

Consolidation works as designed. The pods were not designed to be moved. Three things happen together:

- **NAP consolidates quickly by default.**
  - The `default` NodePool that AKS creates sets `consolidateAfter: 0s` and a budget of `nodes: "30%"`.
  - It sets no `consolidationPolicy`. So Karpenter's default, `WhenEmptyOrUnderutilized`, applies.
  - A node becomes a candidate as soon as its pods could fit elsewhere, or a cheaper VM size could replace it.
- **Peak traffic feeds it.**
  - Every HPA scale-in during the search peak leaves nodes half empty.
  - Karpenter cordons them (stops new pods), evicts the pods, and deletes or replaces the nodes, up to 30% of the pool at once.
  - The 20-minute rhythm comes from the HPA scale-in cycle plus consolidation. It is not a timer you set.
- **The pods lose traffic when evicted.**
  - A pod gets SIGTERM (the stop signal) while the gateway still sends traffic to its IP for a few seconds.
  - With no pause before stopping, the app exits, and the gateway returns 502.
  - If the gateway's own pods are on a node being removed, every connection through them breaks.

To prove it:

- Put the 502s per minute from the gateway logs next to Karpenter's decisions. Use `kubectl get events -A --field-selector source=karpenter`, the `AKSControlPlane` category `karpenter-events`, and the `karpenter_voluntary_disruption_decisions_total` metric. Bursts should start seconds after an `Underutilized` disruption.
- Run `kubectl get pdb -A`. No PDBs, or PDBs with large `ALLOWED DISRUPTIONS`, mean that nothing slows the drain.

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

1. **Stop the damage with a budget for limited hours.** Add a budget that blocks only the `Underutilized` reason during peak hours. Still allow `Empty` and `Drifted`. An empty node carries no traffic. Drift (nodes that no longer match the wanted setup) must keep node images moving. Budget schedules use UTC only.
2. **Slow consolidation down.**
   - Raise `consolidateAfter` to about 15 minutes. The timer starts again each time a pod arrives on the node or leaves it. So busy, changing nodes are left alone.
   - Karpenter v1 applies it to both policies. One Learn comment says `WhenEmpty` only, so check with `kubectl explain`.
   - Also make the HPA scale-down stabilisation window longer, so fewer changes reach the nodes.
3. **Make every eviction safe.**
   - Give each API a PDB with `maxUnavailable: 10%`. Karpenter does not evict pods whose PDB blocks it.
   - Add a pre-stop hook that waits 10–15 s. Then the pod is removed from the service list before it stops listening. The built-in `sleep` action is stable from Kubernetes 1.34, according to the KEP tracker.
   - Set `terminationGracePeriodSeconds` longer than the wait plus the drain time.
   - On SIGTERM, the app should fail its readiness check and finish the requests in progress.
4. **Protect the front door.** Run gateway pods on the system pool, or on their own NodePool with `consolidationPolicy: WhenEmpty`. For short protection, use `karpenter.sh/do-not-disrupt: "30m"`. It protects a pod for 30 minutes after it starts.
5. **Avoid one trap.** Do not set a short NodePool `terminationGracePeriod` to "speed things up". When it runs out, Karpenter deletes pods even if PDBs or `do-not-disrupt` would block this.
6. **Guardrails.** Alert on any `Underutilized` decision inside the peak window. In each load test, delete a NAP node during the run and check that there are zero 5xx errors.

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

- **Block during peak hours:** you pay for half-empty nodes for 14 hours. This is usually cheap compared with lost bookings, but measure it.
- **Longer `consolidateAfter`:** fewer moves, but slower savings after a real scale-down.
- **Pre-stop wait:** every rollout and drain takes about 15 s longer for each pod.
- **`do-not-disrupt` everywhere:** this stops 502s. But it also stops consolidation and drift, so costs and old images come back. Use the time-limited form or budgets instead.
- **When to choose differently:** if pods already drain cleanly, keep consolidation on all day with `nodes: "1"`.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `consolidationPolicy: WhenEmpty` on the whole pool?
>
> **Quick answer:** That removes the 502s and also most of the savings. NAP would never again repack half-empty nodes or switch to cheaper VM sizes. A scheduled budget for one reason repacks in quiet hours, and protects the hours that earn money.

> 🔗 **Go deeper:** [The termination sequence: the race behind the 15-second errors](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors) · [Scaling down safely](#k8s-autoscaling/h-scaling-down-safely) · [Q61. Crash-looping pods stall a node image upgrade](#sa-m02/h-q61-crash-looping-pods-stall-a-node-image-upgrade)

### Q72. Spot batch and on-demand API in NAP

> **Scenario.** A risk analysis team wants NAP to use Spot capacity for night risk simulations, and on-demand nodes for its pricing API. Last week, Spot evictions took down the API because both ran on the same nodes. How do you design NodePools, taints and a fallback for capacity?

> **The idea:** **Spot** nodes can be taken away at any time. If one pool allows both Spot and regular nodes, nothing keeps your important API off Spot.

#### Architectural answer

**1. Root cause / core challenge**

Nothing told NAP that the API must not run on Spot. This is the likely chain:

- **One NodePool allowed both capacity types.** Someone added `spot` to the `karpenter.sh/capacity-type` requirement to cut the batch bill. (The AKS `default` pool comes with `on-demand` only.) When both are allowed, NAP prefers Spot. So every pod placed through that pool, the API too, got Spot nodes.
- **No taint kept the API away.** With a Spot pool under the cluster autoscaler, AKS adds the `kubernetes.azure.com/scalesetpriority=spot:NoSchedule` taint for you. A NodePool only has the taints you write into it. So check `kubectl describe node`, and do not assume there is one.
- **Consolidation mixed them more.** Karpenter packs pods onto the fewest and cheapest nodes. So API pods ended up next to the Monte Carlo (simulation) workers.
- **Evictions happen together.** When Azure takes back Spot capacity for a VM size in a zone, several nodes go at once, with only seconds of warning. PDBs do not control this kind of loss. So several API copies died at the same time.

To prove it:

- Run `kubectl get nodes -L karpenter.sh/capacity-type,karpenter.sh/nodepool,topology.kubernetes.io/zone`.
- Match the API pods to nodes with `kubectl get pods -o wide`.
- Match the deleted NodeClaims in the Karpenter events with the Spot eviction entries in the Activity Log.

**2. Production architectural fix**

1. **Right away.** Give the pricing API a required node affinity of `karpenter.sh/capacity-type In [on-demand]`, then restart the rollout. The scheduler moves it off Spot, and NAP creates on-demand nodes for it.
2. **Make the NodePools exclude each other.** Learn advises NodePools whose rules do not overlap.
   - `general`: on-demand only, with no taint. Anything with no preference lands here.
   - `spot-batch`: tainted `workload=batch:NoSchedule` and labelled `workload: batch`. Only the Monte Carlo Jobs tolerate the taint and select the label.
3. **Choose the fallback on purpose.**
   - If the batch must finish by morning, let `spot-batch` allow both `spot` and `on-demand`. Karpenter tries Spot first. When Spot is not available, it uses on-demand, "generally within milliseconds". It remembers the failed option for 3 minutes. Limit the cost with `limits.cpu`.
   - If cost matters more than the deadline, allow Spot only and let the run wait.
   - In both cases, allow many VM sizes (several families and generations, all three zones). More kinds of Spot capacity means fewer evictions at the same time.
4. **Make the batch able to survive eviction.**
   - Write each Monte Carlo part as an Indexed Job that saves its results as it goes.
   - Add a `podFailurePolicy` that ignores failures with the `DisruptionTarget` condition (stable since Kubernetes 1.31). Then Spot evictions do not use up `backoffLimit` (the retry limit).
   - Mark running workers with `karpenter.sh/do-not-disrupt: "true"`, so consolidation never kills a half-finished part. Spot eviction still can.
5. **Guardrails.**
   - Add a `ValidatingAdmissionPolicy` that rejects two things: pods outside the batch namespace that tolerate `workload=batch`, and pricing pods without the on-demand affinity.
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
| Spot with on-demand fallback | The run finishes on time | Some nights cost on-demand prices. `limits.cpu` limits the total |
| Spot only | Lowest cost | The run may finish late or not at all |
| `WhenEmpty` on the batch pool | Never moves running parts | Half-used Spot nodes stay until their pods finish |
| A long list of VM sizes | Fewer evictions at the same time | Speed differs between nodes. Test the model on each family |

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why the API cannot use Spot too, if it has enough copies.
>
> **Quick answer:** It can, but only above a minimum. Run enough on-demand copies to carry the peak load alone. Then add a second Deployment on Spot for extra room. Then if many Spot nodes are evicted together, you lose spare capacity, not the service level.

> 🔗 **Go deeper:** [Spot node pools](#k8s-autoscaling/h-spot-node-pools) · [Taints, tolerations and node affinity](#k8s-control-plane/h-taints-tolerations-and-node-affinity) · [5. NAP NodePool and headroom](#k8s-autoscaling/h-5-nap-nodepool-and-headroom)

### Q73. Windows and IPv6 where NAP falls short

> **Scenario.** A shop's platform team needs Windows node pools and IPv6 dual-stack in a new region. They learn that NAP supports neither. Do you run NAP next to cluster autoscaler pools, stay on the cluster autoscaler, or split clusters? What does each cost to run?

> **The idea:** First check what is truly unsupported and what is only not generally available yet. Then weigh the running cost of mixing tools against splitting clusters.

#### Architectural answer

**1. Root cause / core challenge**

First correct the starting idea. In December 2026 the problem is mostly "NAP is in preview for this", not "impossible". And without NAP, the problem is gone.

- **NAP and Windows.** The NAP overview still lists Windows node pools as unsupported. But the `AKSNodeClass` page describes `Windows2022` and `Windows2025` image families in **preview**. Neither works with the Cilium data plane (the network layer).
- **NAP and dual-stack (IPv4 and IPv6 together).** Dual-stack with NAP is in **preview**. IPv6 only is not supported.
- **Windows plus IPv6 works without NAP.** Azure CNI Overlay dual-stack first became GA for Linux only. The AKS release notes of 17 July 2026 say that Windows no longer needs a preview registration either. So "stay on the cluster autoscaler" is a real answer now. Old articles still name the `AzureOverlayDualStackPreview` flag.
- **Link with networking.** Learn recommends Cilium for NAP, and Cilium is Linux only. So a cluster with Windows cannot use NAP's recommended networking.
- **Running both is only a bridge.** The cluster autoscaler and NAP can share a cluster only with the `AllowClusterAutoscalerAndNAP` registration, and with `cas-block` and `nap-block` taints. Learn warns that running both forever "can cause unpredictable scaling behavior". It describes this as a migration path.

The first question to answer is where IPv6 is really needed:

- At the edge (where users connect), for shoppers' devices.
- Or inside the cluster, because pods must call services that only speak IPv6.

Then size the two groups: Windows vCPU and Linux vCPU at peak.

**2. Production architectural fix**

The three options, and what you pay for each:

| Option | What it costs to run |
|---|---|
| **A. NAP next to autoscaled pools** | Preview flag, two scalers, migration taints on every workload, and no Cilium. Highest running risk |
| **B. One cluster on the cluster autoscaler** | No preview flag for Windows or Linux dual-stack. But no NAP, and no Cilium while Windows is in the cluster. Worse packing: one VM size for each pool, so more pools and more VPA sizing |
| **C. Split clusters** | Two control planes (two Standard tier charges). Add-ons, ingress and monitoring twice. Two upgrade schedules. Fleet Manager update runs reduce the upgrade work |

**I choose C, and where IPv6 is needed decides its shape.**

1. **Windows cluster: IPv4, cluster autoscaler, Overlay without Cilium.** Every part of this is GA. Run it with the patch schedule from Q58.
2. **IPv6 at the edge.** Publish both clusters through Azure Front Door. Microsoft's networking guidance says its global addresses are dual-stack, in front of IPv4 servers (check the Front Door docs for your SKU). Shoppers get IPv6 without a single IPv6 pod.
3. **Linux cluster, if IPv6 is only needed at the edge:** IPv4, NAP, Overlay plus Cilium. You get NAP's tight packing where most of the compute is.
4. **Linux cluster, if pods need IPv6:** dual-stack on the cluster autoscaler (GA) until NAP dual-stack is GA. Then move using the taints for running both. That is a change to cluster settings, not to the app.
5. **Keep workloads easy to move.** Pods choose nodes by what the node can do, never by pool name. Look again when NAP supports Windows and dual-stack as GA.

Choose B if Windows pods themselves need IPv6, or if the Linux part is small and one platform team cannot afford a second cluster.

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

- **A** saves one cluster, but puts previews on top of a feature flag. I would only use it as a short bridge during migration.
- **B** has one upgrade schedule and needs no preview. But it gives up NAP everywhere.
- **C** doubles the fixed platform overhead. But every production path is GA, and NAP's savings apply to the large Linux part. It pays off once there are more than a few Linux nodes.
- **IPv6 only at the edge** cannot serve internal clients that only speak IPv6.

#### Follow-up question and quick answer

> **Follow-up:** Could you keep Windows on a pool of fixed size inside the NAP cluster, with no autoscaler at all?
>
> **Quick answer:** Learn's migration path does keep existing pools at a fixed count with NAP turned on. So you do not need the flag for running both. But the NAP overview says "Windows node pools aren't supported". It does not clearly allow manual Windows pools on a NAP cluster. You would also still lose Cilium. Ask Microsoft support to confirm it first, and accept that someone must manage Windows capacity by hand.

> 🔗 **Go deeper:** [Q58. Windows pools, patch cadence and the exit plan](#sa-m02/h-q58-windows-pools-patch-cadence-and-the-exit-plan) · [Nodes: the cluster autoscaler versus Node Auto Provisioning](#k8s-autoscaling/h-nodes-the-cluster-autoscaler-versus-node-auto-provisioning) · [Q33. Cluster autoscaler vs Node Auto Provisioning](#k8s-interview-tier2/h-q33-cluster-autoscaler-vs-node-auto-provisioning-what-s-the-difference)

### Q74. NAP nodes drifting into one zone

> **Scenario.** Over a month, an insurer's nodes created by NAP slowly end up in one availability zone. A problem in that zone then removes 70% of claims API capacity at once. Why did the nodes become uneven? How do you force zone spread in both pod scheduling and node creation?

> **The idea:** Node provisioning chooses by price and fit, not by zone. Zone balance comes from rules on your pods, so you must ask for it.

#### Architectural answer

**1. Root cause / core challenge**

Karpenter chooses for price and fit, not for zones. Its docs say clearly that NodePools "do not attempt to balance or rebalance the availability zones for their nodes". Zone balance comes only from rules on the pods. Over a month, several forces push in the same direction:

- **The cheapest or available option wins.** A new node goes to any VM size and zone that fits and is available. When one zone returns an allocation failure, Karpenter remembers that option as unavailable for 3 minutes, and starts the node elsewhere.
- **Consolidation never rebalances.** It deletes or replaces whichever nodes save the most money, wherever they are. Each step is reasonable, but together they drift.
- **Weak or broken spread rules.**
  - `whenUnsatisfiable: ScheduleAnyway` is only a preference.
  - A `labelSelector` that does not match the pod's own labels creates "ghost pods" that never count for the spread.
  - A spread rule is checked only when a pod is scheduled. Kubernetes documents that scale-down can leave pods unbalanced.

The maths of the outage:

- With 70% in one zone, losing that zone leaves 30%.
- With an even spread over three zones, losing one zone leaves 67%.
- To keep 100% after losing a zone, each zone must be able to carry half the peak. So you create 150% (an example of N+1 sizing by zone).

To prove it:

- Run `kubectl get nodes -L topology.kubernetes.io/zone,karpenter.sh/nodepool` and count the nodes in each zone.
- Count the claims API pods in each zone:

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

1. **Put a strict spread rule on the workload.**
   - Use `topologySpreadConstraints` on `topology.kubernetes.io/zone` with `maxSkew: 1`, `whenUnsatisfiable: DoNotSchedule` and `minDomains: 3`.
   - Use `matchLabelKeys: [pod-template-hash]`, so each rollout spreads its own ReplicaSet.
   - Karpenter supports the zone key, and creates nodes in the zone that the waiting pod needs.
2. **Let the NodePool offer every zone.** List all three zones in the `topology.kubernetes.io/zone` requirement. Keep the list of VM sizes long enough that every zone has capacity. Learn suggests `az vm list-skus --location <region> --zone` to check what each zone offers.
3. **Rebalance what is already uneven.** A new rule does not move running pods. Do a `kubectl rollout restart` under the PDB, or run the descheduler's topology-spread strategy on a schedule. The descheduler is a tool that moves pods to better places.
4. **Size for the loss of a zone.** Set the HPA minimum copies from the 150% rule, not from the average. Use a PDB, so consolidation can never take the last copies in a zone.
5. **Guardrails.**
   - Add an admission policy that rejects claims Deployments without a `DoNotSchedule` zone spread.
   - Send a daily alert when any zone holds more than 40% (an example) of a tier's pods.
   - Run a drill each quarter where one zone goes down.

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

- **`DoNotSchedule`:** if one zone has no capacity for any allowed VM size, new copies stay Pending. They do not pile into healthy zones. That is the right way to fail if you want to survive, but alert on it.
- **150% sizing:** you pay for a third more compute than an even spread of N. In return you survive the loss of a zone with no drop in service.
- **Strict spread rules reduce consolidation savings,** because Karpenter cannot pack as tightly across zones.
- **When to choose differently:** for batch work, or work you can run again, keep `ScheduleAnyway` and take the cheaper packing.

#### Follow-up question and quick answer

> **Follow-up:** Why not create three NodePools, one for each zone, with equal `limits`?
>
> **Quick answer:** NodePool limits cap totals. They do not force balance. Karpenter would still fill the cheapest zone up to its cap first. And you would manage three sets of disruption and drift settings. Put the spread rule on the pods that must survive, and let the NodePool offer every zone.

> 🔗 **Go deeper:** [5. Zone failure: shut down one zone of the AKS node pool](#sre-postmortems-chaos/h-5-zone-failure-shut-down-one-zone-of-the-aks-node-pool) · [Availability sets vs availability zones](#az-bcdr/h-availability-sets-vs-availability-zones) · [Q60. Enforcing sane PDBs across 50 teams](#sa-m02/h-q60-enforcing-sane-pdbs-across-50-teams)

### Q75. Confidential-only nodes for regulated pods

> **Scenario.** A bank audit finds NAP can create nodes from any VM family the subscription has quota for. This includes types without confidential computing, which regulated work must use. How do you make sure regulated pods only run on approved, compliant node types?

> **The idea:** A regulation limits which node types may run certain pods. Automatic node choice can break that unless you control both node creation and pod placement.

#### Architectural answer

**1. Root cause / core challenge**

There are two separate gaps, and one fact that changes the design.

- **The fact.** A confidential VM (CVM) keeps data encrypted while it is being used. Learn's CVM page says that Ubuntu and Azure Linux confidential VM node pools cannot use NAP. `AKSNodeClass` has settings for Trusted Launch and encryption-at-host, but no confidential VM option. So NAP can never supply compliant nodes. Regulated pods must run on CVM node pools managed by AKS, such as `Standard_DC4as_v5` (AMD SEV-SNP). AKS now also supports Intel TDX sizes, on Ubuntu 26.04 (preview). Check Learn's CVM sizes page for current names.
- **Gap 1: nothing ties the pods to these nodes.** A pod with no node rules can go to any NodePool. The AKS `default` pool allows only the D family. But a NodePool that a team writes without a `sku-family` rule can choose anything the quota allows.
- **Gap 2: nothing controls the NodePools.** `NodePool` and `AKSNodeClass` are ordinary CRDs (custom resource types). Anyone with write access can make a VM size list longer. They can also put a label such as `compliance: cvm` on ordinary nodes. So NAP node labels can only be trusted as much as the RBAC on NodePools.

To prove it:

- Join `kubectl get pods -n <regulated-ns> -o wide` with `kubectl get nodes -L node.kubernetes.io/instance-type,karpenter.sh/nodepool`. Any regulated pod on a NAP node is an audit finding.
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

1. **Build the compliant pool outside NAP.**
   - Use `az aks nodepool add` with an approved CVM size, the taint `compliance=confidential:NoSchedule` and the label `compliance=confidential`.
   - Labels and taints on these pools are set through ARM (Azure Resource Manager), controlled by Azure RBAC and Azure Policy.
   - On a NAP cluster, keep this pool at a fixed size with planned spare room. Autoscaling it needs the `AllowClusterAutoscalerAndNAP` registration (Q73).
   - A separate regulated cluster without NAP is often easier to defend.
2. **Tie regulated pods with rules that a NodePool cannot fake.**
   - Require `kubernetes.azure.com/agentpool In [cvmpool]`.
   - Require `karpenter.sh/nodepool DoesNotExist`, so no NAP node ever matches.
   - Tolerate the compliance taint.
   - No NodePool can meet these rules. So NAP leaves the pod alone and does not invent a node (shape only; prove this in a test cluster).
3. **Enforce it at admission.** A `ValidatingAdmissionPolicy` (GA since 1.30, as used in Q60), bound to namespaces labelled `data-class=regulated`, rejects pods without that affinity and toleration. Add Azure Policy in Audit mode to report across all clusters.
4. **Control NAP itself.**
   - Only the platform GitOps identity may write `nodepools.karpenter.sh` and `aksnodeclasses.karpenter.azure.com`. Remove those permissions from team roles.
   - A second admission policy rejects any NodePool without a `karpenter.azure.com/sku-family` rule from the approved list. It also rejects any NodePool with the `compliance` label or taint.
   - You do not need to turn off the `default` NodePool; manage it with GitOps. If you switch `--node-provisioning-default-pools` to `None`, the existing pools are not deleted. You must then replace the `system-surge` capacity yourself.
5. **Use quota as a safety net, not a control.** Ask for quota only for approved families. It fails loudly, but does not decide where pods go.
6. **Check all the time.** Alert daily on any regulated pod on a node whose VM type is not on the CVM allow list.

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
| Fixed-size CVM pool on a NAP cluster | Simple, easy to audit | You pay for spare room. Scaling by hand |
| Separate regulated cluster | Clear audit boundary, autoscaler allowed | A second control plane and upgrade schedule |
| Admission policies | A wrong placement cannot even be submitted | Policies can drift. They need tests in CI |
| Quota limits | Hard stop for families not approved | Too blunt: also blocks real growth |

#### Follow-up question and quick answer

> **Follow-up:** All pods on a CVM node share one trust boundary. Is that enough for the regulator?
>
> **Quick answer:** CVMs protect against the host and the operator, not against other pods on the same node. Keep the pool tainted for regulated workloads only, and add network policy and workload identity. If the regulator wants each pod isolated, that is a separate design. Learn lists both pod sandboxing and confidential containers as unsupported on CVM node pools.

> 🔗 **Go deeper:** [Azure Policy for AKS: the inspector for the whole estate](#k8s-security/h-azure-policy-for-aks-the-inspector-for-the-whole-estate) · [Authorisation: Kubernetes RBAC and Azure RBAC for Kubernetes](#k8s-security/h-authorisation-kubernetes-rbac-and-azure-rbac-for-kubernetes) · [Q60. Enforcing sane PDBs across 50 teams](#sa-m02/h-q60-enforcing-sane-pdbs-across-50-teams)

## Pod networking: Azure CNI, Overlay and Cilium (Q76–Q83)

Every pod needs a network address and rules about who it may talk to. These cases cover addresses, traffic rules, DNS and the way out of the cluster.

### Q76. Flat CNI subnet exhausted at 900 pods

> **Scenario.** A UK retail bank uses flat Azure CNI. During a Black Friday scale-out at 900 pods, the subnet runs out of IP addresses, and new pods hang in ContainerCreating. Do you grow the VNet, move to Azure CNI Overlay, or use dynamic pod IP allocation? What breaks with each?

> **The idea:** With flat Azure CNI, every node reserves addresses for all the pods it could hold. So a subnet fills up according to node count, even before the pods arrive.

#### Architectural answer

**1. Root cause / core challenge**

CNI (Container Network Interface) is the part that gives pods their network. Flat (legacy node subnet) Azure CNI uses up addresses per **node**, not per pod. Every node reserves `maxPods` IPs in advance, plus one for itself, whether the pods arrive or not. The default `maxPods` is 30. So each node costs 31 addresses.

Take an example /22 node subnet: 1,024 addresses minus 5 that Azure reserves = 1,019 you can use.

- 32 nodes × 31 = 992 addresses, leaving 27.
- The 33rd node, or one surge node for an upgrade, needs 31 more. It does not fit.
- 32 nodes give room for 960 pods. But CPU requests fit about 28 pods on each node. So the cluster stops at about 900 real pods. About 60 places stay empty, and the subnet is still "full".

Learn's formula is `(nodes + surge) + ((nodes + surge) × maxPods)`.

To prove it:

- Run `kubectl get events -A --field-selector reason=FailedCreatePodSandBox` to find IP allocation errors.
- Look for autoscaler events and Activity Log entries where scale-out failed and named the subnet.

**2. Production architectural fix**

| Option | Fixes | Breaks or costs |
|---|---|---|
| Grow the VNet | Tonight's outage, within hours | Still 31 IPs for each node. Needs new address space that does not overlap, peering sync, and NSG and route updates. You cannot resize a live subnet while network cards use it |
| Dynamic IP allocation (pod subnet) | Pods take IPs in groups of 16 from a separate subnet | One CNI type for each cluster, so you need a **new cluster**. Pods still use VNet IPs. Dynamic-IP clusters cannot move in place to Overlay later |
| Overlay | The subnet holds only nodes. Pods get IPs from a private range (CIDR) | One-way. The VNet can no longer reach pods directly. Outgoing pod traffic uses the node IP (SNAT) |

1. **Tonight: add a node pool on a new subnet.** Add VNet address space, a new /22 and `az aks nodepool add --vnet-subnet-id`. Do not change the network model during a change freeze for trading.
2. **After the peak: practise Overlay in staging, then do it in place.**
   - It needs Kubernetes 1.27 or later and **no network policy engine installed**. Removing Calico or NPM leaves a gap with no policy. So plan the window, or use blue-green.
   - Every pool is reimaged at once. So do it in January, not November.
   - The pod CIDR must not overlap anything (VNet, peerings, on-premises, service CIDR). Each node takes a /24. So a /16 limits the cluster to 256 nodes. Use a /14.
3. **First, find everything that reached pods directly.** Look for on-premises allow-lists (firewall lists of permitted addresses). Look for custom `azure-ip-masq-agent` ranges (Learn warns these break). Look for callers that use pod IPs and not Services. See Q77.
4. **Guardrail.** Add a pipeline check that fails any pool change where `(max-count + surge) × (maxPods + 1)` is more than 80% of the usable subnet IPs. Also alert on subnet IP use.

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

- **Growing the VNet** is the cheapest today and costs you again at the next peak. It reduces the damage, but it is not a design.
- **Overlay** frees the VNet: the same /22 holds about 1,000 nodes (minus surge). But you can no longer reach pods directly, and you lose the source IP of each pod outside the cluster.
- **A pod subnet** keeps pods reachable, with the pod IP as the source, even across VNets. Choose it only when on-premises systems must see real pod IPs, and accept the rebuild.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise `maxPods` to 110 on the existing pool, so each node holds more pods?
>
> **Quick answer:** You cannot change `maxPods` on an existing pool. And on flat CNI, a higher value reserves *more* IPs for each node (111 and not 31). So the subnet fills up with fewer nodes. Packing more pods only helps once pod IPs no longer come from the VNet. That is what Overlay does.

> 🔗 **Go deeper:** [Where 256 addresses went](#k8s-networking/h-where-256-addresses-went) · [Choosing: the CNI chooser](#k8s-networking/h-choosing-the-cni-chooser) · [Q63. KEDA asks for 600 pods that stay Pending](#sa-m02/h-q63-keda-asks-for-600-pods-that-stay-pending)

### Q77. Kubenet to Overlay with on-premises allow-lists

> **Scenario.** A software company must move 12 kubenet clusters to Azure CNI Overlay before kubenet retires in 2028. Two of them rely on on-premises firewalls that allow only listed pod IP ranges. What is your migration path? How do you handle pod IPs the network can no longer reach?

> **The idea:** By default, kubenet shows the node's address as the source of pod traffic. If firewalls see pod addresses, someone set that up on purpose. Find it before you move.

#### Architectural answer

**1. Root cause / core challenge**

The hard part is a hidden dependency in two clusters. By default, kubenet (the old, simple network option) already changes the source of pod traffic to the node's IP (SNAT). So if on-premises firewalls see *pod* IPs, someone set that up on purpose. Usually they did two things together:

- A custom `azure-ip-masq-agent` setting that does not apply SNAT to on-premises address ranges.
- A route back to the pod CIDR through the kubenet route table, announced over ExpressRoute or VPN.

Microsoft's Overlay migration page warns that such custom ranges break, because "Pod IPs from the overlay space are unreachable by anything outside the cluster nodes". After the move, traffic that leaves the pod CIDR gets the node IP. The node IP is not on the on-premises allow-list.

Facts that shape the plan:

- kubenet retires on **2028-03-31**, about 16 months from now. Aim to finish by the end of 2027.
- Moving in place is supported. It is **one-way**, and reimages every pool at once.
- It removes the kubenet route table. This needs a **user-assigned** managed identity.
- Kubenet cannot move straight to Cilium. The dataplane (network layer) change is a separate, later step.

First prove the dependency:

- Run `kubectl get cm -n kube-system | grep ip-masq` to find a custom setting.
- Look in on-premises firewall logs for sources in the pod CIDR.
- Look for ExpressRoute routes that announce the pod CIDR.

**2. Production architectural fix**

1. **List all 12 clusters** with Resource Graph: version, identity type, route table, policy engine, ip-masq-agent setting. Change system-assigned identities first.
2. **Network policy first.** Learn's update page says there must be *no* policy engine during the move. So a Calico cluster has a time with no enforcement. For clusters where policies matter, prefer blue-green, or a short window with extra NSG (network security group) rules. Then move the dataplane to Cilium and move the policies (see Q78).
3. **Move the 10 simple clusters in waves.** Do one non-production cluster, then 3, then 6, with a week of soak between waves. Use PDBs and surge as for any reimage (Q61).
4. **For the 2 on-premises clusters, give the firewall a fixed address *before* the move.**
   - **Preferred:** a Static Egress Gateway (fixed exit point) with **private** IPs (Kubernetes 1.34 or later). It uses a gateway node pool (`--mode gateway`, `VirtualMachines` VM set type). Each namespace gets a `StaticGatewayConfiguration` with `provisionPublicIps: false`. Pods with the annotation leave from a small, fixed set of private IPs. Route the gateway subnet to on-premises through the hub firewall or ExpressRoute.
   - **Simpler:** a dedicated node pool in its own subnet, with the whole subnet on the allow-list. Less precise, but no new moving parts.
   - Use **two allow-lists at once**: add the new IPs on-premises, migrate, prove the traffic works, and only then remove the pod ranges.
5. **Traffic coming from on-premises.** Anything that called pods directly must use an internal `LoadBalancer` Service or an ingress. Overlay pods cannot be reached from outside the cluster.
6. **Clean up the routes.** Stop announcing the old pod CIDR. Choose an Overlay pod CIDR that does not overlap anything on-premises. Learn warns that an on-premises machine with an overlapping address becomes unreachable.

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
| Static Egress Gateway (private) | Fixed source IPs for each namespace, which on-premises can allow | The gateway pool does not autoscale. Kubernetes network policies do not apply to traffic through it. Not supported with pod subnet. IPv4 only |
| Dedicated pool and subnet | Simple and supported | The allow-list is for a whole pool, not for one workload |
| Hub firewall IP only | No change in AKS | Every cluster looks the same on-premises. So identity must move to mTLS or tokens |
| Blue-green rebuild | No policy gap, easy to go back | Double capacity, plus switching DNS and data |

Choose a pod subnet only if on-premises must *start* connections to pod IPs. That means a rebuild, because kubenet can only move in place to Overlay.

#### Follow-up question and quick answer

> **Follow-up:** Can you run this with Fleet Manager update runs across all 12?
>
> **Quick answer:** Fleet update runs manage Kubernetes and node image upgrades. As far as the current docs show, they do not change the network plugin. So run the IP change from your own pipeline, in waves. Afterwards, use Fleet to keep the 12 clusters on the same versions. Then the later move to the Cilium dataplane is the same everywhere.

> 🔗 **Go deeper:** [Q19. kubenet retires on 2028-03-31](#k8s-interview-tier2/h-q19-kubenet-retires-on-2028-03-31-how-do-you-migrate-a-kubenet-cluster-and-why-does-it-matter) · [2. Migrating the old cluster in place](#k8s-networking/h-2-migrating-the-old-cluster-in-place) · [Egress: how traffic leaves the cluster](#k8s-networking/h-egress-how-traffic-leaves-the-cluster)

### Q78. Calico policies silently ignored after Cilium switch

> **Scenario.** A health scheduling platform switched to Azure CNI Powered by Cilium. Its old Calico GlobalNetworkPolicies were silently ignored. A service with personal data was open to every namespace for three weeks. How did this happen? How do you move the policies and keep checking them?

> **The idea:** A network policy only works if something enforces it. Changing the network layer can remove the old engine but leave its policy objects looking alive.

#### Architectural answer

**1. Root cause / core challenge**

Three facts came together:

1. **Switching the dataplane (network layer) to Cilium uninstalls Calico.** Learn says the existing policy engine "is uninstalled and replaced by Cilium". It says this "may impact network policy behavior".
2. **Uninstalling Calico leaves its objects in place.** The CRDs (custom object types) and CRs (the objects) for `*.projectcalico.org` stay in the API, but they are "no longer enforced". So `kubectl get globalnetworkpolicies` still lists them, and GitOps still reports *Synced*. Every signal the team watched said "present". None said "enforced".
3. **Cilium on AKS enforces only Kubernetes `NetworkPolicy`, L3/L4 `CiliumNetworkPolicy` and `CiliumClusterwideNetworkPolicy` (CCNP).** It does not read Calico object types. AKS-managed Calico only officially supported `networking.k8s.io` policies anyway. So the GlobalNetworkPolicies were already outside what was supported.

The design mistake behind it: the namespace with PII (personal data) had **no default-deny rule of its own**. All its isolation was in one object for the whole cluster, tied to one engine. When that object stopped working, nothing blocked traffic instead.

To prove it:

- `az aks show --query networkProfile` shows `networkPolicy: cilium`.
- `kubectl get networkpolicy,cnp,ccnp -n pii` shows nothing that applies.
- A test pod in another namespace can connect to the PII service.
- If ACNS (Advanced Container Networking Services, a paid add-on) was on, container network logs show *forwarded* traffic from other namespaces. If no logs were kept, write that gap in the incident report too.

**2. Production architectural fix**

1. **Contain it now.** Apply a default-deny rule for the PII namespace, plus clear allow rules. Prove it from a test pod.
2. **Treat it as a data incident.** Collect the application access logs for the three weeks. Look for any caller from outside the expected namespaces, and bring in the data protection lead.
3. **Translate every Calico object, not only the global ones.**
   - GlobalNetworkPolicy becomes CCNP, which AKS supports without ACNS.
   - Calico policies for one namespace become `NetworkPolicy` or `CiliumNetworkPolicy`.
   - GlobalNetworkSets become CIDR (IP range) rules.
   - Calico's `order` and explicit `Deny` actions have no direct match. Redesign as default-deny plus allow lists, which needs no order. Upstream Cilium has deny rules, but check that AKS supports them before you rely on them.
   - Watch two AKS traps: `ipBlock` cannot select pod or node IPs, and `hostNetwork` pods get no policy.
4. **Move in the right order.** The two engines cannot run side by side.
   - First put the translated policies into Git, then switch staging.
   - Run a **connection test table**: for each sensitive service, list who must connect and who must not.
   - Then do the same on production.
   - Cilium only enforces after *every* node has been reimaged.
5. **Delete the Calico CRDs** once Calico is gone. After that, an old manifest *fails to apply*. It no longer does nothing in silence.
6. **Guardrails.**
   - Use admission control to reject Calico object types on Cilium clusters.
   - Require a default-deny rule in every namespace labelled `data-class=pii`. Enforce it in CI and at admission (the same pattern as Q60).
   - Run a **canary prober**. This is a pod in a neutral namespace that tries the PII service every 5 minutes, and alerts when it *succeeds*.
   - Use ACNS metrics and logs to alert on unexpected forwarded traffic.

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

- **Default-deny in every namespace:** it survives any change of engine. But every team must declare its connections, including DNS. Expect a few days of broken calls during the rollout (Q28 in the tier-2 bank).
- **CCNP for rules across the platform:** one place to change. But it is tied to one engine again. Keep it for basic rules. Never make it the *only* protection for sensitive data.
- **The canary prober:** cheap, and it tests what really happens, not the settings. But it only covers the paths you thought of.
- **ACNS logs:** strong proof for auditors. But it is a paid add-on, and log storage cost grows with volume, so filter at the source.

#### Follow-up question and quick answer

> **Follow-up:** Could you have caught this in the change review itself?
>
> **Quick answer:** Yes. Before any dataplane change, "list every policy object by API group". Block the change if any type exists that the new engine does not enforce. Then only switch over when the connection test table passes in staging. A successful `az aks update` command is not enough.

> 🔗 **Go deeper:** [Q28. Network policies: rolling out default-deny](#k8s-interview-tier2/h-q28-network-policies-what-s-the-default-and-how-do-you-roll-out-default-deny-without-an-outage) · [6. Network policies: default-deny, DNS, the real flows and IMDS](#k8s-security/h-6-network-policies-default-deny-dns-the-real-flows-and-imds) · [Q60. Enforcing sane PDBs across 50 teams](#sa-m02/h-q60-enforcing-sane-pdbs-across-50-teams)

### Q79. FQDN egress control for payment pods

> **Scenario.** A finance company must let payment pods call only three partner host names (FQDNs). The security team rejects IP-based rules because partner IPs change every week. Do you use ACNS FQDN filtering on Cilium, a central firewall, or a mesh exit gateway? Why?

> **The idea:** To allow traffic by host name, you must also know **who** is asking. Each option sees a different identity, so choose by that.

#### Architectural answer

**1. Root cause / core challenge**

Allowing outgoing traffic (egress) "by name" is easy. The hard question is: **who is asking?** Each option sees a different identity:

- **ACNS FQDN filtering** (filtering by full host name) runs on the node, and knows the *pod* (its Cilium identity, from labels). The ACNS Security Agent passes the pod's DNS lookups through itself. Then it tells the Cilium agent which IPs those names resolved to. So changing partner IPs are learned automatically.
- **Azure Firewall application rules** match the HTTPS **SNI** (the host name sent at the start of a TLS connection), through a proxy the pod does not notice. So they do not depend on IPs either, and they can tell apart two FQDNs on the same IP. But with Overlay, pod traffic that leaves the cluster gets the **node IP**. So the firewall sees "node 10.40.16.7", not "payment pod". Any pod on that node is treated the same.
- **A mesh exit (egress) gateway** sees the mesh identity. But it only controls traffic that *chooses* to go through it. Without a network policy that blocks direct egress, a pod can simply go around it.

So no single layer gives you both an identity for each pod and a central control that the security team owns.

**2. Production architectural fix**

Use two separate layers, with default-deny underneath.

1. **Default-deny egress** for the `payments` namespace, allowing only DNS.
2. **Inner layer: ACNS FQDN policy** (Cilium dataplane, Kubernetes 1.29 or later, ACNS turned on).
   - Write a `CiliumNetworkPolicy` with a DNS rule plus `toFQDNs` for exactly the three names on port 443. Use `matchName`, not wildcards.
   - Note the documented limits:
     - Pods with FQDN filtering may slow down above about 1,000 requests per second, so load test the payment path.
     - Kubernetes Service names are not supported.
     - Alpine images need extra DNS patterns, because of how musl handles search domains.
   - The policy example is already in the networking chapter. Link to it; do not write it again.
3. **Outer layer: Azure Firewall in the hub** (UDR outbound type, meaning a route table sends traffic out).
   - Keep payment pods on a **dedicated node pool in its own subnet**, using a taint and node affinity. Overlay allows a subnet for each pool.
   - Write an application rule: source = that subnet, target = the three FQDNs, `Https:443`. Everything else from that subnet is blocked.
   - The security team owns this rule, and its logs are central.
   - Use Firewall Premium TLS inspection only if you must see inside the TLS session (for example, to stop domain fronting, a trick that hides the real destination). It adds certificate work and cost.
4. **Skip the mesh exit gateway** unless you already run Istio. It adds sidecars and delay, and is only as strong as the policy that forces traffic through it.
5. **Guardrails.**
   - Policy tests in CI: from a payment pod, a `curl` to a fourth domain must fail, and calls to the partners must work.
   - Alert on firewall blocks from the payment subnet.
   - Use admission policy, so only approved images and service accounts can carry `app.kubernetes.io/part-of: payments` labels. Otherwise a label can buy outgoing access.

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
| ACNS FQDN | Each pod | Smallest access needed, no IP upkeep | Paid. Cilium only. Enforced on the node. Limit of about 1,000 RPS |
| Azure Firewall | Each subnet (node IP with Overlay) | Central, owned by security, detailed logs | Cannot see pods without a dedicated pool or fixed exit IPs |
| Mesh exit gateway | Mesh identity | L7 (request level) monitoring data | Can be bypassed on its own. Sidecar cost |

If payment pods must share nodes with other workloads, use a Static Egress Gateway instead of the dedicated subnet. But remember: Kubernetes network policies do not apply to traffic sent through it. So the ACNS layer cannot protect that path.

#### Follow-up question and quick answer

> **Follow-up:** What happens to payments if the ACNS security agent or Cilium agent restarts in the middle of a transaction?
>
> **Quick answer:** Learn says that DNS lookups keep working, and policies stay enforced, if the Cilium agent goes down. Existing connections keep their network state. But test agent restarts under load in staging. Set client retries with idempotency keys (so a retry cannot pay twice). Payment calls should survive a short interruption, whatever filter you use.

> 🔗 **Go deeper:** [7. Egress by name with ACNS (Cilium only)](#k8s-networking/h-7-egress-by-name-with-acns-cilium-only) · [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control) · [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access)

### Q80. kube-proxy iptables cost at 8,000 Services

> **Scenario.** A telecom's signalling pods need very fast replies. As the cluster grows past 8,000 Services, each network step adds 2 ms of p99, and node CPU for networking keeps rising. How do you prove kube-proxy's iptables rules are the cause? What does moving to Cilium's eBPF dataplane change, and what are the risks?

> **The idea:** In iptables mode, kube-proxy creates rules for every Service and endpoint. More Services mean more rules, and more work for new connections and updates.

#### Architectural answer

**1. Root cause / core challenge**

kube-proxy sends Service traffic to pods. In iptables mode (Linux firewall rules), it creates "a few iptables rules for every Service, and a few iptables rules for each endpoint IP address". At 8,000 Services that is tens of thousands of rules. Two costs grow with the number:

- **The first packet of a connection.** A new connection to a ClusterIP goes down the `KUBE-SERVICES` rule list until it finds its Service. conntrack (the connection table) makes the rest of the connection skip this. So the cost falls on **new** connections. Short signalling transactions create many of these, so you see it in p99, not in the average.
- **Updating the rules.** Every Service or EndpointSlice change rewrites rules. Since Kubernetes 1.28, iptables mode updates only what changed. But at this size, frequent changes still use softirq and system CPU on every node.

To prove it (each test checks one part):

1. **Compare the two paths.** From a signalling pod, call the same backend by **pod IP** and by **ClusterIP**. If the 2 ms disappears with the pod IP, the cause is Service translation, not the app or the network.
2. **Count the rules.** On a node (`kubectl debug node/...`, then `chroot /host`), run `iptables-save | wc -l` and count the `KUBE-SVC` chains. Plot both against the number of Services over time.
3. **Profile the kernel.** Look for `ipt_do_table` and `nf_*` near the top of `perf top`, and `%soft` rising in `mpstat`.
4. **Check conntrack.** Run `conntrack -S` (`insert_failed`, `drop`), and compare `nf_conntrack_count` with the maximum.
5. **Check update time.** Look at kube-proxy's `sync_proxy_rules_duration_seconds` metric. The docs say an average well above 1 s is a problem.

**2. Production architectural fix**

1. **Reduce the pain now.**
   - Delete dead Services. A count of 8,000 usually hides ones nobody uses.
   - Reuse connections and keep them alive between signalling steps. Then fewer connections pay the first-packet cost.
   - Check that nobody set an old, large `minSyncPeriod`. Since 1.28, the default of 1 s is recommended.
2. **Choose the dataplane honestly.**
   - **IPVS:** no. It is deprecated since Kubernetes 1.35, turned off by default from 1.40, and removed in 1.43.
   - **nftables kube-proxy** (a newer Linux rule system): stable upstream since 1.33, and upstream recommends it to replace IPVS. But its speed gain "only becomes noticeable in clusters with tens of thousands of services". On AKS, setting `mode: NFTABLES` is still a **preview** (`KubeProxyConfigurationPreview`). So it is not a production answer today.
   - **Cilium dataplane (recommended):** `az aks update --network-dataplane cilium` removes kube-proxy completely.
     - Services are kept in eBPF hash maps (fast lookup tables in the kernel). So lookup time does not grow with the number of Services.
     - For traffic that starts in a pod, the backend is chosen at `connect()` time. So no address is rewritten for each packet (no DNAT).
3. **Run it as a project.** Replay real signalling load on a canary cluster with 8,000 Services. Move network policies first (Q78). Then switch staging and production in a planned window.
4. **Guardrails.** Alert on the number of Services for each cluster. Set an SLO (target) on p99 for each network step. Update the runbook: `kubectl -n kube-system exec ds/cilium -- cilium-dbg service list` replaces `iptables-save`.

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
| Cilium dataplane | No kube-proxy, lookup cost stays flat, and eBPF policy | One-way. All pools reimaged at once. No Windows pools. NAP off during the update. Calico or NPM replaced, so policy behaviour changes |
| AKS-managed Cilium | Microsoft supports it | You can only change label exclusion in `cilium-config`. So you cannot change limits such as the BPF load balancer map size (65,536 entries upstream). Check the AKS defaults at your size |
| Stay on iptables | Nothing changes | Cost keeps rising with every Service |

Also check the limit of 65,535 Cilium identities against how often labels change. If signalling uses **SCTP**, confirm that AKS Cilium supports it (not confirmed here; check the current docs).

#### Follow-up question and quick answer

> **Follow-up:** After the move, how do you show the CFO and the network team that the 2 ms is really gone?
>
> **Quick answer:** Run the same pod IP and ClusterIP comparison again. The gap should drop to almost nothing, and node `%soft` should fall with the same number of Services. Keep the canary replay as a regression test. Then you measure the next 2,000 Services before they go live, not after.

> 🔗 **Go deeper:** [Q20. kube-proxy modes: iptables, IPVS, nftables and eBPF](#k8s-interview-tier2/h-q20-what-does-kube-proxy-actually-do-and-how-do-iptables-ipvs-nftables-and-ebpf-modes-differ) · [kube-proxy: turning a virtual IP into a real one](#k8s-networking/h-kube-proxy-turning-a-virtual-ip-into-a-real-one)

### Q81. DNS stalls from conntrack races and ndots

> **Scenario.** A media streaming company's pods fail about 5% of DNS lookups under load. Calls to external APIs stall for 5 s, but CoreDNS CPU looks fine. Explain the likely root causes and the fix for the whole cluster, not just a bigger CoreDNS.

> **The idea:** A stall of exactly 5 seconds is a clue. It is the default DNS retry wait, so packets are probably being dropped, not answered slowly.

#### Architectural answer

**1. Root cause / core challenge**

A stall of exactly 5 s is a clue. It does not mean there is too little capacity. The Linux DNS resolver waits 5 seconds by default before it retries a query with no answer. So packets are being **dropped**, not answered slowly. That is why CoreDNS CPU looks fine. Three suspects usually act together:

1. **The conntrack race.** glibc (the standard Linux C library) sends the A and AAAA queries (IPv4 and IPv6 address lookups) at the same time from one UDP socket. Both reach kube-proxy's address rewrite (DNAT) to the `kube-dns` ClusterIP at once. The second one loses the race to add its conntrack entry, and the kernel drops it. NodeLocal DNSCache (a DNS cache on each node) exists largely to avoid this.
2. **ndots:5 multiplies the queries.** `ndots:5` means a name with fewer than five dots is first tried with local suffixes. `api.partner.example.com` has three dots. So the resolver first tries `<ns>.svc.cluster.local`, `svc.cluster.local`, `cluster.local` and the VNet suffix, each for A and AAAA. One lookup becomes up to 10 queries. 8 of them get NXDOMAIN (no such name), and each one is another chance to hit the race.
3. **The limit for each VM, further along.** CoreDNS sends external names to 168.63.129.16 (Azure's DNS). It allows 1,000 queries per second **for each VM** and drops the rest. Two CoreDNS copies on two nodes give the cluster about 2,000 QPS (queries per second), and the extra queries use it up.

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

To prove it:

- Inspektor Gadget's `trace_dns` with a latency filter shows which names are slow, and which queries to 168.63.129.16 never get an answer.
- `conntrack -S` on a node (through `kubectl debug node/...`): if `insert_failed` rises with the stalls, the race is confirmed.
- CoreDNS metrics: compare `coredns_forward_requests_total` with `coredns_forward_responses_total`. Check the share of NXDOMAIN in `coredns_dns_responses_total`. Then divide the forwarded QPS of each CoreDNS node by 1,000.

**2. Production architectural fix**

1. **Cut the extra queries today.**
   - On the streaming pods, set `ndots: 2` in `dnsConfig`.
   - Write external addresses as FQDNs with a dot at the end.
   - Add `single-request-reopen` for glibc images. musl (the C library in Alpine) ignores it.
2. **Turn on LocalDNS for each node pool.** This is AKS's DNS proxy on each node: a service that runs on every node and listens on 169.254.10.10 and .11.
   - Pods reach it without creating conntrack entries. It talks to CoreDNS over TCP. It caches answers (with `serveStale`, which can reuse old ones), so repeat lookups never leave the node.
   - On 1.31–1.36, turn it on with `--localdns-config` and mode `Required`. From 1.37, AKS Standard sets suitable pools to `Preferred` by default. That turns it on only when the compatibility checks pass.
   - You need: nodes with 4+ vCPU, Azure Linux or Ubuntu 22.04+, and TCP and UDP port 53 open to any custom DNS. Cilium policies must allow the LocalDNS IPs.
   - Turning it on reimages the pool, so check your PDBs first ([Q60](#sa-m02/h-q60-enforcing-sane-pdbs-across-50-teams)).
3. **Spread the load on Azure DNS.** Point the root zone in `kubeDNSOverrides` at `VnetDNS`. Then each node uses its own 1,000 QPS limit. Queries no longer all go through two CoreDNS nodes.
4. **Size CoreDNS for what is left.** Tune the `coredns-autoscaler` steps, so the number of copies follows node and core counts. Keep the tainted system pool from [Q52](#sa-m02/h-q52-tenant-storm-starves-coredns-on-one-pool). Do not run upstream NodeLocal DNSCache next to LocalDNS.
5. **Guardrails.** Collect LocalDNS metrics on port 9253. Alert on DNS p99 and the SERVFAIL (server failure) rate. Set `ndots` defaults on new Deployments through admission policy.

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

- **Old answers.** `serveStale` can give out a dead IP while a partner switches to a backup. Use short cache times for names that change.
- **Node replacement.** Every change to the LocalDNS profile reimages the pool, or replaces NAP nodes through drift.
- **TCP to custom DNS.** LocalDNS keeps long TCP connections to the DNS server behind it. A server that allows only a few TCP connections can refuse them, and break the whole cluster.
- **Going around CoreDNS.** Sending the root zone straight to `VnetDNS` skips the forward rules in `coredns-custom`. Keep `ClusterCoreDNS` for the zones that need them.
- **ndots:2.** Short names inside the cluster still resolve, sometimes with one extra query.

#### Follow-up question and quick answer

> **Follow-up:** Half the services use Alpine and ignore `single-request-reopen`. What now?
>
> **Quick answer:** LocalDNS removes the race on the node, whatever C library the pod uses. So it is the real fix. Until you have rolled it out, send fewer packets with FQDNs that end in a dot and a lower `ndots`. Also move busy services to glibc images, such as chiseled Ubuntu.

> 🔗 **Go deeper:** [ndots:5: the setting that multiplies your queries](#k8s-networking/h-ndots-5-the-setting-that-multiplies-your-queries) · [A Deployment with DNS tuned](#k8s-networking/h-5-a-deployment-with-dns-tuned) · [Q21. Why is DNS slow in Kubernetes?](#k8s-interview-tier2/h-q21-why-is-dns-slow-in-kubernetes-explain-coredns-and-ndots-5)

### Q82. Private subnets break a new cluster's egress

> **Scenario.** A shop builds a new AKS cluster in a brand-new VNet in a new region. Nodes cannot pull images or reach needed addresses, but the same older cluster works. What changed in Azure's network defaults? How do you choose the cluster's outbound type?

> **The idea:** New VNets now have **private** subnets by default, with no hidden internet exit. An old template can fail in a new network until you choose an outbound path.

#### Architectural answer

**1. Root cause / core challenge**

The cluster template is the same, but the network is not. Default outbound access (a hidden, automatic internet exit for VMs) was retired on 31 March 2026.

- With API versions released after that date, subnets in **new** VNets are private by default (`defaultOutboundAccess = false`). The portal already used private subnets by default.
- Existing VNets were not changed. So the old region still gives every VM a hidden outbound IP that Microsoft owns.
- Anything that used that IP worked by accident.

AKS's own outbound types are explicit (clearly set up) exits. Learn says clusters in your own VNet (BYO VNet) with supported setups need no action. So a cluster on `loadBalancer` or a NAT gateway is not affected. When nodes fail anyway, look for an exit path that was never really set up:

- **`userDefinedRouting` with `0.0.0.0/0` to next hop `Internet`.** Teams use this to avoid a public load balancer IP. In the old VNet, that "Internet" step secretly used default outbound access. In a private subnet it goes nowhere.
- **Routes that go around the firewall.** The default route goes to the firewall. Extra service-tag routes with next hop `Internet` skip the check. Learn lists exactly this pattern as one that breaks in private subnets.

Then nodes cannot reach `mcr.microsoft.com`, `*.data.mcr.microsoft.com`, `packages.aks.azure.com`, `login.microsoftonline.com` or `management.azure.com`. So image downloads and add-ons get stuck.

To prove it:

- `az network vnet subnet show ... --query defaultOutboundAccess` returns `false` on the new subnet and `null` on the old one.
- `az aks show --query networkProfile.outboundType` shows the outbound type.
- The effective routes on a node's network card show where `0.0.0.0/0` really goes.
- From a node debug pod, `curl -v https://mcr.microsoft.com/v2/` resolves the name but times out. So the problem is routing, not DNS.

**2. Production architectural fix**

1. **Choose a clear exit path on purpose:**
   - **You must inspect or allow-list traffic:** use `userDefinedRouting` to an Azure Firewall in the region. Allow the FQDNs that AKS needs (the `AzureKubernetesService` FQDN tag plus the documented network rules). Remove every route with next hop `Internet`. Send "bypass" traffic through the firewall or Private Endpoints instead.
   - **No inspection needed:** use `userAssignedNATGateway` on your own subnet. A NAT gateway shares a few fixed public IPs for outgoing traffic. StandardV2 works across zones by default, and partners see stable IPs.
   - **Small or simple clusters:** use `loadBalancer`, the AKS default. AKS creates the public IP and outbound rules. Watch SNAT ports as the number of nodes grows.
   - **Regulated, with no internet at all:** use `none` or `block`, with a network-isolated cluster that downloads images through a private ACR (container registry) cache.
2. **Change it in place.** You can update `outboundType` after the cluster is created. On your own VNet, moving from `userDefinedRouting` to `userAssignedNATGateway` is a supported path. It breaks connections and changes the outgoing IP. So in the same change, update the API server's authorised IP ranges and the partner allow lists.
3. **Do not "fix" it by making the subnet not private again.** It is allowed. But it brings back an IP you do not own, which can change without warning. And the VMs must be deallocated (fully stopped) for the setting to apply.
4. **Guardrails.**
   - The IaC (infrastructure as code) module sets `outboundType` clearly.
   - A pipeline check rejects `nextHopType: Internet` in AKS route tables.
   - A test after creation downloads an image from MCR.
   - Someone watches Advisor's "Add explicit outbound method" recommendation.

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
| `loadBalancer` | No setup | Public IP on the load balancer. SNAT ports must be planned |
| NAT gateway | Stable IPs, plenty of SNAT ports, no inspection step | Hourly and data charges. No FQDN control |
| `userDefinedRouting` to firewall | FQDN allow list, central logs | Firewall cost, delay, and an outage if a rule is missing |
| `none` / `block` | No path to the internet at all | Needs private ACR, Private Endpoints and planning for each feature |

Choose the firewall path when policy requires inspection. Otherwise a NAT gateway is the simplest clear default.

#### Follow-up question and quick answer

> **Follow-up:** The security team wants the firewall, but image downloads through it are slow and costly. Can MCR go around it?
>
> **Quick answer:** Not with a next-hop-`Internet` route in a private subnet. That is exactly what broke. Use a network-isolated cluster, or an ACR cache with a Private Endpoint. Then downloads stay private and never touch the firewall. Or allow the MCR FQDNs on the firewall and accept the cost.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Egress: how traffic leaves the cluster](#k8s-networking/h-egress-how-traffic-leaves-the-cluster) · [Q33. Outbound access and SNAT](#az-interview-tier2/h-q33-how-does-outbound-internet-access-work-in-azure-what-is-snat-port-exhaustion-and-why-use-nat-gateway)

### Q83. Forty plant clusters in fixed /24 VNets

> **Scenario.** A manufacturer must run 40 small AKS clusters, one per plant. Each plant's VNet is a /24, and the central network team will not make it bigger or renumber it. How do you plan pod, service and node addresses so plants can still reach the central cluster? Which CNI do you pick?

> **The idea:** Some addresses must be reachable from the company network, and others needn't be. Give scarce reachable addresses only to things that need them.

#### Architectural answer

**1. Root cause / core challenge**

A /24 holds 256 addresses, and Azure reserves 5 in every subnet. With flat Azure CNI or a pod subnet, every pod goes into those 251 addresses, including surge pods during upgrades. So one busy plant would run out. The real rule is **"only things that must be reachable may use reachable addresses"**:

- Nodes, internal load balancer addresses and Private Endpoints must be unique and reachable.
- Pods and Services do not need to be.

That points to **Azure CNI Overlay**:

- Each node takes one VNet IP.
- Pods get IPs from a private range (CIDR), with a /24 of it for each node.
- Traffic that leaves the cluster gets the node's IP (SNAT).

Learn says that several clusters can use the same pod CIDR, and that outside systems cannot reach a pod directly. These two facts make 40 identical plants possible.

Two traps remain:

- **The pod CIDR must not overlap any directly connected network.** Say a plant's SD-WAN (software-controlled wide area network) already routes 100.64.0.0/10. Then pods calling it are sent back into the overlay and never reach it.
- **Application Gateway for Containers needs its own delegated /24.** It cannot fit inside a plant at all.

To check the address budget, run `az network vnet subnet list` for each plant VNet. Also check the effective routes from the hub for every range you plan to reuse.

**2. Production architectural fix**

1. **Choose the CNI.** Use Azure CNI Overlay powered by Cilium. You get the eBPF dataplane and network policy without Azure NPM, which ends on Linux in September 2028. You also avoid kubenet, which retires on 31 March 2028.
2. **Split each /24.** The numbers are examples.
   - **Node subnet /25:** 128 − 5 = 123 usable. At peak you need 3 system nodes and 15 user nodes, plus surge at 33% (about 5 for user nodes and 1 for the system pool). So about 24. That leaves room for NAP or a GPU pool later.
   - **Internal load balancer subnet /26:** 64 − 5 = 59 usable. This is for internal load balancer and Gateway addresses that the central cluster calls. Put them there with `service.beta.kubernetes.io/azure-load-balancer-internal-subnet`.
   - **/27 for Private Endpoints** (27 usable), and **/27 spare.**
3. **Use the same ranges inside all 40 plant clusters.**
   - Pod CIDR `100.64.0.0/16` (RFC 6598 shared space, which Learn supports). That gives 256 node /24s for each cluster.
   - Service CIDR `172.20.0.0/16`, with DNS service IP `172.20.0.10`.
   - Register both with the network team as "never routed". First check them against every SD-WAN and partner range.
4. **Traffic flows.**
   - **Plant to central:** pod traffic gets the plant node IP and goes through the hub to the central cluster's internal Gateway. The central firewall allows each plant's /25.
   - **Central to plant:** traffic goes to the plant's internal load balancer IPs in the /26, never to pod IPs.
   - **Outgoing internet:** `userDefinedRouting` to the hub firewall, or a NAT gateway (uses no subnet IPs).
5. **Allow pod CIDR traffic in subnet NSGs** (network security groups). Overlay traffic between pods is not wrapped in another packet, so NSG deny rules can block it.
6. **Guardrails.** Keep one Bicep module with these ranges built in. Use Fleet Manager update runs across the 40 clusters. Alert when node subnet use goes over 70%.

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

- **Pods cannot be reached directly.** Central tools that read metrics from pod IPs must go through an internal load balancer or Gateway. Or the plants must push metrics out.
- **A shared pod CIDR is a promise.** The day someone routes 100.64/16, all 40 plants break in the same way. Write it down as reserved.
- **A /24 limits growth.** With up to 250 pods on each node, pod packing is not the limit. Node count, surge and load balancer IPs are.
- **Ingress choice.** AGC (Application Gateway for Containers) cannot be used inside a plant. Use app routing's Gateway API with internal load balancers.
- **When to choose differently.** If OT (factory control) systems must allow-list pod IPs, you need reachable pod ranges and a bigger network. Overlay cannot fake that.

#### Follow-up question and quick answer

> **Follow-up:** A plant's PLC (machine controller) network uses 100.64.10.0/24 and is reachable over the plant VPN. What breaks, and what do you do?
>
> **Quick answer:** Pods that call a PLC in that range are sent into the overlay and never reach it. Give that plant a different pod CIDR that the network team reserves. Better still, check the shared pod CIDR against every plant's OT ranges before rollout.

> 🔗 **Go deeper:** [IP planning inside the hub and spoke](#k8s-networking/h-ip-planning-inside-the-hub-and-spoke) · [Choosing: the CNI chooser](#k8s-networking/h-choosing-the-cni-chooser) · [Q50. AKS spokes out of IP addresses](#az-interview-tier3/h-q50-aethercorp-s-aks-spokes-have-run-out-of-ip-addresses-and-the-ranges-overlap-with-leeds-recover-without-a-rebuild-weekend)

## Ingress, Gateway API and service mesh (Q84–Q92)

**Ingress** is the way outside traffic gets into a cluster. A **service mesh** adds proxies that secure and steer traffic between services.

### Q84. Moving 300 Ingresses off retired managed NGINX

> **Scenario.** A global online marketplace still runs the managed NGINX of the app routing add-on. It got no more patches after 30 November 2026, and an unpatched CVE (known security flaw) now blocks the next release. How do you move 300 Ingress objects to Gateway API without switching everything at once?

> **The idea:** Once a component stops getting security patches, waiting doesn't help. Move routes to the new API in small groups, so you can check and roll back.

#### Architectural answer

**1. Root cause / core challenge**

Waiting will never clear the release block. The open-source Ingress-NGINX stopped shipping fixes in March 2026. Microsoft's patches for the add-on's NGINX ended on 30 November 2026. There are really two problems, with different deadlines:

- **Risk now.** How easy is it to reach the CVE (known security flaw)? Can a specially built request from the internet trigger it? Or does it need access inside the cluster, like the 2025 admission webhook CVEs?
- **The migration.** 300 Ingresses are not 300 identical objects. Most are plain host, path and TLS. A smaller number have annotations (extra settings) with no exact match in the new system (Q85). Another system may also depend on the NGINX IP, such as a Front Door origin, a Traffic Manager endpoint or a partner allow list.

The risk of switching everything at once comes from one fact. The new traffic layer gets **new load balancer IPs**. AKS deletes managed public IPs together with their Service, so you cannot move the IP across. Every host name moves by changing DNS or the origin.

To measure the size of the job:

- `kubectl get nginxingresscontrollers` lists every class.
- `kubectl get ingress -A -o json` passed through `jq` gives a count for each annotation name.
- The CVE advisory tells you how it can be attacked.

**2. Production architectural fix**

1. **Contain the CVE this week.**
   - If a request can trigger it, add a WAF custom rule at Front Door or Application Gateway.
   - If it needs access inside the cluster, use a NetworkPolicy so only the API server reaches the controller's admission port. Check that the add-on does not undo your change.
   - Use an admission policy that rejects risky annotations, such as snippets (raw config text).
   - Get a risk exception with an end date for the release, with this plan as the way out.
2. **Choose the target.**
   - The default is **app routing Gateway API on Istio** (`approuting-istio`, GA in AKS release v20260428).
   - Choose **Application Gateway for Containers** where you need a WAF at the gateway (Q86).
   - Choose **Gateway API on the Istio add-on** only for routes that need rate limits or body size limits. These use `EnvoyFilter`, which Azure does not support.
3. **Run both side by side.** Run `az aks update --enable-gateway-api`, then `--enable-app-routing-istio`. NGINX keeps serving while the new proxies start on their own IPs.
4. **Translate in tiers.**
   - Run `ingress2gateway --providers=ingress-nginx --ingress-nginx-ingress-class=webapprouting.kubernetes.azure.com` once for each class. Without the class flag it only reads class `nginx`.
   - Tier A (host, path, TLS, redirects) is converted in bulk and reviewed.
   - Tier B (rewrites, affinity or sticky sessions, rate limits, snippets) is mapped by hand and owned by the app team.
   - Use a few **shared Gateways** for each domain or zone with `allowedRoutes`, not one Gateway for each Ingress. 300 Gateways would mean 300 load balancers (Q87).
5. **Switch in waves, by host name.**
   - Lower DNS TTLs (cache times) to 60 s, and wait for the old TTL to pass.
   - Test each route with `curl --resolve host:443:$GW_IP`.
   - Switch DNS in waves of 10, then 50, then the rest.
   - Where Front Door sits in front of the site, add the Gateway as a weighted origin. Move 5% of traffic, then 25%, then 100%.
   - Leave the Ingress objects in place. Then going back is one DNS change.
6. **Remove the old setup.** Run `az aks approuting update --nginx None`, then delete the `NginxIngressController` resources. The scanner finding disappears with them.
7. **Guardrails.** An admission policy refuses new Ingresses on the old class. Every HTTPRoute ships with a contract test (Q85).

**3. Key trade-offs**

| Target | Gain | Gap or cost |
|---|---|---|
| App routing Gateway API | Managed, GA, HPA and PDB built in | No rate limits, body limits, Lua or `EnvoyFilter`. No control of outgoing traffic |
| Application Gateway for Containers | WAF (DRS 2.1), runs outside the cluster | Delegated /24 subnet, cost for each unit, its own CRDs |
| Istio add-on Gateway API | `EnvoyFilter` as a way out | You do canary upgrades yourself. Filters are not supported |
| Controller you run yourself | Any feature | You patch it again. No AKS support |

Waves cost weeks of running both, and two sets of load balancers. That is cheap compared with switching 300 routes on one day.

#### Follow-up question and quick answer

> **Follow-up:** Why not install open-source ingress-nginx yourself to get six more months?
>
> **Quick answer:** The open-source project is retired and has had no CVE fixes since March 2026. You would swap a component that was supported but has ended for one that is unsupported and unpatched. You would still have to migrate. The only real way to gain time is extra protection in front of the current controller.

> 🔗 **Go deeper:** [On AKS: app routing with Gateway API on Istio](#k8s-ingress-gateway/h-on-aks-app-routing-with-gateway-api-on-istio) · [Runbook: migrating an Ingress to an HTTPRoute](#k8s-ingress-gateway/h-9-runbook-migrating-an-ingress-to-an-httproute) · [Ingress and Gateway chooser](#k8s-cheatsheet/h-ingress-and-gateway-chooser)

### Q85. Annotations with no Gateway API equivalent

> **Scenario.** A software company is moving from Ingress-NGINX to Gateway API. Its rewrite annotations, sticky sessions and per-route rate limits have no direct match. In testing, 15% of routes behave differently. How do you map, test and switch those routes safely?

> **The idea:** **Annotations** are settings tied to one controller. The new standard covers only the common parts, so unwritten behaviour of the old controller can be lost.

#### Architectural answer

**1. Root cause / core challenge**

Ingress-NGINX annotations are pieces of NGINX configuration. Gateway API only standardises the part that works everywhere. The 15% of routes that behave differently are usually not translation mistakes. They show behaviour of the old controller that **nobody wrote down**:

- **Regex rules spread across the whole host.**
  - If `use-regex` or `rewrite-target` appears on *any* Ingress for a host, Ingress-NGINX treats **all** paths on that host as regular expressions (patterns). These ignore upper and lower case.
  - It sorts them from longest to shortest and takes the first match.
  - Gateway API's `PathPrefix` cares about case and matches whole parts of the path. So `/api` no longer matches `/API` or `/apiv2`.
  - `rewrite-target: /$2` with capture groups has no equivalent. The `URLRewrite` filter, an Extended feature, offers only `ReplacePrefixMatch` and `ReplaceFullPath`.
- **Sticky sessions** (one user always goes to the same pod). Gateway API's `sessionPersistence` is still Experimental. AKS's managed Gateway API CRDs install only the Standard channel. `approuting-istio` also does not support Istio's `DestinationRule`. So that path has no supported cookie affinity.
- **Rate limits.** `limit-rps` counts requests for each client IP *on each controller copy*. So three copies secretly tripled the limit. App routing Gateway API has no local or global rate limiting.

To prove which behaviour each failing route depends on:

- Compare the requests that the backend actually *receives* on each path. Logs from an echo server (a test server that returns what it gets) show the rewritten path, the case and any `Set-Cookie`.
- Group the failing routes by annotation name.

**2. Production architectural fix**

1. **Sort every route into a group:**
   - **Portable:** host, path and header matches, redirects, prefix rewrites, weights.
   - **Specific to the implementation:** affinity, WAF, timeouts.
   - **Moves somewhere else:** rate limits.
   - **Remove:** snippets, Lua.
2. **Map each behaviour:**
   - **Rewrites:** turn the regex into clear `PathPrefix` rules plus `ReplacePrefixMatch`. Add the upper and lower case forms that clients really send, found in logs. If the backend can accept the original path, delete the rewrite.
   - **Affinity:** the lasting fix is to move session state to Redis, so any copy can serve any request. Where that is not possible yet, there are two options. Put those hosts on Application Gateway for Containers and use a `RoutePolicy` with `sessionAffinity`. Or put them on the Istio add-on with a `DestinationRule` consistent hash.
   - **Rate limits:** move them to the edge. Use Front Door WAF rate limit rules to stop abuse by one IP. Use APIM (API Management) `rate-limit-by-key` for quotas for each customer. Work out each number again from the old *real* rate: `limit-rps` × copies, plus the burst multiplier (default 5).
3. **Generate, then review.** ingress2gateway v1.0 converts common NGINX annotations and reports the others as warnings. Every warning becomes a ticket with an owner.
4. **Test with a written contract, not by looking.**
   - Build a list of test requests for each host from 7 days of access logs. Add made-up edge cases: a slash at the end, upper case, encoded characters, query strings and long paths.
   - Send it to both IPs with `--resolve`. Compare the status, the path the backend got, headers and cookies.
   - To pass, there must be no differences, or differences that the app owner accepts and signs off.
5. **Switch in order of risk.**
   - Portable routes go first, in DNS waves.
   - Changed routes move one host at a time, behind Front Door weighted origins at 5%. Watch 4xx and 5xx rates and lost sessions. Change the weight to go back.
6. **Guardrails.** CI rejects new Ingress objects, and any implementation-specific policy with no owner annotation. The contract tests run on every Gateway upgrade.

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

- **Explicit routes are long.** Replacing one regex with five prefixes is more YAML. But behaviour becomes predictable and testable.
- **Using two implementations** (app routing for most, AGC or the Istio add-on for sticky hosts) means two control planes to run. Keep the second part small, with an end date.
- **Rate limiting at the edge** is not global either. Front Door WAF counts separately at each edge location, and APIM counts for each gateway. So set limits from the traffic at each location.
- **Moving session state outside** costs a Redis service and app changes. It also removes the reason for sticky sessions.

#### Follow-up question and quick answer

> **Follow-up:** A route passes every contract test, then fails for one customer after the switch. Why?
>
> **Quick answer:** The customer sends something your test list did not have. Often it is a path with mixed case, or a double slash that the old regex matched. Add their requests to the list from the access logs. Then fix the route, or ask them to change their client. Keep the old traffic layer until a full business cycle has passed.

> 🔗 **Go deeper:** [Runbook: migrating an Ingress to an HTTPRoute](#k8s-ingress-gateway/h-9-runbook-migrating-an-ingress-to-an-httproute) · [Gateway API: one object per role](#k8s-ingress-gateway/h-gateway-api-one-object-per-role) · [Canary weights in HTTPRoute](#k8s-ingress-gateway/h-canary-weights-in-httproute)

### Q86. WAF and client certificates for bank APIs

> **Scenario.** A bank's internet APIs need protection against common web attacks (OWASP) and checks of client certificates. It must choose between app routing's Gateway API on Istio and Application Gateway for Containers with WAF. Which do you pick? Which protection gaps must you cover elsewhere?

> **The idea:** Start from the must-haves: a **web application firewall** and client certificates. Check each option against both, then cover the gaps elsewhere.

#### Architectural answer

**1. Root cause / core challenge**

This is a check against requirements, not a matter of taste. Test both must-haves on each option. They are a WAF (web application firewall) and client certificates (mTLS, where both sides show a certificate).

- **App routing Gateway API (`approuting-istio`)** has no WAF. It does not support `EnvoyFilter` or Istio CRDs, so you cannot add one. For client certificates, Istio's own Gateway API v1.5 test report (Istio 1.30) marks "Gateway Frontend Client Certificate Validation" as unsupported. Without Istio CRDs you also lose the classic `MUTUAL` gateway mode. So on its own it fails **both** requirements.
- **Application Gateway for Containers (AGC)** meets both. Its WAF became GA in November 2025. Client mTLS uses a `FrontendTLSPolicy` that points at a Secret with the CA bundle (the trusted certificate list). The traffic layer runs outside the cluster.

The gaps are in the details of AGC's WAF:

- It runs **only DRS 2.1** (a set of firewall rules). Application Gateway and Front Door already run DRS 2.2.
- It has no HTTP DDoS rule set (protection against floods of requests) and no custom block response.
- It has no XFF (original client IP) variable in custom rules.
- It has no Bot Manager 0.1, and no JavaScript or CAPTCHA challenge actions.

And no WAF covers the OWASP *API* Top 10 risks, such as a user reading another user's object (broken object level authorisation).

To prove it:

- Replay an OWASP set of test attacks and your own API traffic on both options, in detection mode.
- Run `kubectl get frontendtlspolicy -A -o yaml` to check the `Accepted` status.
- Call with `curl` without a client certificate. You should get a TLS "certificate required" alert.

**2. Production architectural fix**

1. **Choose AGC for the API hosts that face the internet.** Keep app routing for internal traffic. That split is also the default for the move of 300 routes ([Q84](#sa-m02/h-q84-moving-300-ingresses-off-retired-managed-nginx)).
2. **Add WAF and mTLS to each listener.** A `WebApplicationFirewallPolicy` can target a `Gateway`, a listener (`sectionNames`) or an `HTTPRoute`. So payment routes can have a stricter policy than public ones. Start in Detection mode (report only), review the logs for two weeks, then switch to Prevention (block).
3. **Put Front Door Premium in front only for a clear reason:**
   - You need a global entry network.
   - You need DRS 2.2 or the HTTP DDoS rule set.
   - You need OCSP (live certificate revocation) checks at the edge. Front Door mTLS is GA on Premium and checks OCSP by default.

   If you do, Front Door ends the mTLS connection and passes on `X-Azure-ClientCertificate`. Lock the origin so only Front Door can reach it. Otherwise attackers go around mTLS. AGC's how-to does not show revocation support, so check the current docs before you rely on it.
4. **Cover the gaps in other places:**
   - **API permission checks:** APIM `validate-jwt`, plus checks on each object in code.
   - **Quotas for each client:** APIM `rate-limit-by-key`, because AGC's WAF has no HTTP DDoS rule set.
   - **Checking the request format (schema):** in APIM.
   - **Network DDoS:** Azure DDoS Protection where you own the public IPs.
5. **Guardrails:**
   - Alert on unusual WAF block rates and on the CA bundle expiry date.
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
| AGC with WAF | Both must-haves, outside the cluster, a policy for each route | Delegated subnet, cost for each unit, DRS 2.1 only, its own CRDs |
| Front Door Premium in front | Global entry network, DRS 2.2, OCSP, mTLS at the edge | A second hop, origin must be locked, the backend only sees a header |
| App routing alone | Cheapest and simplest | Fails both requirements |

Choose Front Door only if the bank needs a global network or richer rules. Otherwise AGC means one hop less to run.

#### Follow-up question and quick answer

> **Follow-up:** In week one the WAF blocks 2% of real payment requests. What do you do?
>
> **Quick answer:** Put only that route back in Detection mode, with its own policy on the `HTTPRoute`, not the whole Gateway. Find the exact rule ID and request field in the logs. Then add a small exclusion for that field on that route. Never turn off a rule group across the Gateway. Turn Prevention on again when a replay of the traffic shows no wrong blocks.

> 🔗 **Go deeper:** [On AKS: Application Gateway for Containers](#k8s-ingress-gateway/h-on-aks-application-gateway-for-containers) · [Front Door in front of AGC, or of any gateway](#k8s-ingress-gateway/h-front-door-in-front-of-agc-or-of-any-gateway) · [Q24. AGC or app routing Gateway API?](#k8s-interview-tier2/h-q24-when-would-you-choose-application-gateway-for-containers-over-app-routing-gateway-api-on-istio)

### Q87. Forty team Gateways consolidated with ListenerSets

> **Scenario.** A platform team gave each of 40 product teams its own Gateway. Now the cluster has 40 load balancers and 40 public IPs, and certificate renewals fail every week. How do you redesign with shared Gateways, ListenerSets and ReferenceGrants while teams stay independent?

> **The idea:** A **Gateway** is infrastructure: it creates proxies, a load balancer and an address. Shared Gateways cut that cost while teams keep their own routes.

#### Architectural answer

**1. Root cause / core challenge**

In Gateway API, the `Gateway` is the *infrastructure* object. Giving one to every team meant giving out infrastructure. On app routing, each Gateway gets three things:

- Its own Envoy `Deployment` (Envoy is the proxy), with an HPA whose minimum is 2.
- A `PodDisruptionBudget`.
- A `LoadBalancer` Service.

AKS gives each such Service its own entry IP on the cluster's Standard Load Balancer. So the "40 load balancers" are really 40 entry IPs, 40 public IPs and **at least 80 Envoy pods**, plus 40 separate certificate setups.

The weekly renewal failures follow from this. Forty setups means 40 sets of DNS records, identities and certificate check routes that drift apart. If the teams use Let's Encrypt (a free certificate provider), its limits apply across all accounts:

- 50 new certificates for each registered domain every 7 days.
- 5 for each exact set of names.

Teams that request a new certificate on every deployment will hit these limits.

To prove it:

- `kubectl get certificaterequests,orders,challenges -A` and their events show rate limit or challenge errors.
- `kubectl get svc -A --field-selector spec.type=LoadBalancer` shows how many IPs there are.

**2. Production architectural fix**

1. **Stop the renewal failures this week.** Choose one:
   - Issue one wildcard certificate for each team subdomain from one central place, through DNS-01 (proof by a DNS record).
   - Let the app routing operator read certificates from Key Vault. Set two TLS options on the listener: `kubernetes.azure.com/tls-cert-keyvault-uri` (a URI without a version, so new certificates arrive by themselves) and `kubernetes.azure.com/tls-cert-service-account`.
2. **Create a few shared Gateways for each trust zone,** such as public, partner and internal, in a `gateways` namespace owned by the platform team.
   - Listeners use `allowedRoutes.namespaces.from: Selector` on a label that only the onboarding process can set.
   - Each listener's `hostname` (for example `*.payments.example.com`) stops one team from taking another team's host.
3. **Give teams their own listeners with ListenerSets.** ListenerSet is Standard in Gateway API v1.5. The AKS managed CRDs install bundle v1.5.1 on 1.36 and v1.6.1 on 1.37. Istio's v1.5 test report passes ListenerSet. But confirm it on the Istio minor version that app routing runs on your cluster.
   - The Gateway allows them with `allowedListeners`. The default is `None`.
   - Each team owns a `ListenerSet` in its own namespace, with its host names and its certificate Secret. A Secret in the same namespace needs no ReferenceGrant.
   - This also gets past the limit of 64 listeners on one Gateway.
4. **Use ReferenceGrant only where needed.** A ReferenceGrant allows one namespace to point at an object in another. You need one only for a reference *across namespaces*, such as a route to a shared Service. Create it in the target namespace, name the exact object in `to.name`, and never use wildcards.
5. **Move one team at a time.**
   - Attach the routes to the shared Gateway.
   - Test with `curl --resolve`.
   - Switch DNS.
   - Delete the old Gateway, which frees its IP. The wave method is in [Q84](#sa-m02/h-q84-moving-300-ingresses-off-retired-managed-nginx).
6. **Guardrails.**
   - A `ValidatingAdmissionPolicy` refuses `Gateway` objects outside `gateways`.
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

- **Size.** Three shared Gateways need about 6 Envoy pods at the HPA minimum, not 80. They need 3 IPs, not 40.
- **Damage from one mistake.** One bad listener or config change now affects many teams. Split by zone and by how critical it is, raise the HPA minimum, and contract test every change.
- **Team independence.** Teams still own their host names, certificates and routes. The platform owns ports, IPs and the traffic layer.
- **Maturity.** ListenerSet support differs between implementations and versions. Until it is proven, listeners owned by the platform plus team routes give 80% of the benefit.

#### Follow-up question and quick answer

> **Follow-up:** One team needs a partner IP allow list that nobody else wants. Does it get its own Gateway again?
>
> **Quick answer:** Yes, because `loadBalancerSourceRanges` applies to the whole Gateway Service. That is a real reason for a separate traffic layer. Make it a "partner" zone Gateway that other teams with the same need can share, not a special one for one team.

> 🔗 **Go deeper:** [Gateway API: one object per role](#k8s-ingress-gateway/h-gateway-api-one-object-per-role) · [ReferenceGrant: a route in one namespace, a Service in another](#k8s-ingress-gateway/h-5-referencegrant-a-route-in-one-namespace-a-service-in-another) · [Key Vault certificates](#k8s-ingress-gateway/h-key-vault-certificates-when-the-certificate-must-live-in-azure)

### Q88. WebSocket drops during ingress rollouts

> **Scenario.** An airline's ingress controller pods restart during every rolling update. Long-lived WebSocket connections for 60,000 gate agents drop at the same moment. What is the root cause? How do you design rollouts, connection draining and client reconnection?

> **The idea:** A WebSocket is one long connection that stays on one proxy pod. When that pod exits, it breaks, so plan slow draining and careful reconnection.

#### Architectural answer

**1. Root cause / core challenge**

A WebSocket is a long connection that stays on one proxy pod for hours. Nothing can move it.

- Draining works for normal HTTP. The proxy can send `Connection: close` or GOAWAY, and the next request goes elsewhere.
- An open WebSocket has no such signal. When the proxy exits, every connection on it breaks.
- Istio's `terminationDrainDuration` (time allowed for draining) is **5 s** by default.
- On Azure Standard Load Balancer, a failed health probe only stops *new* connections. Existing ones continue, but they lead to a pod that is gone. So the load balancer cannot save you.

"Restarts during every rolling update" usually hides a loop:

1. The app rollout closes the connections to the backend.
2. 60,000 clients reconnect at the same moment. That is a TLS handshake (secure setup) plus a WebSocket upgrade each, in about one second.
3. Gateway CPU and memory jump. Liveness probes fail or pods are killed for lack of memory, and the controller restarts.
4. That restart causes a second wave.

To prove it:

- `lastState.terminated.reason` on the gateway pods shows OOMKilled or Error, with events such as "Liveness probe failed".
- Put `envoy_server_total_connections` for each pod next to the rollout times.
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

1. **First break the loop on the client.** Reconnect with exponential backoff (longer waits each time) and **full jitter** (random delay). Also let the server send a hint: "reconnect after N s". With jitter, 60,000 clients reconnecting evenly over 60 s is about 1,000 handshakes per second, not 60,000 in one second (an example).
2. **Give the gateway more room.** The list of allowed managed settings permits:
   - CPU and memory `resources`.
   - An HPA minimum (never below 2).
   - `topologySpreadConstraints`.
   - `terminationGracePeriodSeconds`.

   Size for bursts of reconnections, not for normal running.
3. **Drain slowly on purpose.**
   - Set a long grace period, such as 600 s.
   - Raise `terminationDrainDuration` through the pod annotation `proxy.istio.io/config`. Pod annotations are on the allowed list (shape only — check that the managed gateway follows it).
   - During the drain, the backend sends WebSocket close 1001 with a random retry delay. So clients leave a few at a time.
4. **Make app rollouts gentle.**
   - Use `maxUnavailable: 0` and a small `maxSurge`.
   - On SIGTERM (the stop signal), the app closes its connections in groups across the grace period.
5. **Separate the ingress upgrade from the rest.** App routing upgrades Istio in place with AKS releases. So plan cluster upgrades in a maintenance window away from shift changes.
6. **Lasting fix: move the connections off the cluster.**
   - Azure SignalR Service (a managed real-time messaging service) holds the client connections.
   - Its graceful shutdown mode `MigrateClients` moves clients to another server when an app server stops. `WaitForClientsClose` lets your code decide.
   - Then app pod and gateway rollouts no longer affect the agents.
7. **Good habits.**
   - Turn on TCP reset on idle on the load balancer rule.
   - Send app pings more often than the 4-minute default idle timeout. The timeout can be set from 4 to 100 minutes.
   - Before every platform change, run a load test that kills a gateway pod while 60,000 test connections are open.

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

- **Long grace periods** slow down node drains and upgrades. A 600 s drain on 6 pods can add up to an hour when nodes are replaced one by one. Allow for it in the maintenance window.
- **Client jitter** delays some agents by up to a minute after a deployment. Tell the operations team, and show a "reconnecting" message.
- **SignalR Service** adds a managed dependency and a cost for each unit. It also means you no longer run a layer for 60,000 connections yourself.
- **More gateway copies** cost money. But each pod holds a smaller part: 60,000 ÷ 6 = 10,000 connections per pod restart.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `externalTrafficPolicy: Local` and rely on the load balancer health probe?
>
> **Quick answer:** New connections stop reaching a draining node sooner. But open WebSocket connections still end when the pod dies. Only two things can move a live connection. The application protocol can close it with 1001 and a random delay. Or an outside connection broker (middle service) can hold it.

> 🔗 **Go deeper:** [The termination sequence: the race behind the 15-second errors](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors) · [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter)

### Q89. Native sidecars for meshed Jobs and init containers

> **Scenario.** A shop adds Istio sidecars (helper containers next to the app). Now batch Jobs never finish, because the proxy keeps running after the main container stops. Init containers also cannot reach the network. How do native sidecar containers fix both problems? What do you check before switching?

> **The idea:** A classic proxy **sidecar** is an ordinary container beside your app. It may not be ready for init containers, and it keeps a Job from finishing.

#### Architectural answer

**1. Root cause / core challenge**

Both failures come from one design. The classic `istio-proxy` is an ordinary container:

- **Jobs never finish.** A pod is `Completed` only when *every* container exits. The main container finishes, but the proxy does not. So the Job stays at `1/2 NotReady` until its deadline.
- **Init containers get no network.** Init containers run first, before the app starts. `istio-init` sets up iptables rules that send outgoing traffic to the proxy. But ordinary containers start only after *all* init containers finish. So the traffic of your own init container goes to port 15001, where nothing is listening yet.

Native sidecars fix both. A native sidecar is an init container with `restartPolicy: Always`. The feature is Stable since Kubernetes 1.33.

- The kubelet starts it and waits for its `started` status before it runs the next init container.
- Istio puts the proxy before your init containers, so they now go through the mesh.
- A Job with a native sidecar completes when the main container exits.
- When the pod stops, sidecars are stopped *after* the app.

To prove the cluster is not using native mode yet:

- `istio-proxy` appears under `.spec.containers`, not `.spec.initContainers`.
- `ENABLE_NATIVE_SIDECARS` is missing from the `istiod` deployment in `aks-istio-system`.

**2. Production architectural fix**

1. **Unblock today.**
   - Jobs that do not need the mesh get `sidecar.istio.io/inject: "false"`.
   - Jobs that do need it can call the proxy's `quitquitquit` endpoint when they exit, for now.
   - Exclude init containers from the redirect with `traffic.sidecar.istio.io/excludeOutboundIPRanges`.
   - Remove all three once native mode is live.
2. **Meet the conditions.**
   - On the AKS Istio add-on, native mode is the default for `asm-1-29` and later on AKS 1.33+.
   - For `asm-1-27` and `asm-1-28` it was on only for *new* installs. Upgrades did not turn it on.
   - `asm-1-29` reaches end of life around December 2026. So do a canary upgrade to `asm-1-30` or `asm-1-31`.
   - Every node pool must run 1.33+ and be running. Otherwise native mode is not turned on.
3. **Check before switching.**
   - **Webhooks and controllers.** Istio says that moving the proxy into init containers can break other mutating webhooks (programs that change objects as they are created). Test any agent injector or operator that looks for `istio-proxy` in `containers`.
   - **Policies.** Gatekeeper or Azure Policy rules that check only `containers` no longer see the proxy. Rules that check `initContainers` may now reject it.
   - **Quotas and scheduling.** The sidecar's requests now count in the init phase as well as with the app. Check again how much `ResourceQuota` is left.
   - **Old workarounds.** Remove `quitquitquit` calls. A killed native sidecar is simply restarted. `holdApplicationUntilProxyStarts` is no longer needed.
   - **Dashboards and alerts** that depend on lists of containers.
4. **Roll out one namespace at a time.**
   - Restart workloads, so the proxy is added again. Existing pods keep the old form.
   - Test these cases. A Job completes. A CronJob completes. An init container calls a service in the mesh. The shutdown order is right (the app stops before the proxy).
   - Turn it off for single pods with the Alpha annotation `sidecar.istio.io/nativeSidecar` from Istio's annotation reference. Istio's 1.27 change notes use a different name, so check your version.
5. **Guardrail.** Alert on Jobs that run for more than twice their usual time. Keep database schema changes as Jobs, not init containers.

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

- **Native sidecars** fix the start and stop order, but each pod still pays the cost of a proxy (Q90).
- **Keeping Jobs out of the mesh** is simplest. But they lose their mTLS identity. With STRICT `PeerAuthentication` they cannot call services in the mesh at all.
- **Ambient mode** (a mesh without sidecars) removes the problem completely. But the AKS Istio add-on does not support it yet. So you would run Istio yourself, with no Azure support.
- **The upgrade itself** is a canary revision change (the new version runs next to the old one). Plan it like any mesh upgrade, not as a simple switch.

#### Follow-up question and quick answer

> **Follow-up:** After the switch, a CronJob pod stays in `Init` for minutes. Why?
>
> **Quick answer:** The proxy's start-up check has not passed. Often istiod (the mesh control plane) cannot be reached, or the pod's identity certificate is not issued yet. Every later init container waits for it. Check the `istio-proxy` logs and its xDS connection (how it gets its config) before you blame the Job.

> 🔗 **Go deeper:** [Native sidecars: the helper that starts first and leaves last](#k8s-pod-lifecycle/h-native-sidecars-the-helper-that-starts-first-and-leaves-last) · [Migrations as a Job, not an init container](#k8s-pod-lifecycle/h-4-migrations-as-a-job-not-an-init-container)

### Q90. Sidecar mesh tax on a nine-hop chain

> **Scenario.** An insurer added a sidecar service mesh for mTLS (both sides prove who they are). On a nine-step claims call chain, p99 rose from 120 ms to 410 ms. Proxies now use 35% of cluster memory. Do you tune it, move to Istio ambient mode, switch to Linkerd, or remove the mesh?

> **The idea:** Every service call in a sidecar mesh passes through proxies. On a long chain, small delays add up. Measure that cost before choosing to tune or change.

#### Architectural answer

**1. Root cause / core challenge**

Start with the maths. In each step where one service calls another and waits, the request passes two sidecars. These are the caller's outgoing proxy and the receiver's incoming proxy:

- 9 steps × 2 = **18 passes through a proxy**.
- 410 − 120 = 290 ms.
- 290 ÷ 18 ≈ **16 ms for each pass at p99**.

That is not the normal cost of mTLS. Small slow spots are being multiplied. With nine steps one after another, 1 − 0.99⁹ ≈ 8.6% of requests hit the p99 delay of at least one step. So the p99 of the chain really depends on each step's p99.9 stalls.

The usual causes:

- CFS throttling on `istio-proxy` containers with tight limits.
- Too few or wrongly sized worker threads, because of a tiny CPU request.
- Connections that are not reused, so the mTLS handshake happens again and again.
- Protocol sniffing (guessing the protocol) on ports with no name.

The 35% memory usually has one cause: **every proxy holds the config for every service in the mesh**, and every change sends it all again.

To prove it:

- Compare `istio_request_duration_milliseconds` reported by the source, by the destination, and by the app's own timing.
- Check `container_cpu_cfs_throttled_periods_total{container="istio-proxy"}`.
- Measure the config size of each proxy with `istioctl proxy-config all <pod> -o json | wc -c`.

**2. Production architectural fix**

1. **Tune first. It takes days and stays supported.**
   - Limit what proxies learn about with `discoverySelectors`, which the AKS MeshConfig lists as Supported.
   - Add a `Sidecar` resource for each namespace with a clear list of outgoing hosts.
   - Give proxies CPU requests without tight limits, and set `concurrency` on purpose (Supported).
   - Name ports or set `appProtocol`.
   - Turn on connection pooling (reuse) in `DestinationRule`.
   - Reduce noisy access logs.
   - Measure the p99 for each proxy pass again before you decide anything else.
2. **Ambient mode** is GA in open-source Istio since version 1.24. Istio's own 1.24 test at 1,000 rps (requests per second) shows:
   - ztunnel (the shared proxy on each node) at about 0.06 vCPU and 12 MB.
   - A sidecar at about 0.20 vCPU and 60 MB.

   But the AKS Istio add-on **does not support ambient** yet. Using it means running Istio yourself and losing Azure support. Any L7 (request level) policy or retry also adds a waypoint proxy step back.
3. **Linkerd** has a lighter proxy in each pod. But it is still a sidecar at every step, and it is not an AKS add-on. Open-source stable releases ended with 2.15. Stable builds now come from a vendor with its own licence terms (check them for your organisation's size). Otherwise you run edge (early) releases. That is the cost of a platform change, for a smaller saving than step 1.
4. **Remove the mesh, if mTLS was the only requirement.** ACNS Cilium mTLS uses SPIRE identities and a ztunnel on each node, turned on for each namespace. It is in **preview**. For now it supports no L4 or L7 policy together with mTLS, and it cannot run with Istio or WireGuard. ACNS WireGuard only encrypts traffic between nodes. It has no workload identity and does not meet FIPS rules. So auditors who want *proof of identity* will not accept it.
5. **My choice:** tune now. Move retries and timeouts into resilience libraries in the apps. Plan a move to Cilium mTLS once it is GA. At the same time, deal with the real cost: a chain of nine calls that each wait. Join steps together, or make them asynchronous.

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
| Tune sidecars | Large cut in config and memory. Slow spots fixed if throttling was the cause | Supported. The limits must be updated for new dependencies |
| Ambient, run yourself | Lowest cost for each pod | No Azure support. You do the upgrades |
| Linkerd | Lighter proxy, same number of steps | Platform change. Vendor terms for stable releases |
| Cilium mTLS | No proxy in each pod | Preview. No policy together with mTLS yet |

#### Follow-up question and quick answer

> **Follow-up:** Security says a preview feature cannot protect claims data. What now?
>
> **Quick answer:** Keep tuned Istio sidecars with STRICT mTLS. They are supported and can be audited. Make the mesh smaller, so it only covers namespaces that need workload identity. Set a date to look again, linked to Cilium mTLS becoming GA.

> 🔗 **Go deeper:** [Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh) · [The service mesh that wasn't needed](#sec-zero-trust/h-the-service-mesh-that-wasn-t-needed) · [Q48. Sidecar, shared library or service mesh?](#dp-interview-principal/h-q48-nine-services-in-c-node-and-python-need-retries-mtls-and-secrets-sidecar-shared-library-or-service-mesh)

### Q91. Permissive mTLS to strict across 120 services

> **Scenario.** An auditor finds that a payments namespace in a mesh cluster still accepts unencrypted traffic. mTLS was left in permissive mode after the migration. How do you move 120 services to strict mTLS without downtime? How do you prove the result to the auditor?

> **The idea:** **Permissive** mTLS accepts both encrypted and plain traffic. **Strict** refuses plain. Find every plain-text caller before you switch.

#### Architectural answer

**1. Root cause / core challenge**

PERMISSIVE (accept both encrypted and plain traffic) is Istio's default. A mesh-wide policy with no mode set acts as PERMISSIVE. Clients with a sidecar already switch to mTLS by themselves.

So most payments traffic is probably encrypted today. The audit finding is about the *receiving* side. Anything without a sidecar can still connect in plain text with no proof of identity. `AuthorizationPolicy` rules based on principals (identities) cannot identify it.

The risk of an outage when switching to STRICT comes from plain-text callers that nobody has listed:

- Jobs and CronJobs in namespaces where the proxy was never added. On the AKS Istio add-on, the `istio-injection=enabled` label is ignored. Only `istio.io/rev=asm-X-Y` works. So pods silently get no proxy.
- An ingress controller outside the mesh, or a tool that collects metrics.
- Ports left out of the proxy with `traffic.sidecar.istio.io/excludeInboundPorts`.

Kubelet health probes are not a problem, because Istio sends them to the sidecar agent by default.

There is a second, hidden gap. STRICT is enforced by the **receiving service's sidecar**. A payments pod that got no sidecar has no proxy. So it accepts plain text, even with a mesh-wide STRICT policy.

To measure the problem (Azure Monitor managed Prometheus works with the add-on):

```promql
sum by (source_workload_namespace, source_workload, destination_workload) (
  rate(istio_requests_total{reporter="destination",
       destination_workload_namespace="payments",
       connection_security_policy!="mutual_tls"}[1h]))
```

Run the same query on `istio_tcp_connections_opened_total` for TCP traffic. Also list every pod in payments that has no `istio-proxy` container. Cover a full business cycle, including month-end batch runs.

**2. Production architectural fix**

1. **First make a list.** Spend 2–4 weeks listing plain-text traffic (caller, receiver, port), each with an owner.
2. **Fix the callers, not the services they call.**
   - Label the missed namespaces with the revision, and restart their workloads.
   - Use native sidecars for Jobs (Q89).
   - Move ingress to a gateway that is in the mesh.
   - Some caller may truly be unable to join the mesh. Then add a `portLevelMtls` exception for that workload on that one port, with an owner and an end date.
3. **Enforce one workload at a time.** Give a service a STRICT `PeerAuthentication` with a `selector` once its plain-text count has been zero for 7 days. Watch the callers' error rates. To go back, delete one object. No restarts are needed.
4. **Widen the area.** Once all 120 are done, apply a `default` policy for the payments namespace. Then apply a mesh-wide policy in the root namespace, which is `aks-istio-system` on the add-on.
5. **Add permission rules.** STRICT proves *who* is calling. An `AuthorizationPolicy` that denies by default, with ALLOW rules for `cluster.local/ns/<ns>/sa/<sa>` principals, decides *whether* they may call.
6. **Guardrails.**
   - A `ValidatingAdmissionPolicy` rejects any `PeerAuthentication` in payments with PERMISSIVE or DISABLE, unless it has an approved exception label.
   - Alert when the PromQL query above goes over zero, and on any payments pod with no sidecar.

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

**Proof for the auditor:**

- The policies as code, with their Git history.
- Thirty days of the query above at zero.
- A weekly pipeline test where a pod outside the mesh calls a payments service and is refused.
- A report that shows 100% of pods have a sidecar.
- The admission policy that blocks a return to PERMISSIVE.

The coverage report matters because the metric only sees traffic that passes through a sidecar.

**3. Key trade-offs**

- **Rolling out one workload at a time** takes weeks. But each step affects only one service, and one object undoes it.
- **Port exceptions** easily become permanent holes. Give them end dates, and report them to the auditor; do not hide them.
- **Sidecar cost** grows as more pods get a sidecar. If proxy memory is already a worry (Q90), ambient mode is the other option, but the add-on does not support it yet.
- **Mesh mTLS does not replace NetworkPolicy.** Keep both. A network policy blocks a pod outside the mesh, even if someone adds a PERMISSIVE exception.

#### Follow-up question and quick answer

> **Follow-up:** Does STRICT mean the mesh now encrypts and checks identity for the payments service's calls to Azure SQL?
>
> **Quick answer:** No. Mesh mTLS covers traffic between pods inside the mesh. Calls out to Azure services (PaaS) rely on that service's own TLS and identity. So require a minimum TLS version and Entra sign-in on Azure SQL, and use a private endpoint. Show the auditor these as separate controls.

> 🔗 **Go deeper:** [mTLS: when it beats managed identity](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill) · [Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh) · [Network policy: keycard doors](#k8s-security/h-network-policy-from-open-plan-office-to-keycard-doors)

### Q92. Cross-region spill when three pods fail

> **Scenario.** A software company runs Istio across two AKS clusters in different regions. When three pods fail in one region, the mesh sends 30% of traffic to the other region. Latency triples and cross-region data charges rise. What is missing in the locality and outlier detection settings? How do you fix it?

> **The idea:** A mesh moves traffic to another region by health rules. Those rules decide how soon it spills over, so a few failed pods can move a lot of traffic.

#### Architectural answer

**1. Root cause / core challenge**

The mesh did exactly what Envoy's priority maths says it should.

- Istio's default mesh settings turn on locality load balancing (prefer nearby copies). Adding `outlierDetection` (removing bad copies) to a `DestinationRule` turns on locality failover (moving to another region).
- Envoy groups the service copies (endpoints) into priorities: the local area first, then the backup region.
- Each priority gets traffic equal to its share of healthy copies × the **overprovisioning factor of 1.4** (a built-in safety multiplier), at most 100%.
- Copies removed by outlier detection count as unhealthy.

Say region A has 6 copies at the local priority, and 3 are removed. Then 50% × 1.4 = **70% stays local and 30% goes** to region B. That is exactly the number in the scenario.

Traffic starts to move when fewer than 1/1.4 ≈ 71.4% of copies are healthy. So even 2 failures out of 6 send about 7% to the other region.

```mermaid
flowchart LR
  C["Caller sidecar<br/>region A"] -->|"70 percent"| P0["Priority 0: region A<br/>3 healthy, 3 ejected"]
  C -->|"30 percent"| EW["East-west gateway"]
  EW --> P1["Priority 1: region B<br/>6 healthy"]
```

What is missing:

- **Spare capacity.** No region has room to spare.
- **Outlier settings.** They were probably copied from Istio's failover tutorial: `consecutive5xxErrors: 1` and `baseEjectionTime: 1m`. One error removes a pod.
- **Readiness.** The failing pods stayed Ready. A pod that fails readiness leaves the list, and the region simply rebalances. A Ready pod that returns 5xx errors is ejected (removed) instead, and counts against the health of the area.
- **Locality rules.** Nobody decided for each service what may cross regions at all.
- **Support.** The AKS Istio add-on does not yet support many clusters. So this mesh is run by you, and support and upgrades are your job.

To prove it:

- During an incident, run `istioctl proxy-config endpoint <pod> --cluster "outbound|8080||orders.app.svc.cluster.local"`. It shows each copy's health and outlier status.
- Chart `istio_requests_total` by `source_cluster` and `destination_cluster` for each minute, next to the pod failures.

**2. Production architectural fix**

1. **Add spare capacity now.** To survive *f* failures with no traffic leaving the region, each region needs N ≥ f ÷ (1 − 1/1.4) ≈ 3.5f. For f = 3 that is N ≥ 10.5, so **11 pods** in each region. Raise the HPA minimum, and spread pods across zones with topology spread rules and a PDB.
2. **Set outlier detection on purpose.**
   - Use `consecutiveGatewayErrors` (502, 503 and 504), not any 5xx.
   - Set `interval: 10s` and `baseEjectionTime: 30s`.
   - Limit `maxEjectionPercent`. A shared service may fail and make every pod return 5xx. Without the limit, the whole region is ejected, and all traffic goes to a region that depends on the same service.
3. **Fix readiness**, so a pod that cannot serve leaves the list. Then the HPA replaces it locally. Do not make readiness depend on shared services behind it, or the whole region becomes not ready at once.
4. **Decide what may cross regions.** Services tied to data in one region become `clusterLocal` through `MeshConfig.serviceSettings`. Stateless services keep a clear `failover` rule.
5. **Handle region failover at the edge.** Front Door health probes handle the loss of a whole region. The mesh handles pods and zones inside a region. Then you also no longer need a mesh across clusters, so the managed add-on becomes an option again.
6. **Guardrails.** Alert when the share of requests that cross clusters goes above an agreed level (5% is an example starting point). Each month, run a chaos test that kills 3 pods in each region.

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
| 11 pods, not 6 | No spill with 3 failures | About 80% more basic compute in each region |
| Limited ejection | Spill stays limited | Failing pods keep some traffic, so rely on retries |
| `clusterLocal` | No unexpected calls across regions | A region outage needs failover at the edge |
| Region failover only at the edge | Simpler mesh, add-on possible | Less precise: the whole region moves, not single services |

The overprovisioning factor is not a `DestinationRule` field. To change it you need an `EnvoyFilter`, which I would avoid.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `minHealthPercent`, so outlier detection stops before too many pods are removed?
>
> **Quick answer:** Below that level Istio *turns off* outlier detection, so failing pods get traffic again. It is an emergency valve, not a limit on spill. Use spare capacity and `maxEjectionPercent` to limit spill. Keep `minHealthPercent` for the case where most pods are bad at once.

> 🔗 **Go deeper:** [Multi-region AKS: active-active or active-passive](#k8s-interview-tier3/h-q48-vikram-asks-for-multi-region-aks-active-active-or-active-passive-and-how-do-you-decide) · [Gateways, meshes and BFFs](#sd-load-balancing/h-gateways-meshes-and-bffs) · [Traffic Manager vs Front Door](#sd-networking/h-traffic-manager-vs-front-door)

## Azure Container Apps (Q93–Q100)

**Azure Container Apps** runs containers without you managing a cluster. These cases show how to run it well, and where its limits are.

### Q93. Store-opening cold starts on the Consumption plan

> **Scenario.** A shop chain's checkout API runs on the Container Apps Consumption plan and scales to zero at night. At opening time, 8 s cold starts delay tills in 300 shops. Do you set minimum replicas, move to a Dedicated workload profile, or change how the app starts? What does each cost?

> **The idea:** Scaling to zero means the first caller waits while a copy is created and started. Compare the cost of keeping copies ready with the cost of that wait.

#### Architectural answer

**1. Root cause / core challenge**

By default, Container Apps runs 0–10 copies (replicas) with an HTTP scale rule. So a quiet night scales the checkout API to zero. The first request then waits while the platform creates a copy, downloads the image and starts the code. This wait is a cold start.

Store opening makes it worse, because 300 shops open at the same time:

- The HTTP rule works out the number of requests in progress again every 15 seconds.
- Copies are added in steps (1, then 4, 8, 16 and so on).
- The default `concurrentRequests` (requests each copy should handle) is 10.

So the first copy is cold, and the burst then waits behind several more scale-out steps. The 8 s is usually start-up work inside the app more than the platform itself. Examples are image size, JIT compiling, building the EF (database library) model, and warming up Key Vault and connection pools.

This is the same argument as Q64, on a managed platform.

To prove it:

- Plot the replica count metric against till timeouts from 07:45 to 08:30.
- Log the times of container start, port open and first 200 response.
- Separate image download time from start-up time by running the same image on your own machine.

**2. Production architectural fix**

1. **Keep a warm minimum.** Set `minReplicas: 2`, so one copy restarting never means zero.
   - **Cost:** a revision (version of the app) running at its minimum can get **idle rates** (a lower price). A copy counts as idle when it serves no HTTP requests, uses under 0.01 vCPU and receives under 1,000 bytes/s.
   - **Maths:** 2 copies × 1 vCPU × 10 h × 3,600 s ≈ 72,000 vCPU-s a night. That is about 2.2 million vCPU-s a month (memory GiB-s follow the same pattern).
   - Price these at the idle vCPU-s and GiB-s rates on the Container Apps pricing page. Then subtract the free amount. It is 180,000 vCPU-s and 360,000 GiB-s for each subscription each month.
   - The daytime cost does not change, because the API is busy then anyway.
2. **Scale up before the opening rush.** Add a KEDA `cron` (time-based) custom rule, for example 07:30–09:00 at 12 copies. This is an example: size it from peak RPS (requests per second) ÷ what one copy can handle. Container Apps follows whichever rule asks for more.
3. **Make start-up shorter.**
   - Use a chiseled (very small) .NET image and ReadyToRun.
   - Use an ACR (container registry) in the same region.
   - Warm up connection pools and caches before the port opens.
   - Add a readiness probe (health check), so traffic arrives only when the copy is warm.
4. **Make the tills cope.** Use a short timeout plus a retry with jitter (random delay), and an offline queue for baskets. Then one slow call never blocks a till.
5. **Guardrail.** Alert if the copy count is 0 between 06:00 and 22:00, or if p99 at opening goes over the SLO (target).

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
| Scale to zero (today) | 8 s at opening, plus waiting in the burst | No compute at night |
| `minReplicas` 2 + cron | None at opening | Idle rate at night plus an early scale window. Small |
| Dedicated profile | Copies still need to start. No wait for shared capacity | Each instance 24×7 plus the Dedicated plan management fee. Only worth it if other apps share the instances |
| Flexible profile (preview) | No scale to zero | Billed like Consumption, plus the management fee. Preview, so not for tills |
| Start-up work only | 8 s is reduced, not removed | Engineering time |

I would do the warm minimum, the cron rule and the start-up fixes. A Dedicated profile solves a different problem: noisy neighbours, or a need for larger copies.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why not just schedule a job at 07:25 to wake the app, as the Container Apps docs suggest.
>
> **Quick answer:** A wake-up call starts one copy. It can scale back to zero after the 300 s cooldown if the tills start late. It also does not scale up in advance for the burst. The cron rule holds a known number of copies for the whole window, and the minimum covers tills late at night.

> 🔗 **Go deeper:** [A request's journey, including scale from zero](#k8s-aks-vs-aca/h-a-request-s-journey-including-scale-from-zero) · [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum) · [Q64: scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost)

### Q94. GPU model-load cold start and a locked environment

> **Scenario.** A document software company reads text from images (OCR) on Container Apps serverless GPUs. The cost is fine, but the first request after idle time takes 40 s while the model loads. Then the team finds it cannot add a Dedicated GPU profile to the current environment. What do you do?

> **The idea:** A GPU cold start includes getting a GPU, downloading large images and loading the model. Check what your environment type allows before planning a fix.

#### Architectural answer

**1. Root cause / core challenge**

There are two separate facts here.

**The 40 s.** Serverless GPUs (graphics processors you rent by the second) scale to zero, which is why the cost is fine. But each cold copy must:

- Get a GPU copy.
- Download a CUDA image (GPU software) that is often several GB.
- Download or read the model.
- Load the model into GPU memory and warm up CUDA.

Downloading the model from the internet or from Blob Storage at start-up is usually the largest part.

**The locked environment.** This is documented, not a bug. **You must set up dedicated profiles with GPUs when you create the environment.** They are only offered in some regions (the profile table lists West US 3 and North Europe).

Capacity is given case by case, through a support ticket. So a Dedicated GPU means a **new environment**, and maybe a new region.

To prove it:

- Measure each start-up stage: container start, image ready, model on disk, model in GPU memory (VRAM), first result.
- Check the environment's Quota page and the region table before anyone promises a Dedicated GPU.

**2. Production architectural fix**

1. **First shorten the start-up (days of work, low cost).**
   - Turn on **artifact streaming** (start before the whole image has downloaded) on a Premium ACR.
   - Take the model out of the image and off the internet. Put it on a **storage mount** (Azure Files) in the same region, with mount options tuned for large reads.
   - Make the image smaller: keep only what is needed to run the model.
   - Add a start-up probe long enough for the load, so the platform does not kill a copy that is still loading.
2. **Change how the service works, not only the platform.** Reading text from uploaded documents rarely needs an immediate answer.
   - Accept the upload, return 202 (accepted) and put the job in a queue.
   - Let a GPU app that scales on the queue, or a Container Apps job, take the 40 s. Serverless GPU supports both apps and jobs. Then tell the user by webhook (a call back), or let the client keep asking.
   - Only an interactive "scan now" path needs a warm GPU.
3. **Keep warm only where needed.** Set `minReplicas: 1` on the interactive app, or use a cron rule for business hours. Idle rates **do not apply to serverless GPU**, so a warm copy is billed as active.
   - **Maths:** 1 copy × 86,400 s ≈ 2.6 million GPU-s a month, or about 1 million for a 9-hour window on weekdays (an example).
   - Compare that with today's GPU-s on the bill before you decide. Prefer a T4 to an A100 (smaller GPU to bigger) if the OCR model fits.
4. **Use a Dedicated GPU only if the numbers support it.** If use is steady enough that a reserved NC A100 is cheaper than paying per second:
   - Raise the capacity ticket.
   - Create a **new** workload-profiles environment with the GPU profile in a supported region. Check data residency (where data may be kept) first.
   - Recreate secrets, Dapr components, managed identities and VNet integration with Bicep.
   - Move traffic with Front Door weighted origins.
5. **Guardrail.** Alert on the time to the first result for each copy start, and on GPU-s for each document. Keep the environment definition, with any GPU profile, in IaC (infrastructure as code). Then limits on adding things later are visible at design time.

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

- **The queue-based redesign** removes the wait the user sees, at almost no compute cost. It changes the API contract and the client's user experience.
- **A warm serverless GPU** is simple, but billed at the active rate all day and night. It is only justified for the interactive path.
- **A new Dedicated environment** gives predictable speed. But it means a migration, a support ticket for capacity, a limit on region, and a charge for each instance even when idle.
- **AKS GPU node pools or Foundry managed compute** fit if you already run them. Do not add a platform for just one model.

#### Follow-up question and quick answer

> **Follow-up:** Can you not put the model inside the image, so it is local?
>
> **Quick answer:** Sometimes, for small models. A model of several GB makes every image download slower, and every model update a full image release. Artifact streaming helps. But a storage mount in the same region keeps the image small and lets you update the model on its own. Measure both against the parts of the 40 s.

> 🔗 **Go deeper:** [Workload profiles and plans](#k8s-aks-vs-aca/h-workload-profiles-and-plans) · [ACA hard boundaries and costs](#k8s-aks-vs-aca/h-hard-boundaries-and-costs)

### Q95. Dapr orders lost on Container Apps scale-in

> **Scenario.** A shop's order processor uses Dapr on Container Apps. It loses about 0.3% of orders whenever it scales in, because copies are stopped while still handling messages. What is the root cause? How do you make scale-in and shutdown safe on Container Apps?

> **The idea:** A message is lost only if it is confirmed with no saved result. Safe shutdown means finishing the work before confirming, and stopping new messages first.

#### Architectural answer

**1. Root cause / core challenge**

Dapr is a helper process (sidecar) next to your app that handles messaging. A message is only lost if something **confirms it (acknowledges it) with no saved result**. Service Bus peek-lock on its own would deliver an unfinished message again. (Peek-lock means the message is locked, not deleted, until it is confirmed.) When scaling in, this happens:

- Container Apps removes 100% of the extra copies in one step.
- It sends SIGTERM (stop signal), and by default sends SIGKILL (force stop) after 30 s.
- The Dapr sidecar gets SIGTERM too. It closes its pub/sub subscriptions. It waits for requests in progress for at most `graceful-shutdown-seconds`, which **defaults to 5**. Container Apps does not let you set that annotation.

Any handler step after the sidecar exits fails. Examples are saving state, publishing `OrderAccepted` or calling an output binding.

There are three usual ways this turns into lost orders:

1. **Confirming too early.** The handler puts the order on a queue in memory (`Channel<T>`) and returns 200. Dapr completes the message, then SIGKILL destroys the queue.
2. **Hidden errors.** A Dapr call that fails after shutdown is caught and logged, and then the handler returns success.
3. **Silent dead-lettering.** The dead-letter queue (DLQ) holds messages that could not be processed. The Dapr component holds up to `maxActiveMessages` (default 1,000) locked messages. Each kill lets their locks expire. So deliveries repeat until `maxDeliveryCount` sends them to the DLQ, and nobody watches the DLQ.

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

To prove it:

- Compare the order IDs accepted at the API with the orders processed.
- Group the missing ones by minute, next to the copy stop events in the Container Apps system logs.
- Check DLQ counts and delivery counts on the subscription.
- Search the app logs for failed Dapr calls after `ApplicationStopping`.

A 0.3% loss that matches the scale-in minutes proves the cause.

**2. Production architectural fix**

1. **Confirm honestly.** Return SUCCESS only after the data is safely written. Return RETRY on any failure, and never hide an error. Remove hand-over queues in memory.
2. **Make handlers idempotent** (safe to run twice) using the order ID. Use an upsert (insert or update) or a table of processed messages, because repeat delivery is now normal.
3. **Fit the work inside the time windows.**
   - Limit work in progress with `maxConcurrentHandlers` and a smaller `maxActiveMessages`, so there is little to finish at shutdown.
   - Keep each handler well under the sidecar's 5 s window. Or split long work into steps that each confirm separately.
   - Set the template's `terminationGracePeriodSeconds` above your slowest handler time. A Microsoft sample gives a maximum of 600 s; check the current docs.
4. **Handle SIGTERM in .NET.** On `ApplicationStopping`, stop starting new work. Then finish or give back the work in progress, on purpose.
5. **Publish through an outbox.** An outbox saves the message together with the data. Use Dapr's outbox, so the order write and `OrderAccepted` are committed together.
6. **Reduce changes.** A sensible `minReplicas` minimum stops the processor from going down to zero again and again. Dapr is not supported on Container Apps jobs. So moving to jobs means removing Dapr.
7. **Guardrails.**
   - Alert when the DLQ has more than 0 messages, and on any gap between accepted and processed orders.
   - Before every release, run a chaos test in staging. Scale from maximum to minimum under load, and compare counts.

**3. Key trade-offs**

- **Idempotent handlers and an outbox** cost a table, a few milliseconds for each message and design work. They are the only fix that also covers crashes, not only scale-in.
- **Taking fewer messages in advance** lowers the peak speed of each copy. So you may need more copies.
- **A long grace period** slows down scale-in and revision changes, and you pay for copies while they finish.
- **Dropping Dapr for the Service Bus SDK** would let you renew locks and confirm messages directly. Consider it if the sidecar's 5 s window keeps limiting the design.

#### Follow-up question and quick answer

> **Follow-up:** Would Service Bus sessions or exactly-once delivery not solve this?
>
> **Quick answer:** No. Sessions keep messages in order, and duplicate detection drops duplicate *sends*. Neither makes the receiver's actions happen exactly once. Delivery stays at-least-once (a message may arrive more than once). So the fix is honest confirming plus idempotent handlers.

> 🔗 **Go deeper:** [Graceful scale-in in .NET](#messaging-dapr-keda/h-11-graceful-scale-in-in-net) · [Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps) · [The Dapr outbox](#messaging-outbox/h-8-variant-c-the-dapr-outbox)

### Q96. Canary revisions for exam submissions

> **Scenario.** An education platform's Container Apps service uses single revision mode. So a bad release got 100% of traffic at once and broke exam submissions for 18 minutes. How do you redesign revisions, traffic splitting, health checks and rollback so the next bad build reaches at most 5% of users?

> **The idea:** In **single revision mode**, a new version gets all traffic once it passes its probes. A probe shows the app answers, not that it works.

#### Architectural answer

**1. Root cause / core challenge**

Single revision mode did exactly what Learn says it does. A new revision gets the traffic once its copies are running and have passed their start-up and readiness probes. If creating it fails, traffic stays on the old revision.

So the only check was "the container starts and answers its probe", not "submissions work". The bug passed that check. And single mode has one active revision, so there was nothing smaller than 100%.

Three things were missing:

- **A partial release.** Only multiple revision mode can split traffic.
- **A test that it works, before users arrive.** Real users were the first callers.
- **An automatic judge.** The 18 minutes were people noticing, deciding and deploying again.

The default probes did not help. With ingress on and no probes defined, the portal adds TCP probes. These only prove that a port is open.

To prove it:

- Split the `Requests` metric by Revision and Status Code Category. The jump in 4xx or 5xx should match the revision switch in the Activity Log.
- If submissions failed with HTTP 200, the metric stays flat. So you also need a business signal.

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

1. **Switch to multiple mode, and fix where traffic goes.**
   - Run `az containerapp revision set-mode --mode multiple`.
   - Then send traffic by label or revision name, never by `latestRevision: true`. With that flag, even multiple mode moves traffic to the newest revision as soon as it is ready.
   - Use `--revision-suffix <sha>`, so revision names are predictable.
2. **Make the probes meaningful.** Use an HTTP readiness probe that checks the submission store and the database. Set the start-up probe to the real start time. Probes catch broken starts, not broken logic.
3. **Smoke test (quick basic test) at 0%.** Deploy the new revision with the `green` label and no traffic. Run a test exam submission against `https://<app>---green.<env-domain>`, and check that it is stored and graded. If it fails, turn off green and stop.
4. **Canary in steps.** Send 5% for a watching period (15 minutes is an example; make it longer during exam times), then 25%, 50% and 100%. Before each step, check:
   - Green's 5xx rate against blue's, from `Requests` split by Revision.
   - A custom `submission_succeeded` metric in Application Insights, tagged with `CONTAINER_APP_REVISION` (the platform adds it).
5. **Make rollback automatic.**
   - Add a metric alert on `Requests` where Revision is green and the status code category is 5xx.
   - Its action group calls a webhook that sets the traffic weights back to blue.
   - Changing traffic is an app-level change, so no new revision is created.
   - After 100%, keep blue active with its minimum copies for a while. Then a rollback does not land on a cold revision.
6. **Guardrails.**
   - Schema changes use expand-contract (add the new first, remove the old later), because blue and green write to the same database.
   - No releases during planned exams.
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

- **You pay for two revisions** while the canary runs. This is small next to an exam outage of 18 minutes.
- **Weights split requests, not users.** One student can reach both revisions in one exam.
- **Label addresses can be reached** by anyone on external ingress who guesses them. Use test accounts only, or put sign-in in front.
- **Metric alerts are delayed** by the measuring window. That is affordable at 5%, not at 100%.
- **Deployment labels mode** (`--mode labels`) automates some of this, but is in preview.

#### Follow-up question and quick answer

> **Follow-up:** "5% of users" matters for fairness. How do you keep each student on one version for a whole exam?
>
> **Quick answer:** Container Apps weights work for each request, so they cannot promise that. Release the change to all copies, behind a feature flag (an on/off switch) in Azure App Configuration. Use a targeting filter that picks 5% of student IDs. Or let APIM send students to the green label address based on a stable hash of the student ID.

> 🔗 **Go deeper:** [Canary release with automatic rollback](#services-interview-senior/h-q37-how-do-you-run-a-canary-release-with-automatic-rollback) · [Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) · [Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code)

### Q97. Plain-text database passwords and console access

> **Scenario.** A clinic booking software company uses Container Apps. Its pipeline copies database passwords into plain environment variables. During a debug console session, a shared screen recording showed one. How do you redesign secrets with Key Vault references and managed identity, and control console access?

> **The idea:** A plain environment variable can be read in several places. Fix each place the password lives: the pipeline, the app settings and the running process.

#### Architectural answer

**1. Root cause / core challenge**

The password lives in three places, and each needs a different fix:

1. **The pipeline.** It sits in variables, logs and deployment history.
2. **The resource.** Plain `env` values sit in `properties.template`. Anyone who can read the app can see them.
3. **The process environment.** The console showed it from here.

Key Vault references fix 1 and 2, but **not 3**. An environment variable that uses `secretRef` is still a plain environment variable inside the container. So `printenv` in a console prints it.

Console access is also more powerful than it looks:

- `az containerapp exec` gets a session token through the app's `getAuthToken` operation.
- The Container Apps Contributor and Operator roles include `Microsoft.App/containerApps/*/action`. That wildcard (`*`) also matches `listSecrets`, which returns secret values in plain text.
- The debug console runs as root (full admin) and can read the app's files through `/proc/1/cwd`.
- Inside the container, `IDENTITY_ENDPOINT` gives out tokens for every managed identity the app can use.

So **console access is credential access**, whatever you do with secrets.

To prove it:

- `az containerapp show --query "properties.template.containers[].env"` shows the plain values.
- List the role assignments that apply to the app.
- Search the Activity Log for `getAuthToken` and `listSecrets` calls (confirm that they are logged).

**2. Production architectural fix**

1. **Contain it today.**
   - Change (rotate) the leaked password, and end current sessions.
   - Check the database audit logs for unexpected logins since the recording.
   - Delete copies of the recording.
   - Pass passwords as `@secure()` parameters, so ARM deployment history does not keep them.
2. **For now: Key Vault references.**
   - Give the app a user-assigned identity with the **Key Vault Secrets User** role on the vault.
   - Define the secret as `keyvaultref:` with a URI *without a version*. Learn says new versions are picked up within 30 minutes. Revisions that use the secret in an environment variable restart automatically.
   - Prefer a mounted secret file to an environment variable. A file does not show in `env` output, but a console can still read it.
   - Set that identity's `identitySettings` lifecycle to `None`. The platform uses it to read secrets, but app code cannot ask for tokens with it.
3. **Lasting fix: use no passwords.** Use Microsoft Entra sign-in to Azure SQL or Azure Database for PostgreSQL flexible server.
   - Create a database user for the app's managed identity, with only the rights it needs.
   - Turn off password sign-in where the database allows it.
   - The token lives in memory, expires by itself, and never appears in configuration.
4. **Control the console.**
   - Remove permanent Contributor and Operator roles from engineers in production.
   - Give engineers a custom read role with no `*/action` wildcard.
   - Make the Operator role **PIM-eligible** (switched on only when needed), with approval and a short time limit.
   - Use chiseled images (very small, with no shell), so `exec` has no shell. The debug console still works, so PIM is the real control.
   - Alert on `getAuthToken` and `listSecrets` in the Activity Log.
5. **Guardrails.**
   - Set the built-in policy *Managed Identity should be enabled for Container Apps* to `Deny`.
   - Add a CI or custom policy check that rejects environment variable names that look like secrets (`*PASSWORD*`, `*KEY*`), unless they use `secretRef`. Shape only — check the current docs.
   - Turn on secret scanning in the code repository.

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

| Option | Closes the leak path | Cost |
|---|---|---|
| Key Vault reference | Pipeline and template | The value is still in the process. A new value can take up to 30 minutes |
| Secret file (volume) | Also casual `env` listings | The app reads a file. A console can still read it |
| Entra sign-in (managed identity) | No password to leak | Driver and connection string changes. Database user setup |
| PIM for console | Permanent access | Slower emergency access, and waiting for approval during an incident |

Key Vault references stay in use for secrets that must remain secrets, such as third-party API keys.

#### Follow-up question and quick answer

> **Follow-up:** After you remove passwords, an engineer with console access can still get a database token from inside the container. What did you really gain?
>
> **Quick answer:** Nothing long-lived can leak any more. A token expires and is tied to that identity. A password works from anywhere until someone changes it. The risk that remains is access *through* the running app. PIM, approval, alerts on `getAuthToken` and database auditing for each identity control that.

> 🔗 **Go deeper:** [The identity endpoint on Container Apps](#sec-managed-identity/h-app-service-functions-and-container-apps-the-identity-endpoint) · [Managed identity vs a password](#services-interview-junior/h-q18-managed-identity-vs-connection-string-with-a-password-why-prefer-managed-identity) · [Rotation without downtime](#sec-interview-tier3/h-q47-design-key-and-secret-rotation-across-vaultpay-so-that-nothing-goes-down-when-a-key-changes)

### Q98. Nine-hour nightly job draining Service Bus

> **Scenario.** A delivery company runs a nightly Container Apps job that processes 2 million shipment events from Service Bus. It now runs for 9 hours and runs into the morning peak. Nobody ever reviewed its parallelism and replica settings. Do you tune the job, split the work, or move it to AKS?

> **The idea:** Start with the maths: how many events per second does the job really handle? Then you can see whether to tune it, split it or move it.

#### Architectural answer

**1. Root cause / core challenge**

Start with the maths: 2,000,000 events ÷ 32,400 s (9 hours) ≈ **62 events per second** for the whole job.

Learn's examples (and templates copied from them) set `parallelism` and `replicaCompletionCount` to 1. So one copy (replica) does all the work. Say it receives, processes, writes and completes one message at a time. Then about 16 ms for each event gives exactly this speed.

The job is not short of CPU. It is **limited by waiting**: it waits for one database round trip after another. The volume grew, and the settings did not.

There are two hidden risks:

- **Maintenance can kill it.** Learn warns that platform maintenance can interrupt long-running job copies. It advises a retry limit of at least 1, and at-least-once processing (a message may be handled more than once).
- **The timeout is close.** `replicaTimeout` (longest allowed run time) must be longer than the run. If someone set it to 10 hours "to be safe", one bad night will kill the job in the middle.

To prove it:

- Copy CPU stays low, while Service Bus *Outgoing Messages* stays flat at about 3,700 a minute.
- Database waits for each call are around 16 ms.

**2. Production architectural fix**

**Tune first, split second, and leave AKS out.** Nothing here needs the Kubernetes API.

1. **Do more at the same time inside each copy.**
   - Use `ServiceBusProcessor` with `MaxConcurrentCalls` (say 16), and keep `PrefetchCount` (messages fetched in advance) small. The locks on fetched messages are already running out.
   - Write to the database in batches, for example 100 upserts (insert or update) in one round trip.
   - Make every write idempotent (safe to repeat), using the event ID, because peek-lock delivers the message again after a crash.
   - With sessions (order kept for each shipment), the number at once is limited by active sessions. Tune `MaxConcurrentSessions`.
2. **Add more copies.** Set `parallelism` and `replicaCompletionCount` to the same N. Each copy competes for messages from the same queue. It works until it has received nothing for a minute, then exits with code 0.
3. **Size it with maths, then let the database decide** (all numbers are examples).
   - To finish in 3 hours you need 2,000,000 ÷ 10,800 ≈ **185 events per second**, three times today's speed.
   - Four copies at today's speed for each copy give about 250 per second. That finishes in about 2.2 hours, before any gain from doing more inside each copy.
   - Raise N in steps and watch database CPU and log I/O. The database is the real upper limit.
4. **Make long runs safe.**
   - `replicaRetryLimit` of 1 or more.
   - `replicaTimeout` at about twice the expected run time.
   - Alert if a run is still going at 05:00, or if *Active Messages* is above a set level at that time.
5. **Split the work if the nightly batch is only a habit.**
   - An **event-driven job** with an `azure-servicebus` scale rule starts runs while there is waiting work. Each run takes a fixed share and exits. `maxExecutions` limits how many run at once, which protects the database.
   - Perhaps nothing needs a fixed cut-off time. Then a **worker app** that always runs, with a KEDA Service Bus rule and `minReplicas` 0, processes events all day. The nightly peak disappears.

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
| Tune the scheduled job | Smallest change, keeps the cut-off | A burst of load on the database at night |
| Event-driven job | Work follows the waiting messages, limited by `maxExecutions` | Order across runs. A start-up cost for each run |
| Worker that always runs | No nightly peak at all | Monitoring all the time. It changes the business process |
| Move to AKS | KEDA `ScaledJob` and indexed Jobs | The same method that ACA already provides, plus a cluster to run |

Learn itself describes event-driven ACA jobs as similar to KEDA scaling jobs. AKS would only give you more operations work.

#### Follow-up question and quick answer

> **Follow-up:** You raise parallelism to 16 and throughput goes *down*. Why?
>
> **Quick answer:** The bottleneck (slowest part) moved to the database or to Service Bus. Lock conflicts, log write limits or throttling start to return errors, and retries use up capacity. Fetching in advance on 16 copies can also let locks expire, so work is delivered again. Go back to the point where more copies stopped helping, and set a clear limit.

> 🔗 **Go deeper:** [Prefetch: the hidden lock timer](#messaging-service-bus/h-prefetch-the-hidden-lock-timer) · [KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps) · [Tracing scheduled jobs](#sre-async-tracing/h-6-scheduled-jobs-a-root-with-links-and-a-flush-before-exit)

### Q99. Admin apps exposed by an ingress default

> **Scenario.** A game company's infrastructure template set ingress (incoming traffic) to external by default. So its Container Apps environment exposed three internal admin apps to the internet, and nobody noticed for two months. How do you fix this? How do you stop template defaults deciding what is exposed?

> **The idea:** Exposure depends on settings at two levels: the environment and the app. A template default can open both without anyone choosing to.

#### Architectural answer

**1. Root cause / core challenge**

Two settings decide whether an app is on the internet. The template set both to open by default:

- **The environment's access level.** An *external* environment has a public virtual IP. An *internal* one has only an internal load balancer and no public address. You choose this when you create it, and you cannot change it later.
- **The app's ingress visibility.** `external: true` means "published at the environment's incoming IP". It does not literally mean "internet". But on an external environment, it does.

Learn says clearly that the app setting is about the *environment*, not the internet. A template author who read "external" as "reachable from our network" built a public admin entry point.

It was not noticed for two months. So there was no list of exposed apps, no policy and no review of exposure in pipeline changes. Treat it as a security incident.

To prove it:

- Run the Resource Graph query below.
- `curl` each FQDN (full host name) from outside the company network.
- Read the admin apps' own request logs for unknown client IPs.

**2. Production architectural fix**

1. **Close it now.**
   - Run `az containerapp ingress update --type internal` on each admin app. Use `ingress disable` if nothing calls it.
   - Staff may need access before step 3 is ready. Then use this short-term fix instead:
     - IP *allow* rules for the VPN's outgoing address ranges (you cannot mix allow and deny rules).
     - Plus Easy Auth (built-in sign-in) with Microsoft Entra ID, with user assignment required, so only the admin group can sign in.
2. **Investigate.**
   - Change every password and key the admin apps hold.
   - Review the admin actions taken over the two months, such as player balances and bans.
   - Decide with the security lead whether you must tell anyone.
3. **Lasting fix: give admin tools their own internal environment.**
   - Create it with `--internal-only true` on its own subnet. Because access level cannot be changed later, this means a new environment and a new deployment.
   - Set each app's ingress to *external*. That publishes it at the internal load balancer for VPN and ExpressRoute users. Keep Easy Auth on as a second layer.
   - Keep internal ingress for backends that only other apps call. Check that no HTTP route at environment level points to them, because a route can still expose an internal app.
   - There is a faster option if an existing external environment holds *only* private apps. Set `publicNetworkAccess` to `Disabled` and use private endpoints. You can change that setting after creation.
4. **Policy guardrails.**
   - *Container Apps environment should disable public network access*: `Deny`. Assign it on the subscription for internal tools. It checks `vnetConfiguration.internal`.
   - *Container Apps should disable external network access*: `Deny`. Assign it where apps must stay inside the environment. Do not assign it to the internal environment, because there external ingress is how the VNet reaches apps.
   - *Authentication should be enabled on Container Apps*: `AuditIfNotExists`, so you can see the state.
   - Run in `Audit` (report only) for a week first. Public game APIs get limited exemptions with an owner and an end date.
5. **Templates with no default for exposure.** Make the module's `exposure` parameter required, with `@allowed(['environment','vnet','internet'])`. Choosing `internet` requires an approval tag. Any change to `ingress.external` in a `what-if` diff (preview of changes) needs a security reviewer.
6. **Detection.** Run this query on a schedule (a Logic App will do) and alert the on-call person on any row.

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

- **A second environment costs money:** another subnet (at least /27 for workload profiles), and maybe a private Application Gateway or VPN path. Admin traffic is small, so use the Consumption profile.
- **`Deny` policies break pipelines.** That is the purpose. But start in `Audit`, so the first thing blocked is not a real release.
- **IP restrictions** are lists of IPv4 ranges, and they go out of date as VPN addresses change. Use them as a short-term fix, not as the design.
- **Easy Auth alone** keeps attackers out of the app, but they can still reach its address. Use network isolation and identity together.

#### Follow-up question and quick answer

> **Follow-up:** The policy now blocks a real public webhook receiver (an address that other systems call). How do you allow it without weakening the control?
>
> **Quick answer:** Give that one app a policy exemption for that resource only. It needs an owner, an end date and other protection: Front Door WAF in front, and a check of the webhook signature in the code. Better still, run public receivers in an edge environment that the policy does not cover.

> 🔗 **Go deeper:** [All eleven Azure Policy effects](#az-governance-policy/h-all-eleven-effects) · [Resource Graph and KQL](#az-cost/h-resource-graph-and-kql-find-the-orphans) · [What an ACA environment is made of](#k8s-aks-vs-aca/h-what-an-aca-environment-is-made-of)

### Q100. Outgrowing Container Apps for mTLS and DaemonSets

> **Scenario.** A finance company with 25 services on Container Apps now needs mTLS rules per service and custom network policies. It also needs a security agent on every node (DaemonSet). When is Container Apps no longer the right platform? How do you move to AKS one service at a time without a second platform team?

> **The idea:** Container Apps hides parts of Kubernetes on purpose. When you need control of those parts, such as per-service rules or node agents, you've outgrown it.

#### Architectural answer

**1. Root cause / core challenge**

All three requirements are in the layer that Container Apps hides on purpose:

- **mTLS rules for each service.** (mTLS means both sides prove who they are.) ACA's peer-to-peer encryption is one switch for the whole **environment**. The platform manages the certificates. Learn says the runtime "doesn't support authorization for access control between applications" using that encryption. Client certificate mode on an app's ingress covers clients outside the environment, and your code must read `X-Forwarded-Client-Cert`. Neither gives you "service A may call service B, and nothing else may".
- **Custom network policies.** There is no NetworkPolicy API. Your tools for separating traffic are the environment's subnet with its NSG and UDRs (route rules), each app's ingress visibility, and IPv4 IP restrictions. Inside one environment, neighbours can reach any app that has ingress.
- **The DaemonSet agent.** There is no access to nodes, privileged containers are not allowed, and the Kubernetes API is not available.

These are the reasons to leave that were written down in [Q56](#sa-m02/h-q56-container-platform-choice-for-a-25-service-start-up): an agent on each node, and a mesh beyond ACA's built-in features.

**The clear line.** ACA stays right while every control can be set at the edge of the **environment or ingress**. It stops being right once a control must be enforced **for each workload identity, between services (east-west), or on the node**.

To prove it, agree each requirement with the auditor as a security goal. Then match it to an ACA feature. If the list of gaps still has "permission by workload identity", "L4 separation inside a zone" or "host security sensor", you have crossed the line.

**2. Production architectural fix**

1. **Check the cheap answers first.**
   - Entra tokens between services (managed identity plus app roles, checked in code) give permission control for each service without a mesh.
   - Two or three environments, split by trust zone, give separation at subnet level.

   If the auditor accepts these, stay on ACA. If mTLS identity and a host EDR (security agent) are required with no exception, move.
2. **Move to AKS Automatic.** It gives you managed nodes, upgrades and safety rules, so you need no second platform team. By default it uses Azure CNI powered by Cilium, which enforces NetworkPolicy.
   - **mTLS:** add the Istio add-on, with `PeerAuthentication` set to `STRICT` and an `AuthorizationPolicy` for each service. On Automatic, the add-on is **not** upgraded when the cluster upgrades itself. An old mesh version can block the cluster's upgrade. So put the mesh canary upgrade in the release calendar.
   - **The agent:** use the Defender sensor, or an excluded namespace with extra controls ([Q57](#sa-m02/h-q57-edr-agent-and-node-hardening-on-aks-automatic)).
3. **Share the network and the names.**
   - Put AKS in its own subnet of the VNet that holds the internal ACA environment.
   - Callers use names that do not depend on the platform, in a private DNS zone, such as `payments.svc.internal`. These point at ACA ingress or at the AKS internal gateway. Then moving a service is a new deployment plus one DNS change.
   - Move public services with Front Door weighted origins.
4. **Move groups of services that call each other.** Start with the services that have the mTLS requirement, and the services that call them closely.
   - While some callers still run on ACA, use `PERMISSIVE` mode with temporary `ipBlocks` rules.
   - Switch to `STRICT` once every caller is in the mesh.
   - Each move has a finish test: two weeks with the same SLO results, then delete the ACA app.
5. **One team, one set of tools.**
   - The same images and code repository, and one Helm chart for all services, delivered by the Flux extension.
   - ACA scale rules match KEDA `ScaledObject`s almost one to one.
   - Dapr, if you use it, is the open-source version that you install yourself.
6. **Keep on ACA:** jobs, workers that scale to zero, and internal tools outside the regulated zone.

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

| | Stay on ACA, several environments | AKS Automatic for the regulated zone |
|---|---|---|
| mTLS permission for each service | No, only tokens in app code | Yes, Istio policy |
| Policy between services | For each environment, NSG | For each pod, Cilium |
| Host security agent | No | Yes, with an exception or the Defender sensor |
| Daily running work | Lowest | Kubernetes knowledge, and you do the mesh upgrades |

Running both is the normal long-term state, not a failure. Move only what the control requires.

#### Follow-up question and quick answer

> **Follow-up:** Why not run an Envoy sidecar (helper proxy) in each ACA app and build the mesh yourself?
>
> **Quick answer:** ACA supports sidecars. But catching all traffic automatically needs network rights that the platform does not give (check the current docs). You would also build certificate issue, renewal and policy delivery yourself, with no support. That is a second platform team under another name.

> 🔗 **Go deeper:** [Running ACA and AKS side by side](#k8s-aks-vs-aca/h-running-both-side-by-side) · [Network policy: keycard doors](#k8s-security/h-network-policy-from-open-plan-office-to-keycard-doors) · [Sidecar, library or service mesh](#dp-interview-principal/h-q48-nine-services-in-c-node-and-python-need-retries-mtls-and-secrets-sidecar-shared-library-or-service-mesh)

> **Module 2 is complete.** The answers continue in [Module 3 answers · Enterprise Cloud Networking & Hybrid Connectivity](#sa-m03).

## Summary

- Protect system pools and write disruption budgets that can actually be met.
- Autoscaling needs the right signal, a safe fallback and only one owner.
- Plan pod addresses, traffic rules and outbound paths before the cluster grows.
- Move ingress and mesh settings in small, tested steps.
- Container Apps saves running work, but gives you less control than AKS.

## Next steps

- [Module 3 answers, cloud networking](#sa-m03)
- [Index Part 1, Modules 1 to 5](#sa-index-1)
- [Choosing and configuring Azure compute](#azs-compute)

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
- [Azure Linux support cycle](https://learn.microsoft.com/en-us/azure/azure-linux/aks-support-cycle)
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
- [Azure CNI Overlay (dual-stack with Linux and Windows)](https://learn.microsoft.com/azure/aks/azure-cni-overlay)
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
