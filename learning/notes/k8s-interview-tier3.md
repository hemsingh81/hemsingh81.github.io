---
title: Interview bank · Tier 3, forensics, zero-downtime upgrades, multi-cluster DR and AKS vs ACA
track: Kubernetes and AKS
date: 2026-12-02
summary: Eighteen principal-level Kubernetes and AKS scenarios (Q39 to Q56). They cover CrashLoopBackOff, OOMKilled, NotReady nodes, DNS delay, the 502-during-rollout timing problem, surge upgrades, PDB deadlocks, blue-green clusters, the ingress-nginx migration, multi-region disaster recovery with Fleet Manager and GitOps, running out of IPs, sudden cost growth, multi-tenancy and AKS vs ACA for a whole organisation. Each is answered with CloudCart diagrams, YAML, red flags and hard follow-ups.
---

Nothing has moved for forty minutes. One command would remove the thing that is in the way, and your finger is already on the key. Then somebody next to you asks: "And what does that thing protect?"

After these eighteen questions, you can investigate a failure, plan an upgrade, and rebuild a platform in another region. And you can ask that question yourself, before you press the key.

## Learning objectives

After reading this page, you'll be able to:

- Investigate a production failure step by step.
- Plan upgrades and migrations that customers don't notice.
- Design multi-region recovery from business needs.
- Explain how to share a platform between many teams.
- Give and defend a platform design on a whiteboard.

## In short

