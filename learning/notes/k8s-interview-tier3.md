---
title: Interview bank · Tier 3, forensics, zero-downtime upgrades, multi-cluster DR and AKS vs ACA
track: Kubernetes and AKS
date: 2026-12-02
summary: Eighteen principal-level Kubernetes and AKS scenarios (Q39 to Q56), from CrashLoopBackOff, OOMKilled, NotReady nodes, DNS latency and the 502-during-rollout race, through surge upgrades, PDB deadlocks, blue-green clusters and the ingress-nginx migration, to multi-region DR with Fleet Manager and GitOps, IP exhaustion, cost blow-ups, multi-tenancy and AKS vs ACA for a whole organisation, each answered with CloudCart diagrams, YAML, red flags and hard follow-ups.
---

## In short

[Tier 1](#k8s-interview-tier1) checked that you know what a pod, a probe and a request are. [Tier 2](#k8s-interview-tier2) checked that you can wire up Azure CNI, Gateway API, Workload Identity, KEDA and Flux. Tier 3 checks whether **you can be trusted with a production platform on its worst day**: when pods are dying for reasons nobody understands, when an upgrade is stuck at 2 a.m., when a region goes dark, and when the CTO asks whether the whole company should be on Kubernetes at all.

These 18 questions (Q39 to Q56) are the ones a principal platform engineer, a staff SRE or a Kubernetes architect gets in a final round. Most are forensic or scenario questions. The interviewer wants to see you reason from **mechanism** (what the kernel, the kubelet, kube-proxy and the proxy actually do) to **evidence** (which command, which metric, which log line) to **a fix that holds** (YAML, policy and a guardrail so it can't happen again).

Every answer uses **CloudCart**, the UK and EU online grocery marketplace from this track: about 40 engineers, 30 .NET and Node.js services, the `aks-cloudcart-prod-uks` cluster in UK South with `system`, `apps` and `batch` pools plus NAP, Azure CNI Overlay with Cilium, Gateway API on app routing, KEDA on the `orders` queue, Flux, and, since month 10, Azure Container Apps for the loyalty squad.

The questions are grouped into five parts:

- **Part A**, production forensics (Q39 to Q43)
- **Part B**, zero-downtime upgrades and migrations (Q44 to Q47)
- **Part C**, multi-cluster and disaster recovery (Q48 to Q51)
- **Part D**, the platform at scale (Q52 to Q55)
- **Part E**, a live architecture round (Q56)

## How principal-level platform answers differ

A senior engineer can fix the pod. A principal fixes **the class of failure**, and can explain it at three depths: to the kernel, to the on-call engineer and to the CTO. Sarita Paranjape, CloudCart's platform lead, puts it this way when she interviews:

> **Sarita:** "Anyone can say 'add a preStop hook'. I want to know if you can tell me *why* it works, what number goes in it, what breaks if you get the number wrong, and how you'd stop the next team from forgetting it."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Diagnosis** | Runs `kubectl describe` and reads the error | Forms a hypothesis from the mechanism, then picks the one command or metric that confirms or kills it |
| **Mechanism** | "The pod ran out of memory" | "The cgroup hit `memory.max`, the kernel's OOM killer picked the largest process in that cgroup, containerd reported exit 137, and the kubelet's restart backoff did the rest" |
| **Fix** | Changes the YAML for one service | Changes the template, adds a policy that rejects the bad pattern, and adds an alert for the leading signal |
| **Upgrades** | Clicks upgrade and watches | Plans the order, the surge, the PDBs, the soak, the rollback and the abort criteria before touching anything |
| **Resilience** | "We have three replicas" | Names the failure domain each replica protects against and the one it doesn't |
| **Platform choice** | Has a favourite | Prices options in people, money and risk, and writes rules others can apply without them |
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

> **Aha!** Step 2 separates principals from seniors. If you can't draw the mechanism, you'll fix the symptom you happened to see and miss the three other ways the same mechanism bites.

### How these answers are scored

1. **Mechanism first:** do you explain the system, not just the symptom?
2. **Evidence:** do you name real commands, fields, metrics and exit codes?
3. **Safe sequencing:** do you mitigate without making it worse, and do you have a rollback?
4. **Systemic fix:** do you change defaults and add guardrails, not just patch one service?

Each question below has a **Short answer**, a **Full answer** with CloudCart diagrams, **What great candidates add**, **Red flags**, and two or three **Interviewer follow-ups** with answers.

---

## Part A · Production forensics

### Q39. At 14:05, 60 per cent of CloudCart's pods across seven namespaces go into `CrashLoopBackOff` within two minutes. Walk me through it, end to end.

**Short answer:** Many unrelated pods crashing at once means a **shared cause**, not 30 separate bugs. The usual suspects are a shared dependency checked by liveness probes, a shared config or secret change, a node-level or network event, or a bad base image. Read the **last state** (exit code and reason) and the **events** before the logs. In CloudCart's month 2 case, liveness probes checked the database: a 20-second database failover failed every liveness probe, the kubelet restarted every container, and the restart backoff turned a short blip into a 23-minute outage. The fix is liveness that checks only the process, readiness that reflects dependencies, startup probes for slow starts, and a policy that keeps it that way.

**Full answer:**

First, what `CrashLoopBackOff` actually is. It's not a crash. It's the kubelet **waiting** before it restarts a container that has exited repeatedly. The delay starts at about 10 seconds and doubles on each restart up to a cap of 5 minutes, and resets after the container has run cleanly for a while (newer releases have been tuning these defaults; check the current docs for your version). So a pod in `CrashLoopBackOff` is mostly a pod that's *not running*, on purpose.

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

*A container cycles between Running and Terminated. CrashLoopBackOff is the Waiting state with a growing delay in between.*

Then the triage. With dozens of pods crashing, don't open 30 log streams. Look for what they **share**:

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

The exit code narrows the cause fast:

| Last state | Meaning | Typical cause |
|---|---|---|
| Exit 1 or another app code, reason `Error` | The process chose to exit | Unhandled exception at start-up, bad config, missing dependency |
| Exit 137, reason `OOMKilled` | SIGKILL from the kernel's OOM killer | Memory limit too low or a leak (see Q40) |
| Exit 137, reason `Error`, with a liveness event | SIGKILL from the kubelet after the grace period | Liveness failures, then the container ignored SIGTERM |
| Exit 143 | SIGTERM, process exited cleanly on it | Liveness restart or eviction, handled gracefully |
| Exit 139 | SIGSEGV | Native library crash, wrong architecture |
| `CreateContainerConfigError` (not a crash loop) | Container never started | Missing Secret or ConfigMap key |

At CloudCart, every crashing pod showed **exit 143 or 137 with a liveness event**, and the events all said "Liveness probe failed: HTTP probe failed with statuscode: 503". The services had nothing in common except their health endpoint template, which pointed liveness at `/health`, and `/health` ran a database query.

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

The mitigation in the moment: you can't make the kubelet skip the backoff, but you can stop the cause. Patch the liveness probes to a process-only endpoint (or remove them temporarily), and the pods recover on their next restart. Then the systemic fix:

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

And a guardrail: a policy rule in the GitOps pipeline that fails a pull request if a liveness probe path matches the readiness path, plus a code template where `/health/live` is wired to a handler that can't take dependencies.

**What great candidates add:**
- They separate **who killed it** (kernel, kubelet liveness, eviction, the app itself) from **why**, and use exit codes and events to tell them apart before reading any logs.
- They know chiseled images have no shell, so `kubectl exec` won't help; they reach for `kubectl debug -it --target=<container>` with an ephemeral debug container, or for logs and metrics.
- They spot the **thundering herd** on restart: synchronised restarts create a connection storm that keeps the dependency unhealthy. Jittered retries and connection-pool warm-up matter as much as probe design.

**Red flags:**
- "Increase `failureThreshold` on liveness." That only delays the same restart storm.
- Reading the logs of the *current* container (which is waiting and has none) instead of `--previous`.
- Treating `CrashLoopBackOff` as the error rather than as the kubelet's response to an error.

**Interviewer follow-up:** *Should liveness probes exist at all?*

**Answer:** Only when there's a failure mode a restart actually fixes, like a deadlock or a wedged event loop, and the probe can detect it cheaply. Many services are better without one: if the process crashes, the container exits and restarts anyway. A bad liveness probe is worse than none, because it converts dependency blips into restarts. My default for CloudCart's .NET services is a liveness probe on a trivial in-process endpoint, with a generous threshold, plus a startup probe so slow starts don't trip it.

**Interviewer follow-up:** *Only one pod of `checkout-api` is crash-looping, with exit 1 and no useful log. What next?*

**Answer:** Compare it with a healthy sibling: same image digest, same node pool, same config? `kubectl get pod -o yaml` for both and diff. If it's node-specific (one node with a bad mount or DNS), cordon the node and let the pod reschedule. If the app exits before logging, run the image with the same environment in an ephemeral debug container, or temporarily override the command with `kubectl debug --copy-to` to keep the container alive and inspect config files and environment variables. A silent exit 1 is usually configuration: a missing environment variable or a Key Vault mount that didn't sync.

---

### Q40. Bhaskar's `basket-api` is `OOMKilled` every night at about midnight, but its dashboards show memory comfortably below the limit five minutes before. Explain what's happening, end to end.

**Short answer:** `OOMKilled` means the **kernel** killed the container because its cgroup hit `memory.max` (the limit). Dashboards sampling every minute miss a spike that lasts seconds, and they often show a different number (working set) from the one the kernel enforces. At midnight, `basket-api` reloads the next day's promotion rules into an in-memory cache with no size limit. Since the loyalty campaign went live, that cache grew from 40,000 to 310,000 rules, and during the reload the old and new caches briefly coexist, so memory spikes past the 512 MiB limit for a few seconds. The fix: bound the cache, size memory with **request equal to limit** from measured peaks, set the .NET heap limit explicitly, and alert on approach-to-limit and on OOM events, not on averages.

**Full answer:**

Bhaskar Joglekar did nothing wrong. His service used the defaults the template gave every container in month 2: a 128 MiB request and a 512 MiB limit, whatever the service did. `basket-api` ran at about 420 MiB on a normal day, and nothing alerted on it. The defaults allowed it. (The full story is in [Chapter 3](#k8s-pod-lifecycle).)

What actually happens when a container is `OOMKilled`:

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

Three different "out of memory" events exist on a node, and you must tell them apart:

| Event | Who acts | What you see | Cause |
|---|---|---|---|
| **Container OOM** | Kernel, in the container's cgroup | `OOMKilled`, exit 137, restart | Container hit its own limit |
| **Node pressure eviction** | Kubelet | Pod `Failed`, reason `Evicted`, a new pod elsewhere | Node `memory.available` fell below the eviction threshold; pods using most above their requests go first |
| **Node-level OOM** | Kernel, for the whole node | Random processes killed, possibly kubelet or containerd, node may go NotReady | Node overcommitted, eviction too slow (see Q41) |

Why the dashboard lied:

- **Sampling.** The metric was scraped every 60 seconds. The reload spiked from about 420 MiB past 512 MiB in a few seconds. Peaks between scrapes are invisible.
- **Which number.** The kernel enforces total cgroup memory, including some page cache. Dashboards usually show `container_memory_working_set_bytes`, which subtracts inactive file cache. RSS alone is lower still. Use working set as your main signal, but know it isn't the exact number the kernel compares with `memory.max`.
- **Averages.** An average across three replicas hides the one that died.

Why .NET didn't save it: the .NET runtime is container-aware, and by default sets its GC heap hard limit to a percentage of the container's memory limit (75 per cent, unless you set `GCHeapHardLimit` or `GCHeapHardLimitPercent`). That limit only covers the managed heap. With a 512 MiB container limit, 75 per cent left too little room for native memory, thread stacks and the runtime itself, and a reload that briefly doubled the cache didn't fit in either budget. A heap limit helps the GC collect earlier; it can't make an unbounded cache fit.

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
  requests: { cpu: 250m, memory: 768Mi }     # request = limit: Guaranteed memory, no overcommit surprises
  limits:   { memory: 768Mi }                # sized from the measured reload peak plus headroom
env:
  - name: DOTNET_GCHeapHardLimitPercent      # explicit, so nobody's VM-era flag overrides it
    value: "0x46"                            # hex: 70 per cent of the container limit
```

Then the design fix: the promotions cache got a size cap and an eviction policy, and the reload now builds the new cache incrementally and swaps it in, instead of holding two full copies at once. Bhaskar also added a metric for the cache's entry count, so growth like the loyalty campaign's is visible weeks before it bites.

And the detection fix: an alert on **OOM kill events** (from Container insights' `KubeEvents` or the kubelet's restart reasons) and on **working set above 85 per cent of limit for 2 minutes**, not on average memory.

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
- They set memory **request equal to limit** for latency-critical services, and explain that CPU is different: CPU limits throttle (CloudCart's month 2 p99 problem), memory limits kill.
- They mention **in-place pod resize** (GA in 1.35) as a way to adjust resources without a restart, with care for memory decreases.
- They check whether the node itself was under pressure, because an eviction looks similar in a hurry but needs a different fix.

**Red flags:**
- "Just double the limit." Without knowing whether it's a leak or a burst, you've only delayed the next kill and raised the bill.
- Removing the memory limit. Now one leak can take the node, and every pod on it (Q41).
- Confusing `OOMKilled` with `Evicted`.

**Interviewer follow-up:** *A Node.js service is OOMKilled but its heap is only 200 MiB in heap snapshots. Where's the rest?*

**Answer:** Outside the V8 heap. Buffers and native allocations (image processing, compression, TLS), the code space, thread stacks, and memory from native add-ons all count against the cgroup but not the heap. Also, Node's default old-space size may not match the container limit, so set `--max-old-space-size` to around 70 to 75 per cent of the limit to leave room for everything else. Then measure RSS and working set, not just heap.

**Interviewer follow-up:** *Why not use VPA in auto mode and let it fix sizing?*

**Answer:** VPA's recommendations are a good input, and I run it in recommendation mode for every service. Auto mode changes requests by recreating pods (or by resizing in place where supported), which can conflict with HPA on the same metric and causes churn during peaks. For CloudCart, VPA recommends, a weekly review applies changes through Git, and HPA or KEDA owns replica counts.

---

### Q41. During the month 8 flash sale, two `apps` nodes go `NotReady` and 40 pods are stuck. What happened inside the node, and what do you do in the first 15 minutes?

**Short answer:** `NotReady` means the control plane stopped hearing from the **kubelet** (or the kubelet reports it isn't healthy). After a grace period the node controller taints the node, and after the pods' toleration period (300 seconds by default) their pods are evicted and rescheduled, except StatefulSet pods, which wait until the node is confirmed gone. Common causes are kubelet or containerd starved of memory or CPU, disk or PID pressure, a network path to the API server breaking, or the VM itself failing. First 15 minutes: confirm scope, cordon, let workloads move (or force it for stateless pods), check node conditions and kubelet logs, then let AKS auto-repair or reimage. At CloudCart, a debug Deployment with no memory limits pushed nodes into a node-level OOM that killed containerd.

**Full answer:**

How the control plane decides a node is unhealthy:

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

*The default timings vary by version and configuration; check the current docs. What matters is the shape: a short grace period before NotReady, then a longer toleration before pods move.*

So, before anything else, know that **five minutes of "stuck" pods is the default behaviour**, not a bug. For a flash sale that's a long time, which is why critical Deployments at CloudCart set a shorter toleration:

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

Here's what CloudCart's node told Indira Bhagat, as SRE on call:

| Condition | Value | What it meant |
|---|---|---|
| `Ready` | Unknown, "Kubelet stopped posting node status" | Control plane lost the kubelet |
| `MemoryPressure` | True (last seen before the stall) | Node memory almost gone |
| Kernel log | "Out of memory: Killed process ... containerd" | Node-level OOM picked containerd |
| Pods on node | 31, of which 4 were `BestEffort` from a debug Deployment | Nothing limited their memory |

The root cause: a developer had deployed a load-generation tool into the `catalog` namespace to reproduce a flash-sale bug, with no requests or limits. The namespace had no LimitRange (a gap from before the vending template). During the sale, the tool and the real traffic together pushed node memory past what kubelet eviction could reclaim in time. The kernel's node-level OOM killer then picked processes by OOM score, and containerd lost.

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

1. **Now:** cordon, delete the stateless pods on the dead node so they reschedule immediately, and let AKS node auto-repair act (or reimage the instance). Don't delete StatefulSet pods by force unless you've confirmed the node is truly down, or you risk two pods writing to one volume.
2. **This week:** a LimitRange in every namespace through the vending template, so nothing runs as `BestEffort`; a policy that denies pods without memory requests and limits in production namespaces.
3. **This month:** check the node's reserved memory and eviction thresholds for the SKUs NAP picks, and add alerts on `MemoryPressure` and on node `memory.available` trending down.

**What great candidates add:**
- They explain why StatefulSet pods don't move automatically: Kubernetes can't know whether the node is dead or partitioned, and moving the pod could mean two writers on one disk. That's a correctness guarantee, not a bug.
- They know AKS reserves memory and CPU for the kubelet and system daemons on every node (so allocatable is less than VM size), and that overcommitting with no limits eats into the safety margin.
- They mention the network causes: a UDR or firewall rule change that blocks the node's path to the API server makes every node in the subnet NotReady at once. Many nodes at once means look at the network, not the nodes.

**Red flags:**
- "Restart the node" as the first move, before collecting evidence.
- Force-deleting StatefulSet pods without fencing.
- Not knowing about the 300-second default toleration.

**Interviewer follow-up:** *All 40 nodes in the `apps` pool go NotReady at once. What changes in your thinking?*

**Answer:** It's almost certainly not 40 independent node failures. It's something shared: a network change (NSG, UDR, firewall policy, private DNS for a private cluster's API endpoint), an expired credential, a bad node image rollout, or an Azure platform event. I'd check the activity log for recent network changes, test the path from one node to the API server, check Azure Service Health for the region, and look at whether system-pool nodes are also affected. I wouldn't reimage anything until I knew, because reimaging 40 nodes into the same broken network fixes nothing.

**Interviewer follow-up:** *How would you stop a single bad pod from taking a node down again?*

**Answer:** Requests and limits on everything (LimitRange plus policy), PID limits per pod, ephemeral-storage limits for log-heavy pods, enough reserved memory on the node, separating noisy batch work onto the `batch` pool with taints, and alerts on pressure conditions. For truly untrusted or unpredictable code, a separate node pool, or a sandboxed runtime where available.

---

### Q42. After moving to a new partner API, `checkout-api`'s p99 latency jumps by 400 ms, and traces show the time is spent before the TCP connection even starts. Diagnose it.

**Short answer:** Time before the connection starts is **DNS**. In Kubernetes, the default `ndots:5` in each pod's `/etc/resolv.conf` makes a name with fewer than five dots go through every **search domain** first, so `api.partner.example.com` becomes up to five lookups, each for A and AAAA records, most of them guaranteed failures. Add CoreDNS under load, upstream queries to Azure DNS, and the occasional UDP packet lost to a conntrack race (a 5-second resolver timeout), and p99 explodes. Fix it with fully qualified names (a trailing dot) or `ndots` tuned per pod, connection reuse so you resolve rarely, enough CoreDNS capacity, and a node-local DNS cache where available.

**Full answer:**

Here's the `resolv.conf` inside a `checkout-api` pod:

```text
search checkout.svc.cluster.local svc.cluster.local cluster.local <vnet-suffix>.internal.cloudapp.net
nameserver 10.0.0.10
options ndots:5
```

`ndots:5` means: "if the name has fewer than five dots, try it with each search suffix before trying it as-is". `api.partner.example.com` has three dots. So the resolver does this:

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

Four mechanisms combine into the p99:

1. **Search-domain amplification.** Up to 10 queries per lookup, as above.
2. **Short TTLs and no connection reuse.** The partner's DNS TTL was 30 seconds, and `checkout-api` created a new `HttpClient` per request (a classic .NET anti-pattern), so it resolved constantly.
3. **CoreDNS capacity.** CoreDNS replicas are scaled by a proportional autoscaler on node and core count, not on query load. The flash-sale node count was fine; the query rate wasn't.
4. **The conntrack race.** glibc sends the A and AAAA queries in parallel from the same socket. Through kube-proxy's DNAT to the CoreDNS Service IP, both packets can race to create the same conntrack entry, and one gets dropped. The resolver waits its 5-second timeout and retries. Kernel fixes and eBPF dataplanes have reduced this, but you still see it on some configurations; it shows up as latency spikes of almost exactly 5 seconds.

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

- In code, reuse `HttpClient` through `IHttpClientFactory` or a static `SocketsHttpHandler` with `PooledConnectionLifetime` of a few minutes, so DNS is resolved occasionally and connections are reused.
- Write external hostnames with a trailing dot (`api.partner.example.com.`) where the client allows, which makes them absolute.
- Tune the CoreDNS autoscaler for flash-sale query rates and spread CoreDNS across zones.
- Use a node-local DNS cache so queries don't cross the network or go through conntrack. AKS offers a node-local DNS option; check its current status and configuration in the docs before relying on it.

> **Watch out!** Lowering `ndots` cluster-wide breaks short names that rely on search domains, like `basket-api` or `basket-api.basket`. Change it per workload, test service-to-service calls, and prefer fully qualified in-cluster names (`basket-api.basket.svc.cluster.local.`) in config.

**What great candidates add:**
- They read the `NXDOMAIN` ratio in CoreDNS metrics as the fingerprint of search-domain amplification.
- They recognise "spikes of exactly 5 seconds" as resolver timeouts, not slow servers.
- They note that Alpine's musl resolver behaves differently from glibc (it ignores `single-request-reopen` and queries search domains in parallel), so the fix depends on the base image.

**Red flags:**
- "Add more CoreDNS replicas" as the whole answer.
- Setting `ndots:1` cluster-wide without thinking about in-cluster short names.
- Not checking whether the app reuses connections.

**Interviewer follow-up:** *Private endpoint names for Cosmos DB resolve to public IPs from some pods. Same problem?*

**Answer:** Different problem, same layer. That's the private DNS zone chain: the pod resolves through CoreDNS to Azure DNS at `168.63.129.16`, which only returns the private IP if the `privatelink` zone is linked to the VNet the node sits in (or if a custom DNS server forwards correctly). Check the zone's VNet links and any custom DNS in the VNet settings. The full mechanism is in [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16).

**Interviewer follow-up:** *How do you prove the fix worked?*

**Answer:** Before and after: the p99 of DNS time in client traces (the `http.client` spans show it if the instrumentation records connection phases), CoreDNS query rate and `NXDOMAIN` ratio dropping by roughly the amplification factor, and the absence of 5-second outliers. Then a load test at flash-sale rates.

---

### Q43. During a rolling deployment on AKS, your monitoring shows a 30-second spike of `502 Bad Gateway` errors every single time, even though Readiness probes pass. Walk through the exact Linux/kube-proxy/Ingress termination race condition causing this and the exact YAML fix.

> *"During a rolling deployment on AKS, your monitoring shows a 30-second spike of `502 Bad Gateway` errors every single time, even though Readiness probes pass. Walk through the exact Linux/kube-proxy/Ingress termination race condition causing this and the exact YAML fix."*

**Short answer:** Readiness probes only control when a pod **joins** the load-balancing set. They play no part in how it **leaves**. When a pod is deleted, Kubernetes does two things **in parallel**: the kubelet sends the container SIGTERM, and the endpoint controllers remove the pod from the EndpointSlice, which kube-proxy (or Cilium's eBPF maps) on every node and the ingress controller then have to observe and apply. The first path takes milliseconds. The second takes from about a second to many seconds under load. In that gap, the app has already stopped listening or closed its keep-alive connections, but the ingress still sends it requests. The Linux kernel answers a SYN on a closed port with RST, and a request on a connection the app just closed gets a reset, so the ingress returns 502. The spike lasts as long as the rollout (about 30 seconds) because every old pod adds its own burst. The fix: a **preStop sleep** so the pod keeps serving until everyone has stopped routing to it, a **termination grace period** longer than the sleep plus the drain, an app that **drains gracefully** on SIGTERM, **keep-alive timeouts** set so the app never closes an idle connection before the proxy does, and a rollout strategy of `maxUnavailable: 0`.

**Full answer:**

CloudCart saw a smaller version of this in month 2 (15 seconds of dropped connections per rollout, in [Chapter 3](#k8s-pod-lifecycle)). By month 4, `catalog-api` ran 12 replicas behind NGINX Ingress, and every deploy produced about 30 seconds of 502s. The readiness probes were fine. That's the clue: **this isn't a readiness problem**.

**Step 1: what deletion actually triggers.** When the Deployment controller scales down an old ReplicaSet, the API server sets `deletionTimestamp` on a pod. Then several independent watchers react, with no coordination between them:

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

**Step 2: the Linux layer.** Two different kernel behaviours produce the 502s:

- **New connections to a closed listener.** Once Kestrel (or Node's `server.close()`) stops listening, the kernel has no socket bound to port 8080 for new connections. A SYN to that port gets a **TCP RST**. NGINX logs `connect() failed (111: Connection refused) while connecting to upstream` and returns 502.
- **Requests on a pooled keep-alive connection the app just closed.** NGINX keeps idle upstream connections open to reuse them. When the app shuts down, it closes those idle connections (FIN). If NGINX picks one from its pool and writes a request in the instant before it processes the FIN, the app's kernel answers with RST. NGINX logs `upstream prematurely closed connection` or `recv() failed (104: Connection reset by peer)`, and returns 502. This same race also happens **outside** deployments when the app's idle keep-alive timeout is *shorter* than the proxy's, which is why some teams see a trickle of 502s all day.

**Step 3: the kube-proxy layer.** For traffic that goes through a ClusterIP Service, kube-proxy translates the Service IP to a pod IP with DNAT rules. Until kube-proxy on *that client's node* has rewritten its rules, new connections can still be sent to the terminating pod. And existing connections are pinned by **conntrack** entries to the old pod IP, rule change or not. Cilium's eBPF dataplane does the same job with maps instead of iptables chains, and is faster, but it's still asynchronous. NGINX Ingress usually bypasses the ClusterIP and load-balances directly to pod IPs from the EndpointSlices, so for ingress traffic the race is with NGINX's own endpoint sync rather than with kube-proxy. Either way: **removal is eventually consistent, and SIGTERM is immediate**.

**Step 4: why readiness doesn't help.** A readiness probe failing *would* remove the pod, but the pod is being removed anyway. The problem is the *speed* of removal relative to SIGTERM. Even if you made the readiness endpoint return 503 on SIGTERM, it would take `periodSeconds × failureThreshold` to notice, and the app would already be gone.

**Step 5: why 30 seconds, every time.** With 12 replicas, `maxSurge: 25%` and `maxUnavailable: 25%`, the rollout replaces pods in waves of three over about 30 seconds. Each terminating pod produces a burst of 502s lasting as long as the endpoint propagation gap, roughly one to a few seconds, longer when the API server is busy with the rollout itself. Overlapping bursts across waves look like one 30-second spike on a dashboard with 10-second resolution. It's "every single time" because it's deterministic: the race exists on every termination.

> **Interview tip:** the status code is evidence. NGINX and Application Gateway return **502** for refused or reset upstream connections. Envoy (Istio, the app routing Gateway API implementation and AGC's data plane) usually returns **503** with response flags like `UC` (upstream connection termination) or `UF` (upstream connection failure). If the candidate's story doesn't match the status code, ask which proxy they have.

**The fix: make the pod outlive its own routing.** The principle: after deletion starts, the pod must keep serving normally until every router has stopped sending it traffic, then finish in-flight work, then exit.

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

The exact YAML CloudCart deployed:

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

- **`preStop.sleep`** is the native sleep lifecycle action, which arrived in Kubernetes 1.29 and has been enabled by default for several releases; check its graduation status for your version. On older clusters, people used `exec: { command: ["sleep", "10"] }`, which **fails on chiseled and distroless images** because there's no `sleep` binary. That failure is silent-ish: the hook errors, the kubelet logs a `FailedPreStopHook` event, and SIGTERM is sent immediately, so the 502s come back.
- **The number 10** isn't magic. Measure endpoint propagation in your cluster (the time from `deletionTimestamp` to the ingress removing the upstream, visible in the controller's logs) under rollout load, and add margin. Too short: 502s return. Too long: rollouts and node drains get slower.
- **The grace period** counts from the start of termination and includes the preStop time. If `terminationGracePeriodSeconds` is 30 and preStop sleeps 30, the app gets SIGTERM and SIGKILL almost together.
- **`maxUnavailable: 0`** ensures capacity never drops during the rollout, so the surviving pods aren't overloaded while old ones drain.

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

For Node.js, handle the signal at all: a Node process with no SIGTERM handler exits immediately on SIGTERM, and if it runs as PID 1 behind a shell wrapper, it may never see the signal and be SIGKILLed at the end of the grace period instead. Run `node` directly as the entrypoint (exec form), handle SIGTERM by calling `server.close()` and waiting for in-flight requests, and set `server.keepAliveTimeout` above the proxy's upstream idle timeout.

And the ingress side, for the legacy NGINX Ingress controller CloudCart ran at the time (now replaced, see Q47), the upstream idle timeout must be **shorter** than the app's:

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

On the Gateway API on Istio setup CloudCart runs today, the same principle applies: Envoy's upstream idle timeout must be shorter than the app's keep-alive timeout, and retries on connection failure should be set for idempotent routes. Whether you set retries on the `HTTPRoute` itself or through implementation-specific policy depends on your Gateway API version and implementation; check the current docs.

**What great candidates add:**
- They say clearly that **readiness governs entry, not exit**, and that the termination race is a property of every Kubernetes cluster, not an AKS bug.
- They distinguish the **connect-refused** race (new connections to a closed listener) from the **keep-alive** race (requests on a just-closed pooled connection), and fix both.
- They point out that `exec` preStop hooks fail on chiseled images, and reach for the native `sleep` action.
- They measure propagation instead of guessing, and add a synthetic test that runs a rollout under load in CI and fails on any 5xx.
- They put the pattern in the service template and a policy that requires `preStop` on Deployments behind the Gateway, so the next team doesn't rediscover it.

**Red flags:**
- "Increase the readiness probe frequency." Readiness isn't involved in exit.
- "Set `terminationGracePeriodSeconds` to 300." Longer grace without a preStop delay changes nothing about the race.
- A preStop `exec` of `sleep` on a distroless image, with no awareness that it fails.
- Blaming Azure Load Balancer. It sits in front of the ingress pods, not between the ingress and the app pods.

**Interviewer follow-up:** *Doesn't Kubernetes now handle this with the EndpointSlice `terminating` and `serving` conditions?*

**Answer:** Those conditions help proxies make better choices: a terminating pod is marked `ready: false`, `terminating: true`, and `serving` shows whether it would still pass readiness. Some proxies use that to keep sending traffic to terminating-but-serving endpoints when no others exist, which helps with scale-to-one cases. But the conditions still travel through the same watch path with the same delay, so they don't remove the race between SIGTERM and the routers learning about it. You still need the app to keep serving through the propagation window.

**Interviewer follow-up:** *The same 502s appear when a node is drained during an AKS upgrade. Same fix?*

**Answer:** Yes, because eviction during a drain is just pod deletion with a PDB check in front of it. The preStop and grace period apply the same way. Two extras for upgrades: the PDB must allow progress (Q45), and if the **ingress controller's own pods** are on the drained node, their termination needs the same treatment, plus the Azure Load Balancer health probe must mark them down before they exit. That's why ingress or gateway pods get their own preStop delay that's longer than the load balancer's probe interval times its unhealthy threshold.

**Interviewer follow-up:** *How do you stop the next team from shipping without the fix?*

**Answer:** Put it in the paved road: the service template has `preStop.sleep`, the grace period and the app's shutdown wiring; the GitOps pipeline runs a policy check that rejects Deployments behind a Gateway without a preStop hook or with a grace period shorter than the hook; and the CI pipeline runs a rollout under synthetic load in a test namespace and fails on any 5xx. Then the dashboard alert on 5xx during deploys becomes a regression detector rather than a weekly surprise.

---

## Part B · Zero-downtime upgrades and migrations

### Q44. Plan CloudCart's next AKS minor-version upgrade so that customers notice nothing. What's your plan, step by step?

**Short answer:** Upgrade in a fixed order with gates: read the release notes and **deprecated APIs** first, upgrade non-production clusters and soak, then production **control plane first** and **node pools one at a time**, with an explicit **max surge**, a **drain timeout**, a **soak time** between nodes, PDBs that allow progress, workloads that terminate gracefully (Q43), and a maintenance window outside peak trading. Separate Kubernetes version upgrades from **node image** upgrades, automate both through channels or Fleet Manager update runs, and keep abort criteria and a rollback path (a new node pool on the old version, or a blue-green cluster for risky jumps).

**Full answer:**

AKS supports 1.35 to 1.37 right now (1.34 on LTS only), and the portal and CLI default to N-1. CloudCart moved to 1.37 in month 11; the next one is 1.38, expected on AKS in February 2027. AKS doesn't let you skip minor versions on a supported cluster, so falling behind turns one upgrade into a series of them under deadline pressure.

The order of operations:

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

What happens to each node, and where the settings act:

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

The settings CloudCart pins for each node pool (property names shape only; check the current `az aks nodepool update --help`):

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

The things that make or break "customers notice nothing":

- **Graceful termination everywhere.** Every node drain deletes every pod on it. If Q43's fix isn't in place, every upgrade is a 502 storm.
- **PDBs that allow progress** (Q45). A PDB that allows zero disruptions stalls the upgrade.
- **Spread across zones and nodes.** Topology spread constraints mean one node's drain never takes most of a service's replicas.
- **Capacity for surge.** Surge nodes need vCPU quota and, on flat Azure CNI, subnet IPs. CloudCart's month 3 subnet exhaustion made the node-image upgrade's surge fail; on CNI Overlay only node IPs are needed.
- **Deprecated APIs.** AKS checks for recent use of APIs removed in the target version and can stop the upgrade; there's an override for when you're sure (check the current docs). Fix the manifests, don't override.
- **Abort criteria agreed in advance.** For CloudCart: 5xx above 0.5 per cent for 5 minutes, or checkout p99 up by 30 per cent, pauses the run. Indira owns the call.

**What great candidates add:**
- They separate **Kubernetes version** upgrades (planned, a few times a year) from **node image** upgrades (weekly security patching), and automate the second fully.
- They know the version-skew rules: control plane first, kubelets may lag the API server by a limited number of minors, never the reverse.
- They mention **LTS on the Premium tier** for workloads that truly can't keep up, and say it buys time, not freedom.

**Red flags:**
- "We upgrade when Azure forces us." That's how you end up doing three minor upgrades back to back in one week, because AKS won't let you skip.
- No plan for deprecated APIs or Helm charts pinned to old API versions.
- Upgrading production during a trading peak to "get it over with".

**Interviewer follow-up:** *How do you roll back a minor-version upgrade?*

**Answer:** You can't downgrade the control plane in place. So the rollback plan is designed in: for node pools, create a new pool on the previous version (if still allowed by skew rules) and move workloads with taints; for the cluster, the real rollback is a blue-green cluster (Q46). That's why risky jumps go blue-green, and routine ones go in place with a long staging soak.

**Interviewer follow-up:** *Why not just turn on the `stable` auto-upgrade channel and forget about it?*

**Answer:** Auto-upgrade channels are good for patch versions and node images. For minor versions, I want the staging soak, the deprecated-API check and the change window under our control, and I want dev and staging to go first. Fleet Manager update runs (Q49) give me that ordering across clusters with automation, which is the better form of "don't forget".

---

### Q45. The production upgrade has been stuck for 40 minutes on one node. `kubectl get events` shows "Cannot evict pod as it would violate the pod's disruption budget". What's going on, and how do you prevent it?

**Short answer:** A **PodDisruptionBudget deadlock**: the drain asks the eviction API to remove a pod, the API refuses with HTTP 429 because the PDB allows zero disruptions right now, and the drain retries until its timeout. Common causes: a single-replica Deployment with `minAvailable: 1` (or `maxUnavailable: 0`), all replicas on the same node, replicas that are already unhealthy so the budget is used up, or a PDB selecting the wrong pods. Mitigate by scaling the workload up or fixing its health so the budget frees, not by deleting the PDB blindly. Prevent it with policy on PDB shape, `unhealthyPodEvictionPolicy: AlwaysAllow`, spread constraints, and AKS's drain timeout and undrainable-node settings.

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

At CloudCart it first happened two months before you arrived, when the contractor's node pool upgrade hung on a single-replica service ([Chapter 2](#k8s-control-plane)). It happened again with `search-indexer`, a one-replica StatefulSet that feeds the three-replica `search` cluster: its PDB was copied from `search`, with `minAvailable: 1`. With one replica, "at least one available" means "never evict". The PDB was protecting nothing (any node failure would still take the only replica down) while blocking every voluntary disruption.

The four deadlock shapes:

| Shape | Why it blocks | Fix |
|---|---|---|
| 1 replica, `minAvailable: 1` or `maxUnavailable: 0` | Zero disruptions ever allowed | At least 2 replicas with `maxUnavailable: 1`, or no PDB for a true singleton with an accepted brief outage |
| All replicas on one node | Draining that node evicts all at once | Topology spread across nodes and zones |
| Replicas already unhealthy | Budget counts healthy pods, so it's used up | `unhealthyPodEvictionPolicy: AlwaysAllow` |
| Selector matches pods from two workloads | Budget maths is wrong | One PDB per workload with exact labels |

In the moment:

```bash
# Which PDBs allow zero disruptions right now?
kubectl get pdb -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,MIN:.spec.minAvailable,MAXU:.spec.maxUnavailable,ALLOWED:.status.disruptionsAllowed | awk 'NR==1 || $5==0'

# Free the budget the safe way: add a replica so one can be evicted.
kubectl -n catalog scale statefulset search-indexer --replicas=2
```

If scaling isn't possible, the decision to delete the pod (accepting a short outage for that one workload) belongs to the service owner, recorded in the incident channel. Never delete PDBs cluster-wide to "unstick" an upgrade: that's how a second, worse outage happens during the same window.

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

- A policy rule (Azure Policy for AKS or a Gatekeeper constraint) that rejects PDBs whose `minAvailable` equals the workload's replica count or that set `maxUnavailable: 0`.
- A pre-upgrade check in the runbook: the `kubectl get pdb` query above must return nothing.
- AKS upgrade settings: an explicit `--drain-timeout`, and the undrainable-node behaviour setting, which can cordon and skip a blocked node instead of failing the whole upgrade (check its current status and flags in the docs).

**What great candidates add:**
- They explain that PDBs only govern **voluntary** disruptions through the eviction API. A node crash ignores them, so a one-replica PDB gives false comfort.
- They mention that `kubectl delete pod` bypasses PDBs entirely, which is both the emergency escape and a reason to restrict who can do it.
- They treat a stuck upgrade as a signal about workload design, and add the fix to the template.

**Red flags:**
- "Delete all the PDBs and re-create them after."
- `maxUnavailable: 0` "for safety".
- Not knowing that PDBs don't protect against node failure.

**Interviewer follow-up:** *A team says their service genuinely can't run two replicas, because it holds a lock. What do you do?*

**Answer:** First challenge it: most singleton needs can use leader election with two replicas, where only the leader works. If it truly must be one, accept a short planned outage on each node drain, don't add a PDB, schedule it on a pool that's upgraded in a window the business accepts, and make sure it starts quickly. Document it as an exception with an owner and a review date.

**Interviewer follow-up:** *Your upgrade passes the PDB check but still takes nine hours. Why?*

**Answer:** Usually long grace periods and slow starts multiplied by node count: if each node waits for pods with 300-second grace periods and slow-starting replacements, plus a soak, a 40-node pool takes hours. Raise surge (with quota and IP headroom), shorten grace periods that don't need to be long, speed up start-up (smaller images, readiness that reflects reality), and split upgrades per pool across windows.

---

### Q46. When would you replace a cluster instead of upgrading it in place, and how do you do a blue-green cluster cutover with no downtime?

**Short answer:** Go blue-green when the change is **risky, irreversible in place, or touches the cluster's foundations**: a network plugin or dataplane change you're not confident in, a big jump after falling behind, a new OS SKU or identity model, a region move, or a cluster whose drift you no longer trust. Build the green cluster from Git (IaC plus Flux), give it the same workload identities through **new federated credentials for its OIDC issuer**, warm it up, shift traffic gradually at **Azure Front Door** by origin weight, watch, then drain blue. The tricky parts are state, singletons (CronJobs and leader-elected workers must not run in both), and identity.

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

*Both clusters are stateless consumers of the same managed data services. Front Door moves user traffic; the queue spreads work across both clusters' consumers.*

The sequence CloudCart's platform team uses for risky foundation changes, such as a dataplane change it can't easily undo in place:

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

The details that decide success:

- **Identity.** Workload Identity trusts tokens from a specific cluster's **OIDC issuer URL**. A new cluster has a new issuer, so every user-assigned identity needs an extra federated credential for green before green's pods can get tokens. There's a per-identity limit on federated credentials (check the current docs), so plan for clusters that come and go.
- **Singletons.** `CronJob`s (a nightly clean-up job, for example), leader-elected workers and anything that must run exactly once must be **suspended in green** until cutover, then suspended in blue. Two clusters running the same nightly job is a duplicate-email incident.
- **Queue consumers** are fine in both: Service Bus competing consumers spread the work, and KEDA in each cluster scales on the same queue depth. Watch the combined maximum against the database's connection limits.
- **State.** Anything stateful inside the cluster (the search StatefulSet) is rebuilt in green from its source, or restored (Q51). That's the strongest argument for keeping state in managed services.
- **Egress allow-lists.** Partners that allow-list CloudCart's egress IPs need green's egress IPs too, before green takes traffic. Routing both clusters through the hub's Azure Firewall avoids this entirely.
- **DNS and certificates.** Front Door talks to each cluster's Gateway by its own origin hostname; the public hostname and certificate stay on Front Door.

**What great candidates add:**
- They make the green build a **test of the GitOps repository**: if green can't be built from Git alone, the repository is lying about what production is (Q50).
- They say when **not** to do it: for routine minor upgrades with a good staging soak, blue-green doubles cost and effort for little gain.
- They use Front Door health probes and weights, not DNS TTL tricks, for the shift.

**Red flags:**
- Forgetting federated credentials and finding out from 401s at 10 per cent traffic.
- Running CronJobs in both clusters.
- Deleting blue the moment green hits 100 per cent.

**Interviewer follow-up:** *What does blue-green cost, and how do you justify it?*

**Answer:** Roughly double compute for the overlap window (days, not weeks) plus engineering time. For CloudCart's illustrative numbers that's a few thousand pounds, against the cost of a failed in-place network migration with no way back during trading. I justify it per change: high risk and no in-place rollback means blue-green; routine means in place.

**Interviewer follow-up:** *Could Fleet Manager do this for you?*

**Answer:** Fleet Manager helps with the parts around it: placing the same namespaces and resources onto both members, and orchestrating upgrades across clusters. The traffic shift (Front Door weights), identity federation and singleton handling are still your design. Q49 covers what Fleet does well.

---

### Q47. The AKS app routing managed NGINX stopped getting patches on 2026-11-30, and upstream ingress-nginx has had no releases since March 2026. Plan CloudCart's migration with zero downtime.

**Short answer:** Treat it as a security deadline, not a refactor. **Inventory** every Ingress and every NGINX-specific annotation and snippet, choose the target (CloudCart chose **app routing Gateway API on Istio** with the **managed Gateway API CRDs**, both GA in AKS release v20260428, for `gw-public` and `gw-internal`; **Application Gateway for Containers** with WAF is the main alternative, and CloudCart uses it only for the partner Gateway, `gw-partners`), **translate** Ingresses to Gateway and HTTPRoute objects (tooling helps, review is mandatory), run **both data planes in parallel** behind Front Door, **shift traffic by weight** route group by route group, compare error codes and latency, then remove NGINX. The hard parts are annotation behaviours with no direct equivalent, different default timeouts and headers, and 502-versus-503 semantics in dashboards.

**Full answer:**

The facts that set the deadline: the Kubernetes project announced ingress-nginx's retirement on 2025-11-11, best-effort maintenance ended in March 2026, and there have been no releases or CVE fixes since. On AKS, the app routing add-on's managed NGINX was patched only until 2026-11-30, which is now past. Running an unpatched, internet-facing proxy is a risk that compounds every week. Ingress-nginx's history includes serious vulnerabilities in its annotation and admission handling (the "IngressNightmare" issues disclosed in March 2025 are a well-known public example), so its attack surface is not hypothetical.

CloudCart's Chapter 5 work had already chosen the target. The migration plan:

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

**The inventory** is where the risk hides. CloudCart had 41 Ingress objects. The annotation census:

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
| Path prefix routing | `HTTPRoute` `PathPrefix` match | NGINX regex paths need rewriting as explicit matches |
| `rewrite-target` | `URLRewrite` filter with `ReplacePrefixMatch` | Regex capture groups have no direct equivalent |
| `ssl-redirect` | A listener on port 80 with a `RequestRedirect` filter | Put HSTS at Front Door |
| `canary-weight` | `backendRefs` weights | Cleaner than NGINX's canary Ingress |
| Timeouts | `HTTPRoute` `timeouts`, or implementation policy | Defaults differ between NGINX and Envoy |
| `proxy-body-size` | Implementation-specific policy | Envoy's default limits differ; uploads may fail |
| `auth-url` | Implementation-specific external authorisation | Move auth into the app or the mesh where possible |
| `configuration-snippet` | None, by design | Each snippet is a design review: what was it for? |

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

**The parallel run.** Both gateways get their own internal IPs behind Front Door, so the shift happens at Front Door with weights per route group, starting with low-risk routes (catalogue browsing), ending with checkout. Each step watches: 5xx rate split by origin, p99 latency, response size distribution (to spot rewrite mistakes), and the specific status codes. Remember that NGINX says **502** where Envoy says **503** for upstream connection failures, so dashboards and alerts need both codes during the migration.

**What great candidates add:**
- They treat each `configuration-snippet` as a hidden requirement and ask the owning team what it does before translating it.
- They re-test graceful termination (Q43) on the new data plane: Envoy's upstream keep-alive and retry defaults differ from NGINX's.
- They compare AGC honestly: a managed data plane outside the cluster with a GA WAF (DRS 2.1, no HTTP DDoS ruleset), versus an in-cluster Istio gateway the platform team operates. CloudCart kept the public WAF at Front Door, which made the in-cluster gateway acceptable, and used AGC's WAF only for the partner API, which doesn't pass through Front Door.

**Red flags:**
- "Just run `ingress2gateway` and apply the output."
- A big-bang DNS switch for all routes.
- Leaving the NGINX admission webhook installed after removing the controller.

**Interviewer follow-up:** *Some teams ask to keep NGINX "just for our service". What do you say?*

**Answer:** No, with a date. An unpatched internet-facing proxy is a platform risk, not a team choice. I'd help them with whatever behaviour they depend on (usually a rewrite or a snippet), and if something truly can't be expressed, it becomes application code or a small, owned proxy with a support plan, not a frozen copy of NGINX.

**Interviewer follow-up:** *Why Gateway API rather than another Ingress controller?*

**Answer:** Gateway API is the Kubernetes project's direction (v1.5 now, with TLSRoute, ListenerSet and client certificate validation in Standard), it separates the platform's Gateway from the teams' routes with real role boundaries, and it's portable across implementations. Swapping one Ingress controller for another keeps the annotation lock-in that made this migration hard.

---

## Part C · Multi-cluster and disaster recovery

### Q48. Mahesh asks for "multi-region AKS". Active-active or active-passive, and how do you decide?

**Short answer:** Start from **RTO and RPO per business capability**, not from clusters. Clusters are the easy part: they're rebuildable from Git. The hard part is **data**. Run stateless tiers **active-active** where the data layer supports multi-region writes or tolerates stale reads (browsing the catalogue, basket on a multi-region database), and **active-passive** where it needs a single writer (checkout and payments on a database with a failover group). Put Azure Front Door in front, keep both clusters built from the same repository, and test failover on a schedule. Check zone and SKU availability in the second region before you design around it.

**Full answer:**

The cluster isn't the unit of DR. The **capability** is. CloudCart's table, agreed with Mahesh:

| Capability | RTO target | RPO target | Data store | Shape |
|---|---|---|---|---|
| Browse catalogue | 5 minutes | 15 minutes (stale is fine) | Read replicas, search index rebuilt from source | Active-active |
| Basket | 15 minutes | Near zero | Multi-region database with automatic failover | Active-active reads, single write region |
| Checkout and payments | 30 minutes | Near zero | Single-writer database with a failover group | Active-passive |
| Rewards (on ACA) | 4 hours | 1 hour | Same pattern, its own environment per region | Active-passive, IaC rebuild |
| Internal tools | 1 day | 1 day | Backups | Rebuild on demand |

*Targets here are CloudCart's illustrative choices, not recommendations.*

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

*Browse and basket traffic is served from both regions. Checkout runs in the primary and fails over with its database.*

How to choose between the shapes:

- **Active-active** halves the blast radius and proves the second region every day, but needs data that tolerates multi-region writes or stale reads, roughly double steady compute, and careful thinking about conflicts (covered in [Data in many regions: the speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline)).
- **Active-passive (warm)** keeps a smaller second cluster running with workloads deployed but scaled down, ready to scale up in minutes with NAP and KEDA. Cheaper, but it's only proven when you drill it.
- **Cold (rebuild from Git)** is cheapest and slowest. Fine for internal tools, not for checkout.

The region question needs care: UK South's paired region is UK West, which has historically had less capacity and fewer zone-redundant options. Check zone support, VM SKU availability and AKS feature availability in any candidate region before committing. EU data residency for EU customers may point you at an EU region for some data anyway.

**What great candidates add:**
- They name the **hidden regional dependencies**: the registry (geo-replicate `crcloudcart`), Key Vault, private DNS zones, the Entra workload identities (global, but federated credentials point at a regional cluster's issuer), and the CI runners. See [The hidden regional dependencies](#az-bcdr/h-the-hidden-regional-dependencies).
- They insist on **game days**: a failover that's never been run is a hope, not a plan.
- They make failover a **decision with an owner**, not an automatic flip for single-writer data, to avoid split brain.

**Red flags:**
- "Two clusters, done." No mention of data.
- Active-active checkout on a single-writer database.
- Choosing the second region without checking capacity and zones.

**Interviewer follow-up:** *Who presses the failover button for checkout, and when?*

**Answer:** Indira, as incident commander, with Mahesh informed, against criteria agreed in advance: the primary region's checkout error rate above a threshold for a set time, Azure Service Health confirming a regional issue, and the database failover group showing the secondary is healthy. Automatic failover for stateless routing at Front Door; human decision for the database, because a false failover of a single-writer store can lose data.

**Interviewer follow-up:** *How do you keep the warm cluster from drifting?*

**Answer:** Same repository, same Flux Kustomizations with a region overlay, same Fleet update run (Q49), and a weekly synthetic transaction through the secondary's Gateway directly. Drift shows up as a failed synthetic or a Flux reconciliation error, long before a real failover.

---

### Q49. CloudCart now has five clusters: dev, staging, two production regions and a data cluster. When does Azure Kubernetes Fleet Manager earn its place, and what does it do?

**Short answer:** Fleet Manager earns its place when **coordinating changes across clusters** becomes the job: upgrades in a safe order, the same baseline resources on every cluster, and one view of versions. Its **update runs** (GA) apply Kubernetes and node image upgrades across member clusters in **stages and groups** with waits between them, driven by reusable **update strategies**. Its **resource placement** (GA with v1 APIs since 2026-07-28) propagates Kubernetes resources from a hub to selected members. Arc-enabled member clusters are GA too. It complements GitOps rather than replacing it: Flux delivers what's in Git; Fleet orders and places.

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

*An update strategy encodes CloudCart's upgrade order once. Every Kubernetes or node image update then follows it.*

What it gives you:

- **Update runs.** A run takes a target (a Kubernetes version, or node images only) and an update strategy (stages, groups within stages, waits after each stage). You can stop, start and inspect runs. A setting for how many member failures a run tolerates is in preview as of July 2026; check its status before relying on it.
- **Resource placement.** You define resources on the hub and a placement policy that selects members by name or label. CloudCart uses it for the platform baseline: namespaces, quotas, LimitRanges, default-deny network policies and PSA labels, so every cluster starts identical.
- **One inventory.** Versions, node images and placement status across members.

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

When it isn't worth it: one or two clusters with a simple upgrade order. A runbook and the AKS maintenance configuration are enough.

**What great candidates add:**
- They split responsibilities cleanly: **Flux** reconciles application and platform manifests per cluster; **Fleet** orders upgrades and places baseline resources. Using both for the same object is a recipe for fights.
- They keep stage waits long enough to see real traffic (a weekday cycle in staging), not just "pods are Ready".
- They mention that Arc-enabled clusters can join, so on-premises or other-cloud clusters can follow the same upgrade discipline.

**Red flags:**
- "Fleet Manager replaces GitOps."
- Upgrading all production regions in one stage.

**Interviewer follow-up:** *A stage fails halfway through an update run. What happens, and what do you do?*

**Answer:** The run stops at that stage, so later stages don't proceed. I treat it like any failed upgrade: check which member and node failed and why (often a PDB or quota, as in Q45), fix the cause, then resume or start a new run. Because production stages come last and separately, a failure in staging protects production by design.

**Interviewer follow-up:** *Why not put every application on the hub and place it everywhere?*

**Answer:** Because application rollout needs per-cluster progressive delivery, health checks and region-specific config, which GitOps with Kustomize overlays and Argo Rollouts already does well. Placement shines for uniform baselines. Centralising every app on one hub also makes the hub a single point of failure for deployments.

---

### Q50. "If `aks-cloudcart-prod-uks` disappeared right now, how long until checkout works again?" Design the GitOps-driven rebuild and prove the number.

**Short answer:** The cluster should be **cattle**: everything needed to rebuild it lives in **IaC** (the cluster, pools, identities, federated credentials, DNS, Gateway) and **Git** (every Kubernetes object, layered with Flux dependencies), images live in a geo-replicated registry, secrets come from Key Vault, and state lives outside the cluster. Then the rebuild is "run the pipeline, wait for Flux", and you **measure** it in a game day. CloudCart's measured number was about 70 minutes on the first drill and about 35 after fixing what the drill found.

**Full answer:**

The bootstrap order matters, because Kubernetes objects depend on each other: CRDs before custom resources, policy engines before workloads, the Gateway before routes.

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

What the first game day found (each one added minutes):

- **Federated credentials.** The new cluster's OIDC issuer URL was different, and three identities were missed, so their pods got 401s. Fix: the IaC creates credentials from the cluster output for every identity in a list.
- **An admission webhook ordering trap.** A policy webhook with `failurePolicy: Fail` registered before its pods were running, so it blocked every other object for 12 minutes. Fix: the webhook and its pods in the same layer, with health checks before the next layer.
- **Quota.** The region's vCPU quota for the SKU NAP chose was too low for full production scale. Fix: quota requests as part of capacity planning, checked by a script.
- **Hand-made objects.** Two ConfigMaps existed only in the live cluster, created by hand during an incident in month 6. Fix: Flux `prune: true` everywhere, and an alert on objects without Flux labels.
- **The Gateway's address** changed, so the Front Door origin needed updating. Fix: the pipeline updates it from the cluster output.

The search index (Q51) was rebuilt in parallel and wasn't on the checkout critical path, by design.

**What great candidates add:**
- They define the RTO as **measured**, with the drill repeated quarterly, and track it like a performance metric.
- They treat any object that isn't in Git as a bug.
- They know the Argo CD extension exists as an alternative to Flux on AKS, and hedge its exact GA date.

**Red flags:**
- "We have backups of etcd." On AKS, the control plane is managed; your recovery story is Git plus external state, and cluster backup tools are for persistent volumes and stray objects.
- An RTO number that's never been tested.

**Interviewer follow-up:** *What's the one thing most likely to make the rebuild fail?*

**Answer:** Something that only exists in the live cluster: a hand-applied object, a secret created with `kubectl`, a CRD installed by someone during an incident. That's why the rebuild drill is really an audit of Git's completeness.

**Interviewer follow-up:** *Would you use a cluster backup tool too?*

**Answer:** For persistent volumes and as a safety net, yes (Azure Backup for AKS, built on Velero; check the current docs for vault and cross-region options). Not as the primary recovery path for stateless workloads: restoring old object definitions brings back old mistakes. Git is the source of truth for configuration; backups are for data.

---

### Q51. The search index runs as a StatefulSet on Premium SSD disks. Design its disaster recovery, and tell me when stateful workloads shouldn't be on AKS at all.

**Short answer:** First classify the state: is it **authoritative** (the only copy) or **derived** (rebuildable from a source of truth)? CloudCart's search index is derived from the catalogue database, so its DR is a **rebuild plus a recent snapshot** to cut rebuild time, not synchronous replication. Within a region, use **ZRS disks** or replica-level redundancy across zones so a zone failure doesn't strand a volume. Across regions, either rebuild in the secondary or restore from snapshots copied there. Authoritative state (orders, payments) belongs in **managed database services** with geo-replication, not in StatefulSets.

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

*Most "we need StatefulSets in two regions" conversations end at the managed-service box.*

For the search index:

- **Zone failure.** The month 6 lesson from [Chapter 7](#k8s-stateful-storage): an LRS Azure Disk is pinned to one zone, so a pod can't follow it elsewhere. CloudCart now runs three replicas spread one per zone, each on its own ZRS disk with `Retain`, so the index survives a zone and a stuck replica can move. ZRS also suits single-replica cases (check performance and SKU support for your disk type).
- **Region failure.** The index is rebuilt in the secondary from the catalogue database. A full rebuild took about 90 minutes, longer than the 15-minute browse RPO allowed. So a nightly snapshot of one replica's disk is copied to the secondary region, and a rebuild there starts from the snapshot and catches up from the catalogue's change feed: about 20 minutes.
- **Corruption.** The most likely "disaster" isn't a region; it's a bad deploy that corrupts the index. Snapshots plus the rebuild path cover that too.

```bash
# Nightly: incremental snapshot of one replica's disk, copied to the secondary region (shape only).
az snapshot create -g rg-cloudcart-backup -n snap-search-0-$(date +%Y%m%d) \
  --source "$SEARCH_DISK_ID" --incremental true
az snapshot create -g rg-cloudcart-dr-data -n snap-search-0-$(date +%Y%m%d)-dr \
  --source "$SNAPSHOT_ID" --incremental true --location "$SECONDARY_REGION" --copy-start true
```

And the RabbitMQ from Chapter 7? It became Service Bus, which made its DR story Azure's problem, with a geo-recovery configuration CloudCart tests twice a year.

When stateful workloads shouldn't be on AKS: when they're authoritative and a managed service fits (Azure SQL, Cosmos DB, Azure Database for PostgreSQL, Service Bus, Azure AI Search), when nobody on the team can operate the engine's own replication and recovery under pressure, or when the RPO is near zero across regions. Run databases on Kubernetes only with an operator you trust, a team that knows the engine, and DR you've drilled.

**What great candidates add:**
- They ask "derived or authoritative?" before anything else.
- They plan for **logical corruption**, not just infrastructure failure.
- They check reclaim policies: `Retain` on important PVs, and a cleanup process so retained disks don't become orphaned cost (Q53).

**Red flags:**
- Synchronous cross-region replication of a derived index.
- "The disk is LRS, so it's replicated" (three copies in one zone don't survive a zone outage).

**Interviewer follow-up:** *Why not use an operator that replicates the index across regions?*

**Answer:** It's possible, but it brings cross-region latency into indexing, operator upgrades into the critical path, and a much harder failure mode (split brain across regions) for data we can rebuild. The rebuild-plus-snapshot design is simpler and meets the RPO.

**Interviewer follow-up:** *What would make you move search off AKS entirely?*

**Answer:** If a managed search service meets the feature and relevance needs, the team would lose a StatefulSet, disks, snapshots and engine upgrades for a monthly bill. I'd run a short spike comparing relevance and cost. The decision rule is the same as [Chapter 11](#k8s-aks-vs-aca)'s: AKS only on a hard requirement.

---

## Part D · The platform at scale

### Q52. At 02:00, new pods stay `Pending` with "failed to allocate IP" while nodes have plenty of CPU. Explain the IP maths, and design addressing for CloudCart's next three years.

**Short answer:** With **flat Azure CNI**, every pod gets a VNet IP, and each node **pre-allocates** IPs for its maximum pod count when it joins. CloudCart's original `snet-aks` subnet was a /24: 251 usable addresses after Azure's five reserved, divided by 31 per node (30 pods plus the node), is **8 nodes**, surge nodes included. At 02:00 on a Saturday the cluster autoscaler tried to add a ninth node for the nightly price import, and the node-image upgrade needed a surge node; neither could get addresses. The fix is **Azure CNI Overlay** (pods get addresses from a private pod CIDR that doesn't consume VNet space; only nodes do) with **Cilium**, plus an addressing plan that counts every consumer of VNet IPs: nodes, surge, internal load balancers, private endpoints, gateways and ACA environments.

**Full answer:**

```mermaid
pie title Where snet-aks's 251 usable IPs went on flat Azure CNI
  "8 nodes, 1 IP each" : 8
  "Pre-allocated pod IPs, 30 per node" : 240
  "Internal load balancer front end" : 1
  "Free, too few for a ninth node" : 2
```

*Pre-allocation means IPs are reserved whether pods use them or not. The subnet was "full" with 109 of its 240 pod slots empty.*

The models compared:

| Model | Pod IPs come from | VNet IPs used per node | Pods per node ceiling | Notes |
|---|---|---|---|---|
| kubenet | Private pod CIDR, routed with UDRs | 1 | Limited | **Retires 2028-03-31**; migrate |
| Flat Azure CNI | Node subnet, pre-allocated | max pods + 1 | Configurable | Pods routable in the VNet; burns IPs |
| Azure CNI with a pod subnet (dynamic allocation) | Separate pod subnet, allocated in blocks | 1 in the node subnet | Configurable | Pods routable in the VNet; better use of space |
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

*With Overlay, pod growth no longer touches the VNet. Pod and Service CIDRs must not overlap with anything the cluster routes to, including peered and on-premises ranges.*

The three-year plan Govind and you wrote:

- **Nodes:** a /22 node subnet gives about 1,000 node IPs, enough for NAP growth and 33 per cent surge.
- **Pods:** the `10.244.0.0/16` Overlay pod CIDR gives room for 256 nodes at /24 each, far above the 44-node peak. The pod CIDR can be reused across clusters, because it isn't routed outside each cluster, so growth past that means another cluster, not a bigger range.
- **Everything else:** separate subnets for private endpoints, internal load balancers and gateways, and the ACA environment (sized from the current docs, with room for a second environment).
- **Egress:** all of it through the hub firewall, so SNAT port capacity is planned once (see [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access)).

**What great candidates add:**
- They remember that **upgrade surge** needs IPs too, so a "full" subnet also blocks upgrades (Q44).
- They know Overlay pods aren't directly reachable from the VNet, so anything that needed to call pod IPs from outside (some legacy monitoring) must go through Services or ingress.
- They link IP planning to the enterprise IPAM, as in [CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo).

**Red flags:**
- "Use a bigger subnet" with no model of who consumes IPs.
- Choosing a pod CIDR that overlaps with on-premises ranges.

**Interviewer follow-up:** *Can you move an existing flat Azure CNI cluster to Overlay without rebuilding it?*

**Answer:** AKS supports an in-place update to Overlay for Azure CNI clusters, with prerequisites and a rolling reimage of nodes; check the current docs for supported source configurations. I'd still rehearse it on a copy of production and plan a blue-green cluster (Q46) as the fallback, because it changes how every pod is addressed.

**Interviewer follow-up:** *What else runs out besides IPs?*

**Answer:** SNAT ports on egress (many outbound connections to one partner IP), conntrack table entries on busy nodes, the per-node pod limit, and subscription vCPU quota for the SKUs NAP picks. Each needs its own metric and alert.

---

### Q53. The finance partner forwards an invoice: AKS-related spend went from about £42,000 to about £79,000 (illustrative) in one month. Find the money.

**Short answer:** Break the bill down by **meter and by owner** before guessing. Kubernetes cost blow-ups usually come from a handful of causes: **inflated requests** making NAP or the autoscaler buy nodes nobody uses, an autoscaler **stuck at maximum**, **log ingestion**, **orphaned disks and IPs**, GPU or large nodes that never scale down, and **cross-zone or egress traffic**. Fix each with a guardrail, then make cost visible per namespace so teams see their own numbers.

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

- **KEDA stuck at max.** A malformed promotional message type couldn't be processed; `order-worker` abandoned it and it went back to the queue. KEDA saw a backlog that never fell and held 500 replicas; NAP held the nodes. Fix: max delivery count and dead-lettering on the `orders` queue, an alert on "at max replicas for more than 30 minutes", and a lower `maxReplicaCount` outside sale windows.
- **Inflated requests.** Twelve services requested 2 vCPU "to be safe" while using 0.3. NAP did exactly what it was told and bought capacity for the requests. Fix: VPA recommendations reviewed weekly, applied through Git.
- **Logs.** A debug log level left on in `catalog-api` sent tens of GB a day to analytics-tier tables. Fix: log levels in config with expiry, data collection rules that filter noisy namespaces, and cheaper table plans for verbose logs where queries allow (check the current Log Analytics table plans).
- **GPU minimum.** The data team's GPU pool had a minimum node count of 1, idle most of the month. Fix: minimum 0, and a conversation about ACA serverless GPU for the bursty inference ([Chapter 11](#k8s-aks-vs-aca)).
- **Orphans.** PersistentVolumes with `Retain` outlived their StatefulSets. Fix: a weekly orphan report and owner tags.

```bash
# Requests versus usage per namespace: the gap is money.
kubectl top pods -A --sum=true | head
kubectl get pods -A -o custom-columns=NS:.metadata.namespace,CPU_REQ:.spec.containers[*].resources.requests.cpu | head -40

# Which ScaledObjects sit at their maximum right now?
kubectl get scaledobject -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,MAX:.spec.maxReplicaCount

# Released persistent volumes nobody claims.
kubectl get pv | grep Released
```

Visibility, so it doesn't recur: AKS cost analysis (an add-on that splits cluster cost by namespace and workload; check its current status) or OpenCost, budgets and anomaly alerts per subscription, and a monthly showback per team. The broader discipline is in [Budgets, anomaly alerts and tagging: making cost visible](#az-cost/h-budgets-anomaly-alerts-and-tagging-making-cost-visible).

**What great candidates add:**
- They know the autoscalers buy capacity for **requests, not usage**, so requests are the cost lever.
- They tie each fix to an **alert or policy**, not a one-off clean-up.
- They consider commitments (reservations or a savings plan) only after right-sizing, so you don't commit to waste.

**Red flags:**
- "Switch to spot nodes" as the first answer, with no diagnosis.
- Cutting the platform's observability to save money without asking what it's for.

**Interviewer follow-up:** *Where do spot nodes fit?*

**Answer:** For interruptible work: the `batch` pool, CI runners and some KEDA queue consumers that checkpoint, with taints so only tolerant workloads land there and a fallback to regular capacity. Never for checkout or anything with a PDB that expects calm evictions; spot evictions come with very short notice.

**Interviewer follow-up:** *How do you stop a KEDA scaler from ever doing this again?*

**Answer:** Set a `maxReplicaCount` that the downstream database can survive, use `fallback` settings for when the metric source fails, dead-letter poison messages, and alert on time at maximum. Scaling on backlog is only safe when the backlog can actually drain.

---

### Q54. Five product squads, a data team and the platform team share CloudCart's clusters. Namespaces or separate clusters per team? Design the tenancy model.

**Short answer:** Decide from the **threat model and the blast radius**, not from org charts. CloudCart's tenants are trusted internal teams, so **namespaces as soft tenancy** are right for most: namespace per team or domain, Entra groups with namespace-scoped RBAC, ResourceQuota and LimitRange, default-deny network policy, PSA `restricted`, separate node pools with taints for noisy or sensitive workloads. Use **separate clusters** for hard boundaries: different compliance scope, hostile or customer-supplied code, different upgrade cadences that can't be reconciled, or a blast radius the business won't share. And remember that ACA environments are a third option for teams that don't need Kubernetes at all.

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

*Placements are judgement calls. Namespaces share a control plane, a kernel per node and a CNI; clusters share almost nothing but cost far more to run.*

The controls that make a namespace a tenant at CloudCart (delivered by the vending template from [Chapter 11](#k8s-aks-vs-aca)'s story):

| Layer | Control | What it stops |
|---|---|---|
| Identity | Entra group bound to `edit` in one namespace, no cluster roles | Teams changing each other's workloads |
| Compute | ResourceQuota, LimitRange, PriorityClasses | One team starving the cluster |
| Network | Cilium default deny, explicit allows, FQDN egress rules | Lateral movement, data exfiltration |
| Workload | PSA `restricted`, signed images from `crcloudcart` only | Privileged containers, untrusted images |
| Nodes | Taints for `batch` and GPU pools | Noisy neighbours on shared nodes |
| Cost | Namespace labels feeding showback | "Nobody owns this bill" |

What namespaces **don't** isolate: the kernel (a container breakout reaches every pod on that node), cluster-scoped resources (CRDs, admission webhooks, the CNI itself), the API server's capacity, and the upgrade schedule. That's the line. When a tenant needs isolation beyond it, give it a node pool with taints, a sandboxed runtime (AKS pod sandboxing; check its current status), or its own cluster.

**What great candidates add:**
- They write down **who the adversary is**. Internal teams making mistakes need soft tenancy; customer-supplied code needs hard tenancy.
- They count the **operational cost** of clusters per team: each one needs upgrades, policy, monitoring and an on-call owner.
- They notice that CRDs are cluster-wide, so two teams wanting different versions of the same operator is a real reason to split.

**Red flags:**
- "One cluster per team for independence" with no plan for who upgrades them (see Q46's warm cluster drift problem, times ten).
- Namespaces with no quotas or network policy, called "multi-tenant".

**Interviewer follow-up:** *The data team wants cluster-admin to install their operators. What do you do?*

**Answer:** Not cluster-admin on the shared cluster. Either the platform team installs and owns the operator (if it's widely useful), or the data team gets its own cluster with its own on-call ownership. Cluster-admin for one team means every other team's isolation depends on that team's care.

**Interviewer follow-up:** *How do you stop one team's runaway Deployment from affecting others?*

**Answer:** ResourceQuota caps the namespace, LimitRange stops unbounded pods, PriorityClasses make sure platform and checkout pods win under pressure, and node pools with taints keep batch work away from latency-critical services. Then alerts on quota usage so teams see it coming.

---

### Q55. Mahesh asks: "Should CloudCart standardise on AKS or Azure Container Apps for the whole organisation?" Give the principal answer.

**Short answer:** Don't standardise the **compute**. Standardise the **foundations** and the **rules**. Use ACA as the default for stateless services, workers and jobs whose teams don't need Kubernetes; use AKS where a written hard requirement exists (the Kubernetes API, CRDs and operators, DaemonSets, privileged or host access, per-replica block storage, Windows, pod-level network policy, deep GPU control) or where large steady load makes packed nodes cheaper. Share the VNet design, registry, identity model, Key Vault, observability backend and Git across both. Measure the outcome with time to first deploy, cost per workload, incidents per platform and platform-team load.

**Full answer:**

This is [Chapter 11](#k8s-aks-vs-aca)'s debate, asked as an org design question. The principal answer has four parts.

**1. Reframe.** "Which platform?" is the wrong question. The useful questions are: what do our workloads actually need, what can our teams safely operate, and what does each option cost in money and people? CloudCart's month 10 debate found the bottleneck was onboarding, not Kubernetes itself.

**2. Rules a team lead can apply alone.**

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

**3. The platform as a product.** Two paved roads, one team owning both: an ACA template and an AKS namespace template, each with identity, secrets, telemetry and deployment pre-wired. Graduation in either direction is a reviewed, one-page decision.

**4. How we'll know it worked.**

| Metric | Target trend |
|---|---|
| Time from "new service" to first production deploy | Days, not weeks |
| Platform tickets per new service | Falling |
| Cost per replica unit on each platform, quarterly | Stable or falling |
| Incidents caused by platform differences | Near zero |
| Services on AKS without a recorded hard requirement | Zero |

**What great candidates add:**
- They say what would change the answer: a mandated multi-cloud strategy, a much smaller company with no platform team (ACA only), or an estate where nearly everything has hard requirements (AKS only).
- They name the **real risk**: two sets of foundations, not two compute platforms.
- They link to the Services track's org-level answer, [Q51](#services-interview-principal/h-q51-for-the-whole-organisation-would-you-standardise-on-azure-container-apps-or-aks), and are consistent with it.

**Red flags:**
- "Kubernetes everywhere, it's the industry standard."
- "ACA everywhere, Kubernetes is too hard" without checking for hard requirements.
- No rules, just "it depends".

**Interviewer follow-up:** *Sarita worries ACA teams will escape the security controls. How do you answer her?*

**Answer:** By making the ACA landing zone carry equivalent controls by default: internal environments only, egress through the firewall, images only from `crcloudcart`, managed identities only, and Azure Policy that denies public ingress without restrictions. Then Shekhar runs the same pen-test checklist against both platforms twice a year. Equivalent outcomes, different mechanisms.

**Interviewer follow-up:** *Two years from now, 70 per cent of workloads are on ACA. Was the AKS investment wasted?*

**Answer:** No, if the remaining 30 per cent are the ones with hard requirements, which are usually the most important and the most demanding. A smaller, well-run AKS estate is a good outcome. It would be a problem only if we kept AKS capacity and people sized for workloads that left.

---

## Part E · Live architecture round

### Q56. You have 45 minutes and a whiteboard. CloudCart will triple to 120 engineers, launch in two EU countries and add an AI recommendations product over three years. Design the container platform.

**Short answer:** Clarify the constraints first (data residency, RTO and RPO per capability, team skills, budget). Then: two production regions for the UK (active-active for browse and basket, active-passive for checkout) plus an EU region for EU customer data; AKS for the core commerce estate and platform tooling, managed by Fleet Manager with GitOps; ACA as the default for new squads' stateless services and jobs, including serverless GPU for bursty inference; shared foundations (hub-and-spoke per region, one registry geo-replicated, managed identities, Key Vault, one observability backend); Gateway API at the cluster edge behind Front Door with WAF; and an operating model: a platform team of about eight running two paved roads, with measured upgrade cadence, DR drills and cost showback.

**Full answer:**

A strong candidate spends the first five minutes asking, not drawing: Which data must stay in the EU? What's the RTO for checkout? How many of the new engineers know Kubernetes? What's the budget envelope? Is there any multi-cloud requirement? Then structures the answer:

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

The roadmap, so the interviewer sees sequencing, not just a target picture:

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

- **Data drives regions.** EU customer data lives in the EU region; the UK clusters don't need to read it synchronously. Each region has its own clusters and ACA environments, built from the same Git with overlays.
- **Two paved roads, one team.** A new squad picks a template, not a platform philosophy. Graduation in either direction is cheap because foundations are shared.
- **AI workloads follow the same rules.** Bursty inference starts on ACA serverless GPU; custom training with drivers and scheduling needs goes to an AKS GPU pool; model endpoints are services like any other, with identities, quotas and telemetry. Agent workloads on AKS follow the same identity and network rules.
- **Upgrades are a pipeline, not an event.** Fleet update runs in stages, node images weekly, minor versions on a cadence with a staging soak, and blue-green only for risky foundation changes.
- **Security is uniform.** Workload identity everywhere, signed images, Defender for Containers on AKS (check current pricing), Azure Policy on both platforms, default-deny networking on AKS and trust-zone environments on ACA.
- **Costs are owned.** Showback per namespace and per ACA app, a quarterly cost model rerun for the largest workloads, commitments after right-sizing.
- **People.** Platform team of around eight for this scale (an illustrative estimate), on-call shared with SRE, and a Kubernetes learning path only for the teams whose workloads need it.

**What great candidates add:**
- They say what they'd **not** build yet: a service mesh across all services, multi-cloud, or a cluster per team.
- They give a **failure story**: "if the UK South region fails during a sale, here's what customers see, minute by minute".
- They time-box: the last five minutes summarise decisions, risks and what they'd validate first.

**Red flags:**
- Drawing boxes for 40 minutes with no questions.
- One giant cluster for everything in all regions.
- No mention of data residency, DR drills or who runs it.

**Interviewer follow-up:** *Which single decision here is hardest to reverse?*

**Answer:** The data placement per region, because moving customer data later involves legal review, migration and dual running. Compute choices are cheap to change by comparison, especially with shared foundations. So that's where I'd spend the most design time and get legal and the data owners to sign off.

**Interviewer follow-up:** *What would you validate in the first month?*

**Answer:** The ACA landing zone against Shekhar's checklist, a measured cluster rebuild from Git (Q50), the cost model for the five largest workloads, and EU data residency requirements per capability with legal. Each result could change the plan, so they go first.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| What is `CrashLoopBackOff`? | The kubelet waiting, with growing delays, before restarting a container that keeps exiting |
| Exit code 137? | SIGKILL: the OOM killer (reason `OOMKilled`) or the kubelet after a grace period |
| OOMKilled vs Evicted? | OOMKilled: the kernel, at the container limit. Evicted: the kubelet, under node pressure |
| Why request equal to limit for memory? | Guaranteed memory, no overcommit surprises, predictable OOM behaviour |
| Default toleration before pods leave a NotReady node? | 300 seconds, unless the pod sets its own |
| Why don't StatefulSet pods move off a dead node? | Kubernetes can't rule out two writers on one volume |
| What does `ndots:5` do? | Short names try every search domain first, multiplying DNS queries |
| Exactly 5-second DNS spikes? | Resolver timeouts, often from the UDP conntrack race |
| Does readiness control pod removal? | No. It controls entry. Removal starts with deletion |
| Fix for 502s during rollouts? | `preStop` sleep, longer grace period, graceful drain, keep-alive longer than the proxy's |
| Why not `exec sleep` in preStop on chiseled images? | No `sleep` binary; use the native `sleep` action |
| 502 vs 503 at the proxy? | NGINX and Application Gateway: 502. Envoy: usually 503 with `UC` or `UF` flags |
| Can AKS skip minor versions? | No, not on a supported cluster |
| PDB deadlock fix? | 2+ replicas with `maxUnavailable: 1`, spread, `unhealthyPodEvictionPolicy: AlwaysAllow` |
| What do PDBs not protect against? | Involuntary disruptions such as node crashes |
| Managed NGINX on AKS patched until? | 2026-11-30, now past |
| Successor on AKS? | App routing Gateway API on Istio plus managed Gateway API CRDs |
| First thing to do in a blue-green cluster build? | Federated credentials for the new OIDC issuer |
| Fleet Manager update runs? | Staged, ordered upgrades across member clusters |
| Fleet resource placement GA date? | 2026-07-28, v1 APIs |
| kubenet retirement? | 2028-03-31; migrate to Azure CNI Overlay |
| Pods per node ceiling on Overlay? | 250 |
| Autoscalers buy capacity for? | Requests, not usage |
| Namespaces don't isolate? | The kernel, cluster-scoped resources, API capacity and upgrade timing |
| AKS or ACA by default for a stateless API? | ACA, unless a written hard requirement says AKS |

## Questions to ask your interviewer

- "How long does it take a new team to get its first service into production today, and where does the time go?"
- "When did you last rebuild a production cluster from Git, and how long did it take?"
- "How far behind the latest supported Kubernetes version are your clusters, and what's blocking the next upgrade?"
- "What was your last platform-caused incident, and what changed afterwards?"
- "How do you decide between AKS and Container Apps for a new workload? Is it written down?"
- "Who owns cost for each cluster and namespace?"

## Where to go next

| If you want to | Read |
|---|---|
| Rebuild the basics fast | [The CloudCart story](#k8s-story) and the [cheat sheet](#k8s-cheatsheet) |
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

SLO-based alerting for the forensics in Part A is covered in the [Observability and SRE track](#sre-story).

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
