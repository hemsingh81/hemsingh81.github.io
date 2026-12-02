---
title: Interview bank · Tier 1, containers, pods, services, probes and resources
track: Kubernetes and AKS
date: 2026-12-02
summary: Sixteen foundation Kubernetes questions, from what a container really is, namespaces, cgroups and image layers to pods, workload controllers, Service types, probes, requests, limits, QoS, ConfigMaps, Secrets, labels, namespaces, kubectl debugging, the pod status decoder and the control plane, each with a CloudCart answer and 3 a.m. follow-ups.
---

## In short

This is part 1 of the Kubernetes and AKS interview bank: **Q1–Q16, the foundations**. Every platform interview starts here, and plenty of them end here. A staff interviewer will happily spend fifteen minutes on "what's the difference between a request and a limit?" because the answer tells them whether you have ever been paged for an `OOMKilled` pod, or only read about one.

The questions cover:

- **containers**: container vs VM, Linux namespaces and cgroups, and image layers;
- **workloads**: pod vs container, and Deployment vs ReplicaSet vs StatefulSet vs DaemonSet vs Job;
- **traffic**: the Service types, labels and selectors, and Kubernetes namespaces;
- **health and resources**: the three probes, requests vs limits, and QoS classes;
- **config**: ConfigMap vs Secret;
- **operations**: kubectl debugging, the pod status decoder, the control plane components, and what really happens after `kubectl apply`.

Every full answer is anchored in **CloudCart**, the UK and EU grocery marketplace whose 30 .NET and Node.js services moved off overloaded VMs onto `aks-cloudcart-prod-uks`. If you haven't met the team, read [the CloudCart story](#k8s-story) first.

> **Aha!** Tier 1 questions are not easy questions. They're *floor* questions. "A container is a lightweight VM" is a fine sentence for a recruiter. For a platform interviewer, it's the sentence that ends the interview, because everything you'll say later about security, limits and noisy neighbours depends on knowing that a container is **a normal Linux process with a restricted view of the machine**.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Mechanism** | You say what Linux or the kubelet actually does: the cgroup file written, the iptables rule added, the signal sent. |
| **Failure thinking** | You volunteer how it breaks at 3 a.m. before they ask. |
| **Proportionality** | You know which defaults are fine and which ones bite. |
| **Platform fluency** | You can name the AKS setting, the `kubectl` command and the field in the YAML. |
| **Honesty** | You say "check the current docs" for numbers that move between versions, instead of guessing. |

### The answer framework

Use the same five beats for almost every question:

```mermaid
flowchart TB
  O["1 · One sentence<br/>The short answer, in under 20 seconds"]
  M["2 · Mechanism<br/>What Linux and Kubernetes really do"]
  F["3 · Failure<br/>How it breaks, and the symptom you would see"]
  Y["4 · YAML or command<br/>The exact field, flag or kubectl call"]
  A["5 · AKS lens<br/>What Azure runs for you, and what you still own"]
  O --> M --> F --> Y --> A
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q16 | Containers, pods, Services, probes, resources and the control plane |
| [Tier 2](#k8s-interview-tier2) | Q17–Q38 | CNI, Gateway API, Workload ID, Key Vault CSI, policies, KEDA, NAP and GitOps |
| [Tier 3](#k8s-interview-tier3) | Q39–Q56 | Forensics, zero-downtime upgrades, multi-cluster DR and AKS vs ACA |

```mermaid
quadrantChart
  title Where CloudCart's Tier 1 gaps sat in week 1
  x-axis Rarely bites --> Bites every week
  y-axis Low blast radius --> Takes the site down
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Note it
  quadrant-4 Hygiene
  Liveness probe checks the DB: [0.70, 0.95]
  No memory limits: [0.80, 0.78]
  CPU limits on APIs: [0.75, 0.45]
  1.2 GB images: [0.85, 0.40]
  Root in the container: [0.40, 0.80]
  Secrets in Git: [0.30, 0.85]
  Wrong Service selector: [0.35, 0.65]
  No namespaces: [0.60, 0.30]
```

Keep the [AKS and kubectl cheat sheet](#k8s-cheatsheet) open while you practise.

> **Try this yourself:** cover the full answer, read only the question and say your answer out loud with a timer. Aim for 30 seconds on the short version and 3 minutes on the full one. Then answer the follow-ups before you read them. The follow-ups are the real interview.

---

## Containers and images

### Q1. What is the difference between a container and a virtual machine?

**Short answer:** A virtual machine virtualises **hardware**: a hypervisor gives each VM its own virtual CPU, memory and disk, and each VM boots **its own kernel**. A container virtualises **the operating system view**: it's an ordinary Linux process on the host, sharing the host's kernel, which the kernel fences in with **namespaces** (what it can see) and **cgroups** (what it can use). So containers start in milliseconds and pack densely, but the isolation boundary is the shared kernel, which is weaker than a hypervisor.

**Full answer:**

The analogy: a VM is a **detached house**. It has its own foundations, plumbing and front door. A container is a **flat in a block**. It has its own front door and its own meter, but it shares the building's foundations and pipes with every other flat. A fire in one house rarely spreads. A burst pipe in the block can flood several flats.

```mermaid
flowchart TB
  subgraph VMs["Virtual machines"]
    direction TB
    H1["Hardware"] --> HV["Hypervisor"]
    HV --> G1["Guest kernel 1<br/>plus full OS"]
    HV --> G2["Guest kernel 2<br/>plus full OS"]
    G1 --> A1["basket-api"]
    G2 --> A2["catalog-api"]
  end
  subgraph CTs["Containers on one AKS node"]
    direction TB
    H2["Hardware or VM"] --> K["One shared Linux kernel"]
    K --> C1["basket-api process<br/>own namespaces and cgroup"]
    K --> C2["catalog-api process<br/>own namespaces and cgroup"]
    K --> C3["order-worker process<br/>own namespaces and cgroup"]
  end
```

| | Virtual machine | Container |
|---|---|---|
| What's virtualised | Hardware | The OS view: process tree, network, mounts, hostname |
| Kernel | One per VM | Shared with the host |
| Start time | Tens of seconds to minutes | Milliseconds to seconds, mostly image pull |
| Density | Tens per host | Hundreds per host |
| Isolation boundary | Hypervisor | Kernel features: namespaces, cgroups, seccomp, capabilities, LSMs |
| Typical escape | Rare hypervisor bugs | Kernel bugs, privileged containers, mounted host paths, root without user namespaces |
| Patching | Patch every guest OS | Patch the host kernel once, rebuild images for userland |

**CloudCart's week-1 crisis:** the team treated containers like VMs. Images carried SSH servers and a full SDK, at 1.2 GB each. Then a developer's shell inside `order-worker` turned out to be running as **UID 0**, and Shekhar posted "possible container breakout" in the platform channel. It wasn't a breakout. It was **root in the container**, which, without user namespaces, is UID 0 on the host kernel, fenced only by namespaces, dropped capabilities and seccomp. Not a breach, but one kernel bug or one `privileged: true` away from one. The fix was a non-root chiseled image and a `securityContext` (see Q3 and [Chapter 1](#k8s-containers)).

On AKS, every node is itself an Azure VM. So you get **both** layers: a hypervisor between CloudCart's nodes and other Azure customers, and a shared kernel between CloudCart's own pods on a node.

> 🔗 **Deep dive:** the gentle version, with the shipping-container analogy, is in [Services: Containers 101](#services-compute/h-containers-101-the-shipping-container-of-software) and [Services Q15](#services-interview-junior/h-q15-containers-vs-virtual-machines-what-s-the-difference). This page goes one level lower.

**What great candidates add:**
- When the shared kernel isn't enough (untrusted code, multi-tenant build agents), you add a **sandbox**: gVisor, or Kata Containers, which runs each pod in a lightweight VM. AKS offers a Kata-based **Pod Sandboxing** option; check the current docs for its status and supported node OS.
- Windows containers also share a kernel, the **Windows** one. A Windows container can't run on a Linux node, which is why AKS needs separate Windows node pools.
- Containers don't make "works on my machine" vanish completely: the **kernel version** and cgroup version still come from the node. A Node.js app that reads cgroup v1 files breaks on a cgroup v2 node.

**Red flags:**
- "A container is a lightweight VM."
- "Containers are secure by default because they're isolated."
- "We SSH into the container to fix things."

**Interviewer follow-up:** *It's 3 a.m. and a security scanner reports "container breakout on node 4". What do you check first?*

**Answer:** Whether it's a real escape or "root in the container". I'd run `kubectl get pod <pod> -o jsonpath='{.spec.containers[*].securityContext}'` and `kubectl get pod <pod> -o yaml` to look for `privileged: true`, `hostPID`, `hostNetwork`, `hostPath` mounts and added capabilities such as `SYS_ADMIN`. Any of those turns "root in a container" into "root on the node". Then I'd check Defender for Containers runtime alerts for real escape signals: processes in the host PID namespace, writes to host paths. If it's just UID 0 with default capabilities, it's a P2 hygiene finding, not a breach. If it's privileged with a host mount, I'd cordon the node, keep it for forensics rather than deleting it, and rotate whatever that node's identity could reach.

**Interviewer follow-up:** *Why does a container start in a second when a VM takes a minute?*

**Answer:** Because nothing boots. Starting a container is `clone()` with new namespace flags, writing some cgroup files, mounting an overlay filesystem and `exec()`-ing the entry point. The kernel is already running. The slow part on AKS is almost always the **image pull**, which is why CloudCart's 1.2 GB images made scale-out take minutes during week 1, and why image size is a scaling concern, not just a storage one.

---

### Q2. Which Linux features make a container? Explain namespaces and cgroups.

**Short answer:** **Namespaces** control what a process can **see**. Each namespace type gives the process its own private copy of one global resource: PID (process tree), network (interfaces, IPs, routes, ports), mount (filesystem tree), UTS (hostname), IPC, user (UID mapping), cgroup and time. **Control groups (cgroups)**, now cgroup v2 on current AKS node images, control what a process can **use**: CPU weight and quota, memory maximum, PIDs and I/O. Add **capabilities**, **seccomp** and an LSM such as AppArmor or SELinux to limit what it can **do**, and an overlay filesystem for its root, and you have a container.

**Full answer:**

The analogy: namespaces are **blinkers** on a horse. The horse is still on the same road, but it only sees its own lane. cgroups are the **reins**: they limit how fast it can go and how much it can eat.

```mermaid
mindmap
  root((A container))
    Namespaces, what it sees
      PID own process tree
      NET own IP and ports
      MNT own filesystem view
      UTS own hostname
      IPC own shared memory
      USER UID mapping
      CGROUP own cgroup root
    cgroups v2, what it uses
      cpu.weight from requests
      cpu.max from limits
      memory.max from limits
      pids.max
    Hardening, what it may do
      Capabilities dropped
      seccomp RuntimeDefault
      AppArmor or SELinux
      Read only root filesystem
    Root filesystem
      Image layers read only
      Overlay upper dir writable
```

How Kubernetes maps onto them, for one `basket-api` pod:

| Kubernetes concept | Linux mechanism |
|---|---|
| A pod's IP address | A **network namespace** shared by every container in the pod, with a veth pair to the node |
| `localhost` between sidecar and app | The same network namespace |
| `resources.requests.cpu: 250m` | `cpu.weight` on the container's cgroup: its share when the CPU is contended |
| `resources.limits.cpu: 500m` | `cpu.max` = `50000 100000`: 50 ms of CPU time per 100 ms period, then throttled |
| `resources.limits.memory: 512Mi` | `memory.max` = 536870912: over that, the kernel's OOM killer kills a process in the cgroup |
| `runAsNonRoot`, `capabilities.drop: [ALL]` | The UID the process runs as, and its capability set |
| `seccompProfile: RuntimeDefault` | A seccomp filter that blocks rarely needed syscalls |

You can see it for yourself on a node:

```bash
# Open a debug shell on an AKS node (creates a privileged pod; remove it afterwards)
kubectl debug node/aks-apps-12345678-vmss000004 -it --image=mcr.microsoft.com/azurelinux/base/core:3.0
chroot /host