[Tier 1](#k8s-interview-tier1) checked that you know what a pod, a probe and a request are. [Tier 2](#k8s-interview-tier2) checked that you can set up Azure CNI, Gateway API, Workload Identity, KEDA and Flux. Tier 3 checks whether **people can trust you with a production platform on its worst day**.

For example: pods die and nobody knows why, or an upgrade is stuck at 2 a.m. Or a whole region goes down. Or the CTO asks whether the company should use Kubernetes at all.

These 18 questions (Q39 to Q56) are for a final interview round for a principal platform engineer, a staff SRE (site reliability engineer) or a Kubernetes architect. Most are investigation or scenario questions. The interviewer wants to see you reason in three steps:

- from **how it works** (what the kernel, the kubelet, kube-proxy and the proxy really do);
- to **evidence** (which command, which metric, which log line);
- to **a fix that lasts** (YAML, policy and a guardrail, so it cannot happen again).

Every answer uses **CloudCart**, the UK and EU online grocery marketplace from this track. It has about 40 engineers and 30 .NET and Node.js services. The `aks-cloudcart-prod-uks` cluster is in UK South, with `system`, `apps` and `batch` pools plus NAP.

It uses Azure CNI Overlay with Cilium, Gateway API on app routing, KEDA on the `orders` queue and Flux. Since month 10, the loyalty squad also uses Azure Container Apps.

The questions are in five parts:

- **Part A**, production investigations (Q39 to Q43)
- **Part B**, upgrades and migrations with no downtime (Q44 to Q47)
- **Part C**, multiple clusters and disaster recovery (Q48 to Q51)
- **Part D**, the platform at scale (Q52 to Q55)
- **Part E**, a live architecture round (Q56)

## How principal-level platform answers differ

A senior engineer can fix the pod. A principal fixes **the whole type of failure**, and can explain it at three levels: the kernel, the on-call engineer and the CTO. Ritu, CloudCart's platform lead, says this when she interviews:

> **Ritu:** "Anyone can say 'add a preStop hook'. I want to know if you can tell me *why* it works and what number goes in it. What breaks if you get the number wrong? And how would you stop the next team from forgetting it?"

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Diagnosis** | Runs `kubectl describe` and reads the error | Makes a guess from how the system works, then picks the one command or metric that proves or disproves it |
| **Mechanism** | "The pod ran out of memory" | "The cgroup hit `memory.max`, the kernel's OOM killer picked the largest process in that cgroup, containerd reported exit 137, and the kubelet's restart wait did the rest" |
| **Fix** | Changes the YAML for one service | Changes the template, adds a policy that rejects the bad pattern, and adds an alert for the early warning sign |
| **Upgrades** | Clicks upgrade and watches | Plans the order, the surge, the PDBs, the soak (waiting and watching), the rollback and the stop rules before touching anything |
| **Resilience** | "We have three replicas" | Names what failure each replica protects against and what it does not |
| **Platform choice** | Has a favourite | Prices the options in people, money and risk, and writes rules that others can use alone |
| **People** | Solves it alone | Treats the developer kindly ("the defaults allowed it"), and fixes the defaults |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · Clarify<br/>scope, blast radius, when it started, what changed"] --> B["2 · Mechanism<br/>what Linux and Kubernetes actually do here"]
  B --> C["3 · Evidence<br/>the commands, metrics and logs that prove it"]
  C --> D["4 · Mitigate now<br/>stop the bleeding safely"]
  D --> E["5 · Fix the class<br/>YAML, templates, policy"]
  E --> F["6 · Prevent and detect<br/>guardrails, alerts, game days"]
  F --> G["7 · Explain<br/>to on-call, to the team, to the CTO"]
```

> **Aha!** Step 2 is what separates principals from seniors. If you cannot draw how it works, you fix only the symptom you saw and miss three other ways the same cause can hurt you.

### How these answers are scored

1. **Mechanism first:** do you explain the system, not only the symptom?
2. **Evidence:** do you name real commands, fields, metrics and exit codes?
3. **Safe order:** do you reduce the damage without making it worse, and do you have a rollback?
4. **Lasting fix:** do you change defaults and add guardrails, not just patch one service?

Each question below has a **Short answer**, a **Full answer** with CloudCart diagrams, **What great candidates add**, **Red flags**, and two or three **Interviewer follow-ups** with answers.

---

## Part A · Production forensics

"Sixty per cent of our pods are crashing," says Ritu. "What do you do?"

"I open the logs of the first pod," says the candidate.

"And after that?"

"The second one?" The candidate counts on their fingers, and stops. "No. That takes until tomorrow."

### Q39. At 14:05, 60 per cent of CloudCart's pods across seven namespaces go into `CrashLoopBackOff` within two minutes. Walk me through it, end to end.

> **The idea:** When many unrelated pods fail together, look for one thing they all share. Don't debug them one by one.

**Short answer:** Many unrelated pods crashing at once means **one shared cause**, not 30 separate bugs. The usual causes are:

- a shared dependency that liveness probes check;
- a shared config or secret change;
- a node or network event;
- a bad base image.

Read the **last state** (exit code and reason) and the **events** before the logs. In CloudCart's month 2 case, liveness probes checked the database. A 20-second database failover failed every liveness probe.

The kubelet restarted every container, and the restart waits turned a short problem into a 23-minute outage. The fix: liveness checks only the process, readiness shows the dependencies, startup probes cover slow starts, and a policy keeps it that way.

**Full answer:**

First, what `CrashLoopBackOff` really is. It is not a crash. It is the kubelet **waiting** before it restarts a container that has stopped again and again.

The wait starts at about 10 seconds and doubles at each restart, up to 5 minutes. It resets after the container runs well for a while (newer releases have been changing these defaults; check the current docs for your version).

So a pod in `CrashLoopBackOff` is mostly a pod that is *not running*, on purpose.

```mermaid
stateDiagram-v2
  [*] --> Waiting: ContainerCreating
  Waiting --> Running: image pulled, process started
  Running --> Terminated: process exits or is killed
  Terminated --> Waiting: kubelet schedules restart
  Waiting --> BackOff: restarted repeatedly
  BackOff --> Running: backoff delay ends, 10s then 20s then 40s up to 5m
  Running --> Running: liveness passes
  Running --> Terminated: liveness fails failureThreshold times
```

*A container moves between Running and Terminated. CrashLoopBackOff is the Waiting state between them, with a longer wait each time.*

Then sort the problem. With dozens of pods crashing, do not open 30 log streams. Look for what they **share**:

```bash
# Which pods, where, and how many restarts?
kubectl get pods -A --field-selector=status.phase=Running -o wide | grep -E "CrashLoopBackOff|Error" | head -40

# The last state tells you HOW it died: exit code, reason, timestamps.
kubectl -n basket get pod basket-api-7d9c5f8b6-x2k4q \
  -o jsonpath='{.status.containerStatuses[0].lastState.terminated}{"\n"}'

# Events tell you WHO killed it. Liveness kills say so explicitly.
kubectl get events -A --sort-by=.lastTimestamp | grep -Ei "liveness|back-off|killing" | tail -30

# Logs from the PREVIOUS container, not the waiting one.
kubectl -n basket logs basket-api-7d9c5f8b6-x2k4q --previous --tail=80
```

The exit code narrows the cause quickly:

| Last state | Meaning | Typical cause |
|---|---|---|
| Exit 1 or another app code, reason `Error` | The process chose to exit | Unhandled error at start-up, bad config, missing dependency |
| Exit 137, reason `OOMKilled` | SIGKILL from the kernel's OOM killer | Memory limit too low or a leak (see Q40) |
| Exit 137, reason `Error`, with a liveness event | SIGKILL from the kubelet after the grace period | Liveness failures, then the container ignored SIGTERM |
| Exit 143 | SIGTERM, process exited cleanly on it | Liveness restart or eviction, handled well |
| Exit 139 | SIGSEGV | Native library crash, wrong CPU type |
| `CreateContainerConfigError` (not a crash loop) | Container never started | Missing Secret or ConfigMap key |

At CloudCart, every crashing pod showed **exit 143 or 137 with a liveness event**. All events said "Liveness probe failed: HTTP probe failed with statuscode: 503". The services shared only one thing: their health endpoint template. It pointed liveness at `/health`, and `/health` ran a database query.

```mermaid
sequenceDiagram
  autonumber
  participant DB as Azure SQL failover
  participant K as kubelet on each node
  participant P as basket-api pods
  participant C as catalog-api pods
  DB->>DB: planned failover, 40 seconds of failed connections
  K->>P: GET /health/live
  P-->>K: 503, database unreachable
  K->>C: GET /health/live
  C-->>K: 503, database unreachable
  K->>P: three failures, SIGTERM then restart
  K->>C: three failures, SIGTERM then restart
  P->>DB: every restarted pod opens a new connection pool at once
  DB-->>P: connection storm, slow logins
  K->>P: start-up slow, liveness fails again, CrashLoopBackOff 40s then 80s
  Note over DB,C: The database recovered in 40 seconds. The backoff kept pods down for 10 minutes.
```

To reduce damage right now: you cannot make the kubelet skip the wait, but you can stop the cause. Change the liveness probes to an endpoint that checks only the process (or remove them for a while). The pods then recover at their next restart. Then make the lasting fix:

```yaml
# The CloudCart service template after month 2. Three probes, three jobs.
startupProbe:                     # slow start: give .NET up to 60s before liveness counts
  httpGet: { path: /health/startup, port: http }
  periodSeconds: 2
  failureThreshold: 30
livenessProbe:                    # "is the process wedged?" Never checks a dependency.
  httpGet: { path: /health/live, port: http }
  periodSeconds: 10
  timeoutSeconds: 2
  failureThreshold: 3
readinessProbe:                   # "should I get traffic now?" May check critical dependencies.
  httpGet: { path: /health/ready, port: http }
  periodSeconds: 5
  timeoutSeconds: 2
  failureThreshold: 2
```

Also add a guardrail. A policy rule in the GitOps pipeline fails a pull request if the liveness probe path is the same as the readiness path. A code template connects `/health/live` to a handler that cannot use dependencies.

**What great candidates add:**
- They separate **who killed it** (kernel, kubelet liveness, eviction, the app itself) from **why**. They use exit codes and events to tell these apart before they read any logs.
- They know chiseled images have no shell, so `kubectl exec` will not help. They use `kubectl debug -it --target=<container>` with a temporary debug container, or logs and metrics.
- They see the **thundering herd** (everyone at once) on restart. Restarts at the same moment create a flood of connections that keeps the dependency unhealthy. For example, 100 pods that open 10 connections each ask for 1,000 connections in the same second. Random retry delays and warming up connection pools matter as much as probe design.

**Red flags:**
- "Increase `failureThreshold` on liveness." That only delays the same restart storm.
- Reading the logs of the *current* container (which is waiting and has none) instead of `--previous`.
- Treating `CrashLoopBackOff` as the error, not as the kubelet's answer to an error.

**Interviewer follow-up:** *Should liveness probes exist at all?*

**Answer:** Only when a restart really fixes a certain failure, such as a deadlock or a stuck event loop, and the probe can find it cheaply. Many services are better without one. If the process crashes, the container exits and restarts anyway.

A bad liveness probe is worse than none, because it turns short dependency problems into restarts. My default for CloudCart's .NET services is a liveness probe on a very simple endpoint inside the process. It has a generous threshold. I also add a startup probe so slow starts do not fail it.

**Interviewer follow-up:** *Only one pod of `checkout-api` is crash-looping, with exit 1 and no useful log. What next?*

**Answer:** Compare it with a healthy copy: same image digest, same node pool, same config? Run `kubectl get pod -o yaml` for both and compare. If the problem is one node (a bad mount or DNS), cordon the node and let the pod move.

If the app exits before it logs, run the image with the same settings in a temporary debug container. Or use `kubectl debug --copy-to` to replace the start command, so the container stays alive and you can inspect config files and env vars.

A silent exit 1 is usually configuration: a missing env var or a Key Vault mount that did not sync.

---

### Q40. Amit's `basket-api` is `OOMKilled` every night at about midnight, but its dashboards show memory comfortably below the limit five minutes before. Explain what's happening, end to end.

> **The idea:** A graph shows samples, but the kernel watches all the time. A short memory jump can happen between two samples.

**Short answer:** `OOMKilled` means the **kernel** killed the container because its cgroup reached `memory.max` (the limit). Dashboards that measure once a minute miss a spike that lasts a few seconds. They also often show a different number (working set) from the one the kernel enforces.

At midnight, `basket-api` loads the next day's promotion rules into a memory cache with no size limit. Since the loyalty campaign started, the cache grew from 40,000 to 310,000 rules. During the reload, the old and new caches exist together for a short time, so memory jumps past the 512 MiB limit for a few seconds.

The fix:

- limit the cache size;
- set memory **request equal to limit**, based on measured peaks;
- set the .NET heap limit on purpose;
- alert when memory gets close to the limit and on OOM events, not on averages.

**Full answer:**

Amit did nothing wrong. His service used the defaults that the template gave every container in month 2: a 128 MiB request and a 512 MiB limit, whatever the service did. `basket-api` used about 420 MiB on a normal day, and nothing alerted on it.

The defaults allowed it. (The full story is in [Chapter 3](#k8s-pod-lifecycle).)

What really happens when a container is `OOMKilled`:

```mermaid
sequenceDiagram
  autonumber
  participant APP as basket-api process
  participant CG as cgroup v2 memory controller
  participant OOM as kernel OOM killer
  participant CD as containerd
  participant KL as kubelet
  APP->>CG: midnight promotions reload, old and new caches coexist
  CG->>CG: usage reaches memory.high if set, reclaim and throttle
  CG->>OOM: usage hits memory.max, reclaim fails
  OOM->>APP: SIGKILL to the largest process in this cgroup
  CD-->>KL: task exited, code 137, OOM event
  KL->>KL: lastState terminated, reason OOMKilled, restart count plus one
  KL->>APP: restart container, CrashLoopBackOff if it repeats
  Note over APP,KL: Nobody sends SIGTERM. There is no graceful shutdown. In-flight requests are lost.
```

A node has three different "out of memory" events. You must tell them apart:

| Event | Who acts | What you see | Cause |
|---|---|---|---|
| **Container OOM** | Kernel, in the container's cgroup | `OOMKilled`, exit 137, restart | Container hit its own limit |
| **Node pressure eviction** | Kubelet | Pod `Failed`, reason `Evicted`, a new pod elsewhere | Node `memory.available` fell below the eviction limit. Pods using the most above their requests go first |
| **Node-level OOM** | Kernel, for the whole node | Random processes killed, maybe the kubelet or containerd, node may go NotReady | Node promised too much memory, eviction too slow (see Q41) |

Why the dashboard was wrong:

- **Sampling.** The metric was read every 60 seconds. The reload jumped from about 420 MiB past 512 MiB in a few seconds. You cannot see peaks between readings.
- **Which number.** The kernel enforces total cgroup memory, including some page cache (file data held in memory). Dashboards usually show `container_memory_working_set_bytes`, which leaves out inactive file cache. RSS alone is even lower. Use working set as your main signal, but know that it is not the exact number the kernel compares with `memory.max`.
- **Averages.** An average over three replicas hides the one that died.

Why .NET did not save it: the .NET runtime knows it is in a container. By default it sets the hard limit of the GC heap (managed memory) to a percentage of the container's memory limit. That is 75 per cent, unless you set `GCHeapHardLimit` or `GCHeapHardLimitPercent`.

That limit covers only the managed heap. With a 512 MiB container limit, 75 per cent left too little room for native memory, thread stacks and the runtime itself. A reload that doubled the cache for a moment did not fit in either part.

A heap limit makes the GC clean up earlier. It cannot make a cache with no limit fit.

The evidence:

```bash
# Confirm the kill and its timing.
kubectl -n basket get pod -l app.kubernetes.io/name=basket-api \
  -o custom-columns=NAME:.metadata.name,RESTARTS:.status.containerStatuses[0].restartCount,REASON:.status.containerStatuses[0].lastState.terminated.reason,AT:.status.containerStatuses[0].lastState.terminated.finishedAt

# What the kubelet and VPA think usage really is.
kubectl -n basket top pod --containers
kubectl -n basket describe vpa basket-api     # recommendation mode only; VPA add-on 1.7.1 on 1.37
```

```kql
// Peak, not average: max working set per pod in 10-second bins around midnight (shape only).
InsightsMetrics
| where Namespace == "container.azm.ms/containermemory" or Name == "memoryWorkingSetBytes"
| where TimeGenerated between (startofday(now()) - 5m .. startofday(now()) + 10m)   // around last midnight
| summarize PeakMiB = max(Val) / 1048576 by bin(TimeGenerated, 10s), tostring(Tags)
```

The fix, in layers:

```yaml
# basket-api memory settings after the review.
resources:
  requests: { cpu: 500m, memory: 1Gi }       # request = limit: Guaranteed memory, no overcommit surprises
  limits:   { memory: 1Gi }                  # sized from the measured reload peak plus headroom
env:
  - name: DOTNET_GCHeapHardLimitPercent      # explicit, so nobody's VM-era flag overrides it
    value: "0x46"                            # hex: 70 per cent of the container limit
```

Then the design fix. The promotions cache got a size limit and a rule for removing old entries. The reload now builds the new cache step by step and swaps it in, instead of holding two full copies at once.

Amit also added a metric for the number of cache entries. So growth like the loyalty campaign's is visible weeks before it hurts.

And the detection fix. Add an alert on **OOM kill events** (from Container insights' `KubeEvents` or the kubelet's restart reasons). Add an alert on **working set above 85 per cent of the limit for 2 minutes**. Do not alert on average memory.

```mermaid
flowchart LR
  OOM["OOMKilled at midnight"] --> Q1{"Same time daily?"}
  Q1 -->|"yes"| SCHED["Look for scheduled work<br/>in the process"]
  Q1 -->|"no"| Q2{"Grows steadily<br/>between restarts?"}
  Q2 -->|"yes"| LEAK["Leak: heap dump<br/>with dotnet-gcdump"]
  Q2 -->|"no"| BURST["Burst: request size,<br/>concurrency, caches"]
  SCHED --> SPLIT["Bound caches, stream reloads,<br/>or move the work out"]
  LEAK --> FIX["Fix code, then size limit"]
  BURST --> SIZE["Size limit from peak,<br/>cap concurrency"]
```

**What great candidates add:**
- They set memory **request equal to limit** for services where speed is critical. They explain that CPU is different: CPU limits slow you down (CloudCart's month 2 p99 problem), memory limits kill.
- They mention **in-place pod resize** (GA in 1.35) to change resources without a restart, with care when lowering memory.
- They check whether the node itself was low on resources. An eviction looks similar when you are in a hurry, but needs a different fix.

**Red flags:**
- "Just double the limit." You may not know whether it is a leak or a short jump. Then you have only delayed the next kill and raised the bill.
- Removing the memory limit. Then one leak can take down the node and every pod on it (Q41).
- Confusing `OOMKilled` with `Evicted`.

**Interviewer follow-up:** *A Node.js service is OOMKilled but its heap is only 200 MiB in heap snapshots. Where's the rest?*

**Answer:** Outside the V8 heap (V8 is Node's JavaScript engine). Buffers and native memory (image processing, compression, TLS), the code area, thread stacks and memory from native add-ons all count against the cgroup but not against the heap.

Also, Node's default old-space size may not match the container limit. So set `--max-old-space-size` to about 70 to 75 per cent of the limit, to leave room for everything else. Then measure RSS and working set, not only the heap.

**Interviewer follow-up:** *Why not use VPA in auto mode and let it fix sizing?*

**Answer:** VPA's recommendations are a good input, and I run it in recommendation mode for every service. Auto mode changes requests by recreating pods (or by resizing in place where supported). This can conflict with HPA on the same metric and causes changes during busy times.

At CloudCart, VPA recommends, a weekly review applies changes through Git, and HPA or KEDA owns the number of replicas.

---

"Two machines don't answer, and the sale is running," says Vikram. "Do you restart them?"

"At once," says the candidate.

"And tomorrow I ask you why they stopped. Where do you look?"

### Q41. During the month 8 flash sale, two `apps` nodes go `NotReady` and 40 pods are stuck. What happened inside the node, and what do you do in the first 15 minutes?

> **The idea:** The control plane judges a node by its reports. Silence can mean a sick agent, a full resource or a broken network path.

**Short answer:** `NotReady` means the control plane no longer hears from the **kubelet** (or the kubelet says it is not healthy). After a short grace period, the node controller taints the node. After the pods' waiting period (toleration, 300 seconds by default), their pods are evicted and placed elsewhere.

StatefulSet pods are different: they wait until the node is confirmed gone. Common causes:

- the kubelet or containerd has too little memory or CPU;
- disk or process ID shortage;
- the network path to the API server breaks;
- the VM itself fails.

In the first 15 minutes: find how many nodes are affected, cordon, and let workloads move (or force it for stateless pods). Check node conditions and kubelet logs, then let AKS repair or reimage the node. At CloudCart, a debug Deployment with no memory limits pushed nodes into a node-level out-of-memory. This killed containerd.

**Full answer:**

This is how the control plane decides that a node is unhealthy:

```mermaid
sequenceDiagram
  autonumber
  participant KL as kubelet on aks-apps-vmss000007
  participant API as kube-apiserver
  participant NC as node lifecycle controller
  participant SCH as scheduler
  KL->>API: renew Lease in kube-node-lease every 10 seconds
  KL->>API: update NodeStatus conditions periodically
  Note over KL: containerd killed by node OOM, kubelet stalls
  NC->>API: no Lease renewal for the grace period, about 40 to 50 seconds
  NC->>API: set Ready Unknown, add taint unreachable NoExecute
  NC->>API: after 300 seconds toleration, evict Deployment pods
  SCH->>API: bind replacement pods to healthy nodes
  Note over NC,SCH: StatefulSet pods stay Terminating until the node is deleted or confirmed down
```

*The default times differ by version and configuration; check the current docs. The shape matters: a short grace period before NotReady, then a longer wait before pods move.*

So first, know that **pods "stuck" for five minutes is the default behaviour**, not a bug. In a flash sale that is a long time. So critical Deployments at CloudCart set a shorter toleration:

```yaml
tolerations:                                 # move checkout pods off a dead node faster than the 300s default
  - key: node.kubernetes.io/unreachable
    operator: Exists
    effect: NoExecute
    tolerationSeconds: 60
  - key: node.kubernetes.io/not-ready
    operator: Exists
    effect: NoExecute
    tolerationSeconds: 60
```

The first 15 minutes:

```bash
# 1. Scope: how many nodes, which pool, since when?
kubectl get nodes -L agentpool,kubernetes.azure.com/nodepool-type -o wide | grep -v " Ready"

# 2. Conditions and recent events on the node.
kubectl describe node aks-apps-31415926-vmss000007 | sed -n '/Conditions/,/Addresses/p'
kubectl get events -A --field-selector involvedObject.kind=Node --sort-by=.lastTimestamp | tail -20

# 3. Stop new work landing there.
kubectl cordon aks-apps-31415926-vmss000007

# 4. If the kubelet still answers, look inside the node with a debug pod (image shape only).
kubectl debug node/aks-apps-31415926-vmss000007 -it --image=mcr.microsoft.com/azurelinux/busybox:1.36
#   then: chroot /host journalctl -u kubelet --since "-30 min" | tail -50
#   and:  chroot /host journalctl -k | grep -i -E "oom|killed process" | tail -20

# 5. If it doesn't answer, ask Azure: VM health, and AKS's own view.
az vmss get-instance-view -g MC_rg-cloudcart-prod-uks_aks-cloudcart-prod-uks_uksouth \
  -n aks-apps-31415926-vmss --instance-id 7 --query "statuses"
```

Here is what CloudCart's node told Kiran, the on-call SRE:

| Condition | Value | What it meant |
|---|---|---|
| `Ready` | Unknown, "Kubelet stopped posting node status" | Control plane lost contact with the kubelet |
| `MemoryPressure` | True (last seen before it stopped) | Node memory almost gone |
| Kernel log | "Out of memory: Killed process ... containerd" | Node-level OOM killed containerd |
| Pods on node | 31, of which 4 were `BestEffort` from a debug Deployment | Nothing limited their memory |

The root cause: to reproduce a flash sale bug, a developer had deployed a load generator tool into the `catalog` namespace, with no requests or limits. The namespace had no LimitRange (a gap from before the namespace template).

During the sale, the tool and the real traffic together pushed node memory past what kubelet eviction could free in time. The kernel's node-level OOM killer then picked processes by their OOM score, and containerd lost.

```mermaid
flowchart TB
  NR["Node NotReady"] --> R1{"Kubelet reachable<br/>via debug pod?"}
  R1 -->|"no"| VM["Check VM health in Azure<br/>host event, disk, NIC"]
  R1 -->|"yes"| C1{"Which pressure<br/>condition was true?"}
  C1 -->|"memory"| MEM["Node OOM or eviction lag<br/>check BestEffort pods, reserved memory"]
  C1 -->|"disk"| DSK["Image and log growth<br/>ephemeral storage limits"]
  C1 -->|"PID"| PID["Fork storm<br/>pod PID limits"]
  C1 -->|"none"| NET["Path to API server<br/>NSG, UDR, firewall, DNS"]
  VM --> REP["Let auto-repair act<br/>or reimage the node"]
```

Fixes, in order:

1. **Now:** cordon, delete the stateless pods on the dead node so they start elsewhere at once, and let AKS node auto-repair act (or reimage the VM). Do not force delete StatefulSet pods unless you have confirmed the node is really down. If not, two pods might write to one volume.
2. **This week:** add a LimitRange in every namespace through the namespace template, so nothing runs as `BestEffort`. Add a policy that rejects pods without memory requests and limits in production namespaces.
3. **This month:** check the node's reserved memory and eviction limits for the VM sizes that NAP chooses. Add alerts on `MemoryPressure` and on node `memory.available` going down over time.

**What great candidates add:**
- They explain why StatefulSet pods do not move by themselves. Kubernetes cannot know whether the node is dead or only cut off from the network. Moving the pod could mean two writers on one disk. For example, the old `search-0` still writes, and nobody can see it, while a new `search-0` opens the same disk. This protects data correctness; it is not a bug.
- They know AKS reserves memory and CPU on every node for the kubelet and system services (so usable space is less than VM size). Too many pods with no limits eat into this safety margin.
- They mention network causes. A change to a UDR or firewall rule that blocks the path to the API server makes every node in the subnet NotReady at once. If many nodes fail together, look at the network, not the nodes.

**Red flags:**
- "Restart the node" as the first step, before collecting evidence.
- Force deleting StatefulSet pods without fencing (making sure the old node cannot write any more).
- Not knowing about the 300-second default toleration.

**Interviewer follow-up:** *All 40 nodes in the `apps` pool go NotReady at once. What changes in your thinking?*

**Answer:** It is almost certainly not 40 separate node failures. It is something shared. It could be a network change (NSG, UDR, firewall policy, private DNS for a private cluster's API address). It could be an expired credential, a bad node image rollout, or an Azure platform event.

I would check the activity log for recent network changes. I would test the path from one node to the API server. I would check Azure Service Health for the region, and see whether system pool nodes are affected too.

I would not reimage anything until I knew. Reimaging 40 nodes into the same broken network fixes nothing.

**Interviewer follow-up:** *How would you stop a single bad pod from taking a node down again?*

**Answer:**

- requests and limits on everything (LimitRange plus policy);
- a process ID (PID) limit per pod;
- temporary disk (ephemeral storage) limits for pods that log a lot;
- enough reserved memory on the node;
- noisy batch work on the `batch` pool with taints;
- alerts on pressure conditions.

For code you really cannot trust or predict, use a separate node pool, or a sandboxed runtime where available.

---

### Q42. After moving to a new partner API, `checkout-api`'s p99 latency jumps by 400 ms, and traces show the time is spent before the TCP connection even starts. Diagnose it.

> **The idea:** Delay before a connection begins points to finding the address. Look at how the pod turns the name into an address.

**Short answer:** Time spent before the connection starts is **DNS** (name lookup). In Kubernetes, each pod's `/etc/resolv.conf` has `ndots:5` by default. So a name with fewer than five dots is first tried with every **search domain**.

`api.partner.example.com` becomes up to five lookups, each for both A and AAAA records, and most of them are sure to fail. Then add a busy CoreDNS and queries passed on to Azure DNS. Sometimes a UDP packet is also lost because of a conntrack race (the resolver then waits 5 seconds). Then p99 becomes very high.

The fix:

- use fully qualified names (with a final dot), or set `ndots` per pod;
- reuse connections, so you look up names rarely;
- give CoreDNS enough capacity;
- use a DNS cache on each node where available.

**Full answer:**

Here is the `resolv.conf` inside a `checkout-api` pod:

```text
search checkout.svc.cluster.local svc.cluster.local cluster.local <vnet-suffix>.internal.cloudapp.net
nameserver 10.0.0.10
options ndots:5
```

`ndots:5` means: "if the name has fewer than five dots, try it with each search ending before you try it as written". `api.partner.example.com` has three dots. So the resolver does this:

```mermaid
sequenceDiagram
  autonumber
  participant APP as checkout-api resolver
  participant CD as CoreDNS
  participant AZ as Azure DNS
  APP->>CD: A and AAAA api.partner.example.com.checkout.svc.cluster.local
  CD-->>APP: NXDOMAIN twice
  APP->>CD: A and AAAA api.partner.example.com.svc.cluster.local
  CD-->>APP: NXDOMAIN twice
  APP->>CD: A and AAAA api.partner.example.com.cluster.local
  CD-->>APP: NXDOMAIN twice
  APP->>CD: A and AAAA with the VNet search suffix
  CD->>AZ: forward, not a cluster zone
  AZ-->>CD: NXDOMAIN
  CD-->>APP: NXDOMAIN twice
  APP->>CD: A and AAAA api.partner.example.com
  CD->>AZ: forward
  AZ-->>CD: answer with short TTL
  CD-->>APP: answer
  Note over APP,AZ: Ten queries for one name. Under load, one lost UDP packet costs a 5 second resolver timeout.
```

Four things together cause the high p99:

1. **Many lookups for one name.** Up to 10 queries per lookup, as above.
2. **Short TTLs and no connection reuse.** A TTL says how long a DNS answer may be cached. The partner's TTL was 30 seconds, and `checkout-api` created a new `HttpClient` for every request (a well-known .NET mistake). So it looked up the name all the time.
3. **CoreDNS capacity.** CoreDNS replicas are scaled by node and core count, not by query load. The flash sale node count was fine, but the query rate was not.
4. **The conntrack race.** glibc sends the A and AAAA queries at the same time from the same socket. kube-proxy rewrites the address to the CoreDNS Service IP. Both packets can try to create the same conntrack (connection table) entry, and one is dropped. The resolver waits its 5-second timeout and tries again. Kernel fixes and eBPF dataplanes have made this rarer, but you still see it on some setups. It appears as delays of almost exactly 5 seconds.

Evidence:

```bash
# Look at what the pod resolves, from inside, with a debug container (image shape only).
kubectl -n checkout debug -it deploy/checkout-api --image=mcr.microsoft.com/azurelinux/busybox:1.36 --target=checkout-api -- cat /etc/resolv.conf

# CoreDNS health and logs; enable the log plugin briefly through the coredns-custom ConfigMap to see query names.
kubectl -n kube-system get pods -l k8s-app=kube-dns -o wide
kubectl -n kube-system logs -l k8s-app=kube-dns --tail=50

# CoreDNS latency and errors from Prometheus metrics (managed Prometheus):
#   histogram_quantile(0.99, sum by (le) (rate(coredns_dns_request_duration_seconds_bucket[5m])))
#   sum by (rcode) (rate(coredns_dns_responses_total[5m]))   -- a wall of NXDOMAIN is the ndots signature
```

The fix, in layers:

```yaml
# checkout-api pod spec: resolve external names in one hop.
spec:
  dnsConfig:
    options:
      - name: ndots
        value: "2"          # names with two or more dots are tried as-is first
      - name: single-request-reopen   # glibc: separate sockets for A and AAAA, avoids the conntrack race
```

- In code, reuse `HttpClient` through `IHttpClientFactory` or one shared `SocketsHttpHandler` with `PooledConnectionLifetime` of a few minutes. Then names are looked up only sometimes and connections are reused.
- Write outside hostnames with a final dot (`api.partner.example.com.`) where the client allows it. This makes them complete names.
- Tune the CoreDNS autoscaler for flash sale query rates and spread CoreDNS across zones.
- Use a DNS cache on each node, so queries do not cross the network or go through conntrack. AKS offers a node-local DNS option; check its current status and settings in the docs before you rely on it.

> **Watch out!** Lowering `ndots` for the whole cluster breaks short names that need search domains, such as `basket-api` or `basket-api.basket`. Change it per workload, test calls between services, and use full names inside the cluster (`basket-api.basket.svc.cluster.local.`) in config.

**What great candidates add:**
- They read the share of `NXDOMAIN` ("no such name") answers in CoreDNS metrics as the sign of too many search domain lookups.
- They know that "delays of exactly 5 seconds" are resolver timeouts, not slow servers.
- They note that Alpine's musl resolver behaves differently from glibc (it ignores `single-request-reopen` and queries search domains at the same time). So the fix depends on the base image.

**Red flags:**
- "Add more CoreDNS replicas" as the whole answer.
- Setting `ndots:1` for the whole cluster without thinking about short names inside the cluster.
- Not checking whether the app reuses connections.

**Interviewer follow-up:** *Private endpoint names for Cosmos DB resolve to public IPs from some pods. Same problem?*

**Answer:** A different problem in the same layer. This is the private DNS zone chain. The pod resolves through CoreDNS to Azure DNS at `168.63.129.16`.

Azure DNS returns the private IP only if the `privatelink` zone is linked to the VNet of the node (or a custom DNS server forwards correctly). Check the zone's VNet links and any custom DNS in the VNet settings.

The full explanation is in [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16).

**Interviewer follow-up:** *How do you prove the fix worked?*

**Answer:** Compare before and after. The p99 DNS time in client traces (the `http.client` spans show it if the tracing records connection steps). The CoreDNS query rate and `NXDOMAIN` share should fall by about as much as the extra lookups added. The 5-second outliers should disappear. Then run a load test at flash sale rates.

---

### Q43. During a rolling deployment on AKS, your monitoring shows a 30-second spike of `502 Bad Gateway` errors every single time, even though Readiness probes pass. Walk through the exact Linux/kube-proxy/Ingress termination race condition causing this and the exact YAML fix.

> *"During a rolling deployment on AKS, your monitoring shows a 30-second spike of `502 Bad Gateway` errors every single time, even though Readiness probes pass. Walk through the exact Linux/kube-proxy/Ingress termination race condition causing this and the exact YAML fix."*

> **The idea:** A pod is told to stop while traffic is still being sent to it. The fix is to keep it serving for a short while.

**Short answer:** Readiness probes only control when a pod **joins** the load balancer's list. They have nothing to do with how it **leaves**. When a pod is deleted, Kubernetes does two things **at the same time**:

- the kubelet sends the container SIGTERM (the stop signal);
- the endpoint controllers remove the pod from the EndpointSlice. Then kube-proxy (or Cilium's eBPF tables) on every node, and the ingress controller, have to see this change and apply it.

The first takes milliseconds. The second takes from about a second to many seconds when busy. In this gap, the app has already stopped listening or closed its kept-open (keep-alive) connections, but the ingress still sends it requests.

The Linux kernel answers a new connection on a closed port with RST (reset). A request on a connection that the app just closed also gets a reset. So the ingress returns 502.

The spike lasts as long as the rollout (about 30 seconds) because every old pod adds its own errors.

The fix:

- a **preStop sleep**, so the pod keeps serving until everyone has stopped sending to it;
- a **termination grace period** longer than the sleep plus the drain time;
- an app that **finishes current work** cleanly on SIGTERM;
- **keep-alive timeouts** set so the app never closes an idle connection before the proxy does;
- a rollout strategy of `maxUnavailable: 0`.

**Full answer:**

CloudCart saw a smaller version of this in month 2 (15 seconds of dropped connections per rollout, in [Chapter 3](#k8s-pod-lifecycle)). By month 4, `catalog-api` ran 12 replicas behind NGINX Ingress, and every deploy caused about 30 seconds of 502s. The readiness probes were fine. That is the clue: **this is not a readiness problem**.

**Step 1: what deletion starts.** When the Deployment controller scales down an old ReplicaSet, the API server sets `deletionTimestamp` on a pod. Then several separate watchers react, and they do not coordinate:

```mermaid
sequenceDiagram
  autonumber
  participant API as kube-apiserver
  participant KL as kubelet on the pod's node
  participant APP as catalog-api container
  participant EPC as EndpointSlice controller
  participant KP as kube-proxy on every node
  participant ING as NGINX Ingress controller
  API->>KL: pod has deletionTimestamp
  API->>EPC: pod has deletionTimestamp
  KL->>APP: run preStop hook if any, then SIGTERM to PID 1
  APP->>APP: no preStop, so Kestrel stops listening and closes idle keep-alives at once
  EPC->>API: update EndpointSlice, endpoint ready false, terminating true
  API-->>KP: watch event arrives after some delay
  KP->>KP: rewrite iptables rules, or Cilium updates eBPF maps
  API-->>ING: watch event arrives after some delay
  ING->>ING: sync upstream list, about a second later or more under load
  ING->>APP: requests still sent to the old pod IP in the gap
  APP-->>ING: SYN answered with RST, or reset on a closed keep-alive
  ING-->>ING: 502 Bad Gateway to the client
  Note over KL,ING: SIGTERM takes milliseconds. Endpoint removal takes seconds. The gap is the 502 window.
```

**Step 2: the Linux layer.** Two different kernel behaviours cause the 502s:

- **New connections to a closed port.** Once Kestrel (the .NET web server) or Node's `server.close()` stops listening, nothing is listening on port 8080. A new connection request (SYN) to that port gets a **TCP RST**. NGINX logs `connect() failed (111: Connection refused) while connecting to upstream` and returns 502.
- **Requests on a kept-open connection that the app just closed.** NGINX keeps idle connections to the app open, to reuse them. When the app shuts down, it closes them (FIN). NGINX may pick one and write a request just before it processes the FIN. Then the app's kernel answers with RST. NGINX logs `upstream prematurely closed connection` or `recv() failed (104: Connection reset by peer)`, and returns 502. The same problem also happens **without** a deployment when the app's idle keep-alive timeout is *shorter* than the proxy's. That is why some teams see a few 502s all day.

**Step 3: the kube-proxy layer.** For traffic through a ClusterIP Service, kube-proxy changes the Service IP to a pod IP with DNAT (address rewriting) rules. Until kube-proxy on *the caller's node* has updated its rules, new connections can still go to the stopping pod.

Existing connections stay fixed to the old pod IP by **conntrack** (connection table) entries, whatever the rules say. Cilium's eBPF dataplane does the same job with tables instead of iptables chains. It is faster, but still not instant.

NGINX Ingress usually skips the ClusterIP and sends directly to pod IPs from the EndpointSlices. So for ingress traffic, the race is with NGINX's own endpoint update, not with kube-proxy. In both cases: **removal takes time to reach everyone, and SIGTERM is immediate**.

**Step 4: why readiness does not help.** A failing readiness probe *would* remove the pod, but the pod is already being removed. The problem is how *fast* removal happens compared with SIGTERM. Even if you made the readiness endpoint return 503 on SIGTERM, noticing it would take `periodSeconds × failureThreshold`, and the app would already be gone.

**Step 5: why 30 seconds, every time.** With 12 replicas, `maxSurge: 25%` and `maxUnavailable: 25%`, the rollout replaces pods in groups of three over about 30 seconds. Each stopping pod causes a burst of 502s.

The burst lasts as long as the gap before everyone knows, about one to a few seconds, and longer when the API server is busy with the rollout. The bursts overlap and look like one 30-second spike on a chart with 10-second detail.

It happens "every single time" because it is not random: the race exists at every pod stop.

> **Interview tip:** the status code is evidence. NGINX and Application Gateway return **502** when the app refuses or resets a connection. Envoy is used by Istio, the app routing Gateway API and AGC's traffic layer. It usually returns **503** with response flags such as `UC` (connection to the app ended) or `UF` (connection to the app failed). The candidate's story may not match the status code. Then ask which proxy they have.

**The fix: make the pod live longer than its routing.** The rule: after deletion starts, the pod must keep serving normally until every router has stopped sending it traffic. Then it finishes current work, and then it exits.

```mermaid
sequenceDiagram
  autonumber
  participant API as kube-apiserver
  participant KL as kubelet
  participant APP as catalog-api container
  participant ING as Ingress and kube-proxy
  API->>KL: pod terminating, grace period 45 seconds starts
  API->>ING: endpoint terminating, propagation begins
  KL->>APP: preStop sleep 10 seconds, app keeps serving normally
  ING->>ING: within a few seconds every router stops sending new requests
  KL->>APP: SIGTERM after preStop completes
  APP->>APP: stop accepting, finish in-flight requests, send Connection close
  APP-->>KL: exit 0 well inside the 45 seconds
  Note over KL,APP: SIGKILL only if the app is still running when the grace period ends
```

The exact YAML that CloudCart deployed:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: catalog-api
  namespace: catalog
spec:
  replicas: 12
  minReadySeconds: 10                 # a new pod must stay ready 10s before it counts as available
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 25%                   # add 3 new pods at a time
      maxUnavailable: 0               # never drop below 12 ready pods during the rollout
  selector:
    matchLabels: { app.kubernetes.io/name: catalog-api }
  template:
    metadata:
      labels: { app.kubernetes.io/name: catalog-api }
    spec:
      terminationGracePeriodSeconds: 45   # must exceed preStop (10) + longest request drain (20) + margin
      securityContext:
        runAsNonRoot: true
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: catalog-api
          image: crcloudcart.azurecr.io/catalog-api@sha256:REPLACE_WITH_DIGEST
          ports: [{ name: http, containerPort: 8080 }]
          env:
            - name: CATALOG_SHUTDOWN_TIMEOUT_SECONDS   # read by the app to set HostOptions.ShutdownTimeout
              value: "20"
          lifecycle:
            preStop:
              sleep:                  # native sleep action: no shell needed, works with chiseled images
                seconds: 10           # longer than worst-case endpoint propagation you've measured
          resources:
            requests: { cpu: 500m, memory: 512Mi }
            limits: { memory: 512Mi }
          startupProbe:
            httpGet: { path: /health/startup, port: http }
            periodSeconds: 2
            failureThreshold: 30
          readinessProbe:
            httpGet: { path: /health/ready, port: http }
            periodSeconds: 5
            failureThreshold: 2
          livenessProbe:
            httpGet: { path: /health/live, port: http }
            periodSeconds: 10
            failureThreshold: 3
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: catalog-api
  namespace: catalog
spec:
  maxUnavailable: 1                   # node drains during upgrades take one pod at a time
  unhealthyPodEvictionPolicy: AlwaysAllow   # don't let a crash-looping pod block drains (see Q45)
  selector:
    matchLabels: { app.kubernetes.io/name: catalog-api }
```

Notes on the YAML:

- **`preStop.sleep`** is a built-in sleep action that runs before SIGTERM. It arrived in Kubernetes 1.29 and has been on by default for several releases; check its status for your version. On older clusters, people used `exec: { command: ["sleep", "10"] }`. This **fails on chiseled and distroless images** (very small images) because there is no `sleep` program. The failure is easy to miss: the hook fails, the kubelet logs a `FailedPreStopHook` event, SIGTERM is sent at once, and the 502s return.
- **The number 10** is not magic. Measure how long it takes in your cluster from `deletionTimestamp` until the ingress removes the pod. You can see it in the controller's logs. Measure it during a busy rollout, and add some extra. Too short: the 502s return. Too long: rollouts and node drains get slower.
- **The grace period** starts when stopping starts and includes the preStop time. If `terminationGracePeriodSeconds` is 30 and preStop sleeps 30, the app gets SIGTERM and SIGKILL almost together.
- **`maxUnavailable: 0`** means capacity never drops during the rollout. So the remaining pods are not overloaded while old ones finish.

The app side matters just as much. For .NET:

```csharp
// Program.cs: drain for up to 20 seconds after SIGTERM, and keep idle connections
// open longer than the proxy's upstream keep-alive, so the proxy always closes first.
var shutdownSeconds = int.Parse(Environment.GetEnvironmentVariable("CATALOG_SHUTDOWN_TIMEOUT_SECONDS") ?? "20");
builder.Services.Configure<HostOptions>(o => o.ShutdownTimeout = TimeSpan.FromSeconds(shutdownSeconds));
builder.WebHost.ConfigureKestrel(k =>
{
    k.Limits.KeepAliveTimeout = TimeSpan.FromSeconds(120);   // longer than NGINX's upstream keepalive_timeout (60s)
});
```

For Node.js, you must handle the signal. A Node process with no SIGTERM handler exits at once on SIGTERM. It may run behind a shell script as PID 1 (the first process). Then it may never get the signal, and is killed with SIGKILL when the grace period ends.

Run `node` directly as the start command (exec form). On SIGTERM, call `server.close()` and wait for current requests. Set `server.keepAliveTimeout` higher than the proxy's idle timeout.

And the ingress side. For the old NGINX Ingress controller that CloudCart ran then (now replaced, see Q47), the proxy's idle timeout must be **shorter** than the app's:

```yaml
# ingress-nginx controller ConfigMap (legacy; shape only)
apiVersion: v1
kind: ConfigMap
metadata:
  name: ingress-nginx-controller
  namespace: ingress-nginx
data:
  upstream-keepalive-timeout: "60"    # NGINX closes idle upstream connections before Kestrel's 120s
  proxy-next-upstream: "error timeout"   # retry another endpoint on connect errors for idempotent requests
  proxy-next-upstream-tries: "2"
```

CloudCart now runs Gateway API on Istio, and the same rule applies. Envoy's idle timeout to the app must be shorter than the app's keep-alive timeout. Set retries on connection failure for routes that are safe to repeat.

Whether you set retries on the `HTTPRoute` itself or in an implementation policy depends on your Gateway API version and implementation; check the current docs.

**What great candidates add:**
- They say clearly that **readiness controls joining, not leaving**, and that this race exists in every Kubernetes cluster. It is not an AKS bug.
- They separate the **connection refused** race (new connections to a closed port) from the **keep-alive** race (requests on a just-closed reused connection), and fix both.
- They say that `exec` preStop hooks fail on chiseled images, and use the built-in `sleep` action.
- They measure the delay instead of guessing. They add a test in CI that runs a rollout under load and fails on any 5xx.
- They put the pattern in the service template, with a policy that requires `preStop` on Deployments behind the Gateway. Then the next team does not have to discover it again.

**Red flags:**
- "Increase the readiness probe frequency." Readiness is not part of stopping.
- "Set `terminationGracePeriodSeconds` to 300." A longer grace period without a preStop delay changes nothing.
- A preStop `exec` of `sleep` on a distroless image, without knowing that it fails.
- Blaming Azure Load Balancer. It sits in front of the ingress pods, not between the ingress and the app pods.

**Interviewer follow-up:** *Doesn't Kubernetes now handle this with the EndpointSlice `terminating` and `serving` conditions?*

**Answer:** These conditions help proxies choose better. A stopping pod is marked `ready: false`, `terminating: true`, and `serving` shows whether it would still pass readiness. Some proxies use this to keep sending traffic to stopping-but-serving pods when there are no others, which helps when you have only one replica.

But the conditions travel the same path with the same delay. So the race between SIGTERM and the routers finding out remains. The app must still keep serving during that time.

**Interviewer follow-up:** *The same 502s appear when a node is drained during an AKS upgrade. Same fix?*

**Answer:** Yes. An eviction during a drain is just a pod deletion with a PDB check first. preStop and the grace period work the same way. Upgrades need two extra things.

The PDB must allow progress (Q45). And if the **ingress controller's own pods** are on the drained node, they need the same treatment. Also the Azure Load Balancer health probe must mark them down before they exit.

So ingress or gateway pods get their own preStop delay, longer than the load balancer's probe interval times its unhealthy threshold.

**Interviewer follow-up:** *How do you stop the next team from shipping without the fix?*

**Answer:** Put it in the standard path:

- the service template has `preStop.sleep`, the grace period and the app's shutdown code;
- the GitOps pipeline has a policy check that rejects Deployments behind a Gateway with no preStop hook, or a grace period shorter than the hook;
- the CI pipeline runs a rollout under test load in a test namespace and fails on any 5xx.

Then the dashboard alert on 5xx during deploys catches a step backwards, instead of being a weekly surprise.

---

## Part B · Zero-downtime upgrades and migrations

"I'd upgrade on a weekday at noon," says the candidate. "Then our team is in the office."

"So are our customers," says Vikram. "They order their dinner."

### Q44. Plan CloudCart's next AKS minor-version upgrade so that customers notice nothing. What's your plan, step by step?

> **The idea:** A quiet upgrade comes from order and checks. Test first, then change one layer at a time.

**Short answer:** Upgrade in a fixed order with checks at each step:

1. Read the release notes and the list of **deprecated APIs** (old APIs being removed).
2. Upgrade non-production clusters and soak (wait and watch).
3. Then in production, the **control plane first**, then **node pools one at a time**.

Set the **max surge**, a **drain timeout** and a **soak time** between nodes on purpose. Make sure PDBs allow progress, apps stop cleanly (Q43), and the maintenance window is outside busy shopping hours. Keep Kubernetes version upgrades apart from **node image** upgrades.

Automate both with channels or Fleet Manager update runs. Keep stop rules and a way back (a new node pool on the old version, or a blue-green cluster for risky jumps).

**Full answer:**

AKS supports 1.35 to 1.37 right now (1.34 on LTS only), and the portal and CLI choose N-1 by default. CloudCart runs 1.37. The next one is 1.38, expected on AKS in February 2027.

AKS does not let you skip minor versions on a supported cluster. So if you fall behind, one upgrade becomes several, with a deadline pushing you.

The order of steps:

```mermaid
flowchart TB
  A["Read release notes, AKS changelog<br/>and API removals for the target"] --> B["Scan for deprecated API use<br/>in manifests, Helm charts, live calls"]
  B --> C["Upgrade dev, then staging<br/>soak for a week of real traffic"]
  C --> D["Production control plane<br/>in the maintenance window"]
  D --> E["system pool<br/>surge, drain, soak"]
  E --> F["apps pool<br/>surge 33 percent, soak per node"]
  F --> G["batch pool<br/>between batch runs"]
  G --> H["NAP-managed capacity<br/>replaced as nodes recycle"]
  H --> I["Verify: error rate, latency,<br/>add-on versions, events"]
```

What happens to each node, and where the settings apply:

```mermaid
sequenceDiagram
  autonumber
  participant AKS as AKS upgrade orchestrator
  participant NEW as surge node on new version
  participant OLD as old node
  participant API as kube-apiserver
  participant PODS as pods on old node
  AKS->>NEW: create surge nodes, count set by maxSurge
  NEW-->>API: node Ready on the new version
  AKS->>API: cordon old node
  AKS->>API: evict each pod through the eviction API
  API-->>AKS: 429 if a PDB would be violated, retry until the drain timeout
  API->>PODS: delete, preStop and SIGTERM as in Q43
  PODS-->>NEW: replacements scheduled on new nodes
  AKS->>AKS: wait the node soak duration, watch for regressions
  AKS->>OLD: reimage to the new version, rejoin, next node
```

The settings CloudCart fixes for each node pool (property names show the shape only; check the current `az aks nodepool update --help`):

```bash
# Surge: extra nodes during the upgrade. Higher is faster but needs quota and subnet IPs.
az aks nodepool update -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks -n apps \
  --max-surge 33% --drain-timeout 30 --node-soak-duration 5

# Planned maintenance, 02:00 to 06:00 UK time, never during sales: Kubernetes on Tuesdays, node OS on Saturdays.
az aks maintenanceconfiguration add -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  --name aksManagedAutoUpgradeSchedule --schedule-type Weekly --day-of-week Tuesday \
  --interval-weeks 1 --start-time 02:00 --duration 4 --utc-offset +00:00
az aks maintenanceconfiguration add -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  --name aksManagedNodeOSUpgradeSchedule --schedule-type Weekly --day-of-week Saturday \
  --interval-weeks 1 --start-time 02:00 --duration 4 --utc-offset +00:00

# Channels: patch auto-upgrade for the cluster, NodeImage for node OS updates.
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --auto-upgrade-channel patch --node-os-upgrade-channel NodeImage

# Check what you're about to do.
az aks get-upgrades -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks -o table
kubectl get --raw /metrics | grep apiserver_requested_deprecated_apis   # deprecated APIs actually being called
```

These things decide whether "customers notice nothing":

- **Clean stopping everywhere.** Each node drain deletes every pod on the node. Without the Q43 fix, every upgrade causes a flood of 502s.
- **PDBs that allow progress** (Q45). A PDB that allows zero disruptions stops the upgrade.
- **Spread across zones and nodes.** Topology spread constraints mean that draining one node never takes most of a service's replicas.
- **Room for surge.** Surge nodes need vCPU quota and, on flat Azure CNI, subnet IPs. CloudCart's month 3 full subnet made the node image upgrade's surge fail. On CNI Overlay only node IPs are needed.
- **Deprecated APIs.** AKS checks for recent use of APIs that the new version removes, and can stop the upgrade. You can override this when you are sure (check the current docs). Fix the manifests; do not override.
- **Stop rules agreed in advance.** For CloudCart: 5xx above 0.5 per cent for 5 minutes, or checkout p99 up by 30 per cent, pauses the run. Kiran decides.

**What great candidates add:**
- They keep **Kubernetes version** upgrades (planned, a few times a year) apart from **node image** upgrades (weekly security patches), and fully automate the second.
- They know the version gap rules: upgrade the control plane first. Kubelets may be a limited number of minor versions behind the API server, never ahead of it.
- They mention **LTS on the Premium tier** for workloads that really cannot keep up, and say it buys time, not freedom.

**Red flags:**
- "We upgrade when Azure forces us." Then you end up doing three minor upgrades one after another in one week, because AKS will not let you skip.
- No plan for deprecated APIs or Helm charts that use old API versions.
- Upgrading production during busy shopping hours to "get it over with".

**Interviewer follow-up:** *How do you roll back a minor-version upgrade?*

**Answer:** You cannot downgrade the control plane in place. So plan the way back before you start. For node pools, create a new pool on the old version (if the version gap rules still allow it) and move workloads with taints.

For the whole cluster, the real way back is a blue-green cluster (Q46). So risky jumps go blue-green, and normal ones go in place with a long test in staging.

**Interviewer follow-up:** *Why not just turn on the `stable` auto-upgrade channel and forget about it?*

**Answer:** Auto-upgrade channels are good for patch versions and node images. For minor versions, I want to control the staging soak, the deprecated API check and the change window, and I want dev and staging to go first.

Fleet Manager update runs (Q49) give me that order across clusters automatically. That is a better way of "not forgetting".

---

### Q45. The production upgrade has been stuck for 40 minutes on one node. `kubectl get events` shows "Cannot evict pod as it would violate the pod's disruption budget". What's going on, and how do you prevent it?

> **The idea:** The drain is waiting for permission to remove a pod. The budget says no pod may leave right now.

**Short answer:** This is a **PodDisruptionBudget deadlock**. The drain asks the eviction API to remove a pod. The API refuses with HTTP 429, because the PDB allows zero disruptions right now. The drain retries until its timeout. Common causes:

- a one-replica Deployment with `minAvailable: 1` (or `maxUnavailable: 0`);
- all replicas on the same node;
- replicas already unhealthy, so the budget is used up;
- a PDB that selects the wrong pods.

To fix it now, add replicas or fix the app's health so the budget becomes free. Do not delete the PDB without thinking. To prevent it, use policy on the PDB shape, `unhealthyPodEvictionPolicy: AlwaysAllow`, spread constraints, and AKS's drain timeout and undrainable node settings.

**Full answer:**

```mermaid
sequenceDiagram
  autonumber
  participant UP as AKS upgrade drain
  participant API as eviction API
  participant PDB as PDB for search-indexer
  participant POD as search-indexer-0
  UP->>API: POST eviction for search-indexer-0
  API->>PDB: would this break the budget
  PDB-->>API: replicas 1, minAvailable 1, allowed disruptions 0
  API-->>UP: 429 Too Many Requests
  UP->>API: retry, again and again
  API-->>UP: 429
  Note over UP,POD: The drain loops until the drain timeout, then the upgrade fails or the node is left cordoned
```

At CloudCart it first happened two months before you arrived. The contractor's node pool upgrade hung on a one-replica service ([Chapter 2](#k8s-control-plane)). It happened again with `search-indexer`, a one-replica StatefulSet that feeds the three-replica `search` cluster.

Its PDB was copied from `search`, with `minAvailable: 1`. With one replica, "at least one available" means "never evict". The PDB protected nothing (a node failure would still take the only replica down) but blocked every planned disruption.

The four deadlock shapes:

| Shape | Why it blocks | Fix |
|---|---|---|
| 1 replica, `minAvailable: 1` or `maxUnavailable: 0` | No disruption ever allowed | At least 2 replicas with `maxUnavailable: 1`, or no PDB for a true single copy, accepting a short outage |
| All replicas on one node | Draining that node removes all at once | Topology spread across nodes and zones |
| Replicas already unhealthy | Budget counts healthy pods, so it is used up | `unhealthyPodEvictionPolicy: AlwaysAllow` |
| Selector matches pods from two workloads | The budget sum is wrong | One PDB per workload with exact labels |

When it happens:

```bash
# Which PDBs allow zero disruptions right now?
kubectl get pdb -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,MIN:.spec.minAvailable,MAXU:.spec.maxUnavailable,ALLOWED:.status.disruptionsAllowed | awk 'NR==1 || $5==0'

# Free the budget the safe way: add a replica so one can be evicted.
kubectl -n catalog scale statefulset search-indexer --replicas=2
```

If you cannot add replicas, deleting the pod (and accepting a short outage for that one workload) is the service owner's decision. Record it in the incident channel. Never delete all PDBs in the cluster to "unstick" an upgrade. That is how a second, worse outage happens in the same window.

Prevention:

```yaml
# The PDB pattern in CloudCart's template.
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: basket-api
  namespace: basket
spec:
  maxUnavailable: 1                          # works for any replica count of 2 or more
  unhealthyPodEvictionPolicy: AlwaysAllow    # a crash-looping pod never blocks a drain
  selector:
    matchLabels: { app.kubernetes.io/name: basket-api }
```

- A policy rule (Azure Policy for AKS or a Gatekeeper constraint) that rejects PDBs where `minAvailable` equals the replica count, or that set `maxUnavailable: 0`.
- A check in the runbook before upgrading: the `kubectl get pdb` query above must return nothing.
- AKS upgrade settings: a set `--drain-timeout`, and the undrainable node behaviour setting. This can cordon and skip a blocked node instead of failing the whole upgrade (check its current status and flags in the docs).

**What great candidates add:**
- They explain that PDBs only control **planned** disruptions through the eviction API. A node crash ignores them. So a PDB on one replica gives false comfort.
- They mention that `kubectl delete pod` ignores PDBs completely. That is the emergency way out, and also a reason to limit who can do it.
- They see a stuck upgrade as a sign of a design problem in the workload, and add the fix to the template.

**Red flags:**
- "Delete all the PDBs and re-create them after."
- `maxUnavailable: 0` "for safety".
- Not knowing that PDBs do not protect against node failure.

**Interviewer follow-up:** *A team says their service genuinely can't run two replicas, because it holds a lock. What do you do?*

**Answer:** First, question it. Most "only one copy" needs can use leader election (the copies pick one leader) with two replicas, where only the leader works. If it really must be one, accept a short planned outage at each node drain.

Do not add a PDB. Put it on a pool that is upgraded in a window the business accepts, and make sure it starts fast. Write it down as an exception with an owner and a review date.

**Interviewer follow-up:** *Your upgrade passes the PDB check but still takes nine hours. Why?*

**Answer:** Usually long grace periods and slow starts, multiplied by the number of nodes. If each node waits for pods with 300-second grace periods and slow-starting replacements, plus a soak, a 40-node pool takes hours.

Fixes: raise surge (with enough quota and IPs) and shorten grace periods that do not need to be long. Start apps faster (smaller images, readiness that shows the real state). Upgrade pools in separate windows.

---

"I build a second cluster, move everybody, and delete the old one," says the candidate.

"On the same evening?" asks Ritu.

"Why not? The new one works."

"Since when?"

"Since... ten minutes." The candidate looks at the word "delete" again.

### Q46. When would you replace a cluster instead of upgrading it in place, and how do you do a blue-green cluster cutover with no downtime?

> **The idea:** Some changes are hard to undo on a running cluster. A second cluster gives you a safe way back.

**Short answer:** Blue-green means you build a second (green) cluster next to the current (blue) one and then move traffic. Use it when the change is **risky, cannot be undone in place, or touches the cluster's base**. Examples are a network plugin or dataplane change you are not sure of, or a big version jump after falling behind. Others are a new node OS or identity model, or a region move. Another is a cluster whose manual changes you no longer trust.

The steps:

1. Build the green cluster from Git (IaC plus Flux).
2. Give it the same workload identities with **new federated credentials for its OIDC issuer**.
3. Warm it up.
4. Move traffic slowly at **Azure Front Door** by changing origin weights.
5. Watch, then empty blue.

The hard parts are state, singletons (CronJobs and leader workers must not run in both), and identity.

**Full answer:**

```mermaid
flowchart LR
  AFD["Azure Front Door<br/>weighted origins"] -->|"weight 90"| BLUE["Gateway on blue<br/>aks-cloudcart-prod-uks"]
  AFD -->|"weight 10"| GREEN["Gateway on green<br/>aks-cloudcart-prod-uks-g"]
  BLUE --> SB["Service Bus<br/>orders queue"]
  GREEN --> SB
  BLUE --> COSMOS["Azure Cosmos DB"]
  GREEN --> COSMOS
  GIT["GitOps repository"] --> BLUE
  GIT --> GREEN
  ACR["Azure Container Registry<br/>crcloudcart"] --> GREEN
```

*Both clusters are stateless users of the same managed data services. Front Door moves user traffic. The queue shares work between the consumers in both clusters.*

CloudCart's platform team uses this order for risky base changes, such as a dataplane change that is hard to undo in place:

```mermaid
timeline
  title Blue-green cluster cutover
  section Day 1
    Build green from IaC : cluster, pools, Gateway, add-ons
    Federated credentials : add green OIDC issuer to every workload identity
    Flux bootstrap : platform layer, then apps with CronJobs suspended
  section Day 2
    Smoke tests : synthetic checkout through green Gateway directly
    Front Door 5 percent : watch errors, latency, queue lag
  section Day 3
    Ramp : 25 then 50 then 100 percent
    Singletons move : suspend blue CronJobs, resume on green
  section Day 5
    Drain blue : scale consumers to zero, keep for rollback
  section Day 10
    Delete blue : after the rollback window closes
```

These details decide success:

- **Identity.** Workload Identity trusts tokens from one cluster's **OIDC issuer URL**. A new cluster has a new issuer. So every user-assigned identity needs one more federated credential for green before green's pods can get tokens. There is a limit on federated credentials per identity (check the current docs), so plan for clusters that come and go.
- **Singletons** (things that must run only once). `CronJob`s (a nightly clean-up job, for example), leader workers and anything that must run exactly once must be **suspended in green** until the switch, then suspended in blue. Two clusters running the same nightly job send duplicate emails.
- **Queue consumers** are fine in both. Service Bus consumers share the work, and KEDA in each cluster scales on the same queue length. Watch that the combined maximum stays inside the database's connection limit.
- **State.** Anything inside the cluster that keeps state (the search StatefulSet) is rebuilt in green from its source, or restored (Q51). This is the strongest argument for keeping state in managed services.
- **Outgoing IP allow-lists.** Partners that allow only CloudCart's outgoing IPs need green's IPs too, before green takes traffic. Sending both clusters through the hub's Azure Firewall avoids this completely.
- **DNS and certificates.** Front Door talks to each cluster's Gateway by its own origin hostname. The public hostname and certificate stay on Front Door.

**What great candidates add:**
- They use the green build as a **test of the GitOps repository**. If green cannot be built from Git alone, the repository does not tell the truth about production (Q50).
- They say when **not** to do it. For normal minor upgrades with a good staging soak, blue-green doubles cost and work for little gain.
- They move traffic with Front Door health probes and weights, not with DNS TTL tricks.

**Red flags:**
- Forgetting federated credentials and finding out from 401 errors at 10 per cent traffic.
- Running CronJobs in both clusters.
- Deleting blue as soon as green reaches 100 per cent.

**Interviewer follow-up:** *What does blue-green cost, and how do you justify it?*

**Answer:** About double the compute during the overlap (days, not weeks) plus engineers' time. With CloudCart's illustrative numbers that is a few thousand pounds. Compare that with a failed in-place network change with no way back during trading hours.

I decide per change: high risk and no in-place rollback means blue-green. A normal change goes in place.

**Interviewer follow-up:** *Could Fleet Manager do this for you?*

**Answer:** Fleet Manager helps with the work around it: putting the same namespaces and resources on both clusters, and running upgrades across clusters in order. The traffic move (Front Door weights), identity federation and singleton handling are still your design. Q49 covers what Fleet does well.

---

### Q47. The AKS app routing managed NGINX stopped getting patches on 2026-11-30, and upstream ingress-nginx has had no releases since March 2026. Plan CloudCart's migration with zero downtime.

> **The idea:** Start by listing what the old setup does, including its hidden extras. Then run old and new side by side.

**Short answer:** Treat it as a security deadline, not as code tidying.

1. **List** every Ingress and every NGINX-only annotation and snippet.
2. Choose the target. CloudCart chose **app routing Gateway API on Istio** with the **managed Gateway API CRDs** (both GA in AKS release v20260428) for `gw-public` and `gw-internal`. **Application Gateway for Containers** with WAF is the main other choice, and CloudCart uses it only for the partner Gateway, `gw-partners`.
3. **Translate** Ingresses into Gateway and HTTPRoute objects. Tools help, but a person must check.
4. Run **both traffic layers side by side** behind Front Door.
5. **Move traffic by weight**, one group of routes at a time.
6. Compare error codes and latency, then remove NGINX.

The hard parts are annotation behaviours with no direct equal, different default timeouts and headers, and the difference between 502 and 503 in dashboards.

**Full answer:**

These facts set the deadline. The Kubernetes project announced the retirement of ingress-nginx on 2025-11-11. Best-effort maintenance ended in March 2026, and there have been no releases or CVE (security flaw) fixes since.

On AKS, the app routing add-on's managed NGINX got patches only until 2026-11-30, which has now passed. An unpatched proxy on the internet is a risk that grows every week. ingress-nginx has had serious security flaws in how it handles annotations and admission (the "IngressNightmare" issues made public in March 2025 are a well-known example). So the risk of attack is real.

CloudCart's work in Chapter 5 had already chosen the target. The migration plan:

```mermaid
flowchart TB
  INV["1 · Inventory<br/>Ingresses, annotations, snippets, TLS"] --> MAP["2 · Map each annotation<br/>to Gateway API or policy"]
  MAP --> GW["3 · Enable app routing Istio<br/>and managed Gateway API CRDs"]
  GW --> CONV["4 · Convert to HTTPRoutes<br/>tool plus human review"]
  CONV --> PAR["5 · Parallel run<br/>both gateways live"]
  PAR --> SHIFT["6 · Front Door weights<br/>per route group, 5 to 100 percent"]
  SHIFT --> CMP["7 · Compare codes, latency,<br/>headers, body limits"]
  CMP --> DEL["8 · Remove NGINX<br/>and its admission webhook"]
```

**The list** is where the risk hides. CloudCart had 41 Ingress objects. The count of annotations:

```mermaid
pie title NGINX annotations in use across 41 Ingresses
  "rewrite-target and regex paths" : 14
  "proxy-body-size and timeouts" : 11
  "ssl-redirect and backend-protocol" : 9
  "auth-url external auth" : 3
  "configuration-snippet" : 6
  "canary weight" : 2
```

| NGINX behaviour | Gateway API equivalent | Watch for |
|---|---|---|
| Path prefix routing | `HTTPRoute` `PathPrefix` match | NGINX regex paths must be rewritten as exact matches |
| `rewrite-target` | `URLRewrite` filter with `ReplacePrefixMatch` | Regex capture groups have no direct equivalent |
| `ssl-redirect` | A listener on port 80 with a `RequestRedirect` filter | Put HSTS at Front Door |
| `canary-weight` | `backendRefs` weights | Cleaner than NGINX's canary Ingress |
| Timeouts | `HTTPRoute` `timeouts`, or implementation policy | Defaults differ between NGINX and Envoy |
| `proxy-body-size` | Implementation-specific policy | Envoy's default limits differ; uploads may fail |
| `auth-url` | Implementation-specific external authorisation | Move login checks into the app or the mesh where possible |
| `configuration-snippet` | None, on purpose | Each snippet needs a design review: what was it for? |

```yaml
# catalog-api route on the app routing Istio Gateway (gatewayClassName and listener details: shape only, check the current docs).
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: catalog-api
  namespace: catalog
spec:
  parentRefs:
    - name: gw-public
      namespace: platform
      sectionName: https-api
  hostnames: ["api.cloudcart.example"]
  rules:
    - matches:
        - path: { type: PathPrefix, value: /catalog }
      filters:
        - type: URLRewrite
          urlRewrite:
            path: { type: ReplacePrefixMatch, replacePrefixMatch: / }
      timeouts:
        request: 15s                        # was nginx proxy-read-timeout 15
      backendRefs:
        - name: catalog-api
          port: 80
```

**The side-by-side run.** Each gateway gets its own internal IP behind Front Door. So you move traffic at Front Door with weights for each group of routes. Start with low-risk routes (browsing the catalogue) and end with checkout. At each step, watch:

- 5xx rate, split by origin;
- p99 latency;
- response size spread (to find rewrite mistakes);
- the exact status codes.

Remember that NGINX says **502** where Envoy says **503** when a connection to the app fails. So dashboards and alerts need both codes during the migration.

**What great candidates add:**
- They treat each `configuration-snippet` as a hidden requirement, and ask the owning team what it does before translating it.
- They test clean stopping (Q43) again on the new traffic layer. Envoy's default keep-alive and retry settings differ from NGINX's.
- They compare AGC honestly. It is a managed traffic layer outside the cluster with a GA WAF (DRS 2.1, no HTTP DDoS rule set). The other choice is an Istio gateway inside the cluster that the platform team runs. CloudCart kept the public WAF at Front Door, so the in-cluster gateway was acceptable. It used AGC's WAF only for the partner API, which does not go through Front Door.

**Red flags:**
- "Just run `ingress2gateway` and apply the output."
- Switching all routes at once with DNS.
- Leaving the NGINX admission webhook installed after removing the controller.

**Interviewer follow-up:** *Some teams ask to keep NGINX "just for our service". What do you say?*

**Answer:** No, and I give a date. An unpatched proxy on the internet is a risk for the whole platform, not a team's choice. I would help them with the behaviour they depend on (usually a rewrite or a snippet).

If something really cannot be expressed, it becomes app code, or a small proxy that the team owns with a support plan. It does not become a frozen copy of NGINX.

**Interviewer follow-up:** *Why Gateway API rather than another Ingress controller?*

**Answer:** Gateway API is where the Kubernetes project is going (v1.5 now, with TLSRoute, ListenerSet and client certificate validation in Standard). It separates the platform's Gateway from the teams' routes with real role limits. And it works across implementations. Replacing one Ingress controller with another keeps the dependence on annotations that made this migration hard.

---

## Part C · Multi-cluster and disaster recovery

"The whole region is down," says Vikram. "When can a customer pay again?"

"In half an hour," says the candidate.

"Good. When did you measure that?"

This time, nobody says anything.

### Q48. Vikram asks for "multi-region AKS". Active-active or active-passive, and how do you decide?

> **The idea:** The choice comes from how long the business can be down and how much data it can lose. Data is harder than clusters.

**Short answer:** Active-active means both regions serve traffic. Active-passive means one serves and one waits. Start from **RTO and RPO for each business capability**, not from clusters.

RTO is how long you may be down. RPO is how much data you may lose. For example, with an RPO of 15 minutes, a price that changed ten minutes before the failure may be gone. Clusters are the easy part, because you can rebuild them from Git. The hard part is **data**.

- Run stateless layers **active-active** where the data layer supports writes in several regions or accepts slightly old reads (browsing the catalogue, the basket on a multi-region database).
- Run **active-passive** where only one place may write (checkout and payments on a database with a failover group).

Put Azure Front Door in front, keep both clusters built from the same repository, and test failover regularly. Check which zones and VM sizes the second region has before you design around it.

**Full answer:**

The cluster is not the unit of disaster recovery (DR). The **capability** is. This is CloudCart's table, agreed with Vikram:

| Capability | RTO target | RPO target | Data store | Shape |
|---|---|---|---|---|
| Browse catalogue | 5 minutes | 15 minutes (old data is fine) | Read replicas, search index rebuilt from source | Active-active |
| Basket | 15 minutes | Near zero | Multi-region database with automatic failover | Active-active reads, single write region |
| Checkout and payments | 30 minutes | Near zero | Single-writer database with a failover group | Active-passive |
| Rewards (on ACA) | 4 hours | 1 hour | Same pattern, its own environment per region | Active-passive, IaC rebuild |
| Internal tools | 1 day | 1 day | Backups | Rebuild when needed |

*These targets are CloudCart's illustrative choices, not recommendations.*

```mermaid
flowchart TB
  AFD["Azure Front Door<br/>health probes, priority and weight"] --> UKS["aks-cloudcart-prod-uks<br/>UK South, primary"]
  AFD --> SEC["aks-cloudcart-prod-sec<br/>second region, warm"]
  UKS --> COSMOS["Azure Cosmos DB<br/>basket, multi-region"]
  SEC --> COSMOS
  UKS --> SQL["Azure SQL Database<br/>orders, primary"]
  SEC -.->|"after failover"| SQL2["Azure SQL Database<br/>geo-secondary"]
  SQL --> SQL2
  UKS --> SB["Service Bus<br/>primary namespace"]
  SEC -.-> SB2["Service Bus<br/>secondary namespace"]
```

*Both regions serve browsing and basket traffic. Checkout runs in the main region and moves over together with its database.*

How to choose between the shapes:

- **Active-active** halves the damage of a failure and tests the second region every day. But the data must accept writes in several regions or slightly old reads. It costs about double the steady compute, and you must think carefully about write conflicts. See [Data in many regions: the speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline).
- **Active-passive (warm)** keeps a smaller second cluster running, with workloads deployed but scaled down. NAP and KEDA can scale it up in minutes. It is cheaper, but you only know it works if you practise it.
- **Cold (rebuild from Git)** is the cheapest and slowest. Fine for internal tools, not for checkout.

Choose the region with care. UK South's paired region is UK West, which has often had less capacity and fewer zone-redundant options. Check zone support, VM size availability and AKS features in any candidate region before you commit.

EU data residency rules for EU customers may mean you need an EU region for some data anyway.

**What great candidates add:**
- They name the **hidden dependencies on one region**. These are the registry (copy `crcloudcart` to other regions), Key Vault, private DNS zones and the CI runners. They also include the Entra workload identities (global, but federated credentials point at one cluster's issuer). See [The hidden regional dependencies](#az-bcdr/h-the-hidden-regional-dependencies).
- They insist on **game days** (practice failovers). A failover that has never run is a hope, not a plan.
- For single-writer data, they make failover a **decision with an owner**, not an automatic switch. This avoids split brain (two places both thinking they are in charge).

**Red flags:**
- "Two clusters, done." Nothing about data.
- Active-active checkout on a single-writer database.
- Choosing the second region without checking capacity and zones.

**Interviewer follow-up:** *Who presses the failover button for checkout, and when?*

**Answer:** Kiran, as incident commander, and Vikram is told. The rules are agreed in advance:

- the main region's checkout error rate is above a limit for a set time;
- Azure Service Health confirms a problem in the region;
- the database failover group shows that the second copy is healthy.

Front Door moves stateless traffic automatically. A person decides for the database, because a wrong failover of a single-writer database can lose data.

**Interviewer follow-up:** *How do you keep the warm cluster from drifting?*

**Answer:** Use the same repository and the same Flux Kustomizations with a small change for the region. Use the same Fleet update run (Q49). Also send a weekly test order directly through the second region's Gateway. Differences show up as a failed test or a Flux error, long before a real failover.

---

### Q49. CloudCart now has five clusters: dev, staging, two production regions and a data cluster. When does Azure Kubernetes Fleet Manager earn its place, and what does it do?

> **The idea:** With one cluster you make a change once. With many, the order and consistency of changes become a job of their own.

**Short answer:** Fleet Manager is worth it when **coordinating changes across clusters** becomes real work. This means upgrades in a safe order, the same basic resources on every cluster, and one view of versions.

- Its **update runs** (GA) apply Kubernetes and node image upgrades across member clusters in **stages and groups**, with waits between them. Reusable **update strategies** drive them.
- Its **resource placement** (GA with v1 APIs since 2026-07-28) copies Kubernetes resources from a hub cluster to chosen members.

Arc-enabled member clusters (clusters outside AKS) are GA too. Fleet works with GitOps and does not replace it. Flux delivers what is in Git. Fleet decides order and placement.

**Full answer:**

```mermaid
flowchart TB
  FLEET["Azure Kubernetes Fleet Manager<br/>hub"] --> S1["Stage 1: dev"]
  S1 -->|"wait 1 day"| S2["Stage 2: staging"]
  S2 -->|"wait 3 days"| S3["Stage 3: production second region"]
  S3 -->|"wait 2 days"| S4["Stage 4: production UK South"]
  FLEET -.-> DATA["data cluster<br/>own update group"]
  GIT["GitOps repository"] --> S1
  GIT --> S2
  GIT --> S3
  GIT --> S4
```

*An update strategy writes CloudCart's upgrade order once. Every Kubernetes or node image update then follows it.*

What it gives you:

- **Update runs.** A run takes a target (a Kubernetes version, or node images only) and an update strategy (stages, groups inside stages, waits after each stage). You can stop, start and inspect runs. A setting for how many member failures a run accepts is in preview as of July 2026; check its status before you rely on it.
- **Resource placement.** You define resources on the hub and a placement rule that selects members by name or label. CloudCart uses it for the platform basics: namespaces, quotas, LimitRanges, default-deny network policies and PSA labels. So every cluster starts the same.
- **One list.** Versions, node images and placement status for all members.

```yaml
# Place the platform baseline namespace and its objects on every production member.
# API group and fields: shape only, check the current Fleet v1 API reference.
apiVersion: placement.kubernetes-fleet.io/v1
kind: ClusterResourcePlacement
metadata:
  name: platform-baseline
spec:
  resourceSelectors:
    - group: ""
      version: v1
      kind: Namespace
      name: platform-baseline
  policy:
    placementType: PickAll
    affinity:
      clusterAffinity:
        requiredDuringSchedulingIgnoredDuringExecution:
          clusterSelectorTerms:
            - labelSelector:
                matchLabels: { cloudcart.example/env: prod }
```

When it is not worth it: one or two clusters with a simple upgrade order. A runbook and the AKS maintenance settings are enough.

**What great candidates add:**
- They split the jobs clearly. **Flux** applies app and platform manifests on each cluster. **Fleet** orders upgrades and places the basic resources. Using both for the same object causes fights.
- They keep stage waits long enough to see real traffic (a full weekday in staging), not just until "pods are Ready".
- They mention that Arc-enabled clusters can join, so company data centre or other cloud clusters can follow the same upgrade rules.

**Red flags:**
- "Fleet Manager replaces GitOps."
- Upgrading all production regions in one stage.

**Interviewer follow-up:** *A stage fails halfway through an update run. What happens, and what do you do?*

**Answer:** The run stops at that stage, so later stages do not start. I treat it like any failed upgrade. Check which cluster and node failed and why (often a PDB or quota, as in Q45).

Fix the cause, then continue or start a new run. Production stages come last and separately. So a failure in staging protects production by design.

**Interviewer follow-up:** *Why not put every application on the hub and place it everywhere?*

**Answer:** Because app rollout needs gradual delivery on each cluster, health checks and config for each region. GitOps with Kustomize overlays and Argo Rollouts already does this well. Placement is very good for basics that are the same everywhere.

Putting every app on one hub also means that if the hub fails, you cannot deploy anything.

---

### Q50. "If `aks-cloudcart-prod-uks` disappeared right now, how long until checkout works again?" Design the GitOps-driven rebuild and prove the number.

> **The idea:** A cluster you can rebuild from code is easier to lose. A recovery time counts only when you have measured it.

**Short answer:** Treat the cluster as **replaceable** ("cattle, not pets"). Everything you need to rebuild it is in two places:

- **IaC:** the cluster, pools, identities, federated credentials, DNS, Gateway;
- **Git:** every Kubernetes object, applied in layers with Flux dependencies.

Images are in a registry copied to other regions, secrets come from Key Vault, and state lives outside the cluster. Then a rebuild is "run the pipeline, wait for Flux", and you **measure** it in a game day.

CloudCart measured about 70 minutes on the first practice, and about 35 after fixing what the practice found.

**Full answer:**

The order of setting up matters, because Kubernetes objects depend on each other: CRDs before custom resources, policy engines before workloads, the Gateway before routes.

```mermaid
sequenceDiagram
  autonumber
  participant PIPE as IaC pipeline
  participant ARM as Azure Resource Manager
  participant ENT as Microsoft Entra ID
  participant AKS as new AKS cluster
  participant FLUX as Flux extension
  participant AFD as Azure Front Door
  PIPE->>ARM: deploy cluster, node pools, Gateway add-ons, Flux extension
  ARM-->>PIPE: cluster ready, new OIDC issuer URL
  PIPE->>ENT: add federated credentials for the new issuer on every workload identity
  FLUX->>AKS: reconcile infra layer, CRDs, policies, KEDA config
  FLUX->>AKS: reconcile platform layer, Gateway, cert config, monitoring
  FLUX->>AKS: reconcile apps layer, Deployments, ScaledObjects, routes
  AKS-->>PIPE: health checks pass for checkout path
  PIPE->>AFD: update origin to the new Gateway address
  Note over PIPE,AFD: Every step is in Git or IaC. No step needs a laptop or a person who remembers.
```

```yaml
# Flux layering: apps wait for platform, platform waits for infra.
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization
metadata:
  name: apps
  namespace: flux-system
spec:
  interval: 5m
  path: ./clusters/prod-uks/apps
  prune: true
  sourceRef: { kind: GitRepository, name: platform-config }
  dependsOn:
    - name: platform          # Gateway, cert config, monitoring
  wait: true                  # don't report Ready until every object is healthy
  timeout: 15m
```

What the first game day found (each problem added minutes):

- **Federated credentials.** The new cluster had a different OIDC issuer URL, and three identities were missed, so their pods got 401 errors. Fix: the IaC creates credentials from the cluster's output for every identity in a list.
- **An admission webhook ordering trap.** A policy webhook with `failurePolicy: Fail` (block if the webhook does not answer) was registered before its pods were running. So it blocked every other object for 12 minutes. Fix: put the webhook and its pods in the same layer, with health checks before the next layer.
- **Quota.** The region's vCPU quota for the VM size that NAP chose was too low for full production. Fix: request quota as part of capacity planning, checked by a script.
- **Objects made by hand.** Two ConfigMaps existed only in the live cluster, created by hand during an incident in month 6. Fix: Flux `prune: true` everywhere, and an alert on objects without Flux labels.
- **The Gateway's address** changed, so the Front Door origin needed an update. Fix: the pipeline updates it from the cluster's output.

The search index (Q51) was rebuilt at the same time. By design, checkout did not wait for it.

**What great candidates add:**
- They say the RTO is what you have **measured**. They repeat the practice every quarter and track the number like a performance metric.
- They treat any object that is not in Git as a bug.
- They know the Argo CD extension is another choice besides Flux on AKS, and are careful about its exact GA date.

**Red flags:**
- "We have backups of etcd." On AKS, Microsoft manages the control plane. Your recovery plan is Git plus state kept outside. Cluster backup tools are for persistent volumes and stray objects.
- An RTO number that has never been tested.

**Interviewer follow-up:** *What's the one thing most likely to make the rebuild fail?*

**Answer:** Something that exists only in the live cluster: an object applied by hand, a secret created with `kubectl`, a CRD that someone installed during an incident. So the rebuild practice is really a check that Git has everything.

**Interviewer follow-up:** *Would you use a cluster backup tool too?*

**Answer:** Yes, for persistent volumes and as a safety net (Azure Backup for AKS, built on Velero; check the current docs for vault and cross-region options). Not as the main way to recover stateless workloads, because restoring old object definitions brings back old mistakes. Git is the true source for configuration. Backups are for data.

---

### Q51. The search index runs as a StatefulSet on Premium SSD disks. Design its disaster recovery, and tell me when stateful workloads shouldn't be on AKS at all.

> **The idea:** First ask whether this data can be rebuilt from somewhere else. That answer decides how much protection it needs.

**Short answer:** First decide what kind of data it is. Is it **authoritative** (the only copy) or **derived** (you can rebuild it from a true source)? CloudCart's search index is derived from the catalogue database.

So its disaster recovery is a **rebuild plus a recent snapshot** (a disk copy) to make the rebuild faster. It does not need live copying between regions.

- Inside a region, use **ZRS disks** (copied across zones) or replicas spread across zones, so a zone failure does not leave a volume stuck.
- Across regions, rebuild in the second region or restore from snapshots copied there.

Authoritative data (orders, payments) belongs in **managed database services** with copies in another region, not in StatefulSets.

**Full answer:**

```mermaid
flowchart TB
  S["Stateful workload"] --> Q1{"Authoritative<br/>or derived?"}
  Q1 -->|"derived"| Q2{"Rebuild time<br/>within RTO?"}
  Q2 -->|"yes"| REB["Rebuild from source<br/>in the target region"]
  Q2 -->|"no"| SNAP["Snapshot plus catch-up<br/>from a change feed"]
  Q1 -->|"authoritative"| Q3{"Managed service<br/>available?"}
  Q3 -->|"yes"| MAN["Move to a managed database<br/>with geo-replication"]
  Q3 -->|"no"| REP["App-level replication across<br/>regions, plus volume backup"]
```

*Most "we need StatefulSets in two regions" talks end at the managed service box.*

For the search index:

- **Zone failure.** The month 6 lesson from [Chapter 7](#k8s-stateful-storage): an LRS Azure Disk is tied to one zone, so a pod cannot follow it to another zone. CloudCart now runs three replicas, one in each zone, each on its own ZRS disk with `Retain` (keep the disk when the claim is deleted). So the index survives the loss of a zone, and a stuck replica can move. ZRS also suits one-replica cases (check performance and VM size support for your disk type).
- **Region failure.** The index is rebuilt in the second region from the catalogue database. A full rebuild took about 90 minutes, longer than the 15-minute browse RPO allowed. So a snapshot of one replica's disk is copied to the second region every night. A rebuild there starts from the snapshot and catches up from the catalogue's change feed: about 20 minutes.
- **Corruption** (damaged data). The most likely "disaster" is not a region failure. It is a bad deploy that damages the index. Snapshots plus the rebuild path cover this too.

```bash
# Nightly: incremental snapshot of one replica's disk, copied to the secondary region (shape only).
az snapshot create -g rg-cloudcart-backup -n snap-search-0-$(date +%Y%m%d) \
  --source "$SEARCH_DISK_ID" --incremental true
az snapshot create -g rg-cloudcart-dr-data -n snap-search-0-$(date +%Y%m%d)-dr \
  --source "$SNAPSHOT_ID" --incremental true --location "$SECONDARY_REGION" --copy-start true
```

And the RabbitMQ from Chapter 7? It became Service Bus. So its disaster recovery became Azure's job, with a geo-recovery setup that CloudCart tests twice a year.

When stateful workloads should not be on AKS:

- they are authoritative and a managed service fits (Azure SQL, Cosmos DB, Azure Database for PostgreSQL, Service Bus, Azure AI Search);
- nobody on the team can run the software's own replication and recovery under pressure;
- the RPO across regions is near zero.

Run databases on Kubernetes only with an operator you trust, a team that knows the database, and disaster recovery you have practised.

**What great candidates add:**
- They ask "derived or authoritative?" before anything else.
- They plan for **logical corruption** (wrong data written by software), not only hardware failure.
- They check reclaim policies: `Retain` on important PVs, and a clean-up process so kept disks do not become forgotten costs (Q53).

**Red flags:**
- Live copying of a derived index across regions.
- "The disk is LRS, so it's replicated." (Three copies in one zone do not survive a zone outage.)

**Interviewer follow-up:** *Why not use an operator that replicates the index across regions?*

**Answer:** It is possible. But it adds delay between regions to indexing and puts operator upgrades on a critical path. It also creates a much harder failure (two regions disagreeing), for data we can rebuild. The rebuild-plus-snapshot design is simpler and meets the RPO.

**Interviewer follow-up:** *What would make you move search off AKS entirely?*

**Answer:** A managed search service may meet the needs for features and result quality. Then the team would lose a StatefulSet, disks, snapshots and engine upgrades, and pay a monthly bill instead. I would run a short trial to compare result quality and cost.

The decision rule is the same as in [Chapter 11](#k8s-aks-vs-aca): AKS only on a hard requirement.

---

## Part D · The platform at scale

### Q52. At 02:00, new pods stay `Pending` with "failed to allocate IP" while nodes have plenty of CPU. Explain the IP maths, and design addressing for CloudCart's next three years.

> **The idea:** A node can reserve addresses before any pod uses them. So a subnet can be full while the machines look idle.

**Short answer:** With **flat Azure CNI**, every pod gets a VNet IP. Each node **reserves** IPs for its maximum number of pods when it joins. CloudCart's first `snet-aks` subnet was a /24.

That is 251 usable addresses after Azure keeps five. Each node needs 31 (30 pods plus the node). So only **8 nodes** fit, including surge nodes.

At 02:00 on a Saturday the autoscaler tried to add a ninth node for the nightly price import, and the node image upgrade needed a surge node. Neither could get addresses. The fix is **Azure CNI Overlay** (pods get addresses from a private pod range that uses no VNet space; only nodes do) with **Cilium**.

Also make an address plan that counts every user of VNet IPs: nodes, surge, internal load balancers, private endpoints, gateways and ACA environments.

**Full answer:**

```mermaid
pie title Where snet-aks's 251 usable IPs went on flat Azure CNI
  "8 nodes, 1 IP each" : 8
  "Pre-allocated pod IPs, 30 per node" : 240
  "Internal load balancer front end" : 1
  "Free, too few for a ninth node" : 2
```

*IPs are reserved in advance, whether pods use them or not. The subnet was "full" while 109 of its 240 pod places were empty.*

The models compared:

| Model | Pod IPs come from | VNet IPs used per node | Pods per node ceiling | Notes |
|---|---|---|---|---|
| kubenet | Private pod CIDR, routed with UDRs | 1 | Limited | **Retires 2028-03-31**; migrate |
| Flat Azure CNI | Node subnet, reserved in advance | max pods + 1 | Configurable | Pods reachable in the VNet; uses up IPs |
| Azure CNI with a pod subnet (dynamic allocation) | Separate pod subnet, given out in blocks | 1 in the node subnet | Configurable | Pods reachable in the VNet; better use of space |
| **Azure CNI Overlay** | Private pod CIDR, not in the VNet | 1 | Up to 250 | Pods SNAT to the node IP for traffic leaving the cluster |
| Overlay **powered by Cilium** | As Overlay | 1 | Up to 250 | eBPF dataplane, Cilium network policy, ACNS options |

```mermaid
flowchart LR
  subgraph VNET["Spoke VNet 10.40.0.0/16"]
    NODES["snet-aks-nodes<br/>10.40.16.0/22, nodes only"]
    ACA["ACA environment subnet<br/>sized from current docs"]
    PE["private endpoints subnet<br/>10.40.8.0/24"]
    GW["snet-aks-ilb, internal load balancers<br/>10.40.4.0/27"]
  end
  NODES --> PODS["Overlay pod CIDR<br/>10.244.0.0/16, not in the VNet"]
  NODES --> SVC["Service CIDR<br/>10.245.0.0/16, cluster-internal"]
```

*With Overlay, more pods no longer use VNet space. Pod and Service ranges must not overlap with anything the cluster sends traffic to, including peered and company data centre ranges.*

The three-year plan that Manoj and you wrote:

- **Nodes:** a /22 node subnet gives about 1,000 node IPs, enough for NAP growth and 33 per cent surge.
- **Pods:** the `10.244.0.0/16` Overlay pod range gives room for 256 nodes with a /24 each, far above the 44-node peak. Other clusters can reuse this range, because it is not routed outside the cluster. So growth past that means another cluster, not a bigger range.
- **Everything else:** separate subnets for private endpoints, internal load balancers and gateways, and the ACA environment (size from the current docs, with room for a second environment).
- **Outgoing traffic:** all of it goes through the hub firewall. So you plan SNAT port capacity once (see [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access)).

**What great candidates add:**
- They remember that **upgrade surge** needs IPs too. So a "full" subnet also blocks upgrades (Q44).
- They know that Overlay pods cannot be reached directly from the VNet. So anything outside that called pod IPs (some old monitoring) must go through Services or ingress.
- They connect IP planning to the company's IPAM, as in [CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo).

**Red flags:**
- "Use a bigger subnet", with no list of who uses the IPs.
- Choosing a pod range that overlaps the company data centre ranges.

**Interviewer follow-up:** *Can you move an existing flat Azure CNI cluster to Overlay without rebuilding it?*

**Answer:** AKS supports an in-place update to Overlay for Azure CNI clusters, with some conditions and a rolling reimage of nodes. Check the current docs for which source setups are supported. I would still practise on a copy of production, and keep a blue-green cluster (Q46) as the backup plan, because this changes how every pod gets its address.

**Interviewer follow-up:** *What else runs out besides IPs?*

**Answer:**

- SNAT ports for outgoing traffic (many connections to one partner IP);
- conntrack table entries on busy nodes;
- the pod limit per node;
- the subscription's vCPU quota for the VM sizes NAP picks.

Each needs its own metric and alert.

---

"The bill has almost doubled," says Vikram. "Did we sell twice as much?"

"No," says the candidate.

"Then who went shopping?"

### Q53. The finance partner forwards an invoice: AKS-related spend went from about £42,000 to about £79,000 (illustrative) in one month. Find the money.

> **The idea:** Don't guess from the total. Split the cost by type and by owner, and the cause usually shows.

**Short answer:** Split the bill by **meter (type of charge) and by owner** before you guess. Sudden Kubernetes cost growth usually has a few causes:

- **requests set too high**, so NAP or the autoscaler buys nodes nobody uses;
- an autoscaler **stuck at its maximum**;
- **log ingestion** (cost of storing logs);
- **forgotten disks and IPs**;
- GPU or large nodes that never scale down;
- **traffic between zones or out of Azure**.

Fix each one with a guardrail. Then show the cost for each namespace, so teams see their own numbers.

**Full answer:**

```mermaid
pie title Illustrative increase of about £37,000, by cause
  "order-worker stuck at 500 replicas for 9 days" : 14
  "Requests inflated on 12 services" : 9
  "Debug logs ingested into Log Analytics" : 7
  "GPU pool minimum of 1 node" : 4
  "Orphaned disks from deleted StatefulSets" : 2
  "Public IPs and snapshots left behind" : 1
```

*Numbers in thousands of pounds, illustrative. The shape is typical: two or three causes make most of the money.*

What happened at CloudCart in month 11:

- **KEDA stuck at max.** A badly formed promotion message type could not be processed. `order-worker` gave it back, and it returned to the queue. KEDA saw a queue that never got smaller and kept 500 replicas. NAP kept the nodes. Fix: set a maximum delivery count and dead-lettering (moving failed messages aside) on the `orders` queue. Add an alert on "at max replicas for more than 30 minutes". Set a lower `maxReplicaCount` outside sale times.
- **Requests too high.** Twelve services asked for 2 vCPU "to be safe" while using 0.3. For example, with only one replica each, that's about 20 vCPUs that nobody uses. NAP did exactly what it was told and bought capacity for the requests. Fix: VPA recommendations reviewed weekly and applied through Git.
- **Logs.** A debug log level was left on in `catalog-api`. It sent tens of GB a day to the expensive (analytics tier) log tables. Fix: keep log levels in config with an end date. Use data collection rules that filter noisy namespaces. Use cheaper table plans for detailed logs where queries allow (check the current Log Analytics table plans).
- **GPU minimum.** The data team's GPU pool had a minimum of 1 node, idle most of the month. Fix: minimum 0, and a talk about ACA serverless GPU for model requests that come in bursts ([Chapter 11](#k8s-aks-vs-aca)).
- **Forgotten items.** PersistentVolumes with `Retain` stayed after their StatefulSets were gone. Fix: a weekly report of unused items and owner tags.

```bash
# Requests versus usage per namespace: the gap is money.
kubectl top pods -A --sum=true | head
kubectl get pods -A -o custom-columns=NS:.metadata.namespace,CPU_REQ:.spec.containers[*].resources.requests.cpu | head -40

# Which ScaledObjects sit at their maximum right now?
kubectl get scaledobject -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,MAX:.spec.maxReplicaCount

# Released persistent volumes nobody claims.
kubectl get pv | grep Released
```

To see it early next time, use AKS cost analysis or OpenCost. (AKS cost analysis is an add-on that splits cluster cost by namespace and workload; check its current status.) Add budgets and unusual-spend alerts for each subscription, and a monthly cost report to each team. The wider practice is in [Budgets, anomaly alerts and tagging: making cost visible](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible).

**What great candidates add:**
- They know autoscalers buy capacity for **requests, not real use**. So requests are what controls cost.
- They connect each fix to an **alert or policy**, not a one-time clean-up.
- They think about commitments (reservations or a savings plan) only after sizing is right, so they do not commit to waste.

**Red flags:**
- "Switch to spot nodes" as the first answer, with no investigation.
- Cutting the platform's monitoring to save money without asking what it is for.

**Interviewer follow-up:** *Where do spot nodes fit?*

**Answer:** Spot nodes are cheap but Azure can take them back. Use them for work that can be stopped: the `batch` pool, CI runners and some KEDA queue consumers that save their progress. Use taints so only workloads that accept this go there, with a fallback to normal nodes.

Never for checkout or anything with a PDB that expects calm evictions, because spot gives very little warning.

**Interviewer follow-up:** *How do you stop a KEDA scaler from ever doing this again?*

**Answer:** Set a `maxReplicaCount` that the database behind can survive. Use `fallback` settings for when the metric source fails. Move poison messages (ones that always fail) to a dead-letter queue. Alert on time spent at the maximum. Scaling on queue length is only safe when the queue can really get shorter.

---

### Q54. Five product squads, a data team and the platform team share CloudCart's clusters. Namespaces or separate clusters per team? Design the tenancy model.

> **The idea:** Decide by trust and damage. Ask who could cause harm, and how far that harm could spread.

**Short answer:** Tenancy means how teams share or separate. Decide from **who could attack or make mistakes, and how far the damage spreads**, not from the company chart. For example, a squad that deletes its own namespace by mistake hurts itself. A cluster-admin who makes the same mistake can hurt everybody. CloudCart's teams are trusted internal teams. So **namespaces as soft tenancy** suit most of them:

- one namespace per team or area;
- Entra groups with rights limited to the namespace;
- ResourceQuota and LimitRange;
- default-deny network policy;
- PSA `restricted`;
- separate node pools with taints for noisy or sensitive workloads.

Use **separate clusters** for hard walls: a different compliance area, hostile or customer code, upgrade timing that cannot be matched, or damage the business will not share. ACA environments are a third choice for teams that do not need Kubernetes at all.

**Full answer:**

```mermaid
quadrantChart
  title Tenancy options, isolation versus cost and effort
  x-axis Low isolation --> High isolation
  y-axis Low cost and effort --> High cost and effort
  quadrant-1 Hard isolation, expensive
  quadrant-2 Expensive without much isolation
  quadrant-3 Cheap and soft
  quadrant-4 Strong isolation for the price
  Shared namespace: [0.1, 0.1]
  Namespace per team: [0.35, 0.2]
  Namespace plus dedicated node pool: [0.55, 0.4]
  Sandboxed runtime pool: [0.7, 0.5]
  ACA environment per team: [0.65, 0.25]
  Cluster per team: [0.9, 0.85]
```

*These positions are judgement calls. Namespaces share a control plane, one kernel per node and one CNI. Clusters share almost nothing but cost much more to run.*

These controls make a namespace a tenant at CloudCart (the namespace template from the [Chapter 11](#k8s-aks-vs-aca) story delivers them):

| Layer | Control | What it stops |
|---|---|---|
| Identity | Entra group bound to `edit` in one namespace, no cluster roles | Teams changing each other's workloads |
| Compute | ResourceQuota, LimitRange, PriorityClasses | One team taking all the cluster's resources |
| Network | Cilium default deny, clear allow rules, FQDN egress rules | Moving from one app to others, data theft |
| Workload | PSA `restricted`, signed images from `crcloudcart` only | Privileged containers, untrusted images |
| Nodes | Taints for `batch` and GPU pools | Noisy neighbours on shared nodes |
| Cost | Namespace labels used for cost reports | "Nobody owns this bill" |

What namespaces **do not** separate:

- the kernel (a container escape reaches every pod on that node);
- cluster-wide resources (CRDs, admission webhooks, the CNI itself);
- the API server's capacity;
- the upgrade schedule.

That is the limit. When a tenant needs more separation, give it a node pool with taints, a sandboxed runtime (AKS pod sandboxing; check its current status), or its own cluster.

**What great candidates add:**
- They write down **who the attacker could be**. Internal teams who make mistakes need soft tenancy. Customer code needs hard tenancy.
- They count the **running cost** of one cluster per team. Each cluster needs upgrades, policy, monitoring and an on-call owner.
- They notice that CRDs apply to the whole cluster. So two teams that need different versions of one operator is a real reason to split.

**Red flags:**
- "One cluster per team for independence", with no plan for who upgrades them (the drift problem of Q46's second cluster, times ten).
- Namespaces with no quotas or network policy, called "multi-tenant".

**Interviewer follow-up:** *The data team wants cluster-admin to install their operators. What do you do?*

**Answer:** Not cluster-admin on the shared cluster. Either the platform team installs and owns the operator (if many teams would use it), or the data team gets its own cluster with its own on-call. If one team has cluster-admin, every other team's safety depends on that team being careful.

**Interviewer follow-up:** *How do you stop one team's runaway Deployment from affecting others?*

**Answer:** ResourceQuota limits the namespace. LimitRange stops pods with no limits. PriorityClasses make sure platform and checkout pods win when resources are short. Node pools with taints keep batch work away from services where speed matters. Then alerts on quota use, so teams see the problem coming.

---

### Q55. Vikram asks: "Should CloudCart standardise on AKS or Azure Container Apps for the whole organisation?" Give the principal answer.

> **The idea:** The question offers two choices, but you can agree the shared base and rules instead. Then each workload gets the platform it needs.

**Short answer:** Do not standardise the **compute**. Standardise the **foundations** and the **rules**.

- Use ACA by default for stateless services, workers and jobs whose teams do not need Kubernetes.
- Use AKS where there is a written hard requirement. Examples are the Kubernetes API, CRDs and operators, DaemonSets, and privileged or host access. Others are block storage per replica, Windows, pod-level network policy and deep GPU control. Also use it where a large steady load makes packed nodes cheaper.
- Share the VNet design, registry, identity model, Key Vault, monitoring backend and Git across both.
- Measure the result with time to first deploy, cost per workload, incidents per platform and the platform team's load.

**Full answer:**

This is the debate from [Chapter 11](#k8s-aks-vs-aca), asked as a company design question. The principal answer has four parts.

**1. Ask a better question.** "Which platform?" is the wrong question. The useful questions are: what do our workloads really need, what can our teams run safely, and what does each choice cost in money and people? CloudCart's month 10 debate found that the slow point was setting up new teams, not Kubernetes itself.

**2. Rules a team lead can use alone.**

```mermaid
flowchart TB
  NEW["New workload"] --> HR{"A written hard requirement<br/>for AKS?"}
  HR -->|"yes"| AKS["AKS<br/>namespace from the vending template"]
  HR -->|"no"| COST{"Large and steady enough<br/>that packed nodes win?"}
  COST -->|"yes, after pricing Dedicated profiles"| AKS
  COST -->|"no"| ACA["ACA<br/>environment for its trust zone"]
  AKS --> FOUND["Shared foundations<br/>VNet, ACR, identity, Key Vault, logs, Git"]
  ACA --> FOUND
```

**3. The platform as a product.** Offer two standard paths, with one team owning both: an ACA template and an AKS namespace template. Each comes with identity, secrets, telemetry and deployment already set up. Moving up or down is a reviewed, one-page decision.

**4. How we will know it worked.**

| Metric | Target trend |
|---|---|
| Time from "new service" to first production deploy | Days, not weeks |
| Platform tickets per new service | Falling |
| Cost per replica unit on each platform, quarterly | Stable or falling |
| Incidents caused by platform differences | Near zero |
| Services on AKS without a recorded hard requirement | Zero |

**What great candidates add:**
- They say what would change the answer. It could be a required multi-cloud strategy. It could be a much smaller company with no platform team (ACA only). Or it could be a setup where almost everything has hard requirements (AKS only).
- They name the **real risk**: two sets of foundations, not two compute platforms.
- They link to the company-wide answer in the Services track, [Q51](#services-interview-principal/h-q51-for-the-whole-organisation-would-you-standardise-on-azure-container-apps-or-aks), and agree with it.

**Red flags:**
- "Kubernetes everywhere, it's the industry standard."
- "ACA everywhere, Kubernetes is too hard" without checking for hard requirements.
- No rules, only "it depends".

**Interviewer follow-up:** *Ritu worries ACA teams will escape the security controls. How do you answer her?*

**Answer:** Make the ACA landing zone (the prepared setup) have equal controls by default:

- internal environments only;
- outgoing traffic through the firewall;
- images only from `crcloudcart`;
- managed identities only;
- Azure Policy that blocks public ingress without restrictions.

Then Sanjay runs the same security test checklist on both platforms twice a year. The results are equal, even if the methods differ.

**Interviewer follow-up:** *Two years from now, 70 per cent of workloads are on ACA. Was the AKS investment wasted?*

**Answer:** No, if the other 30 per cent are the ones with hard requirements. These are usually the most important and demanding ones. A smaller, well-run AKS setup is a good result. It is a problem only if we keep AKS capacity and people sized for workloads that have left.

---

## Part E · Live architecture round

The candidate takes the pen and draws a big box.

"What's in it?" asks Ritu.

"The cluster."

"For which customers? In which country?"

The candidate puts the pen down again. "May I ask you something first?"

### Q56. You have 45 minutes and a whiteboard. CloudCart will triple to 120 engineers, launch in two EU countries and add an AI recommendations product over three years. Design the container platform.

> **The idea:** Ask about the limits before you draw. Data location, recovery targets, skills and budget shape the whole design.

**Short answer:** First ask about the limits (where data must stay, RTO and RPO for each capability, team skills, budget). Then:

- two production regions for the UK (active-active for browse and basket, active-passive for checkout), plus an EU region for EU customer data;
- AKS for the core commerce services and platform tools, managed by Fleet Manager with GitOps;
- ACA by default for new squads' stateless services and jobs, including serverless GPU for model requests that come in bursts;
- a shared base (hub-and-spoke in each region, one registry copied between regions, managed identities, Key Vault, one monitoring backend);
- Gateway API at the cluster edge, behind Front Door with WAF;
- a way of working: a platform team of about eight running two standard paths, with a measured upgrade rhythm, disaster recovery practice and cost reports to teams.

**Full answer:**

A strong candidate spends the first five minutes asking, not drawing:

- Which data must stay in the EU?
- What is the RTO for checkout?
- How many of the new engineers know Kubernetes?
- What is the budget range?
- Is there any multi-cloud requirement?

Then structure the answer:

```mermaid
mindmap
  root((CloudCart platform in 3 years))
    Regions
      UK South primary
      Second UK region warm
      EU region for EU data
    Compute
      AKS for core commerce
      ACA default for new squads
      Serverless GPU for inference
    Foundations
      Hub and spoke per region
      ACR geo-replicated
      Managed identities
      One observability backend
    Delivery
      GitOps with Flux
      Fleet update runs
      Paved road templates
    Operations
      DR game days
      Cost showback
      Upgrade cadence
```

The roadmap, so the interviewer sees the order of steps and not only the final picture:

```mermaid
timeline
  title Three-year platform roadmap
  section Year 1
    Foundations : vending templates, ACA landing zone, Fleet for upgrades
    Resilience : second UK region warm, first DR game day
  section Year 2
    EU launch : EU region, data residency per capability
    AI product : recommendations on ACA serverless GPU
  section Year 3
    Scale : core estate on packed AKS with commitments
    Maturity : quarterly DR drills, cost per workload falling
```

Points that score:

- **Data decides the regions.** EU customer data lives in the EU region. The UK clusters do not need to read it live. Each region has its own clusters and ACA environments, built from the same Git with small changes per region (overlays).
- **Two standard paths, one team.** A new squad picks a template, not a platform philosophy. Moving either way is cheap because the base is shared.
- **AI workloads follow the same rules.** Model requests that come in bursts start on ACA serverless GPU. Custom training with special drivers and scheduling goes to an AKS GPU pool. Model endpoints are services like any other, with identities, quotas and telemetry. AI agent workloads on AKS follow the same identity and network rules.
- **Upgrades are a regular pipeline, not a special event.** Fleet update runs go in stages. Node images update weekly, and minor versions follow a regular schedule with a staging soak. Blue-green is only for risky base changes.
- **Security is the same everywhere.** Use workload identity everywhere and signed images. Use Defender for Containers on AKS (check current pricing) and Azure Policy on both platforms. Use default-deny networking on AKS and one environment per trust zone on ACA.
- **Costs have owners.** Cost reports per namespace and per ACA app, the cost model run again every quarter for the largest workloads, commitments only after right-sizing.
- **People.** A platform team of about eight for this size (an illustrative estimate) and on-call shared with SRE. Kubernetes training only for the teams whose workloads need it.

**What great candidates add:**
- They say what they would **not** build yet: a service mesh across all services, multi-cloud, or one cluster per team.
- They tell a **failure story**: "if the UK South region fails during a sale, here is what customers see, minute by minute".
- They watch the time. In the last five minutes they sum up the decisions, the risks and what they would check first.

**Red flags:**
- Drawing boxes for 40 minutes without asking questions.
- One giant cluster for everything in all regions.
- Nothing about where data must stay, disaster recovery practice or who runs it.

**Interviewer follow-up:** *Which single decision here is hardest to reverse?*

**Answer:** Where each region's data is placed. Moving customer data later needs legal review, a migration and running two copies for a while. Compute choices are cheap to change in comparison, especially with a shared base. So I would spend the most design time there, and get legal and the data owners to approve it.

**Interviewer follow-up:** *What would you validate in the first month?*

**Answer:**

- the ACA landing zone against Sanjay's checklist;
- a measured cluster rebuild from Git (Q50);
- the cost model for the five largest workloads;
- EU data location rules for each capability, with the legal team.

Each result could change the plan, so they come first.

---

## Rapid-fire round

"A new API, no data of its own. AKS or ACA?" asks Vikram.

"It depends," says the candidate.

"On what?"

"On a hard requirement that somebody has written down."

"Nobody has."

"Then ACA."

| Question | One-line answer |
|---|---|
| What is `CrashLoopBackOff`? | The kubelet waiting, longer each time, before it restarts a container that keeps stopping |
| Exit code 137? | SIGKILL: the OOM killer (reason `OOMKilled`) or the kubelet after a grace period |
| OOMKilled vs Evicted? | OOMKilled: the kernel, at the container limit. Evicted: the kubelet, when the node runs low |
| Why request equal to limit for memory? | Guaranteed memory, no surprises from promising too much, predictable OOM behaviour |
| Default toleration before pods leave a NotReady node? | 300 seconds, unless the pod sets its own |
| Why don't StatefulSet pods move off a dead node? | Kubernetes cannot rule out two writers on one volume |
| What does `ndots:5` do? | Short names try every search domain first, which multiplies DNS queries |
| Exactly 5-second DNS spikes? | Resolver timeouts, often from the UDP conntrack race |
| Does readiness control pod removal? | No. It controls joining. Removal starts with deletion |
| Fix for 502s during rollouts? | `preStop` sleep, longer grace period, clean drain, keep-alive longer than the proxy's |
| Why not `exec sleep` in preStop on chiseled images? | There is no `sleep` program; use the built-in `sleep` action |
| 502 vs 503 at the proxy? | NGINX and Application Gateway: 502. Envoy: usually 503 with `UC` or `UF` flags |
| Can AKS skip minor versions? | No, not on a supported cluster |
| PDB deadlock fix? | 2+ replicas with `maxUnavailable: 1`, spread, `unhealthyPodEvictionPolicy: AlwaysAllow` |
| What do PDBs not protect against? | Unplanned disruptions such as node crashes |
| Managed NGINX on AKS patched until? | 2026-11-30, now past |
| Successor on AKS? | App routing Gateway API on Istio plus managed Gateway API CRDs |
| First thing to do in a blue-green cluster build? | Federated credentials for the new OIDC issuer |
| Fleet Manager update runs? | Upgrades across member clusters, in stages and in order |
| Fleet resource placement GA date? | 2026-07-28, v1 APIs |
| kubenet retirement? | 2028-03-31; move to Azure CNI Overlay |
| Pods per node ceiling on Overlay? | 250 |
| Autoscalers buy capacity for? | Requests, not usage |
| Namespaces don't isolate? | The kernel, cluster-wide resources, API capacity and upgrade timing |
| AKS or ACA by default for a stateless API? | ACA, unless a written hard requirement says AKS |

## Questions to ask your interviewer

- "How long does it take a new team to get its first service into production today, and where does the time go?"
- "When did you last rebuild a production cluster from Git, and how long did it take?"
- "How far behind the latest supported Kubernetes version are your clusters, and what is blocking the next upgrade?"
- "What was your last incident caused by the platform, and what changed afterwards?"
- "How do you decide between AKS and Container Apps for a new workload? Is it written down?"
- "Who owns the cost for each cluster and namespace?"

## Where to go next

| If you want to | Read |
|---|---|
| Review the basics fast | [The CloudCart story](#k8s-story) and the [cheat sheet](#k8s-cheatsheet) |
| Go deeper on probes, termination and OOM | [Chapter 3, pod lifecycle](#k8s-pod-lifecycle) |
| Master the networking behind Q42 and Q52 | [Chapter 4, networking and Azure CNI](#k8s-networking) |
| Plan the Gateway migration in Q47 | [Chapter 5, Ingress, Gateway API and TLS](#k8s-ingress-gateway) |
| Design stateful DR as in Q51 | [Chapter 7, StatefulSets and storage](#k8s-stateful-storage) |
| Lock down tenants as in Q54 | [Chapter 8, Zero Trust AKS security](#k8s-security) |
| Tune KEDA and NAP for Q53 | [Chapter 9, autoscaling](#k8s-autoscaling) |
| Build the rebuild pipeline in Q50 | [Chapter 10, GitOps](#k8s-gitops) |
| Argue Q55 with evidence | [Chapter 11, AKS vs Azure Container Apps](#k8s-aks-vs-aca) |
| Practise the earlier tiers | [Tier 1](#k8s-interview-tier1) and [Tier 2](#k8s-interview-tier2) |
| Go deeper on regions and DR maths | [Multi-region and disaster recovery](#sd-multi-region) and [Zones, BCDR and composite SLAs](#az-bcdr) |
| Understand the databases behind the clusters | The Databases in Depth track, starting at [the ShopScale story](#db-story) |

Alerting based on SLOs (service level targets) for the investigations in Part A is covered in the [Observability and SRE track](#sre-story).

## Summary

- Many failures at once usually share one cause.
- Upgrades and migrations go safely in small, ordered steps with a way back.
- Recovery design starts from business targets, and data is the hard part.
- A recovery time or a saving counts only after you measure it.
- Share the foundations and rules; choose compute by each workload's need.

## Sources

- Kubernetes documentation, pod lifecycle and container restart policy: https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/
- Kubernetes documentation, container lifecycle hooks (including the sleep action): https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/
- Kubernetes documentation, EndpointSlices and endpoint conditions: https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/
- Kubernetes documentation, node-pressure eviction: https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/
- Kubernetes documentation, taints and tolerations: https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/
- Kubernetes documentation, disruptions and PodDisruptionBudgets: https://kubernetes.io/docs/concepts/workloads/pods/disruptions/
- Kubernetes documentation, DNS for Services and Pods: https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/
- Kubernetes documentation, version skew policy: https://kubernetes.io/releases/version-skew-policy/
- Kubernetes releases: https://kubernetes.io/releases/
- Kubernetes blog, ingress-nginx retirement (2025-11-11): https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/
- Kubernetes blog, Gateway API v1.5: https://kubernetes.io/blog/2026/04/21/gateway-api-v1-5/
- Kubernetes blog, in-place pod resize GA in v1.35: https://kubernetes.io/blog/2025/12/19/kubernetes-v1-35-in-place-pod-resize-ga
- Gateway API documentation: https://gateway-api.sigs.k8s.io/
- Microsoft Learn, AKS supported Kubernetes versions: https://learn.microsoft.com/azure/aks/supported-kubernetes-versions
- Microsoft Learn, upgrade an AKS cluster and node pool upgrade settings: https://learn.microsoft.com/azure/aks/upgrade-aks-cluster
- Microsoft Learn, AKS planned maintenance: https://learn.microsoft.com/azure/aks/planned-maintenance
- Microsoft Learn, AKS long-term support: https://learn.microsoft.com/azure/aks/long-term-support
- Microsoft Learn, app routing with Gateway API: https://learn.microsoft.com/azure/aks/app-routing-gateway-api
- AKS engineering blog, ingress-nginx update: https://blog.aks.azure.com/2025/11/13/ingress-nginx-update
- Microsoft Learn, Application Gateway for Containers WAF: https://learn.microsoft.com/azure/application-gateway/for-containers/web-application-firewall
- Microsoft Learn, Azure CNI Overlay and Azure CNI powered by Cilium: https://learn.microsoft.com/azure/aks/azure-cni-overlay and https://learn.microsoft.com/azure/aks/azure-cni-powered-by-cilium
- Microsoft Learn, legacy CNI options and kubenet retirement: https://learn.microsoft.com/azure/aks/concepts-network-legacy-cni
- Microsoft Learn, Azure Kubernetes Fleet Manager update orchestration: https://learn.microsoft.com/azure/kubernetes-fleet/update-orchestration
- Microsoft Learn, AKS workload identity: https://learn.microsoft.com/azure/aks/workload-identity-overview
- Microsoft Learn, node auto-provisioning: https://learn.microsoft.com/azure/aks/node-auto-provisioning
- Microsoft Learn, Azure Backup for AKS: https://learn.microsoft.com/azure/backup/azure-kubernetes-service-backup-overview
- Microsoft Learn, GitOps with Flux v2: https://learn.microsoft.com/azure/azure-arc/kubernetes/tutorial-use-gitops-flux2
- Microsoft Learn, Azure Container Apps overview and workload profiles: https://learn.microsoft.com/azure/container-apps/overview and https://learn.microsoft.com/azure/container-apps/workload-profiles-overview
- Microsoft Learn, .NET garbage collector configuration: https://learn.microsoft.com/dotnet/core/runtime-config/garbage-collector
- KEDA documentation, Azure Service Bus scaler: https://keda.sh/docs/latest/scalers/azure-service-bus/
- Flux documentation, Kustomization dependencies: https://fluxcd.io/flux/components/kustomize/kustomizations/
- Cilium documentation: https://docs.cilium.io/
- CoreDNS documentation: https://coredns.io/manual/toc/
- Envoy documentation, access log response flags: https://www.envoyproxy.io/docs/envoy/latest/configuration/observability/access_log/usage