# The namespaces a container process lives in
lsns -p $(pgrep -f basket-api | head -1)

# Its cgroup and the limits written there (cgroup v2)
cat /proc/$(pgrep -f basket-api | head -1)/cgroup
cat /sys/fs/cgroup/kubepods.slice/kubepods-burstable.slice/*/cpu.max 2>/dev/null | head
```

> **Watch out!** The cgroup path layout above is the systemd driver's shape and varies by node image and QoS class. Treat paths as shape only, and check the current docs for your node image.

**CloudCart's week-1 confusion:** an engineer ran `top` inside a container and saw only two processes, then ran it on the node and saw 400. "So the container is a separate machine." No: it's the **PID namespace** hiding the other 398. The same engineer was surprised that `free -m` inside the container showed the node's full 64 GB. `free` reads `/proc/meminfo`, which isn't namespaced. The real limit is in `memory.max`. That's exactly why older runtimes, and older .NET and JVM versions, sized their heaps from the wrong number.

**What great candidates add:**
- **cgroup v2** is a single unified hierarchy with better memory accounting and pressure stall information (PSI). Current AKS node images use cgroup v2; old runtimes and agents that only read cgroup v1 files break on it.
- **User namespaces** for pods (`hostUsers: false`) map container root to an unprivileged host UID, which defuses most "root in the container" risk. Check the current docs for its status on your AKS version and node OS.
- Namespaces are **not** a security boundary on their own. The kernel is shared, so a kernel bug is reachable from every container. That's why seccomp, dropped capabilities and patched node images matter.

**Red flags:**
- Can't name more than "network and PID".
- Thinks memory limits are enforced by Kubernetes rather than by the kernel.
- "The container can't see other processes, so it can't affect them." (It can starve them if it has no limits.)

**Interviewer follow-up:** *A .NET pod has a 512 MiB memory limit, but `free -m` inside it shows 64 GB. Who's lying, and does it matter?*

**Answer:** Nobody's lying: `free` reads `/proc/meminfo`, which shows the node, while the kernel enforces `memory.max` on the cgroup. It matters when a runtime sizes itself from the wrong number. Modern .NET reads the cgroup limit and sets the GC heap hard limit to a percentage of it, which you can tune with `DOTNET_GCHeapHardLimitPercent`. If a runtime or a native library ignores the cgroup and allocates against 64 GB, the kernel kills it at 512 MiB with exit code 137. That 512 MiB wall is the same one Bhaskar's basket service hit at midnight in Q10.

**Interviewer follow-up:** *Two containers in the same pod both bind port 8080. What happens?*

**Answer:** The second one fails with "address already in use", because containers in a pod share **one network namespace**: one IP, one port space. That's also why a sidecar can reach the app on `localhost:8080`. Containers in **different** pods can both use 8080 freely, because each pod has its own network namespace and IP.

---

### Q3. How do image layers work, and why was CloudCart's .NET image 1.2 GB?

**Short answer:** An OCI image is a **manifest** that lists **layers**, each a compressed tar of filesystem changes, identified by its SHA-256 **digest**, plus a config (entry point, env, user). Each `RUN`, `COPY` and `ADD` instruction creates a new layer. At runtime containerd stacks the layers read-only with **overlayfs** and adds a thin writable layer per container. Layers are content-addressed, so nodes cache and share them. CloudCart's image was huge because it shipped the **SDK** instead of the runtime, did `apt-get install` without cleanup, and copied the whole repo before restoring packages, so every change invalidated every layer.

**Full answer:**

The analogy: an image is a stack of **acetate sheets** on an overhead projector. Each sheet adds or covers something. You see the combined picture. Two images that share their bottom sheets only need one copy of those sheets on the node.

```mermaid
flowchart TB
  subgraph Img["Image crcloudcart.azurecr.io/basket-api, read only"]
    L1["Layer 1 · base OS files<br/>sha256 a1f..."]
    L2["Layer 2 · .NET runtime<br/>sha256 7c2..."]
    L3["Layer 3 · NuGet dependencies<br/>sha256 e90..."]
    L4["Layer 4 · app DLLs<br/>sha256 4bd..."]
  end
  L1 --> L2 --> L3 --> L4
  L4 --> OV["overlayfs merged view<br/>what the process sees as /"]
  UP["Writable upper layer<br/>one per container, lost on restart"] --> OV
```

**Why the order of layers matters:** a layer's cache is valid only if every layer below it is unchanged. CloudCart's original Dockerfile:

```dockerfile
# Week 1: 1.2 GB, hundreds of CVEs, slow to build and slow to pull
FROM mcr.microsoft.com/dotnet/sdk:10.0
WORKDIR /src
COPY . .                              # any source change invalidates everything below
RUN apt-get update && apt-get install -y curl vim openssh-server
RUN dotnet restore && dotnet publish -c Release -o /app
ENTRYPOINT ["dotnet", "/app/Basket.Api.dll"]   # runs as root
```

The fixed one, a multi-stage build onto a chiseled runtime:

```dockerfile
# Build stage: SDK, never shipped
FROM mcr.microsoft.com/dotnet/sdk:10.0-noble AS build
WORKDIR /src
COPY Basket.Api/Basket.Api.csproj Basket.Api/
RUN dotnet restore Basket.Api/Basket.Api.csproj          # cached until the csproj changes
COPY . .
RUN dotnet publish Basket.Api/Basket.Api.csproj -c Release -o /app --no-restore

# Runtime stage: distroless, non-root, no shell, no package manager
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled
WORKDIR /app
COPY --from=build /app .
USER $APP_UID                                             # non-root user defined by the image
ENTRYPOINT ["dotnet", "Basket.Api.dll"]
```

| | Week 1 image | Month 1 image |
|---|---|---|
| Base | .NET SDK plus apt tools | `aspnet:10.0-noble-chiseled` |
| Size | 1.18 GB | About 91 MB (illustrative; measure your own) |
| Shell and package manager | Yes | No |
| User | root | Non-root |
| CVE count | Hundreds | A handful, mostly in the runtime, patched by rebuilding |
| Rebuild after a code change | Every layer | Only the last two |

**Tags vs digests:** a tag (`basket-api:1.4.2`) is a movable pointer. A digest (`basket-api@sha256:4bd…`) is the content itself. CloudCart deploys by digest in production, so "what's running" is exact, and signs images so admission can verify them (see [Security: signing and verifying images](#sec-devsecops/h-signing-and-verifying-images)).

**Why size is a scaling problem:** when the cluster autoscaler adds a node at 7 p.m. on a sale day, that node has an **empty cache**. Every new pod waits for its layers. At 1.2 GB that took minutes. Smaller images, shared base layers across services and, where available, ACR artifact streaming (check the current docs for status) cut that.

**What great candidates add:**
- Deleting a file in a later layer **doesn't** shrink the image; the bytes are still in the earlier layer. Clean up in the same `RUN` that created the mess, or use multi-stage builds.
- `imagePullPolicy: IfNotPresent` with an immutable digest is safe and fast. `Always` with a `latest` tag is slow and non-reproducible.
- A chiseled image has **no shell**, so `kubectl exec -- sh` fails. You debug with an ephemeral container (Q13). That's a feature, not a bug.

**Red flags:**
- "We use `latest` so we always get the newest."
- "Layers are just a Docker thing" (they're the OCI image spec, used by containerd on AKS).
- Running `apt-get upgrade` in the Dockerfile as the patching strategy.

**Interviewer follow-up:** *At 3 a.m. a deployment rolls out a hotfix, but half the pods still run the old code. The tag is `basket-api:hotfix`. What happened?*

**Answer:** A mutable tag. Nodes that already had `basket-api:hotfix` cached, with `imagePullPolicy: IfNotPresent`, used their old copy; nodes without it pulled the new one. I'd confirm with `kubectl get pods -o jsonpath='{range .items[*]}{.spec.nodeName}{"\t"}{.status.containerStatuses[0].imageID}{"\n"}{end}'`, which shows the **digest** each pod really runs. Fix now: redeploy by digest. Fix forever: immutable tags in ACR (tag locking) and a pipeline that writes digests into the manifests.

**Interviewer follow-up:** *Scale-out takes four minutes on new nodes but five seconds on warm ones. What do you change?*

**Answer:** Shrink and share. Multi-stage plus chiseled bases, a common base image across services so new nodes pull one shared base layer once, fewer and smaller layers, and ACR in the same region with a private endpoint. I'd also keep a small warm buffer of nodes (an overprovisioning deployment of low-priority placeholder pods) for sale days, so a new pod lands on a node that already exists. The deeper scaling answers are in Tier 2, Q31–Q33.

---

## Pods and workloads

### Q4. Pod vs container: why does Kubernetes schedule pods, not containers?

**Short answer:** A **pod** is the smallest thing Kubernetes schedules: one or more containers that **always land on the same node** and **share a network namespace** (one IP, one port space, `localhost` between them) and can share **volumes**. Kubernetes schedules pods because some processes only make sense together: an app and its proxy sidecar, an app and its log shipper. Most pods hold one app container. Extra containers are **init containers** (run to completion first) or **sidecars**, which have been a native, ordered feature since Kubernetes 1.33.

**Full answer:**

The analogy: a container is a **person**; a pod is a **hotel room**. People who share a room share the door number (IP), the bathroom (volumes) and can talk without the phone (`localhost`). The hotel assigns rooms, not people.

```mermaid
flowchart LR
  subgraph Pod["Pod basket-api-7d9f8-x2kq4 · IP 10.244.3.17"]
    P["pause container<br/>holds the namespaces"]
    I["init container<br/>wait for config, then exit"]
    S["native sidecar<br/>proxy or log shipper"]
    A["basket-api container<br/>listens on 8080"]
    V["emptyDir volume<br/>shared by all"]
  end
  P --- A
  P --- S
  I --> S
  S --> A
  A --- V
  S --- V
```

Under the hood, the kubelet asks containerd to create a **sandbox**: a tiny `pause` process that owns the pod's network namespace. The CNI plugin gives that namespace its IP. Every app container then **joins** the sandbox's namespaces. If the app container crashes and restarts, the IP survives because the sandbox didn't die.

**Startup order with native sidecars:**

```yaml
spec:
  initContainers:
    - name: migrate-check                  # classic init container: runs to completion first
      image: crcloudcart.azurecr.io/basket-migrate-check@sha256:...
    - name: log-shipper                    # native sidecar: restartPolicy Always inside initContainers
      image: crcloudcart.azurecr.io/log-shipper@sha256:...
      restartPolicy: Always                # starts before the app, stops after it
  containers:
    - name: basket-api
      image: crcloudcart.azurecr.io/basket-api@sha256:...
```

Before native sidecars, a sidecar was just another container in `containers`, with no ordering. The app could start before its proxy was ready, and on shutdown the proxy could die first and drop the app's last requests. Jobs never finished because the sidecar never exited. Native sidecars fix all three: they start before the app, keep running, and stop after it.

**When to put two containers in one pod:** only when they **must** share a lifecycle, a network namespace or a filesystem, and scale **together**. `basket-api` and `catalog-api` in one pod is wrong: they scale differently, deploy separately and fail separately.

> 🔗 **Deep dive:** the sidecar and ambassador patterns themselves are in [Design Patterns: Sidecar](#dp-sidecar-ambassador/h-pattern-sidecar). Pod lifecycle in depth is [Chapter 3](#k8s-pod-lifecycle).

**What great candidates add:**
- A pod is **mortal and replaceable**. Its IP changes on every replacement. Nothing should address a pod directly; use a Service (Q6).
- Resource requests are summed across a pod's containers for scheduling, so a heavy sidecar on every pod is a real cost at scale.
- Static pods (on self-managed clusters, the control plane itself) are managed by the kubelet from files, not by the API server. On AKS you don't see the control plane pods at all.

**Red flags:**
- "One pod per microservice, with all its dependencies inside it" (the database in the same pod as the API).
- Not knowing that containers in a pod share an IP.
- "We restart the pod to fix memory leaks", as a plan.

**Interviewer follow-up:** *At 3 a.m. a `CronJob` that runs nightly order exports shows "1/2 Running" for six hours. Why, and what's the fix?*

**Answer:** The main container finished, but a **classic sidecar** in `containers` (a log shipper or proxy) never exits, so the pod never completes and the Job never succeeds. On 1.33 and later, move the sidecar into `initContainers` with `restartPolicy: Always`. Kubernetes then stops it once the main container completes. Meanwhile I'd set `activeDeadlineSeconds` on the Job so a stuck run fails loudly instead of holding nodes all night.

**Interviewer follow-up:** *Why does a pod keep its IP when its container restarts, but lose it when the pod is replaced?*

**Answer:** The IP belongs to the pod sandbox's network namespace, which the `pause` container holds. A container restart (crash, liveness failure) happens inside the same sandbox, so the IP stays. A replacement pod, from a rollout, an eviction or a drain, gets a new sandbox and a new IP from the CNI. Anything that cached the old IP, such as a client with long-lived DNS caching or a hard-coded address, breaks.

---

### Q5. Deployment vs ReplicaSet vs StatefulSet vs DaemonSet vs Job: when do you use each?

**Short answer:** **Deployment** for stateless, interchangeable pods: it manages **ReplicaSets**, one per version, to do rolling updates and rollbacks. You almost never create a ReplicaSet directly. **StatefulSet** for pods that need a **stable identity**: fixed names (`search-0`, `search-1`), ordered start and stop, and **one PersistentVolumeClaim per replica**. **DaemonSet** for **one pod per node**: log agents, node exporters, CNI and CSI plugins. **Job** for work that **runs to completion**, and **CronJob** for Jobs on a schedule.

**Full answer:**

```mermaid
flowchart TB
  Q1{"Does the work finish?"} -->|"yes, once"| J["Job"]
  Q1 -->|"yes, on a schedule"| CJ["CronJob"]
  Q1 -->|"no, it runs forever"| Q2{"One per node?"}
  Q2 -->|"yes"| DS["DaemonSet"]
  Q2 -->|"no"| Q3{"Does each replica need<br/>its own name and disk?"}
  Q3 -->|"yes"| SS["StatefulSet<br/>plus headless Service"]
  Q3 -->|"no"| D["Deployment<br/>which manages ReplicaSets"]
```

| Controller | Pod names | Storage | Rollout | CloudCart example |
|---|---|---|---|---|
| **Deployment** | Random suffix | Shared or none | Rolling, by ReplicaSet swap | `basket-api`, `catalog-api`, `checkout-api` |
| **ReplicaSet** | Random suffix | Shared or none | None of its own | Created by Deployments, never by hand |
| **StatefulSet** | Ordinal: `search-0`, `search-1` | One PVC per replica, kept across reschedules | Ordered, one at a time, highest ordinal first | The search index, and the RabbitMQ that should have been Service Bus |
| **DaemonSet** | One per matching node | Usually `hostPath`, read only | Node by node | Log shipper, node problem detector |
| **Job** | Random suffix | Scratch | n/a | Nightly price import |
| **CronJob** | Job per schedule | Scratch | n/a | Hourly abandoned-basket emails |

**How a Deployment rollout really works:** the Deployment controller hashes the pod template into a `pod-template-hash` label. A new template means a new ReplicaSet. The controller scales the new one up and the old one down, within `maxSurge` and `maxUnavailable`. Old ReplicaSets are kept at zero replicas (up to `revisionHistoryLimit`), which is what `kubectl rollout undo` scales back up.

```mermaid
sequenceDiagram
  participant U as You
  participant API as kube-apiserver
  participant DC as Deployment controller
  participant RSn as ReplicaSet v2
  participant RSo as ReplicaSet v1
  U->>API: kubectl apply with a new image digest
  API-->>DC: watch event, template changed
  DC->>API: create ReplicaSet v2 with replicas 1
  DC->>RSn: scale up within maxSurge
  Note over RSn: new pods must pass readiness
  DC->>RSo: scale down within maxUnavailable
  DC->>RSn: repeat until v2 has all replicas
  DC->>RSo: keep at 0 replicas for rollback
```

**CloudCart's month-1 mistake:** the nightly `batch` price import ran as a Deployment with a `while true` loop and a sleep. When it crashed half-way, Kubernetes "helpfully" restarted it, and it re-imported the first half. As a **Job** with `backoffLimit: 2` and an idempotent import, a failure is visible, bounded and safe to retry. It also moved to the tainted `batch` node pool, alongside `order-reconcile`, the nightly job whose memory requests helped evict CoreDNS in the month-1 crisis in [Chapter 2](#k8s-control-plane).

**What great candidates add:**
- A StatefulSet gives **stable identity**, not **high availability**. If `search-0`'s node dies, `search-0` is rescheduled with the **same** disk, and an Azure Disk is pinned to one zone. That's the month-6 crisis in [Chapter 7](#k8s-stateful-storage).
- Deleting a StatefulSet doesn't delete its PVCs by default; `persistentVolumeClaimRetentionPolicy` controls that.
- DaemonSets ignore the scheduler's normal "is there room?" logic for tolerations they set; a heavy DaemonSet is a tax on **every** node, including the expensive GPU ones.
- Jobs support **indexed** completions for parallel work over a known set, and `ttlSecondsAfterFinished` to clean up.

**Red flags:**
- Running a database as a Deployment with a shared ReadWriteMany volume.
- Creating ReplicaSets directly.
- "StatefulSets make my app stateful-safe" (they don't replicate data; your app does).

**Interviewer follow-up:** *At 3 a.m. a rollout of `checkout-api` is stuck at "2 of 6 updated replicas". The pager says error rates are normal. What do you do?*

**Answer:** First, don't panic: normal errors mean the old ReplicaSet is still serving. `kubectl rollout status deploy/checkout-api -n checkout` and `kubectl get rs -n checkout` show the split. `kubectl describe pod` on a new pod usually shows why it isn't Ready: failing readiness, `ImagePullBackOff`, or `Pending` for lack of capacity. If it's a bad release, `kubectl rollout undo deploy/checkout-api -n checkout` scales the old ReplicaSet back up. Set `progressDeadlineSeconds` so a stuck rollout reports `ProgressDeadlineExceeded` and the pipeline or GitOps controller can alert, instead of a human finding it at 3 a.m.

**Interviewer follow-up:** *Why does a StatefulSet replace pods one at a time, highest ordinal first?*

**Answer:** Because stateful systems usually have a leader or a quorum, often at ordinal 0. Updating from the top down keeps `-0` stable longest and never takes two members down at once, so a three-node cluster keeps its quorum. `podManagementPolicy: Parallel` relaxes start ordering when the app doesn't need it, and a `partition` lets you canary a new version on the highest ordinals only.

**Interviewer follow-up:** *Can you change a Deployment's `spec.selector` to fix a label typo?*

**Answer:** No, it's immutable in `apps/v1`. Changing it would orphan the existing ReplicaSets. You create a new Deployment with the right selector, shift traffic, then delete the old one, or delete with `--cascade=orphan` and recreate, accepting the risk. That's why selectors deserve review on day one (Q7).

---

## Services and discovery

### Q6. What are the Service types, and how does traffic actually reach a pod?

**Short answer:** A Service gives a changing set of pods **one stable name and virtual IP**. **ClusterIP** (the default) is reachable only inside the cluster. **NodePort** also opens a port (30000–32767) on every node. **LoadBalancer** also asks the cloud for a load balancer: on AKS, the cloud-controller-manager programs an **Azure Load Balancer**, public or internal. **ExternalName** is just a DNS CNAME to something outside. A **headless** Service (`clusterIP: None`) has no virtual IP; DNS returns the pod IPs directly, which StatefulSets use. The virtual IP isn't a real interface: **kube-proxy** (iptables, IPVS or nftables rules) or **Cilium's eBPF** programs rewrite the destination to a ready pod IP taken from the **EndpointSlices**.

**Full answer:**

The analogy: a Service is a **company switchboard number**. Callers dial one number. The switchboard forwards each call to whichever staff member is at their desk today. The staff change; the number doesn't.

```mermaid
flowchart LR
  C["checkout-api pod"] -->|"basket-api.basket:80"| DNS["CoreDNS<br/>returns ClusterIP 10.0.142.9"]
  DNS --> VIP["ClusterIP 10.0.142.9<br/>exists only as rules"]
  VIP -->|"DNAT on the node"| P1["basket-api pod 1<br/>10.244.3.17:8080"]
  VIP --> P2["basket-api pod 2<br/>10.244.5.4:8080"]
  ES["EndpointSlice<br/>ready pod IPs only"] -.->|"programs"| VIP
```

| Type | Reachable from | AKS behaviour | CloudCart use |
|---|---|---|---|
| **ClusterIP** | Inside the cluster | Virtual IP from the service CIDR | Every internal API: `basket-api`, `catalog-api` |
| **NodePort** | Any node IP on a high port | Rarely used directly | None; it's a building block |
| **LoadBalancer** | Public or VNet, through Azure Load Balancer | Cloud-controller-manager creates the frontend and rules; add `service.beta.kubernetes.io/azure-load-balancer-internal: "true"` for an internal one | The Gateway's own data plane Service |
| **ExternalName** | DNS alias | A CNAME, no proxying, no ports | A legacy payment endpoint during migration |
| **Headless** | DNS returns pod IPs | Per-pod DNS names for StatefulSets | `search-0.search.catalog.svc.cluster.local` |

```yaml
apiVersion: v1
kind: Service
metadata:
  name: basket-api
  namespace: basket
spec:
  type: ClusterIP
  selector:
    app.kubernetes.io/name: basket-api      # must match the pod labels exactly (Q7)
  ports:
    - name: http
      port: 80                              # what clients dial
      targetPort: http                      # the named containerPort, 8080
```

**What "ready" means here:** only pods whose **readiness probe** passes appear as ready endpoints. That's the bridge to Q9: a pod that's alive but not ready gets no Service traffic.

**`externalTrafficPolicy`:** with the default `Cluster`, a LoadBalancer sends traffic to any node, which may forward it to a pod on another node, and the source IP is replaced by SNAT. With `Local`, only nodes that host a ready pod receive traffic, the client IP survives, and there's no extra hop, but traffic can spread unevenly.

> 🔗 **Deep dive:** how kube-proxy and eBPF actually rewrite packets is Tier 2, Q20, and [Chapter 4](#k8s-networking). External traffic belongs to Gateway API, Tier 2, Q22.

**What great candidates add:**
- You can't `ping` a ClusterIP and it doesn't show in `ip addr`. It's a destination that rules rewrite, not an interface. "Ping fails, so the Service is broken" is a classic false alarm.
- Service DNS names are `<service>.<namespace>.svc.cluster.local`. From the same namespace, the short name works.
- Every `LoadBalancer` Service on AKS consumes a frontend IP and rules on the cluster's Azure Load Balancer. One per microservice is the wrong shape; put a Gateway in front.

**Red flags:**
- Exposing every service as `type: LoadBalancer` with a public IP.
- "Services load-balance by round robin" (kube-proxy's iptables mode picks randomly; IPVS and eBPF modes differ).
- Hard-coding pod IPs.

**Interviewer follow-up:** *At 3 a.m. `checkout-api` gets "connection refused" calling `basket-api`, but every basket pod is Running. Where do you look?*

**Answer:** At the endpoints, not the pods. `kubectl get endpointslices -n basket -l kubernetes.io/service-name=basket-api` shows which IPs the Service actually targets. Empty means the selector doesn't match the pods' labels, or no pod is Ready. If endpoints exist but are refused, compare the Service's `targetPort` with the port the app really listens on: a container that listens on 8080 behind a `targetPort: 80` gets "connection refused" from a perfectly healthy pod. `kubectl port-forward pod/<pod> 8080` tests the pod directly and splits the problem in two.

**Interviewer follow-up:** *A new internal LoadBalancer Service has been "Pending" for its external IP for twenty minutes. Why?*

**Answer:** The cloud-controller-manager couldn't create the Azure frontend. `kubectl describe svc` shows its events. Common causes are the cluster identity lacking **Network Contributor** on the subnet, a full subnet, an IP already taken, or a policy that denies public IPs when someone forgot the internal annotation. The fix is in Azure, not in Kubernetes.

---

### Q7. How do labels and selectors work, and how can one wrong label take a service down?

**Short answer:** **Labels** are key-value pairs on any object. **Selectors** are queries over labels. They're the glue of Kubernetes: a Service finds its pods, a Deployment finds its ReplicaSets and pods, a NetworkPolicy picks its targets, and a PodDisruptionBudget picks what it protects, all by selector. Nothing links by name. So a typo in a label silently disconnects things, and an overly broad selector silently connects things that shouldn't be.

**Full answer:**

The analogy: labels are **coloured stickers**, selectors are **"everyone with a blue sticker, come here"**. Peel a sticker off and that person stops getting called, without any error anywhere.

```mermaid
flowchart TB
  SVC["Service basket-api<br/>selector app.kubernetes.io/name basket-api"]
  NP["NetworkPolicy<br/>podSelector same label"]
  PDB["PodDisruptionBudget<br/>selector same label"]
  D["Deployment basket-api<br/>selector same label"]
  P1["Pod · labels name basket-api, track stable"]
  P2["Pod · labels name basket-api, track canary"]
  P3["Pod · labels name basket-apl<br/>typo, matched by nothing"]
  SVC --> P1
  SVC --> P2
  NP --> P1
  NP --> P2
  PDB --> P1
  PDB --> P2
  D --> P1
```

Two kinds of selector:

| Kind | Example | Used by |
|---|---|---|
| Equality-based | `app.kubernetes.io/name=basket-api` | Services, `kubectl -l` |
| Set-based | `matchExpressions: [{key: tier, operator: In, values: [api, worker]}]` | Deployments, NetworkPolicies, PDBs, affinity |

**Three ways CloudCart got bitten:**

1. **The silent typo.** A refactor of Helm values changed the pod label to `basket-apl`. The Deployment's selector came from the same value, so the pods ran happily. The Service still selected `basket-api`. Endpoints: zero. Every request: 503 from the Gateway. No pod event, no crash. Only the empty EndpointSlice told the story.
2. **The greedy selector.** A canary Deployment kept the label `app.kubernetes.io/name: basket-api`, so the **stable** Service sent a share of production traffic to the canary pods before anyone had planned it. That's sometimes intentional (a cheap canary) but here it wasn't.
3. **The orphaned PDB.** A PodDisruptionBudget selected `app: basket`, an old label. It protected nothing, so a node upgrade drained all basket pods at once (Tier 2, Q34).

**The quarantine trick:** to debug a misbehaving pod without killing it, **remove its label**. The ReplicaSet sees one pod fewer and creates a replacement; the Service stops sending it traffic; the old pod stays alive for you to inspect.

```bash
kubectl label pod basket-api-7d9f8-x2kq4 -n basket app.kubernetes.io/name-   # trailing dash removes the label
kubectl get pods -n basket -L app.kubernetes.io/name                         # show the label as a column
```

**What great candidates add:**
- Use the **recommended labels** (`app.kubernetes.io/name`, `instance`, `version`, `component`, `part-of`, `managed-by`) consistently; tools and dashboards rely on them.
- Labels are for **selecting**; **annotations** are for non-identifying metadata such as build URLs and checksums. Don't select on annotations; you can't.
- A policy engine (Azure Policy for AKS or Kyverno) can **require** labels such as `team` and `cost-centre` so finance and on-call routing work.

**Red flags:**
- Using the image tag or version as part of a Deployment's selector (it's immutable, so you can never roll out).
- "We link the Service to the Deployment by name."
- Not knowing that an empty EndpointSlice is the first thing to check for a 503.

**Interviewer follow-up:** *At 3 a.m., after a Helm upgrade, the Gateway returns 503 for `/basket`, every pod is Running and Ready, and nothing crashed. What's your first command?*

**Answer:** `kubectl get endpointslices -n basket -l kubernetes.io/service-name=basket-api`. If it's empty, compare `kubectl get svc basket-api -n basket -o jsonpath='{.spec.selector}'` with `kubectl get pods -n basket --show-labels`. A label rename in the chart is the usual cause. The fastest safe fix is to patch the **Service** selector to match the running pods, because Service selectors are mutable and pods aren't restarted. Then fix the chart and add a CI check that renders the chart and verifies every Service selects at least one pod template.

**Interviewer follow-up:** *Why isn't the Deployment's selector simply generated from its pod template?*

**Answer:** Because the selector defines **ownership**, and it has to stay stable across template changes. If it changed with the template, every rollout would orphan the previous ReplicaSet. Kubernetes makes you state it explicitly, checks it matches the template, and then makes it immutable.

---

### Q8. What are Kubernetes namespaces for, and what don't they isolate?

**Short answer:** A Kubernetes **namespace** is a **scope for names and policy** inside one cluster. It lets two teams both have a `config` ConfigMap, and it's where you attach **RBAC** bindings, **ResourceQuotas**, **LimitRanges**, **NetworkPolicies** and **Pod Security Admission** labels. It is **not** a security boundary by itself: pods in different namespaces share nodes, kernels and, by default, a flat network where every pod can reach every other pod. Nodes, PersistentVolumes, StorageClasses, CRDs and ClusterRoles aren't namespaced at all. And it's unrelated to Linux namespaces (Q2), despite the name.

**Full answer:**

The analogy: namespaces are **departments in one office building**. Each department has its own filing cabinet labels, its own budget and its own door-access list. But they share the lifts, the electricity and the air conditioning, and until you lock the doors, anyone can walk into anyone's office.

| Attach to a namespace | What it gives you | CloudCart |
|---|---|---|
| RoleBinding | Who can do what, in this namespace only | The basket squad edits `basket`, reads `catalog` |
| ResourceQuota | Caps on total CPU, memory, pods, Services, PVCs | `loyalty` can't eat the cluster during experiments |
| LimitRange | Default and maximum requests and limits per container | No more pods without memory limits (Q10) |
| NetworkPolicy | Who may talk to whom | `checkout` only accepts traffic from the Gateway and `basket` |
| PSA label | Which pod security level is enforced | `restricted` for app namespaces, `privileged` only for `platform` agents |

```mermaid
flowchart TB
  subgraph Cluster["aks-cloudcart-prod-uks"]
    subgraph B["namespace basket"]
      B1["basket-api"]
      BQ["quota, limits, RBAC, policies"]
    end
    subgraph C["namespace checkout"]
      C1["checkout-api"]
    end
    subgraph L["namespace loyalty"]
      L1["loyalty services"]
    end
    subgraph P["namespace platform"]
      P1["Gateway, cert-manager, agents"]
    end
    N["Cluster scoped · nodes, PVs, CRDs,<br/>ClusterRoles, StorageClasses"]
  end
```

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: basket
  labels:
    team: basket
    pod-security.kubernetes.io/enforce: restricted    # PSA, Tier 2 Q29
    pod-security.kubernetes.io/warn: restricted
---
apiVersion: v1
kind: ResourceQuota
metadata:
  name: basket-quota
  namespace: basket
spec:
  hard:
    requests.cpu: "40"             # illustrative numbers; size from real usage
    requests.memory: 80Gi
    limits.memory: 120Gi
    pods: "200"
```

**CloudCart's week-1 state:** the pilot cluster's namespaces were folders, not boundaries. Every developer had cluster-admin, so "namespace" wouldn't have helped anyway. By month 7, Shekhar's pen test (Tier 2, Q28–Q30) proved the point: namespaces only became a boundary once RBAC, network policies and PSA were attached to them.

**Namespace vs cluster per team:** namespaces are **soft multi-tenancy**, fine for CloudCart's own squads, who trust each other and share an on-call. For hostile tenants, or for different compliance scopes such as card data, use **separate node pools** at least, and often separate clusters.

**What great candidates add:**
- Deleting a namespace deletes **everything** in it. Protect production namespaces with RBAC that denies `delete` on namespaces, and with GitOps that recreates them.
- A namespace stuck in `Terminating` is almost always a **finalizer** on an object inside it, or an unavailable aggregated API.
- `kube-system` is not a dumping ground for your own tools; AKS manages it, and upgrades may overwrite what's there.

**Red flags:**
- "Namespaces isolate network traffic."
- Everything in `default`.
- One namespace per environment, with dev and prod in the **same** cluster, as the only separation.

**Interviewer follow-up:** *At 3 a.m. the `loyalty` team's load test pushes `checkout-api` latency up, in a different namespace. How, if namespaces separate them?*

**Answer:** They share **nodes**. If loyalty pods have no limits, or high limits over low requests, they compete for CPU and memory on the same nodes as checkout. Namespaces don't partition nodes. The fixes, in order: a ResourceQuota and LimitRange on `loyalty`; requests that reflect real use so the scheduler spreads load; and for hard separation, a dedicated node pool with taints and tolerations so checkout never shares a node with experiments.

**Interviewer follow-up:** *A namespace has been `Terminating` for an hour. What do you do?*

**Answer:** `kubectl get namespace loyalty -o yaml` shows the conditions, which name what's blocking. Then `kubectl api-resources --verbs=list --namespaced -o name | xargs -n1 kubectl get -n loyalty --ignore-not-found` finds leftover objects. Usually a custom resource whose controller was uninstalled first, so its finalizer can never run. Reinstall the controller or, knowing the cleanup it skips, remove the finalizer from that object. Never blindly strip the namespace's own finalizer; you'll leave orphaned cloud resources such as load balancer rules or disks.

---

## Health and resources

### Q9. Explain startup, readiness and liveness probes. Why did CloudCart's liveness probe restart every pod?

**Short answer:** **Startup** probe: "has it finished starting?" Until it passes, the other two probes are paused, so slow starters aren't killed while warming up. **Readiness** probe: "should it get traffic **right now**?" Failing removes the pod from Service endpoints; nothing restarts. **Liveness** probe: "is the process **stuck** beyond self-repair?" Failing makes the kubelet **restart the container**. CloudCart's liveness probe called the database, so a 20-second database failover failed every liveness probe at once, and the kubelet restarted every pod in the fleet: a self-inflicted outage on top of a small one. Liveness must check only the process itself.

**Full answer:**

The analogy: three doctors. The **startup** doctor waits for the patient to wake from anaesthetic. The **readiness** doctor decides whether the patient can see visitors today. The **liveness** doctor decides whether to **resuscitate**. You don't resuscitate a patient because the hospital's lift is broken.

```mermaid
stateDiagram-v2
  [*] --> Starting
  Starting --> Starting : startup probe failing, others paused
  Starting --> Restarted : startup fails failureThreshold times
  Starting --> Serving : startup passes and readiness passes
  Serving --> NotReady : readiness fails
  NotReady --> Serving : readiness passes again
  Serving --> Restarted : liveness fails failureThreshold times
  NotReady --> Restarted : liveness fails failureThreshold times
  Restarted --> Starting : kubelet restarts container with backoff
```

| Probe | Question | On failure | Should check |
|---|---|---|---|
| **Startup** | Finished starting? | Restart, after its own budget | Same endpoint as liveness, with a generous budget |
| **Readiness** | Take traffic now? | Removed from endpoints | Local readiness: warmed up, not shutting down, not overloaded. Optionally critical dependencies, with care |
| **Liveness** | Hopelessly stuck? | Container restarted | **Only** the process: event loop responsive, no deadlock. **Never** downstream dependencies |

**CloudCart's month-2 crisis:** every service's `/health` endpoint checked SQL and Redis, and the shared template pointed the **liveness** probe at it. A 20-second Azure SQL failover made every liveness probe fail three times. The kubelet restarted every pod of every service that touched SQL, across seven namespaces. Restarted pods hit the database with connection storms and cold caches, failed again and went into `CrashLoopBackOff` with growing back-off delays. The database recovered in 20 seconds; the platform took 23 minutes.

The fix, in ASP.NET Core and YAML:

```csharp
// Program.cs: separate endpoints by tag
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddSqlServer(connStr, name: "sql", tags: ["ready"]);     // dependency: readiness only

app.MapHealthChecks("/healthz/live",  new() { Predicate = r => r.Tags.Contains("live") });
app.MapHealthChecks("/healthz/ready", new() { Predicate = r => r.Tags.Contains("ready") });
```

```yaml
containers:
  - name: basket-api
    ports:
      - { name: http, containerPort: 8080 }
    startupProbe:
      httpGet: { path: /healthz/live, port: http }
      periodSeconds: 5
      failureThreshold: 24          # up to 2 minutes to start, then liveness takes over
    readinessProbe:
      httpGet: { path: /healthz/ready, port: http }
      periodSeconds: 5
      failureThreshold: 2           # leave the endpoints quickly
    livenessProbe:
      httpGet: { path: /healthz/live, port: http }
      periodSeconds: 10
      failureThreshold: 3           # restart only after 30 s of a stuck process
      timeoutSeconds: 2
```

**Should readiness check the database?** It's a judgement call. If **every** pod depends on the same database, failing readiness on all of them empties the endpoints and turns "slow" into "503 everywhere", which may be worse than serving degraded responses. CloudCart's rule: readiness checks **local** readiness plus dependencies the pod **alone** might lose (its own connection pool), and the app degrades gracefully when shared dependencies fail.

> 🔗 **Deep dive:** the pattern itself is [Design Patterns: Health Endpoint Monitoring](#dp-ops-security/h-pattern-health-endpoint-monitoring) and [Design Patterns Q17](#dp-interview-junior/h-q17-what-is-health-endpoint-monitoring-and-what-s-the-difference-between-liveness-and-readiness). The famous "502s during every rollout although readiness passes" race is a Tier 3 question in [Tier 3](#k8s-interview-tier3).

**What great candidates add:**
- Readiness also matters at **shutdown**: on SIGTERM, flip readiness to failing and keep serving for a few seconds, because endpoint removal is asynchronous (see [System Design: graceful shutdown](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door)).
- Probe timeouts under CPU throttling (Q10) cause false liveness failures. A 1-second timeout on a throttled pod is a restart generator.
- Many services don't need a liveness probe at all. If the process crashes, the kubelet restarts it anyway. Liveness is for **hangs**.

**Red flags:**
- The same endpoint for liveness and readiness, and it checks the database.
- No startup probe on a slow-starting .NET service, with `initialDelaySeconds: 120` as the workaround.
- "Liveness probes make the app self-healing" with no mention of restart storms.

**Interviewer follow-up:** *At 3 a.m. every pod in three namespaces is in `CrashLoopBackOff`, and the database had a failover ten minutes ago. What do you do in the next five minutes?*

**Answer:** Stop the restart storm before fixing anything else. Check `kubectl describe pod` for "Liveness probe failed" in the events: that confirms the probes are the killer, not the code. The quickest relief is to patch out or relax the liveness probes on the worst services (`kubectl patch deploy` with a higher `failureThreshold`, or remove `livenessProbe`), so pods stop restarting and warm up. Then watch database connections, because restarting pods reconnect all at once. Afterwards: separate live and ready endpoints, and add a policy check that fails CI when a liveness probe path matches a dependency check.

**Interviewer follow-up:** *A Node.js service passes liveness, but users get timeouts. How can that be?*

**Answer:** The liveness endpoint is answered by the same event loop, but only between long blocking tasks, so it squeezes in within the probe timeout while real requests queue. Or the liveness endpoint returns a static 200 from a different thread. Liveness proves the process can answer **that** endpoint, nothing more. Measure event-loop lag and add it to readiness, so an overloaded pod sheds traffic before it times out.

---

### Q10. Requests vs limits: what does each one actually do?

**Short answer:** A **request** is a **reservation** used by the **scheduler**: a pod only lands on a node with enough unreserved capacity, and at runtime the CPU request sets the container's **share** of CPU under contention (`cpu.weight`). A **limit** is a **ceiling** enforced by the **kernel**: over the CPU limit, the container is **throttled** (CFS quota, `cpu.max`); over the memory limit, it's **killed** by the OOM killer (`OOMKilled`, exit code 137). CPU is compressible, memory isn't. CloudCart's rule after month 2: always set memory request and limit, set CPU requests from real usage, and **don't** set CPU limits on latency-sensitive APIs.

**Full answer:**

The analogy: a **request** is the table you **book** at a restaurant: it guarantees you a seat. A **limit** is the **bill cap** on your card. Go over the CPU cap and the waiter makes you wait between courses (throttling). Go over the memory cap and you're thrown out (OOM kill).

```mermaid
flowchart LR
  subgraph Sched["Scheduling time"]
    R["requests<br/>cpu 250m, memory 512Mi"] --> S["kube-scheduler<br/>fits on node allocatable"]
  end
  subgraph Run["Run time, kernel cgroups"]
    R2["cpu request"] --> W["cpu.weight<br/>share under contention"]
    LC["cpu limit"] --> T["cpu.max quota<br/>throttled when used up"]
    LM["memory limit"] --> K["memory.max<br/>OOM kill, exit 137"]
  end
```

**Bhaskar's midnight `OOMKilled`, month 2:** the shared service template gave every container a **128 MiB memory request and a 512 MiB limit**, whatever it did. Nobody had measured `basket-api`, which ran at about 420 MiB on a normal day. At midnight a job published the next day's promotions, and the service reloaded them into an in-memory cache with no size limit, which had grown from 40,000 to 310,000 rules since the loyalty campaign went live. The pod crossed 512 MiB, and the kernel killed it inside its cgroup with exit code 137. Bhaskar was paged for a service he hadn't changed in weeks. The defaults allowed it: a template limit nobody had measured, and no memory alert. After the fix, the pod had a 1 GiB request and limit, the cache got a size cap, and `.NET`'s GC respected the container limit.

**CPU limits and p99 latency:** with a CPU limit of 500m, the container gets 50 ms of CPU per 100 ms period. A burst of work on several threads can use the 50 ms in about 6 ms of wall time, then the container is **frozen for about 94 ms**. Average CPU looks like 30%; p99 latency reaches 850 ms against a 200 ms target. CloudCart saw exactly this on `checkout-api`.

```bash
# Throttling evidence, from the container's cgroup (cgroup v2)
kubectl exec -n checkout deploy/checkout-api -- cat /sys/fs/cgroup/cpu.stat
# nr_periods 120000
# nr_throttled 18000      <- 15% of periods throttled: a latency problem
# throttled_usec 9.1e8
```

CloudCart's resource policy:

| Resource | Request | Limit | Why |
|---|---|---|---|
| Memory | Measured working set plus headroom | **Equal to the request** | Predictable; an OOM kill is local to the leaky pod, not a node-wide event |
| CPU, latency-sensitive APIs | p95 usage | **None** | No throttling; requests still guarantee a fair share |
| CPU, batch and workers | Typical usage | Set | Protects neighbours from a runaway loop |

```yaml
resources:
  requests:
    cpu: 250m
    memory: 1Gi
  limits:
    memory: 1Gi          # no cpu limit on this API, by policy
```

**In-place resize:** since Kubernetes 1.35 (GA), you can change a running pod's CPU and memory without recreating it, using the `resize` subresource. It's useful for VPA-style tuning (Tier 2, Q31). Memory decreases are trickier than increases; check the current docs for the resize policy fields.

**What great candidates add:**
- **Node allocatable** is less than the VM size: AKS reserves CPU and memory for the kubelet, the OS and the eviction threshold. Size requests against allocatable, not the SKU sheet; check the current AKS docs for the reservation formula.
- A LimitRange in each namespace sets **defaults** so a missing `resources` block doesn't create BestEffort pods.
- Requests far above usage waste money; requests far below usage cause noisy neighbours and evictions. Right-size from metrics, not guesses.

**Red flags:**
- "Limits guarantee resources."
- CPU limit equal to request on every API, "to be safe".
- No memory limit "because we don't want OOM kills".

**Interviewer follow-up:** *At 3 a.m. `basket-api` is `OOMKilled` every 40 minutes, always exit 137. Raise the limit and go back to bed?*

**Answer:** Raise it, yes, to stop the pain tonight, but note **when** it dies. A steady climb to the limit every 40 minutes is a **leak** or an unbounded cache: raising the limit only stretches the interval. A sudden spike is a big request or a batch. I'd grab `kubectl top pod` trends and the container memory metric from the monitoring stack, and in the morning take a memory dump from a pod near the limit (with `dotnet-dump` from a debug container). Then check whether the runtime actually respects the cgroup limit, and cap caches by size, not count.

**Interviewer follow-up:** *Pods are Pending with "Insufficient cpu", but `kubectl top nodes` shows nodes at 20% CPU. Explain.*

**Answer:** The scheduler places pods by **requests**, not usage. The nodes are fully **reserved** but mostly idle: requests are inflated far above real use. The short-term fix is the cluster autoscaler or NAP adding nodes. The real fix is right-sizing requests from usage data, with VPA in recommendation mode (Tier 2, Q31), which can halve the node count.

---

### Q11. What are the QoS classes, and who gets evicted or OOM-killed first?

**Short answer:** Kubernetes derives a **QoS class** from requests and limits. **Guaranteed**: every container has CPU and memory requests **equal** to limits. **Burstable**: at least one request or limit set, but not Guaranteed. **BestEffort**: nothing set at all. Under node memory pressure, the **kubelet evicts** pods whose usage exceeds their requests first, ranked by priority and by how far over their request they are, so BestEffort pods go first. If the kernel's OOM killer acts before the kubelet, it uses `oom_score_adj`, which the kubelet sets from QoS: BestEffort highest, Guaranteed lowest.

**Full answer:**

The analogy: an overbooked flight. **Guaranteed** passengers have confirmed seats. **Burstable** passengers have a seat but brought extra bags. **BestEffort** are on standby. When the plane is too heavy, standby leaves first, then whoever brought the most extra luggage.

| QoS class | Rule | `oom_score_adj` | Eviction order under memory pressure |
|---|---|---|---|
| **Guaranteed** | Every container: requests = limits for CPU **and** memory | Lowest, -997 | Last |
| **Burstable** | Some requests or limits, not Guaranteed | Between, scaled by request size | Middle, those most over their request first |
| **BestEffort** | No requests or limits anywhere | Highest, 1000 | First |

```mermaid
flowchart TB
  P["Node memory.available<br/>below the eviction threshold"] --> K["kubelet ranks pods"]
  K --> R1["1 · Usage above request?"]
  R1 --> R2["2 · Pod priority, lower first"]
  R2 --> R3["3 · Usage minus request, larger first"]
  R3 --> E["Evict pod, status Evicted<br/>controller recreates elsewhere"]
  P -.->|"if the kernel runs out first"| O["Kernel OOM killer<br/>highest oom_score_adj dies"]
```

**CloudCart's month-1 CoreDNS eviction:** one node pool ran everything. The nightly `order-reconcile` job started 40 pods, each requesting 1.5 GiB, so the nodes' memory was almost fully requested. Its DNS lookups then pushed CoreDNS past its own small memory request, and the nodes came under memory pressure. The kubelet evicts pods that use more than they requested first, so both CoreDNS pods went, and their replacements stayed `Pending` with no room. With DNS down for nine minutes, checkout couldn't reach the payment provider. The fixes:

- a dedicated **`system` node pool** with the `CriticalAddonsOnly=true:NoSchedule` taint, so only system pods land there;
- the batch work on a tainted **`batch`** pool, with requests and limits;
- **PriorityClasses**: system components already use `system-cluster-critical` and `system-node-critical`; CloudCart added `cloudcart-critical` for checkout and a low class for batch.

```yaml
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata:
  name: cloudcart-batch-low
value: 1000                    # illustrative; lower than the app classes
preemptionPolicy: Never        # batch never evicts others to get scheduled
description: Nightly batch work; first to go under pressure.
```

**Eviction vs OOM kill:** an **eviction** is the kubelet acting **before** the node runs out: the pod is stopped gracefully, marked `Evicted` and recreated by its controller elsewhere. An **OOM kill** is the kernel acting **after**: a process dies immediately with SIGKILL, exit 137, and the container restarts in place. The first is a node problem; the second is usually a container exceeding its own limit.

**What great candidates add:**
- CPU pressure doesn't cause evictions; CPU is compressible and just gets shared by weight. Memory, disk and PIDs do.
- **Priority** affects scheduling **preemption** too: a high-priority pending pod can evict lower-priority running pods to fit. Without `preemptionPolicy: Never`, a careless "high" class on a batch job can evict your APIs.
- Guaranteed pods with integer CPU requests can get **exclusive cores** if the kubelet's CPU manager uses the static policy. Rarely needed outside latency-critical work.

**Red flags:**
- "QoS is something you set in the YAML" (it's derived, never set).
- Making everything Guaranteed by default, which wastes capacity.
- Thinking an `Evicted` pod and an `OOMKilled` container are the same event.

**Interviewer follow-up:** *At 3 a.m. you see 40 pods in `Evicted` status across one node. Is the node bad?*

**Answer:** Not necessarily. `kubectl describe node` shows conditions such as `MemoryPressure` or `DiskPressure` and the eviction events. Disk pressure from logs or image layers is common: the kubelet garbage-collects images and evicts pods writing to `emptyDir` or their writable layer. I'd cordon the node, find the pod that caused the pressure (usually one BestEffort or under-requested pod), and fix its requests. The `Evicted` pod objects stay around as records until garbage-collected; deleting them is cosmetic.

**Interviewer follow-up:** *How would you make sure CoreDNS can never be evicted by a batch job again?*

**Answer:** Separate and prioritise. System pods run on the tainted `system` pool, where application pods can't schedule. CoreDNS already has `system-cluster-critical` priority. Batch pods get requests and limits, a low PriorityClass with `preemptionPolicy: Never`, and their own pool. And a ResourceQuota on the batch namespace keeps one runaway job from eating the pool.

---

## Configuration

### Q12. ConfigMap vs Secret: what's the real difference?

**Short answer:** Both hold key-value data that pods consume as **environment variables** or **mounted files**. A **ConfigMap** is for non-sensitive settings. A **Secret** is for sensitive values, but it's only **base64-encoded**, not encrypted: anyone who can `get` it, or read it from Git, can decode it in one command. What makes Secrets safer is everything around them: **encryption at rest** in etcd, **RBAC** that restricts `get` and `list` on Secrets, mounting them as tmpfs files rather than env vars, and, best of all, not storing the real value in Kubernetes at all but pulling it from **Key Vault**.

**Full answer:**

The analogy: a ConfigMap is a **notice on the staff noticeboard**. A Secret is the **same notice in a sealed envelope**, but the envelope is transparent if you hold it to the light (base64). The real protection is who's allowed into the room (RBAC) and whether the room is locked at night (encryption at rest).

| | ConfigMap | Secret |
|---|---|---|
| Intended for | Feature flags, URLs, log levels | Passwords, keys, certificates |
| Encoding | Plain text | base64, which isn't protection |
| At rest in etcd | Stored | Encrypted at rest on AKS by the platform; add KMS with your own Key Vault key for an extra layer |
| On the node | Files on disk if mounted | tmpfs (memory), never written to the node's disk when mounted |
| Size limit | About 1 MiB | About 1 MiB |
| Update propagation | Mounted files update after a delay; env vars **never** update without a restart | Same |
| `immutable: true` | Supported; cuts API server watch load | Supported |

**CloudCart's month-5 crisis:** Shekhar found `checkout-secrets.yaml` in the deployment repository, base64 values and all, and 27 live secrets across the repository's history, SQL passwords among them. Decoding one took one line:

```bash
echo 'UEBzc3cwcmQhMjAyNg==' | base64 -d      # anyone with repo read access sees the SQL password
```

The checkout file had been there for seven months, forked into three branches and one developer's personal clone. Nobody had done anything wrong on purpose: the starter template generated Secret manifests, and nothing in CI scanned for them. The fix had three steps:

1. **Rotate** the password, because removing it from Git history doesn't un-leak it.
2. Move to **Key Vault plus the Secrets Store CSI driver**, with **Workload ID** for access, so no secret value ever sits in Git or in a pipeline (Tier 2, Q26–Q27, and [Chapter 6](#k8s-secrets-config)).
3. Better still, replace the SQL password with **Entra authentication** for the managed identity, so there's no password to leak.

```mermaid
flowchart LR
  subgraph Before["Month 5, before"]
    G["Git repo<br/>base64 Secret YAML"] --> K1["Kubernetes Secret"] --> P1["Pod env var"]
  end
  subgraph After["Month 5, after"]
    KV["Key Vault"] --> CSI["Secrets Store CSI driver<br/>with Workload ID"]
    CSI --> F["Mounted file in the pod<br/>rotated every poll"]
  end
```

**Env vars vs files:** env vars are read once at process start, appear in crash dumps, `/proc/<pid>/environ` and sometimes in logs, and never change. Mounted files can be rotated and are easier to protect. Prefer files for secrets, and make the app re-read them.

> 🔗 **Deep dive:** "no secrets in pipelines or Kubernetes" is the principle in [Services: security](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either). The Key Vault side is [Security: Key Vault for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist).

**What great candidates add:**
- `list` on Secrets is as powerful as `get`: it returns the values. A "read-only" role that includes `list secrets` is not read-only.
- Anyone who can **create pods** in a namespace can read every Secret in it, by mounting it. RBAC on pods is RBAC on Secrets.
- A ConfigMap change doesn't restart pods. Use a checksum annotation on the pod template (Helm and Kustomize generators do this) so a config change triggers a rollout.

**Red flags:**
- "Secrets are encrypted, it's fine to commit them."
- Putting connection strings in ConfigMaps "because they're not really secret".
- Mounting a Secret as env vars and expecting rotation to work.

**Interviewer follow-up:** *At 3 a.m. you rotated the SQL password in Key Vault an hour ago, and half the `checkout-api` pods now fail with login errors. Why half?*

**Answer:** The CSI driver updated the mounted **file** on its poll, and maybe the synced Kubernetes Secret, but the pods read the password **once** at startup, or through an **env var** synced from that Secret, which never changes in a running container. The half that fail are the ones that opened new connections after the old password stopped working; the others still hold pooled connections. Tonight: `kubectl rollout restart deploy/checkout-api -n checkout`. Properly: support two valid credentials during rotation, have the app reload from the file, or remove the password entirely with Entra auth. Tier 2, Q27 covers the rotation mechanics.

**Interviewer follow-up:** *How do you check who can read Secrets in the `checkout` namespace?*

**Answer:** `kubectl auth can-i get secrets -n checkout --as=<user>` for one identity, and for the whole picture, list the RoleBindings and ClusterRoleBindings that grant `get`, `list` or `watch` on secrets, or `create` on pods, in that namespace. With Azure RBAC for Kubernetes authorisation, also check Azure role assignments at the cluster and namespace scope. A tool such as `kubectl who-can` (a krew plugin) speeds this up.

---

## Operating and debugging

### Q13. A pod is broken. Walk me through your kubectl debugging basics.

**Short answer:** Work from the outside in. `kubectl get pods -o wide` for status, restarts and node. `kubectl describe pod` for **events**: scheduling, pulls, probe failures, OOM kills. `kubectl logs` (with `--previous` for the crashed instance, `-c` for a specific container). `kubectl get events --sort-by=.lastTimestamp` for the namespace story. Then go inside: `kubectl exec` if the image has a shell, otherwise `kubectl debug` with an **ephemeral container** that shares the pod's process namespace. Finally test the network path with `kubectl port-forward` and check endpoints, and check permissions with `kubectl auth can-i`.

**Full answer:**

```mermaid
flowchart TB
  S["kubectl get pods -o wide<br/>status, restarts, node"] --> Q{"What status?"}
  Q -->|"Pending"| D1["describe pod, Events<br/>scheduling reasons"]
  Q -->|"CrashLoopBackOff"| D2["logs --previous<br/>describe for exit code"]
  Q -->|"ImagePullBackOff"| D3["describe, pull error<br/>check tag and ACR access"]
  Q -->|"Running, not Ready"| D4["describe, probe failures<br/>port-forward and curl"]
  Q -->|"Running, Ready, bad"| D5["logs -f, debug container<br/>endpoints and DNS"]
  D2 --> X["Fix, or rollout undo"]
  D4 --> X
  D5 --> X
```

The commands CloudCart's on-call runbook starts with:

```bash
NS=basket; APP=basket-api

# 1. Where and how is it running?
kubectl get pods -n $NS -l app.kubernetes.io/name=$APP -o wide
kubectl get events -n $NS --sort-by=.lastTimestamp | tail -30

# 2. Why did it stop? Events, exit code, last state
kubectl describe pod -n $NS <pod>              # Events, Last State, Reason, Exit Code
kubectl logs -n $NS <pod> -c $APP --previous   # logs of the crashed instance
kubectl logs -n $NS deploy/$APP --since=15m --all-containers

# 3. Inside, when the image has no shell (chiseled images don't)
kubectl debug -n $NS -it <pod> --image=mcr.microsoft.com/dotnet/sdk:10.0 --target=$APP -- bash
#   --target shares the app container's process namespace: you can see its processes,
#   use dotnet-counters or dotnet-dump, and read /proc/<pid>/root

# 4. The network path
kubectl get endpointslices -n $NS -l kubernetes.io/service-name=$APP
kubectl port-forward -n $NS pod/<pod> 8080:8080   # bypass Service and Gateway
kubectl run dns-test -n $NS --rm -it --image=busybox:1.36 --restart=Never -- nslookup catalog-api.catalog

# 5. Resources and permissions
kubectl top pod -n $NS --containers
kubectl auth can-i list secrets -n $NS --as=system:serviceaccount:$NS:$APP

# 6. What changed?
kubectl rollout history deploy/$APP -n $NS
kubectl diff -f ./manifests/                       # live vs what you are about to apply
```

**CloudCart's lesson from week 1:** the old habit was `kubectl exec -it <pod> -- bash`, then `apt-get install curl` inside a production container. Chiseled images made that impossible, which annoyed people for a week and then made everyone better at it. Ephemeral debug containers keep debugging tools **out** of the production image, and they're audited as API calls.

> **Interview tip:** say the **order** out loud: "status, events, logs, inside, network, resources, what changed". Interviewers score the method more than the commands.

**What great candidates add:**
- Events are kept only for a short time (about an hour by default). For a 3 a.m. incident you'll investigate at 9 a.m., ship events to Log Analytics or your monitoring stack.
- `kubectl debug node/<node>` gives a shell on the node itself (with the host at `/host`), for kubelet logs and containerd state with `crictl`. It creates a privileged pod; remove it afterwards and restrict who may do this.
- `kubectl get pod <pod> -o yaml` shows the **live** spec after mutating webhooks; that's often different from what's in Git (injected sidecars, env vars from Workload ID).

**Red flags:**
- Reaching for `kubectl delete pod` before reading the events.
- Installing tools into running production containers.
- Not knowing `--previous`.

**Interviewer follow-up:** *At 3 a.m. `order-worker` restarts every few minutes, but `kubectl logs` shows a clean startup and nothing else. What now?*

**Answer:** The current logs are from the **new** instance. `kubectl logs --previous` shows the one that died. If that's empty too, `kubectl describe pod` gives the reason and exit code under Last State: 137 with `OOMKilled` is memory, 137 without it is a SIGKILL after a failed liveness probe or a missed grace period, 143 is a SIGTERM it handled, and 1 or 139 are app crashes. Then check the events for "Liveness probe failed". A worker that blocks its only thread on a long Service Bus batch often fails an HTTP liveness check it can't answer.

**Interviewer follow-up:** *You don't have `exec` permission in production. How do you debug?*

**Answer:** That's correct practice, not an obstacle. Use logs, events, metrics and traces first. For deeper work, a just-in-time elevation through PIM to a role that allows `pods/ephemeralcontainers` in one namespace for one hour, with the session logged. Or reproduce in staging with the same image digest. Break-glass access exists for emergencies, and using it raises an alert.

---

### Q14. Decode these pod statuses: CrashLoopBackOff, OOMKilled, ImagePullBackOff, Pending and Evicted.

**Short answer:** **CrashLoopBackOff**: the container keeps exiting, and the kubelet waits longer between restarts (10 s, doubling, capped at 5 minutes); read `--previous` logs and the exit code. **OOMKilled**: the container exceeded its memory limit and the kernel killed it, **exit code 137** (128 + SIGKILL 9). **ImagePullBackOff** (after `ErrImagePull`): the node can't pull the image, because of a wrong name or tag, missing ACR permissions, or no network path to the registry. **Pending**: the pod isn't scheduled or can't start: not enough requested CPU or memory, taints, affinity, an unbound PVC, a zone mismatch, or no IPs left. **Evicted**: the kubelet removed it to relieve node pressure.

**Full answer:**

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> ContainerCreating : scheduled to a node
  Pending --> Pending : no node fits, taint, PVC, IPs
  ContainerCreating --> ImagePullBackOff : pull fails
  ImagePullBackOff --> ContainerCreating : retry with backoff
  ContainerCreating --> Running : containers started
  Running --> CrashLoopBackOff : container exits repeatedly
  CrashLoopBackOff --> Running : restart after backoff
  Running --> Succeeded : all containers exit 0
  Running --> Failed : exit non zero, no restart
  Running --> Evicted : kubelet relieves node pressure
  Evicted --> [*]
  Succeeded --> [*]
```

The decoder CloudCart pinned in the on-call channel:

| Status or reason | What it means | First command | Usual CloudCart cause |
|---|---|---|---|
| `CrashLoopBackOff` | Container exits again and again; the kubelet backs off | `kubectl logs --previous`, `describe` for exit code | Missing config key, DB unreachable at start, liveness storm (Q9) |
| `OOMKilled`, exit **137** | Over its memory limit, killed by the kernel | `describe` → Last State | Bhaskar's basket cache at midnight (Q10) |
| Exit **143** | SIGTERM, then exit | Usually normal shutdown | Rolling update or scale-in |
| Exit **137** without OOMKilled | SIGKILL after `terminationGracePeriodSeconds` | Check shutdown time and liveness | App ignores SIGTERM |
| `ErrImagePull` → `ImagePullBackOff` | Pull failed, retrying with backoff | `describe` → Events | Typo in tag; kubelet identity lacks **AcrPull** on `crcloudcart`; private endpoint DNS for ACR |
| `CreateContainerConfigError` | Referenced ConfigMap or Secret key missing | `describe` → Events | Key renamed in one environment only |
| `Pending`, `Insufficient cpu` | No node has enough **requested** capacity | `describe` → Events | Inflated requests; autoscaler at max |
| `Pending`, `untolerated taint` | Only tainted nodes fit | `describe` | App pod aimed at the `system` pool |
| `Pending`, `volume node affinity conflict` | PVC's Azure Disk is in another zone | `describe`, `get pv` | Month-6 StatefulSet after a drain |
| `Pending` and nodes can't be added | Subnet out of IPs with flat Azure CNI | Autoscaler events, subnet usage | Month-3 crisis (Tier 2, Q18) |
| `Evicted` | Node memory, disk or PID pressure | `describe node` | CoreDNS over its small memory request while a batch job filled the node (Q11) |
| `Terminating` for ever | Finalizer or unreachable node | `get pod -o yaml` → finalizers | Node lost; volume detach stuck |

**ACR pulls on AKS:** the node's **kubelet identity** pulls images, not the pod. Grant it `AcrPull` with `az aks update --attach-acr crcloudcart`. If ACR has public access disabled, the nodes must resolve `crcloudcart.azurecr.io` to the private endpoint; a missing private DNS zone link gives an `ImagePullBackOff` that looks like an authentication error (see [Azure: private DNS zones](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16)).

> **Mini-challenge:** a pod shows `Running`, `RESTARTS 14`, `READY 0/1`, and `describe` says "Last State: Terminated, Reason: Error, Exit Code: 139". What happened?

<details><summary>Answer</summary>

Exit 139 is 128 + 11, SIGSEGV: a segmentation fault, usually in native code (a native library, a base-image mismatch such as glibc vs musl, or an architecture mismatch). It's an app or image bug, not Kubernetes. Check `--previous` logs and whether the image was built for the node's architecture.
</details>

**What great candidates add:**
- Exit codes above 128 mean "killed by signal (code − 128)". 137 is 9 (KILL), 143 is 15 (TERM), 139 is 11 (SEGV).
- The CrashLoopBackOff delay resets after the container runs successfully for a while (10 minutes upstream), so a pod that crashes hourly never builds up a long back-off.
- `Pending` pods are what the **cluster autoscaler** and **NAP** watch. A pod pending for a reason no new node can solve (a taint nobody tolerates, an unbound PVC) won't trigger a scale-up.

**Red flags:**
- "CrashLoopBackOff is a Kubernetes error."
- Treating every 137 as an OOM.
- Deleting `Pending` pods to "retry".

**Interviewer follow-up:** *At 3 a.m. a new release of `catalog-api` shows `ImagePullBackOff` on some nodes and Running on others. The image exists in ACR. Explain.*

**Answer:** Different nodes, different pull paths. Likely candidates: a new node pool (from NAP or a recent upgrade) whose kubelet identity lacks `AcrPull`; nodes in a subnet whose route table or firewall blocks the ACR data endpoint (`*.data.azurecr.io` for geo-replicas); or a platform mismatch, with an `arm64` node pool and an `amd64`-only image. `kubectl describe pod` gives the exact error string, and `kubectl get pods -o wide` shows which nodes fail. Fix the identity, the egress rule or the multi-architecture build, rather than retrying.

**Interviewer follow-up:** *A pod is `Pending` with "0/12 nodes are available: 12 node(s) had volume node affinity conflict." What happened, and what's the quick fix?*

**Answer:** The pod's PVC is bound to an Azure Disk in, say, zone 1, and no schedulable node in zone 1 has room, or the zone-1 nodes were drained. Disks are zonal. Quick fix: add capacity in that zone (scale the zone-1 pool, or let NAP provision there). Real fix: zone-redundant storage where supported, `WaitForFirstConsumer` binding, and per-zone node pools so the autoscaler can grow the right zone. That's Chapter 7's month-6 story.

---

### Q15. What are the control plane components, and on AKS what does Microsoft run for you?

**Short answer:** The control plane is: **kube-apiserver**, the only front door, which authenticates, authorises, runs admission and is the only component that talks to **etcd**, the consistent key-value store holding all cluster state. **kube-scheduler** assigns pending pods to nodes (filter, then score). **kube-controller-manager** runs the reconciliation loops (Deployments, ReplicaSets, endpoints, nodes, Jobs). **cloud-controller-manager** talks to Azure: load balancers, routes and node lifecycle. On each node: **kubelet**, the container runtime (**containerd**), **kube-proxy** or Cilium, and the CNI and CSI plugins. On AKS, Microsoft runs and patches the control plane; you choose its tier and version, and you own the nodes, add-ons, workloads and upgrade timing.

**Full answer:**

The analogy: an air-traffic control tower. **etcd** is the **flight log**, the single record of truth. The **API server** is the **radio**: everyone talks through it, nobody writes in the log directly. The **scheduler** assigns **gates**. The **controllers** are **supervisors** who compare the plan with reality and fix the gap, forever. The **kubelet** is the **ground crew** at each gate.

```mermaid
flowchart TB
  subgraph CP["Control plane, run by Microsoft on AKS"]
    API["kube-apiserver"]
    ETCD["etcd"]
    SCH["kube-scheduler"]
    CM["kube-controller-manager"]
    CCM["cloud-controller-manager"]
  end
  subgraph Node["Each node, a VM in your node resource group"]
    KL["kubelet"]
    CR["containerd"]
    KP["kube-proxy or Cilium"]
    CNI["CNI and CSI plugins"]
  end
  U["kubectl, CI, GitOps"] --> API
  API <--> ETCD
  SCH --> API
  CM --> API
  CCM --> API
  CCM --> LB["Load Balancer"]
  KL --> API
  KL --> CR
```

| Component | Job | Fails how | AKS ownership |
|---|---|---|---|
| kube-apiserver | Authn, authz, admission, validation, storage | Slow or 429 under load | Microsoft; scales with the tier |
| etcd | Raft-replicated state | Quorum loss means read-only or down | Microsoft; you never touch it |
| kube-scheduler | Filter and score nodes for pending pods | Pods stay Pending | Microsoft |
| kube-controller-manager | Reconcile desired vs actual state | Drift isn't corrected | Microsoft |
| cloud-controller-manager | Azure LBs, routes, node lifecycle | Services stuck Pending an IP | Microsoft, acting with **your** cluster identity's permissions |
| kubelet | Runs pods on its node, reports status | Node NotReady | **You** upgrade it, through node image and version upgrades |
| containerd | Pulls images, runs containers (2.x on AKS 1.36 and later) | Pull or start failures | You, through node images |
| kube-proxy or Cilium | Service routing | Service traffic black-holed | AKS-managed DaemonSets on your nodes |

**AKS tiers:** **Free** has no uptime SLA and suits small dev clusters. **Standard** adds the financially backed SLA and a control plane sized for production. **Premium** adds **long-term support** (LTS) for a version. Kubernetes **1.37** is the latest upstream release; AKS supports **1.34 to 1.37**, and the portal and CLI default to N-1. CloudCart's month-1 surprise was that production ran on the **Free** tier: no SLA, and a CI script that listed every pod in every namespace every few seconds was slowing the API server for everyone.

**API Priority and Fairness:** the API server queues requests by priority level and flow. A noisy client gets **429 Too Many Requests** instead of starving the kubelets and controllers. The real fix for CloudCart's CI script was a **watch** (or a shared informer) instead of polling `list`, plus a dedicated service account so the noise was traceable.

> 🔗 **Deep dive:** the full anatomy, tiers and upgrade cadence are in [Chapter 2](#k8s-control-plane). Zero-downtime cluster upgrades are a Tier 3 topic.

**What great candidates add:**
- Kubernetes is **level-triggered**, not edge-triggered: controllers re-read the current state and converge, so a missed event isn't lost forever. That's why deleting a pod "fixes" things: the ReplicaSet controller notices the gap.
- Only the API server talks to etcd. If someone asks "how do you back up etcd on AKS?", the answer is "you can't and needn't; back up your **manifests** (GitOps) and your **data** (volumes and databases)".
- `kubectl get --raw /readyz?verbose` and `/livez` show API server health checks; on AKS some are restricted.

**Red flags:**
- "The scheduler starts the containers" (the kubelet does).
- "We SSH to the master node on AKS."
- Free tier in production.

**Interviewer follow-up:** *At 3 a.m. `kubectl` commands take 20 seconds and some return 429. Pods are still serving. What's happening, and what's at risk?*

**Answer:** The API server is overloaded or throttling a noisy client. Running pods keep serving, because the data plane doesn't need the API server second by second. What's at risk is everything that **changes**: rollouts, autoscaling, rescheduling after a node failure, endpoint updates. I'd look for the noisy client in the API server audit logs or the "requests by user agent" metrics in Azure Monitor, then disable or fix it (a CronJob polling `list pods` cluster-wide, a misconfigured operator in a hot loop). If the cluster is on the Free tier, moving to Standard is part of the fix.

**Interviewer follow-up:** *If the whole AKS control plane went away for ten minutes, what would users notice?*

**Answer:** Probably nothing at first. Existing pods keep running, kube-proxy rules or eBPF maps stay programmed, and traffic flows. What stops: new pods aren't scheduled, failed pods aren't replaced, HPA and KEDA can't scale, endpoints don't update when pods die, and certificates or tokens that need renewal can't be issued. So a node failure **during** the outage becomes user-visible. That's why the SLA tier and multi-zone nodes both matter.

---

### Q16. What happens, step by step, between `kubectl apply` and a pod serving traffic?

**Short answer:** `kubectl` sends the object to the **API server**, which **authenticates** (on AKS, an Entra token via kubelogin), **authorises** (Kubernetes RBAC or Azure RBAC), runs **mutating** then **validating admission** (including Pod Security Admission and policy webhooks), validates the schema and stores it in **etcd**. Controllers watching the API react: the **Deployment controller** creates a ReplicaSet, the **ReplicaSet controller** creates pods, the **scheduler** binds each pod to a node, and that node's **kubelet** asks **containerd** to create the sandbox, the **CNI** to wire its network, pull images and start containers. Once the **readiness probe** passes, the **EndpointSlice controller** adds the pod IP and kube-proxy or Cilium starts routing Service traffic to it.

**Full answer:**

```mermaid
sequenceDiagram
  participant K as kubectl
  participant A as kube-apiserver
  participant E as etcd
  participant C as Controllers
  participant S as Scheduler
  participant L as kubelet on node
  participant R as containerd and CNI
  K->>A: apply Deployment with Entra token
  A->>A: authenticate, authorise, mutate, validate, PSA
  A->>E: store Deployment
  A-->>C: watch event
  C->>A: create ReplicaSet, then Pods
  A-->>S: watch event, Pod has no node
  S->>A: bind Pod to aks-apps-vmss000004
  A-->>L: watch event, Pod assigned to me
  L->>R: create sandbox, CNI assigns IP, pull image, start
  L->>A: status Running, then Ready after readiness passes
  A-->>C: EndpointSlice controller adds pod IP
  Note over L,R: kube-proxy or Cilium now route Service traffic to the pod
```

Everything is **watch-based**: no component calls another directly. Each one watches the API server for objects it cares about and writes its results back. That's why Kubernetes survives restarts of any single controller: it just re-reads state.

**Where it can stop, and what you'd see:**

| Step | Failure | Symptom |
|---|---|---|
| Authentication | Expired Entra token, kubelogin missing | `Unauthorized` |
| Authorisation | No RBAC permission | `Forbidden: User ... cannot create deployments` |
| Admission | PSA `restricted` violation, policy denies an unsigned image | Error on `apply`, or for a Deployment, a ReplicaSet with `FailedCreate` events |
| Scheduling | No node fits | Pod `Pending` with reasons |
| Image | Pull fails | `ImagePullBackOff` |
| Network | CNI can't allocate an IP | `ContainerCreating` with "failed to allocate" events |
| Start | App crashes | `CrashLoopBackOff` |
| Ready | Readiness fails | `Running`, `0/1 Ready`, no endpoints |

> **Watch out!** For a **Deployment**, admission rejections of the **pods** don't show on `kubectl apply`: the Deployment is accepted, then the ReplicaSet controller fails to create pods. You see it only in `kubectl describe rs` or events. CloudCart lost an hour in month 7 to this when PSA moved to `enforce: restricted`: "apply succeeded, but no pods appeared".

**What great candidates add:**
- `kubectl apply` is **declarative**: it computes a three-way merge between the last-applied configuration, the live object and the new file. **Server-side apply** moves that to the API server and tracks **field ownership**, which is what GitOps controllers use to avoid fighting with HPAs over `replicas`.
- `--dry-run=server` runs authentication, authorisation and admission without storing anything. It's the honest way to test policies.
- The pod is visible to Services **only** after readiness passes, and removed from them **asynchronously** on termination, which is the root of many rollout errors (Tier 3).

**Red flags:**
- "kubectl talks to the nodes."
- "The scheduler creates pods."
- Not mentioning admission at all.

**Interviewer follow-up:** *At 3 a.m. a GitOps sync of `checkout-api` reports success, but the old version is still serving. Where in this chain do you look?*

**Answer:** Between "Deployment stored" and "pods created". `kubectl get rs -n checkout` shows whether a new ReplicaSet exists; `kubectl describe rs` on it shows `FailedCreate` events if admission rejected the pods (PSA, an image-signature policy, a ResourceQuota that's full). If the ReplicaSet has pods, check whether they're Pending or not Ready. "Sync succeeded" only means the **Deployment object** matches Git, not that the rollout finished; that's why GitOps health checks should wait for rollout status (Tier 2, Q35).

**Interviewer follow-up:** *Why doesn't the scheduler just start the container itself?*

**Answer:** Separation of concerns and failure isolation. The scheduler only decides **where**, by writing a binding. The kubelet on that node owns **how**: runtime, volumes, network, probes, restarts. If the scheduler crashes, running pods are unaffected and a new scheduler instance picks up pending pods from the API server. If one kubelet dies, only its node is affected. Each piece is replaceable because they communicate only through state in the API server.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Container vs VM in one line? | A container is a process sharing the host kernel; a VM has its own kernel on a hypervisor. |
| What makes a container? | Namespaces (see), cgroups (use), capabilities, seccomp and an LSM (do), overlayfs (root). |
| Root in the container is root on the host? | UID 0 on the shared kernel unless user namespaces are used; fenced by namespaces, capabilities and seccomp. |
| What creates an image layer? | Each filesystem-changing instruction: `RUN`, `COPY`, `ADD`. |
| Deploy by tag or digest? | Digest in production. |
| Chiseled .NET runtime tag? | `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled`. |
| What do containers in a pod share? | Network namespace (IP and ports) and, optionally, volumes. |
| Native sidecars stable since? | Kubernetes 1.33. |
| Who creates ReplicaSets? | Deployments. Never create them by hand. |
| One pod per node? | DaemonSet. |
| Stable names and a disk per replica? | StatefulSet with a headless Service. |
| Default Service type? | ClusterIP. |
| NodePort range? | 30000–32767. |
| Can you ping a ClusterIP? | No; it exists only as routing rules. |
| First check for a 503 with healthy pods? | The EndpointSlices: is the selector matching any Ready pod? |
| Are namespaces a security boundary? | Not by themselves; add RBAC, network policies, PSA and quotas. |
| Liveness should check the database? | Never. |
| Readiness failing does what? | Removes the pod from Service endpoints; no restart. |
| Startup probe does what? | Holds off the other probes until the app has started. |
| Request vs limit? | Request: scheduling and CPU share. Limit: throttle (CPU) or kill (memory). |
| CPU limits on APIs? | Usually not; they cause throttling and p99 spikes. |
| Memory limit? | Always; equal to the request is the safe default. |
| In-place pod resize GA? | Kubernetes 1.35. |
| QoS classes? | Guaranteed, Burstable, BestEffort; derived, never set. |
| Exit 137? | SIGKILL: OOM kill, or killed after the grace period. |
| Exit 143? | SIGTERM, a normal shutdown. |
| CrashLoopBackOff cap? | Back-off doubles from 10 s to a 5-minute cap. |
| Are Secrets encrypted? | Base64 in the object; encrypted at rest in etcd; protect with RBAC or keep them in Key Vault. |
| `list secrets` is read-only? | No; it returns the values. |
| Debug a shell-less image? | `kubectl debug` with an ephemeral container and `--target`. |
| Who talks to etcd? | Only the API server. |
| AKS tiers? | Free (no SLA), Standard (SLA), Premium (adds LTS). |
| Latest Kubernetes, AKS range? | 1.37; AKS supports 1.34–1.37, default N-1. |
| `apply` succeeded but no pods? | Check the ReplicaSet for `FailedCreate`: admission or quota. |

## Where to go next

- [Tier 2](#k8s-interview-tier2): CNI and IP planning, kube-proxy modes, CoreDNS, Gateway API and the ingress-nginx migration, AGC, cert-manager, Workload ID, Key Vault CSI, network policies, PSA, Entra RBAC, HPA, KEDA, VPA, NAP, PDBs and GitOps.
- [Tier 3](#k8s-interview-tier3): forensics, zero-downtime upgrades, the rollout 502 race, multi-cluster DR and AKS vs ACA.
- [AKS and kubectl cheat sheet](#k8s-cheatsheet) and [the CloudCart story](#k8s-story).
- Chapters: [containers](#k8s-containers), [control plane](#k8s-control-plane), [pod lifecycle](#k8s-pod-lifecycle), [networking](#k8s-networking), [secrets and config](#k8s-secrets-config), [stateful storage](#k8s-stateful-storage), [security](#k8s-security).
- Related tracks: [Services: where do services live?](#services-compute), [Services: zero-downtime deployments](#services-deployments), [Design Patterns: health endpoint monitoring](#dp-ops-security/h-pattern-health-endpoint-monitoring), [System Design: scaling out and statelessness](#sd-scaling), [Security: secure SDLC and image signing](#sec-devsecops).

## Sources

- Kubernetes documentation, concepts: https://kubernetes.io/docs/concepts/
- Kubernetes releases: https://kubernetes.io/releases/
- Pods, init containers and sidecar containers: https://kubernetes.io/docs/concepts/workloads/pods/ and https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/
- Kubernetes v1.33 release (native sidecars stable): https://kubernetes.io/blog/2025/04/23/kubernetes-v1-33-release/
- Workloads: Deployments, StatefulSets, DaemonSets, Jobs: https://kubernetes.io/docs/concepts/workloads/controllers/
- Services and EndpointSlices: https://kubernetes.io/docs/concepts/services-networking/service/
- Labels and selectors: https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/ and recommended labels: https://kubernetes.io/docs/concepts/overview/working-with-objects/common-labels/
- Namespaces: https://kubernetes.io/docs/concepts/overview/working-with-objects/namespaces/
- Liveness, readiness and startup probes: https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/
- Resource management for pods and containers: https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/
- In-place pod resize GA in v1.35: https://kubernetes.io/blog/2025/12/19/kubernetes-v1-35-in-place-pod-resize-ga
- Pod QoS classes and node-pressure eviction: https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/ and https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/
- ConfigMaps and Secrets, and good practices for Secrets: https://kubernetes.io/docs/concepts/configuration/secret/ and https://kubernetes.io/docs/concepts/security/secrets-good-practices/
- Debugging pods and ephemeral containers: https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/
- Kubernetes components and API Priority and Fairness: https://kubernetes.io/docs/concepts/overview/components/ and https://kubernetes.io/docs/concepts/cluster-administration/flow-control/
- OCI image specification: https://github.com/opencontainers/image-spec
- Linux namespaces and cgroup v2: https://man7.org/linux/man-pages/man7/namespaces.7.html and https://docs.kernel.org/admin-guide/cgroup-v2.html
- AKS supported Kubernetes versions: https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions
- AKS pricing tiers: https://learn.microsoft.com/azure/aks/free-standard-pricing-tiers
- AKS core concepts and ACR integration: https://learn.microsoft.com/azure/aks/core-aks-concepts and https://learn.microsoft.com/azure/aks/cluster-container-registry-integration
- .NET chiseled container images: https://learn.microsoft.com/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu
