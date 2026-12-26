---
title: Interview bank · Tier 1, containers, pods, services, probes and resources
track: Kubernetes and AKS
date: 2026-12-02
summary: Sixteen basic Kubernetes questions. They cover what a container really is, namespaces, cgroups, image layers, pods, workload controllers, Service types, probes, requests, limits, QoS, ConfigMaps, Secrets, labels, namespaces, kubectl debugging, the pod status decoder and the control plane, each with a CloudCart answer and 3 a.m. follow-ups.
---

"The service doesn't answer. What do you do?" "I restart it," says almost everybody, and it takes two seconds. The interviewer nods and asks: "And why would that help?"

After these sixteen questions, you can say what really happens behind the words pod, probe and limit. And you can find out why a pod is broken before you touch it.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a container differs from a virtual machine.
- Choose the right workload and Service type for a job.
- Explain probes, requests, limits and eviction order.
- Find why a pod is broken using `kubectl`.
- Describe what happens after `kubectl apply`.

## In short

This is part 1 of the Kubernetes and AKS interview questions: **Q1–Q16, the foundations**. Every platform interview starts here. Many end here too.

A staff-level interviewer may spend fifteen minutes on "what's the difference between a request and a limit?" The answer shows whether you have been paged for an `OOMKilled` pod, or only read about one.

The questions cover:

- **containers**: container vs VM, Linux namespaces and cgroups, and image layers;
- **workloads**: pod vs container, and Deployment vs ReplicaSet vs StatefulSet vs DaemonSet vs Job;
- **traffic**: the Service types, labels and selectors, and Kubernetes namespaces;
- **health and resources**: the three probes, requests vs limits, and QoS classes;
- **config**: ConfigMap vs Secret;
- **operations**: kubectl debugging, the pod status decoder, the control plane parts, and what really happens after `kubectl apply`.

Every full answer uses **CloudCart**. It is a grocery marketplace in the UK and EU. Its 30 .NET and Node.js services moved from overloaded VMs onto `aks-cloudcart-prod-uks`. If you do not know the team yet, read [the CloudCart story](#k8s-story) first.

> **Aha!** Tier 1 questions are not easy questions. They are *minimum level* questions. "A container is a lightweight VM" is fine for a recruiter. For a platform interviewer, that sentence ends the interview. Everything you say later about security, limits and noisy neighbours needs one fact: a container is **a normal Linux process with a limited view of the machine**.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Mechanism** (how it works) | You say what Linux or the kubelet really does: the cgroup file written, the iptables rule added, the signal sent. |
| **Failure thinking** | You say how it breaks at 3 a.m. before they ask. |
| **Proportionality** (judgement) | You know which default settings are fine and which cause problems. |
| **Platform fluency** | You can name the AKS setting, the `kubectl` command and the field in the YAML. |
| **Honesty** | You say "check the current docs" for numbers that change between versions. You do not guess. |

### The answer framework

Use the same five steps for almost every question. Step 3 is the one that people leave out: what do you see in the terminal when a pod reaches its memory limit?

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
| [Tier 3](#k8s-interview-tier3) | Q39–Q56 | Investigations, upgrades with no downtime, multi-cluster disaster recovery and AKS vs ACA |

"Which of these would you repair first?" asks Ritu.

"The Secrets in Git," says the candidate. "That sounds the worst."

"It's bad. But look at the top right corner. What hurts every week *and* takes the whole site down?"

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

> **Try this yourself:** hide the full answer. Read only the question and say your answer aloud with a timer. Aim for 30 seconds for the short version and 3 minutes for the full one. Then answer the follow-ups before you read them. The follow-ups are the real interview.

---

## Containers and images

"A container is a small machine," says the candidate.

"Good," says Vikram. "Then where is its kernel?"

The candidate looks at the ceiling. It isn't there, either.

### Q1. What is the difference between a container and a virtual machine?

> **The idea:** The key is where the wall sits. A virtual machine brings its own operating system core. A container borrows the host's core and only gets a private view.

**Short answer:** A virtual machine copies **hardware** in software. A hypervisor (the program that runs VMs) gives each VM its own virtual CPU, memory and disk. Each VM starts **its own kernel** (the core of the operating system).

A container gives a separate **view of the operating system**. It is a normal Linux process on the host, and it shares the host's kernel. The kernel limits it with **namespaces** (what it can see) and **cgroups** (what it can use).

So containers start in milliseconds and you can pack many on one machine. But the wall between them is the shared kernel, which is weaker than a hypervisor.

**Full answer:**

Compare them to homes. A VM is a **separate house**. It has its own foundations, water pipes and front door.

A container is a **flat in a block**. It has its own front door and meter, but shares the building's foundations and pipes with other flats. A fire in one house rarely spreads.

A burst pipe in the block can flood several flats.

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
| Start time | Tens of seconds to minutes | Milliseconds to seconds, mostly image download |
| Density | Tens per host | Hundreds per host |
| Isolation boundary | Hypervisor | Kernel features: namespaces, cgroups, seccomp, capabilities, LSMs |
| Typical escape | Rare hypervisor bugs | Kernel bugs, privileged containers, mounted host paths, root without user namespaces |
| Patching | Patch every guest OS | Patch the host kernel once, rebuild images for the other software |

**CloudCart's week-1 crisis:** the team used containers like VMs. Images had SSH servers and a full SDK (developer tools), at 1.2 GB each. Then someone found that a developer's shell inside `order-worker` ran as **UID 0** (the root user).

Sanjay posted "possible container breakout" in the platform channel. It was not a breakout (an escape to the host). It was **root in the container**.

Without user namespaces, that is UID 0 on the host kernel too. Only namespaces, removed capabilities (special rights) and seccomp (a filter on system calls) hold it back. This was not a breach.

But one kernel bug or one `privileged: true` could make it one. The fix was a non-root chiseled (very small) image and a `securityContext` (see Q3 and [Chapter 1](#k8s-containers)).

On AKS, every node is itself an Azure VM. So you get **both** layers. A hypervisor separates CloudCart's nodes from other Azure customers. A shared kernel is what CloudCart's own pods have on one node.

> 🔗 **Deep dive:** the gentle version, with the shipping container comparison, is in [Services: Containers 101](#services-compute/h-containers-101-the-shipping-container-of-software) and [Services Q15](#services-interview-junior/h-q15-containers-vs-virtual-machines-what-s-the-difference). This page goes one level deeper.

**What great candidates add:**
- Sometimes the shared kernel is not enough (untrusted code, build agents used by several teams). Then you add a **sandbox** (an extra safety wall): gVisor, or Kata Containers, which runs each pod in a small VM. AKS offers **Pod Sandboxing** based on Kata. Check the current docs for its status and supported node OS.
- Windows containers also share a kernel, the **Windows** kernel. A Windows container cannot run on a Linux node. So AKS needs separate Windows node pools.
- Containers do not fully end "works on my machine". The **kernel version** and cgroup version still come from the node. A Node.js app that reads cgroup v1 files breaks on a cgroup v2 node.

**Red flags:**
- "A container is a lightweight VM."
- "Containers are secure by default because they're isolated."
- "We SSH into the container to fix things."

**Interviewer follow-up:** *It's 3 a.m. and a security scanner reports "container breakout on node 4". What do you check first?*

**Answer:** First: is it a real escape, or just "root in the container"? I would run `kubectl get pod <pod> -o jsonpath='{.spec.containers[*].securityContext}'` and `kubectl get pod <pod> -o yaml`. I look for `privileged: true`, `hostPID`, `hostNetwork`, `hostPath` mounts and added capabilities such as `SYS_ADMIN`. Any of these turns "root in a container" into "root on the node".

Then I check Defender for Containers runtime alerts for real signs of escape: processes in the host PID namespace, or writes to host paths. If it is only UID 0 with default capabilities, it is a P2 (lower priority) clean-up item, not a breach.

If it is privileged with a host mount, I cordon the node (stop new pods going there). I keep it for investigation and do not delete it. I also change any secrets that the node's identity could reach.

**Interviewer follow-up:** *Why does a container start in a second when a VM takes a minute?*

**Answer:** Because nothing has to boot. To start a container, Linux calls `clone()` with new namespace flags, writes some cgroup files, mounts an overlay (layered) filesystem and runs the start command with `exec()`. The kernel is already running.

On AKS the slow part is almost always the **image pull** (download). That is why CloudCart's 1.2 GB images made scale-out take minutes in week 1. So image size affects scaling, not only storage.

---

### Q2. Which Linux features make a container? Explain namespaces and cgroups.

> **The idea:** There is no single "container" feature in Linux. Separate features control what a process sees, what it uses and what it may do.

**Short answer:** **Namespaces** control what a process can **see**. Each namespace type gives the process its own copy of one shared resource:

- PID (process list);
- network (interfaces, IPs, routes, ports);
- mount (file tree);
- UTS (hostname);
- IPC (process messaging), user (user ID mapping), cgroup and time.

**Control groups (cgroups)** control what a process can **use**: CPU share and quota, maximum memory, number of processes and disk I/O. Current AKS node images use cgroup v2. Then **capabilities**, **seccomp** and a security module (LSM) such as AppArmor or SELinux limit what it can **do**.

Add a layered filesystem for its root folder, and you have a container.

**Full answer:**

Compare namespaces to **blinkers** on a horse. The horse is on the same road, but it sees only its own lane. cgroups are the **reins**. They limit how fast it can go and how much it can eat.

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

Here is how Kubernetes uses them, for one `basket-api` pod:

| Kubernetes concept | Linux mechanism |
|---|---|
| A pod's IP address | A **network namespace** shared by every container in the pod, with a veth pair (a virtual network cable) to the node |
| `localhost` between sidecar and app | The same network namespace |
| `resources.requests.cpu: 250m` | `cpu.weight` on the container's cgroup: its share when the CPU is busy |
| `resources.limits.cpu: 500m` | `cpu.max` = `50000 100000`: 50 ms of CPU time in each 100 ms period, then throttled (slowed down) |
| `resources.limits.memory: 512Mi` | `memory.max` = 536870912: above that, the kernel's OOM (out of memory) killer kills a process in the cgroup |
| `runAsNonRoot`, `capabilities.drop: [ALL]` | The user ID the process runs as, and its set of capabilities |
| `seccompProfile: RuntimeDefault` | A seccomp filter that blocks system calls that are rarely needed |

You can see this yourself on a node:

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

> **Watch out!** The cgroup folder path above is the shape used by the systemd driver. It changes with the node image and QoS class. Treat the paths as a shape only, and check the current docs for your node image.

**CloudCart's week-1 confusion:** an engineer ran `top` inside a container and saw only two processes. Then he ran it on the node and saw 400. "So the container is a separate machine." No.

The **PID namespace** hides the other 398. The same engineer was surprised that `free -m` inside the container showed the node's full 64 GB. `free` reads `/proc/meminfo`, and that file is not separated by namespaces.

The real limit is in `memory.max`. This is why older runtimes, and older .NET and JVM versions, chose their memory size from the wrong number.

**What great candidates add:**
- **cgroup v2** is one single tree. It counts memory better and reports pressure stall information (PSI: time spent waiting for resources). Current AKS node images use cgroup v2. Old runtimes and agents that only read cgroup v1 files break on it.
- **User namespaces** for pods (`hostUsers: false`) map root in the container to a normal user on the host. This removes most of the "root in the container" risk. Check the current docs for its status on your AKS version and node OS.
- Namespaces alone are **not** a security wall. The kernel is shared, so every container can reach a kernel bug. That is why seccomp, removed capabilities and patched node images matter.

**Red flags:**
- Cannot name more than "network and PID".
- Thinks Kubernetes, not the kernel, enforces memory limits.
- "The container can't see other processes, so it can't affect them." (Without limits it can take all their resources.)

**Interviewer follow-up:** *A .NET pod has a 512 MiB memory limit, but `free -m` inside it shows 64 GB. Who's lying, and does it matter?*

**Answer:** Nobody is lying. `free` reads `/proc/meminfo`, which shows the node. The kernel enforces `memory.max` on the cgroup.

It matters when a runtime sizes itself from the wrong number. Modern .NET reads the cgroup limit. It sets the hard limit of the GC heap (managed memory) to a percentage of it.

You can tune this with `DOTNET_GCHeapHardLimitPercent`. A runtime or native library may ignore the cgroup and use memory as if it had 64 GB. Then the kernel kills it at 512 MiB with exit code 137.

That is the same 512 MiB limit that Amit's basket service hit at midnight in Q10.

**Interviewer follow-up:** *Two containers in the same pod both bind port 8080. What happens?*

**Answer:** The second one fails with "address already in use". Containers in a pod share **one network namespace**: one IP and one set of ports. That is also why a sidecar (helper container) can reach the app on `localhost:8080`.

Containers in **different** pods can both use 8080, because each pod has its own network namespace and IP.

---

### Q3. How do image layers work, and why was CloudCart's .NET image 1.2 GB?

> **The idea:** An image is a stack of file changes. Whatever a build step adds stays in its layer, so careless steps make images big.

**Short answer:** An OCI image (the standard container image format) is a **manifest** (a list) plus a config (start command, settings, user). The manifest lists **layers**. Each layer is a compressed file of filesystem changes, named by its SHA-256 **digest** (a content hash).

Each `RUN`, `COPY` and `ADD` instruction creates a new layer. When the container runs, containerd stacks the read-only layers with **overlayfs** and adds a thin writable layer. Layers are named by their content, so nodes can cache and share them.

CloudCart's image was huge for three reasons:

- it shipped the **SDK** (build tools) instead of the runtime;
- it ran `apt-get install` without cleaning up;
- it copied the whole code repository before restoring packages, so every change rebuilt every layer.

**Full answer:**

An image is like a stack of clear **plastic sheets** on a projector. Each sheet adds or covers something. You see the combined picture. Two images with the same bottom sheets need only one copy of them on the node.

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

**Why layer order matters:** a cached layer can be reused only if every layer below it is unchanged. CloudCart's first Dockerfile:

```dockerfile
# Week 1: 1.2 GB, hundreds of CVEs, slow to build and slow to pull
FROM mcr.microsoft.com/dotnet/sdk:10.0
WORKDIR /src
COPY . .                              # any source change invalidates everything below
RUN apt-get update && apt-get install -y curl vim openssh-server
RUN dotnet restore && dotnet publish -c Release -o /app
ENTRYPOINT ["dotnet", "/app/Basket.Api.dll"]   # runs as root
```

The fixed one. It builds in several stages and ends on a chiseled runtime:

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
| CVE count (known security flaws) | Hundreds | A few, mostly in the runtime, fixed by rebuilding |
| Rebuild after a code change | Every layer | Only the last two |

**Tags vs digests:** a tag (`basket-api:1.4.2`) is a name that can be moved to another image. A digest (`basket-api@sha256:4bd…`) is the content itself. In production, CloudCart deploys by digest, so "what is running" is exact. It also signs images, so the cluster can check them before running them (see [Security: signing and verifying images](#sec-devsecops/h-signing-and-verifying-images)).

**Why size is a scaling problem:** at 7 p.m. on a sale day the cluster autoscaler adds a node. That node has an **empty cache**. Every new pod waits for its layers to download.

At 1.2 GB this took minutes. Three things reduce it: smaller images, base layers shared across services, and ACR artifact streaming where available (check the current docs for status).

**What great candidates add:**
- Deleting a file in a later layer **does not** make the image smaller. The data is still in the earlier layer. Clean up in the same `RUN` that made the files, or use multi-stage builds.
- `imagePullPolicy: IfNotPresent` with a digest that never changes is safe and fast. `Always` with a `latest` tag is slow and you cannot repeat the result.
- A chiseled image has **no shell** (command line), so `kubectl exec -- sh` fails. You debug with an ephemeral (temporary) container (Q13). This is good, not a bug.

**Red flags:**
- "We use `latest` so we always get the newest."
- "Layers are just a Docker thing." (They are part of the OCI image standard, used by containerd on AKS.)
- Running `apt-get upgrade` in the Dockerfile as the way to patch.

**Interviewer follow-up:** *At 3 a.m. a deployment rolls out a hotfix, but half the pods still run the old code. The tag is `basket-api:hotfix`. What happened?*

**Answer:** The tag was moved to a new image. Some nodes already had `basket-api:hotfix` cached. With `imagePullPolicy: IfNotPresent` they used the old copy.

Other nodes downloaded the new one. I would confirm with `kubectl get pods -o jsonpath='{range .items[*]}{.spec.nodeName}{"\t"}{.status.containerStatuses[0].imageID}{"\n"}{end}'`. It shows the **digest** that each pod really runs.

Fix now: deploy again by digest. Fix for good: tags that cannot change in ACR (tag locking), and a pipeline that writes digests into the manifests.

**Interviewer follow-up:** *Scale-out takes four minutes on new nodes but five seconds on warm ones. What do you change?*

**Answer:** Make images smaller and share layers. Use multi-stage builds and chiseled base images. Use one common base image across services, so a new node downloads the shared layer only once.

Use fewer and smaller layers. Put ACR in the same region with a private endpoint. For sale days I would also keep a few spare nodes warm.

Low-priority placeholder pods hold the space, so a new pod lands on a node that already exists. Tier 2, Q31–Q33 has the deeper scaling answers.

---

## Pods and workloads

"How many containers do you put into one pod?" asks Ritu.

"As many as fit," says the candidate.

"The catalogue needs ten copies tonight, and the basket needs two. And now?"

### Q4. Pod vs container: why does Kubernetes schedule pods, not containers?

> **The idea:** Some programs must live together on one machine and share an address. The pod is the wrapper that keeps them together.

**Short answer:** A **pod** is the smallest thing Kubernetes schedules (places on a node). It is one or more containers that **always run on the same node**. They **share a network namespace** (one IP, one set of ports, `localhost` between them) and can share **volumes** (folders).

Kubernetes schedules pods because some programs only make sense together, such as an app and its proxy sidecar, or an app and its log sender. Most pods have one app container. Extra containers are **init containers** (they run and finish first) or **sidecars**, which are a built-in, ordered feature since Kubernetes 1.33.

**Full answer:**

Think of a container as a **person** and a pod as a **hotel room**. People in one room share the room number (IP) and the bathroom (volumes). They can talk without a phone (`localhost`). The hotel gives out rooms, not people.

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

Inside, the kubelet (the node agent) asks containerd to create a **sandbox**. This is a tiny `pause` process that owns the pod's network namespace. The CNI plugin (network plugin) gives that namespace its IP.

Every app container then **joins** the sandbox. If the app container crashes and restarts, the IP stays, because the sandbox is still alive.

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

Before native sidecars, a sidecar was just another container in `containers`, with no order. This caused three problems:

- the app could start before its proxy was ready;
- on shutdown, the proxy could stop first and lose the app's last requests;
- Jobs never finished, because the sidecar never stopped.

Native sidecars fix all three. They start before the app, keep running, and stop after it.

**When to put two containers in one pod:** only when they **must** start and stop together, share a network or files, and scale **together**. Putting `basket-api` and `catalog-api` in one pod is wrong. They scale differently, deploy separately and fail separately.

> 🔗 **Deep dive:** the sidecar and ambassador patterns are in [Design Patterns: Sidecar](#dp-sidecar-ambassador/h-pattern-sidecar). The pod lifecycle in detail is in [Chapter 3](#k8s-pod-lifecycle).

**What great candidates add:**
- A pod **can die and be replaced at any time**. Each replacement gets a new IP. Nothing should call a pod directly. Use a Service (Q6).
- The scheduler adds up the resource requests of all containers in a pod. So a heavy sidecar on every pod costs a lot at scale.
- Static pods are run by the kubelet from files, not by the API server. Self-managed clusters run their control plane this way. On AKS you do not see the control plane pods at all.

**Red flags:**
- "One pod per microservice, with all its dependencies inside it" (the database in the same pod as the API).
- Not knowing that containers in a pod share an IP.
- "We restart the pod to fix memory leaks", as a plan.

**Interviewer follow-up:** *At 3 a.m. a `CronJob` that runs nightly order exports shows "1/2 Running" for six hours. Why, and what's the fix?*

**Answer:** The main container finished. But a **classic sidecar** in `containers` (a log sender or proxy) never stops. So the pod never completes and the Job never succeeds.

On 1.33 and later, move the sidecar into `initContainers` with `restartPolicy: Always`. Kubernetes then stops it after the main container finishes. Also set `activeDeadlineSeconds` on the Job.

Then a stuck run fails clearly and does not hold nodes all night.

**Interviewer follow-up:** *Why does a pod keep its IP when its container restarts, but lose it when the pod is replaced?*

**Answer:** The IP belongs to the pod sandbox's network namespace, which the `pause` container holds. A container restart (crash, failed liveness check) happens inside the same sandbox, so the IP stays. A replacement pod (from a rollout, eviction or drain) gets a new sandbox and a new IP from the CNI.

Anything that saved the old IP breaks. Examples: a client that caches DNS for a long time, or an address written into the code.

---

### Q5. Deployment vs ReplicaSet vs StatefulSet vs DaemonSet vs Job: when do you use each?

> **The idea:** Ask what the work needs. Does it finish? Does each copy need its own name and disk? Must it run on every node?

**Short answer:**

- **Deployment:** for stateless pods that can replace each other. It manages **ReplicaSets**, one for each version, to do rolling updates and rollbacks. You almost never create a ReplicaSet yourself.
- **StatefulSet:** for pods that need a **fixed identity**: fixed names (`search-0`, `search-1`), start and stop in order, and **one PersistentVolumeClaim (disk request) per replica**.
- **DaemonSet:** **one pod on every node**, for log agents, node metrics exporters, CNI and CSI (storage) plugins.
- **Job:** work that **runs to the end and stops**.
- **CronJob:** Jobs on a schedule.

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
| **Deployment** | Random ending | Shared or none | Rolling, by swapping ReplicaSets | `basket-api`, `catalog-api`, `checkout-api` |
| **ReplicaSet** | Random ending | Shared or none | None of its own | Created by Deployments, never by hand |
| **StatefulSet** | Numbered: `search-0`, `search-1` | One PVC per replica, kept when rescheduled | In order, one at a time, highest number first | The search index, and the RabbitMQ that should have been Service Bus |
| **DaemonSet** | One per matching node | Usually `hostPath`, read only | Node by node | Log sender, node problem detector |
| **Job** | Random ending | Temporary | n/a | Nightly price import |
| **CronJob** | Job per schedule | Temporary | n/a | Hourly abandoned-basket emails |

**How a Deployment rollout really works:** the Deployment controller turns the pod template into a hash, stored in a `pod-template-hash` label. A new template means a new ReplicaSet. The controller scales the new one up and the old one down, within `maxSurge` (extra pods allowed) and `maxUnavailable` (pods allowed to be down).

Old ReplicaSets stay at zero replicas (up to `revisionHistoryLimit`). `kubectl rollout undo` scales one of them back up.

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

**CloudCart's month-1 mistake:** the nightly `batch` price import ran as a Deployment with a `while true` loop and a sleep. When it crashed half way, Kubernetes restarted it, and it imported the first half again.

As a **Job** with `backoffLimit: 2` and an import that is safe to repeat, a failure is visible, limited and safe to retry. The job also moved to the tainted (reserved) `batch` node pool. There it joined `order-reconcile`, the nightly job whose memory requests helped remove CoreDNS in the month-1 crisis in [Chapter 2](#k8s-control-plane).

**What great candidates add:**
- A StatefulSet gives a **fixed identity**, not **high availability**. If `search-0`'s node dies, `search-0` starts again with the **same** disk, and an Azure Disk is tied to one zone. That is the month-6 crisis in [Chapter 7](#k8s-stateful-storage).
- Deleting a StatefulSet does not delete its PVCs by default. `persistentVolumeClaimRetentionPolicy` controls that.
- A DaemonSet sets tolerations (permission to run on reserved nodes), so it goes to nodes that other pods avoid. A heavy DaemonSet costs resources on **every** node, including expensive GPU nodes.
- Jobs support **indexed** completions for parallel work over a known set of items. `ttlSecondsAfterFinished` cleans them up.

**Red flags:**
- Running a database as a Deployment with a shared ReadWriteMany volume.
- Creating ReplicaSets directly.
- "StatefulSets make my app stateful-safe." (They do not copy data between replicas. Your app must.)

**Interviewer follow-up:** *At 3 a.m. a rollout of `checkout-api` is stuck at "2 of 6 updated replicas". The pager says error rates are normal. What do you do?*

**Answer:** First, stay calm. Normal error rates mean the old ReplicaSet is still serving. `kubectl rollout status deploy/checkout-api -n checkout` and `kubectl get rs -n checkout` show the split.

`kubectl describe pod` on a new pod usually shows why it is not Ready: a failing readiness check, `ImagePullBackOff`, or `Pending` because there is no room. If the release is bad, `kubectl rollout undo deploy/checkout-api -n checkout` scales the old ReplicaSet back up.

Set `progressDeadlineSeconds`. Then a stuck rollout reports `ProgressDeadlineExceeded`, and the pipeline or GitOps tool can raise an alert. No person has to find it at 3 a.m.

**Interviewer follow-up:** *Why does a StatefulSet replace pods one at a time, highest ordinal first?*

**Answer:** Stateful systems often have a leader or a quorum (the majority needed to make decisions), and the leader is often number 0. Updating from the top down keeps `-0` stable for longest. It never takes two members down at once, so a three-node cluster keeps its majority.

`podManagementPolicy: Parallel` relaxes the start order when the app does not need it. A `partition` lets you test a new version on the highest numbers only (a canary).

**Interviewer follow-up:** *Can you change a Deployment's `spec.selector` to fix a label typo?*

**Answer:** No. It cannot be changed in `apps/v1`. A change would leave the existing ReplicaSets with no owner.

You create a new Deployment with the right selector, move the traffic, then delete the old one. Or you delete with `--cascade=orphan` and create it again, and accept the risk. That is why selectors need a review on day one (Q7).

---

## Services and discovery

"The pod has an IP address," says the candidate. "Why don't we just call it?"

"Do that," says Ritu. "And tomorrow, after the rollout?"

"Then it has a new one. Who tells the others?"

### Q6. What are the Service types, and how does traffic actually reach a pod?

> **The idea:** Pods come and go, so callers need one stable address. The Service type says who can reach that address.

**Short answer:** A Service gives a changing group of pods **one stable name and virtual IP**. The types are:

- **ClusterIP** (the default): reachable only inside the cluster.
- **NodePort:** also opens a port (30000–32767) on every node.
- **LoadBalancer:** also asks the cloud for a load balancer. On AKS, the cloud-controller-manager sets up an **Azure Load Balancer**, public or internal.
- **ExternalName:** only a DNS CNAME (an alias) to something outside.
- **Headless** (`clusterIP: None`): no virtual IP. DNS returns the pod IPs directly. StatefulSets use this.

The virtual IP is not a real network interface. **kube-proxy** (iptables, IPVS or nftables rules) or **Cilium's eBPF** programs change the destination to the IP of a ready pod. They take these IPs from the **EndpointSlices** (lists of pod addresses).

**Full answer:**

A Service is like a **company's main phone number**. Callers dial one number. The switchboard sends each call to a staff member who is at their desk today. The staff change, but the number does not.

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
| **ClusterIP** | Inside the cluster | Virtual IP from the service CIDR (address range) | Every internal API: `basket-api`, `catalog-api` |
| **NodePort** | Any node IP on a high port | Rarely used directly | None; it is a building block |
| **LoadBalancer** | Public or VNet, through Azure Load Balancer | Cloud-controller-manager creates the frontend and rules; add `service.beta.kubernetes.io/azure-load-balancer-internal: "true"` for an internal one | The Service of the Gateway's own traffic handling |
| **ExternalName** | DNS alias | A CNAME, no proxying, no ports | An old payment endpoint during a move |
| **Headless** | DNS returns pod IPs | A DNS name for each pod in a StatefulSet | `search-0.search.catalog.svc.cluster.local` |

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

**What "ready" means here:** only pods that pass their **readiness probe** (health check) count as ready endpoints. This links to Q9: a pod that is alive but not ready gets no Service traffic. For example, a new `basket-api` pod that is still warming up shows `Running`, and no customer reaches it yet.

**`externalTrafficPolicy`:** there are two settings.

- `Cluster` (default): a LoadBalancer sends traffic to any node. That node may pass it to a pod on another node. SNAT (address rewriting) replaces the source IP.
- `Local`: only nodes with a ready pod get traffic. The client IP is kept and there is no extra hop. But traffic may spread unevenly.

> 🔗 **Deep dive:** how kube-proxy and eBPF really change packets is in Tier 2, Q20, and [Chapter 4](#k8s-networking). Traffic from outside belongs to Gateway API, Tier 2, Q22.

**What great candidates add:**
- You cannot `ping` a ClusterIP, and it does not appear in `ip addr`. It is an address that rules rewrite, not an interface. "Ping fails, so the Service is broken" is a common false alarm.
- Service DNS names are `<service>.<namespace>.svc.cluster.local`. Inside the same namespace, the short name works.
- Every `LoadBalancer` Service on AKS uses a frontend IP and rules on the cluster's Azure Load Balancer. One for each microservice is the wrong design. Put a Gateway in front.

**Red flags:**
- Making every service `type: LoadBalancer` with a public IP.
- "Services load-balance by round robin." (kube-proxy's iptables mode picks at random. IPVS and eBPF modes behave differently.)
- Writing pod IPs into the code.

**Interviewer follow-up:** *At 3 a.m. `checkout-api` gets "connection refused" calling `basket-api`, but every basket pod is Running. Where do you look?*

**Answer:** At the endpoints, not the pods. `kubectl get endpointslices -n basket -l kubernetes.io/service-name=basket-api` shows the IPs the Service really uses. If it is empty, the selector (label filter) does not match the pods' labels, or no pod is Ready.

If endpoints exist but refuse the connection, compare the Service's `targetPort` with the port the app really listens on. If the app listens on 8080 but `targetPort: 80`, you get "connection refused" from a healthy pod. `kubectl port-forward pod/<pod> 8080` tests the pod directly and splits the problem in two.

**Interviewer follow-up:** *A new internal LoadBalancer Service has been "Pending" for its external IP for twenty minutes. Why?*

**Answer:** The cloud-controller-manager could not create the Azure frontend. `kubectl describe svc` shows its events. Common causes:

- the cluster identity does not have the **Network Contributor** role on the subnet;
- the subnet is full;
- the IP is already taken;
- someone forgot the internal annotation, and a policy blocks public IPs.

You fix it in Azure, not in Kubernetes.

---

### Q7. How do labels and selectors work, and how can one wrong label take a service down?

> **The idea:** Kubernetes objects find each other by tags, not by name. A wrong tag breaks the link without any error message.

**Short answer:** **Labels** are key-value tags on any object. **Selectors** are searches over labels. They connect things in Kubernetes. All of these use selectors:

- a Service finds its pods;
- a Deployment finds its ReplicaSets and pods;
- a NetworkPolicy picks its targets;
- a PodDisruptionBudget (PDB) picks what it protects.

Nothing connects by name. So a spelling mistake in a label disconnects things with no error. A selector that is too wide connects things that should not be connected.

**Full answer:**

Labels are **coloured stickers**. A selector says **"everyone with a blue sticker, come here"**. Take a sticker off, and that person is no longer called. No error appears anywhere.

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

There are two kinds of selector:

| Kind | Example | Used by |
|---|---|---|
| Equality-based | `app.kubernetes.io/name=basket-api` | Services, `kubectl -l` |
| Set-based | `matchExpressions: [{key: tier, operator: In, values: [api, worker]}]` | Deployments, NetworkPolicies, PDBs, affinity (placement rules) |

**Three ways CloudCart got hurt:**

1. **The silent spelling mistake.** A change to Helm values renamed the pod label to `basket-apl`. The Deployment's selector came from the same value, so the pods ran well. The Service still looked for `basket-api`. Endpoints: zero. Every request got a 503 from the Gateway. No pod event, no crash. Only the empty EndpointSlice showed the cause.
2. **The greedy selector.** A canary (test) Deployment kept the label `app.kubernetes.io/name: basket-api`. So the **stable** Service sent some production traffic to the canary pods before anyone had planned it. Sometimes people do this on purpose (a cheap canary), but not here.
3. **The orphaned PDB.** A PodDisruptionBudget selected `app: basket`, an old label. It protected nothing. So a node upgrade drained all basket pods at once (Tier 2, Q34).

**The quarantine trick:** to debug a bad pod without killing it, **remove its label**. The ReplicaSet sees one pod fewer and creates a new one. The Service stops sending traffic to the old pod. The old pod stays alive for you to inspect.

```bash
kubectl label pod basket-api-7d9f8-x2kq4 -n basket app.kubernetes.io/name-   # trailing dash removes the label
kubectl get pods -n basket -L app.kubernetes.io/name                         # show the label as a column
```

**What great candidates add:**
- Use the **recommended labels** (`app.kubernetes.io/name`, `instance`, `version`, `component`, `part-of`, `managed-by`) the same way everywhere. Tools and dashboards need them.
- Labels are for **selecting**. **Annotations** are for extra notes, such as build URLs and checksums. You cannot select on annotations.
- A policy engine (Azure Policy for AKS or Kyverno) can **require** labels such as `team` and `cost-centre`. Then finance reports and on-call routing work.

**Red flags:**
- Putting the image tag or version in a Deployment's selector. The selector cannot be changed, so you can never roll out.
- "We link the Service to the Deployment by name."
- Not knowing that for a 503, you check for an empty EndpointSlice first.

**Interviewer follow-up:** *At 3 a.m., after a Helm upgrade, the Gateway returns 503 for `/basket`, every pod is Running and Ready, and nothing crashed. What's your first command?*

**Answer:** `kubectl get endpointslices -n basket -l kubernetes.io/service-name=basket-api`. If it is empty, compare `kubectl get svc basket-api -n basket -o jsonpath='{.spec.selector}'` with `kubectl get pods -n basket --show-labels`. A renamed label in the chart is the usual cause.

The fastest safe fix is to patch the **Service** selector to match the running pods. A Service selector can be changed, and no pod restarts. Then fix the chart.

Also add a CI check that renders the chart and confirms that every Service selects at least one pod template.

**Interviewer follow-up:** *Why isn't the Deployment's selector simply generated from its pod template?*

**Answer:** Because the selector defines **ownership**. It must stay the same when the template changes. If it changed with the template, every rollout would leave the old ReplicaSet with no owner. So Kubernetes makes you write it yourself, checks that it matches the template, and then does not let you change it.

---

### Q8. What are Kubernetes namespaces for, and what don't they isolate?

> **The idea:** A namespace groups names and rules. It is not a security wall by itself.

**Short answer:** A Kubernetes **namespace** is a **named area for names and rules** inside one cluster. Two teams can each have a ConfigMap called `config`. You also attach these to a namespace: **RBAC** permissions, **ResourceQuotas**, **LimitRanges**, **NetworkPolicies** and **Pod Security Admission** labels.

A namespace alone is **not** a security wall. Pods in different namespaces share nodes and kernels. By default, every pod can reach every other pod over the network. Nodes, PersistentVolumes, StorageClasses, CRDs and ClusterRoles do not belong to any namespace. And despite the name, this has nothing to do with Linux namespaces (Q2).

**Full answer:**

Namespaces are like **departments in one office building**. Each department has its own cabinet labels, its own budget and its own door list. But they share the lifts, the electricity and the air conditioning. Until you lock the doors, anyone can walk into any office.

| Attach to a namespace | What it gives you | CloudCart |
|---|---|---|
| RoleBinding | Who can do what, in this namespace only | The basket squad edits `basket`, reads `catalog` |
| ResourceQuota | Limits on total CPU, memory, pods, Services, PVCs | `loyalty` cannot use up the cluster during experiments |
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

**CloudCart's week-1 state:** in the first test cluster, namespaces were only folders, not walls. Every developer was cluster-admin (full rights), so namespaces would not have helped anyway. By month 7, Sanjay's security test (Tier 2, Q28–Q30) proved the point. Namespaces became walls only after RBAC, network policies and PSA were added to them.

**Namespace vs cluster per team:** namespaces give **soft multi-tenancy** (light separation of users of one cluster). That is fine for CloudCart's own squads, who trust each other and share on-call. For users you cannot trust, or for separate compliance areas such as card data, use at least **separate node pools**, and often separate clusters.

**What great candidates add:**
- Deleting a namespace deletes **everything** in it. Protect production namespaces with RBAC that blocks `delete` on namespaces, and with GitOps that creates them again.
- A namespace may be stuck in `Terminating`. It almost always has a **finalizer** (a clean-up step that must run first) on an object inside it. Or it has an aggregated API (an add-on API) that is not available.
- Do not put your own tools in `kube-system`. AKS manages it, and upgrades may overwrite what is there.

**Red flags:**
- "Namespaces isolate network traffic."
- Everything in `default`.
- One namespace per environment, with dev and prod in the **same** cluster, as the only separation.

**Interviewer follow-up:** *At 3 a.m. the `loyalty` team's load test pushes `checkout-api` latency up, in a different namespace. How, if namespaces separate them?*

**Answer:** They share **nodes**. Loyalty pods may have no limits, or high limits with low requests. Then they compete with checkout for CPU and memory on the same nodes. Namespaces do not split nodes. Fixes, in this order:

1. A ResourceQuota and LimitRange on `loyalty`.
2. Requests that match real use, so the scheduler spreads the load.
3. For strict separation, a separate node pool with taints and tolerations. Then checkout never shares a node with experiments.

**Interviewer follow-up:** *A namespace has been `Terminating` for an hour. What do you do?*

**Answer:** `kubectl get namespace loyalty -o yaml` shows the conditions, which name what is blocking. Then `kubectl api-resources --verbs=list --namespaced -o name | xargs -n1 kubectl get -n loyalty --ignore-not-found` finds the objects that are left.

Often it is a custom resource whose controller was uninstalled first, so its finalizer can never run. Install the controller again. Or, if you know what clean-up it will skip, remove the finalizer from that object.

Never just remove the namespace's own finalizer without checking. You will leave cloud resources behind, such as load balancer rules or disks.

---

## Health and resources

### Q9. Explain startup, readiness and liveness probes. Why did CloudCart's liveness probe restart every pod?

> **The idea:** Each probe asks one question and causes one action. Trouble starts when a restart check depends on something outside the pod.

**Short answer:** A probe is a health check that the kubelet runs.

- **Startup** probe: "has it finished starting?" Until it passes, the other two probes wait. So slow starters are not killed while they warm up.
- **Readiness** probe: "should it get traffic **right now**?" If it fails, the pod is removed from the Service endpoints. Nothing restarts.
- **Liveness** probe: "is the process **stuck** and unable to fix itself?" If it fails, the kubelet **restarts the container**.

CloudCart's liveness probe called the database. So a 20-second database failover failed every liveness probe at once, and the kubelet restarted every pod. This caused their own large outage on top of a small one. Liveness must check only the process itself.

**Full answer:**

Think of three doctors. The **startup** doctor waits for the patient to wake up after surgery. The **readiness** doctor decides whether the patient can have visitors today. The **liveness** doctor decides whether to **restart the patient's heart**. You do not do that just because the hospital's lift is broken.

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
| **Startup** | Finished starting? | Restart, after its own time budget | Same endpoint as liveness, with a generous budget |
| **Readiness** | Take traffic now? | Removed from endpoints | Local readiness: warmed up, not shutting down, not overloaded. Optionally key dependencies, with care |
| **Liveness** | Stuck with no hope? | Container restarted | **Only** the process: event loop responds, no deadlock. **Never** outside dependencies |

**CloudCart's month-2 crisis:** every service's `/health` endpoint checked SQL and Redis. The shared template pointed the **liveness** probe at it. A 20-second Azure SQL failover made every liveness probe fail three times.

The kubelet restarted every pod of every service that used SQL, in seven namespaces. The restarted pods all connected to the database at once, with empty caches. They failed again and went into `CrashLoopBackOff` (repeated restarts) with longer and longer waits.

The database recovered in 20 seconds. The platform took 23 minutes.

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

**Should readiness check the database?** It depends. **Every** pod may use the same database. If readiness fails on all of them, there are no endpoints left.

Then "slow" becomes "503 everywhere", which may be worse than giving reduced answers. CloudCart's rule has two parts. Readiness checks **local** readiness, plus dependencies that one pod **alone** might lose (its own connection pool).

When a shared dependency fails, the app keeps working with fewer features. For example, customers can still look through the catalogue while new orders wait for the database.

> 🔗 **Deep dive:** the pattern is [Design Patterns: Health Endpoint Monitoring](#dp-ops-security/h-pattern-health-endpoint-monitoring) and [Design Patterns Q17](#dp-interview-junior/h-q17-what-is-health-endpoint-monitoring-and-what-s-the-difference-between-liveness-and-readiness). There is a well-known problem: "502s during every rollout although readiness passes". It is a question in [Tier 3](#k8s-interview-tier3).

**What great candidates add:**
- Readiness also matters at **shutdown**. On SIGTERM (the stop signal), make readiness fail and keep serving for a few seconds. Removing the endpoint takes a moment (see [System Design: graceful shutdown](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door)).
- When CPU is throttled (Q10), probes can time out and liveness fails wrongly. A 1-second timeout on a throttled pod causes many restarts.
- Many services do not need a liveness probe at all. If the process crashes, the kubelet restarts it anyway. Liveness is for **hangs** (frozen processes).

**Red flags:**
- The same endpoint for liveness and readiness, and it checks the database.
- No startup probe on a slow-starting .NET service, with `initialDelaySeconds: 120` used instead.
- "Liveness probes make the app self-healing", with no word about restart storms.

**Interviewer follow-up:** *At 3 a.m. every pod in three namespaces is in `CrashLoopBackOff`, and the database had a failover ten minutes ago. What do you do in the next five minutes?*

**Answer:** Stop the restarts before you fix anything else. Check `kubectl describe pod` for "Liveness probe failed" in the events. That confirms that the probes, not the code, are killing the pods.

The fastest relief is to loosen or remove the liveness probes on the worst services (`kubectl patch deploy` with a higher `failureThreshold`, or remove `livenessProbe`). Then the pods stop restarting and warm up. Then watch database connections, because restarted pods all reconnect at once.

Later: make separate live and ready endpoints. Add a policy check that fails CI when a liveness probe path is the same as a dependency check.

**Interviewer follow-up:** *A Node.js service passes liveness, but users get timeouts. How can that be?*

**Answer:** The same event loop (the single main thread) answers the liveness endpoint. It gets a turn between long blocking tasks, inside the probe timeout, while real requests wait in line. Or the liveness endpoint returns a fixed 200 from a different thread.

Liveness only proves that the process can answer **that** endpoint. Measure event-loop delay and add it to readiness. Then an overloaded pod stops taking traffic before requests time out.

---

### Q10. Requests vs limits: what does each one actually do?

> **The idea:** A request reserves room and helps choose a node. A limit is a ceiling, and CPU and memory behave very differently there.

**Short answer:** A **request** is a **reservation** that the **scheduler** uses. A pod only goes to a node with enough free, unreserved capacity. While it runs, the CPU request sets the container's **share** of CPU when CPU is busy (`cpu.weight`). A **limit** is a **maximum** that the **kernel** enforces:

- over the CPU limit, the container is **throttled** (slowed down: CFS quota, `cpu.max`);
- over the memory limit, it is **killed** by the OOM killer (`OOMKilled`, exit code 137).

CPU can be slowed down, but memory cannot. This is CloudCart's rule after month 2. Always set a memory request and limit. Set CPU requests from real use. **Do not** set CPU limits on APIs where speed matters.

**Full answer:**

A **request** is the table you **book** at a restaurant. It guarantees you a seat. A **limit** is a **spending cap** on your card. Go over the CPU cap, and the waiter makes you wait between courses (throttling). Go over the memory cap, and you are thrown out (OOM kill).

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

**Amit's midnight `OOMKilled`, month 2:** the shared service template gave every container a **128 MiB memory request and a 512 MiB limit**, whatever it did. Nobody had measured `basket-api`. On a normal day it used about 420 MiB.

At midnight a job published the next day's promotions. The service loaded them into a memory cache with no size limit. Since the loyalty campaign started, the cache had grown from 40,000 to 310,000 rules.

The pod went over 512 MiB, and the kernel killed it inside its cgroup with exit code 137. Amit was paged for a service he had not changed in weeks. The defaults allowed it: a template limit that nobody had measured, and no memory alert.

After the fix, the pod had a 1 GiB request and limit, the cache had a size limit, and `.NET`'s GC respected the container limit.

**CPU limits and p99 latency:** (p99 latency is the time that 99 out of 100 requests beat.) Take a CPU limit of 500m. The container gets 50 ms of CPU in each 100 ms period.

Work on several threads at once can use the 50 ms in about 6 ms of real time. Then the container is **frozen for about 94 ms**. Average CPU looks like 30%.

But p99 latency reaches 850 ms, against a target of 200 ms. CloudCart saw exactly this on `checkout-api`.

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
| Memory | Measured use plus some extra | **Equal to the request** | Easy to predict. An OOM kill stays on the leaking pod and does not affect the whole node |
| CPU, APIs where speed matters | p95 usage | **None** | No throttling. Requests still guarantee a fair share |
| CPU, batch and workers | Typical usage | Set | Protects neighbours from a loop that runs without stopping |

```yaml
resources:
  requests:
    cpu: 250m
    memory: 1Gi
  limits:
    memory: 1Gi          # no cpu limit on this API, by policy
```

**In-place resize:** since Kubernetes 1.35 (GA, generally available), you can change a running pod's CPU and memory without recreating it, with the `resize` subresource. This is useful for VPA-style tuning (Tier 2, Q31). Lowering memory is harder than raising it. Check the current docs for the resize policy fields.

**What great candidates add:**
- **Node allocatable** (what pods can use) is less than the VM size. AKS keeps some CPU and memory for the kubelet, the operating system and the eviction limit. Size requests against allocatable, not against the VM spec sheet. Check the current AKS docs for the reservation formula.
- A LimitRange in each namespace sets **defaults**. Then a missing `resources` block does not create BestEffort pods.
- Requests far above real use waste money. Requests far below real use cause noisy neighbours and evictions. Set sizes from metrics, not guesses.

**Red flags:**
- "Limits guarantee resources."
- CPU limit equal to request on every API, "to be safe".
- No memory limit "because we don't want OOM kills".

**Interviewer follow-up:** *At 3 a.m. `basket-api` is `OOMKilled` every 40 minutes, always exit 137. Raise the limit and go back to bed?*

**Answer:** Yes, raise it to stop the problem tonight. But note **when** it dies. A steady climb to the limit every 40 minutes means a **leak** or a cache with no limit.

A higher limit only makes the gap longer. A sudden jump means one big request or batch. I would look at `kubectl top pod` trends and the container memory metric in the monitoring tools.

In the morning I take a memory dump from a pod near the limit (with `dotnet-dump` from a debug container). Then I check that the runtime really respects the cgroup limit, and limit caches by size, not by count.

**Interviewer follow-up:** *Pods are Pending with "Insufficient cpu", but `kubectl top nodes` shows nodes at 20% CPU. Explain.*

**Answer:** The scheduler places pods by **requests**, not by real use. For example, two pods that each ask for 2 cores fill a node with 4 free cores, even if both sleep all day. The nodes are fully **reserved** but mostly idle, because requests are much higher than real use. The short-term fix is the cluster autoscaler or NAP adding nodes.

The real fix is to set requests from usage data. VPA (Vertical Pod Autoscaler) in recommendation mode (Tier 2, Q31) helps, and can halve the number of nodes.

---

"Then I leave the requests out," says the candidate. "And every pod fits!"

"They all fit," says Vikram. "And when the memory is full, who has to leave first?"

### Q11. What are the QoS classes, and who gets evicted or OOM-killed first?

> **The idea:** When a node runs short of memory, something has to go. Your requests and limits decide which pods are most at risk.

**Short answer:** Kubernetes works out a **QoS** (quality of service) **class** from requests and limits.

- **Guaranteed:** every container has CPU and memory requests **equal** to limits.
- **Burstable:** at least one request or limit is set, but it is not Guaranteed.
- **BestEffort:** nothing is set.

When a node runs low on memory, the **kubelet evicts** (removes) pods that use more than they requested first. It ranks them by priority and by how far over their request they are. For example, two pods have the same priority. One asked for 200 MiB and uses 700. The other asked for 1 GiB and uses 900 MiB. The first one goes. So BestEffort pods go first.

The kernel's OOM killer may act before the kubelet. It then uses `oom_score_adj`, a score that the kubelet sets from the QoS class. BestEffort gets the highest score and Guaranteed the lowest.

**Full answer:**

Think of a flight with too many people. **Guaranteed** passengers have confirmed seats. **Burstable** passengers have a seat but brought extra bags. **BestEffort** passengers are waiting for a spare seat. When the plane is too heavy, the waiting passengers leave first, then those with the most extra luggage.

| QoS class | Rule | `oom_score_adj` | Eviction order under memory pressure |
|---|---|---|---|
| **Guaranteed** | Every container: requests = limits for CPU **and** memory | Lowest, -997 | Last |
| **Burstable** | Some requests or limits, not Guaranteed | In between, scaled by request size | Middle, those furthest over their request first |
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

**CloudCart's month-1 CoreDNS eviction:** one node pool ran everything. The nightly `order-reconcile` job started 40 pods, each asking for 1.5 GiB. So almost all node memory was reserved.

Their DNS lookups then pushed CoreDNS (the cluster's DNS service) above its own small memory request, and the nodes ran low on memory. The kubelet evicts pods that use more than they requested first. So both CoreDNS pods were removed, and the new ones stayed `Pending` with no room.

DNS was down for nine minutes, and checkout could not reach the payment provider. The fixes:

- a separate **`system` node pool** with the `CriticalAddonsOnly=true:NoSchedule` taint, so only system pods run there;
- the batch work on a tainted **`batch`** pool, with requests and limits;
- **PriorityClasses**: system parts already use `system-cluster-critical` and `system-node-critical`. CloudCart added `cloudcart-critical` for checkout and a low class for batch.

```yaml
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata:
  name: cloudcart-batch-low
value: 1000                    # illustrative; lower than the app classes
preemptionPolicy: Never        # batch never evicts others to get scheduled
description: Nightly batch work; first to go under pressure.
```

**Eviction vs OOM kill:** an **eviction** is the kubelet acting **before** the node runs out. The pod is stopped cleanly, marked `Evicted` and created again elsewhere by its controller. An **OOM kill** is the kernel acting **after**.

A process dies at once with SIGKILL, exit 137, and the container restarts in the same place. The first is a node problem. The second is usually a container that went over its own limit.

**What great candidates add:**
- CPU pressure does not cause evictions. CPU is just shared by weight. Memory, disk and process IDs (PIDs) do cause evictions.
- **Priority** also affects **preemption** by the scheduler. A high-priority waiting pod can push out lower-priority pods to make room. A careless "high" class on a batch job can push out your APIs, unless you set `preemptionPolicy: Never`.
- Guaranteed pods with whole-number CPU requests can get **their own CPU cores**, if the kubelet's CPU manager uses the static policy. You rarely need this, except for work where speed is critical.

**Red flags:**
- "QoS is something you set in the YAML." (It is worked out, never set.)
- Making everything Guaranteed by default, which wastes capacity.
- Thinking an `Evicted` pod and an `OOMKilled` container are the same event.

**Interviewer follow-up:** *At 3 a.m. you see 40 pods in `Evicted` status across one node. Is the node bad?*

**Answer:** Not always. `kubectl describe node` shows conditions such as `MemoryPressure` or `DiskPressure` and the eviction events. Disk pressure from logs or image layers is common.

The kubelet then deletes unused images and evicts pods that write to `emptyDir` or their writable layer. I would cordon the node, find the pod that caused the pressure (usually one BestEffort pod, or one with too small a request), and fix its requests.

The `Evicted` pod entries stay as records until they are cleaned up. Deleting them only tidies the list.

**Interviewer follow-up:** *How would you make sure CoreDNS can never be evicted by a batch job again?*

**Answer:** Separate and set priority. System pods run on the tainted `system` pool, where app pods cannot go. CoreDNS already has `system-cluster-critical` priority. Batch pods get requests and limits, a low PriorityClass with `preemptionPolicy: Never`, and their own pool. A ResourceQuota on the batch namespace also stops one runaway job from using the whole pool.

---

## Configuration

"It's called Secret," says the candidate. "So it's safe."

"My grandmother has a box called Biscuits," says Sanjay. "It's full of buttons."

### Q12. ConfigMap vs Secret: what's the real difference?

> **The idea:** The two objects look almost the same. A Secret is not safe by itself; the protection you put around it makes it safer.

**Short answer:** Both hold key-value data that pods read as **environment variables** or **mounted files**. A **ConfigMap** is for settings that are not sensitive. A **Secret** is for sensitive values.

But a Secret is only **base64-encoded** (written in another form), not encrypted. Anyone who can `get` it, or read it from Git, can decode it with one command. What makes Secrets safer is what you put around them:

- **encryption at rest** (encrypted when stored) in etcd;
- **RBAC** that limits `get` and `list` on Secrets;
- mounting them as tmpfs (memory) files, not env vars;
- best of all, not storing the real value in Kubernetes at all, but reading it from **Key Vault**.

**Full answer:**

A ConfigMap is a **note on the staff noticeboard**. A Secret is the **same note in an envelope**, but you can read through the envelope if you hold it to the light (base64). The real protection is who may enter the room (RBAC) and whether the room is locked at night (encryption at rest).

| | ConfigMap | Secret |
|---|---|---|
| Intended for | Feature flags, URLs, log levels | Passwords, keys, certificates |
| Encoding | Plain text | base64, which is not protection |
| At rest in etcd | Stored | AKS encrypts it at rest. Add KMS with your own Key Vault key for an extra layer |
| On the node | Files on disk if mounted | tmpfs (memory), never written to the node's disk when mounted |
| Size limit | About 1 MiB | About 1 MiB |
| Update propagation | Mounted files update after a delay. Env vars **never** update without a restart | Same |
| `immutable: true` | Supported. Reduces watch load on the API server | Supported |

**CloudCart's month-5 crisis:** Sanjay found `checkout-secrets.yaml` in the deployment repository, with base64 values. He found 27 live secrets in the repository's history, including SQL passwords. Decoding one took one line:

```bash
echo 'UEBzc3cwcmQhMjAyNg==' | base64 -d      # anyone with repo read access sees the SQL password
```

The checkout file had been there for seven months. It had been copied into three branches and one developer's personal clone. Nobody did anything wrong on purpose. The starter template created Secret manifests, and nothing in CI looked for them. The fix had three steps:

1. **Rotate** (change) the password. Removing it from Git history does not undo the leak.
2. Move to **Key Vault plus the Secrets Store CSI driver**, with **Workload ID** (a cloud identity for the pod) for access. Then no secret value ever sits in Git or in a pipeline (Tier 2, Q26–Q27, and [Chapter 6](#k8s-secrets-config)).
3. Better still, replace the SQL password with **Entra authentication** for the managed identity. Then there is no password to leak.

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

**Env vars vs files:** env vars are read once when the process starts. They can appear in crash dumps, in `/proc/<pid>/environ` and sometimes in logs, and they never change. For example, a pod that started on Monday still uses Monday's password on Friday. Mounted files can be rotated and are easier to protect. Use files for secrets, and make the app read them again.

> 🔗 **Deep dive:** the rule "no secrets in pipelines or Kubernetes" is in [Services: security](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either). The Key Vault side is in [Security: Key Vault for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist).

**What great candidates add:**
- `list` on Secrets is as powerful as `get`, because it returns the values. A "read-only" role that includes `list secrets` is not read-only.
- Anyone who can **create pods** in a namespace can read every Secret in it, by mounting it. So RBAC on pods is also RBAC on Secrets.
- Changing a ConfigMap does not restart pods. Add a checksum (a fingerprint of the content) annotation to the pod template. Helm and Kustomize generators do this. Then a config change starts a rollout.

**Red flags:**
- "Secrets are encrypted, it's fine to commit them."
- Putting connection strings in ConfigMaps "because they're not really secret".
- Mounting a Secret as env vars and expecting rotation to work.

**Interviewer follow-up:** *At 3 a.m. you rotated the SQL password in Key Vault an hour ago, and half the `checkout-api` pods now fail with login errors. Why half?*

**Answer:** The CSI driver updated the mounted **file** at its next check, and maybe the synced Kubernetes Secret. But the pods read the password **once** at startup, or through an **env var** from that Secret.

An env var never changes in a running container. The failing half are the pods that opened new connections after the old password stopped working. The others still hold open connections.

Tonight: `kubectl rollout restart deploy/checkout-api -n checkout`. Properly: support two valid passwords during rotation, make the app read the file again, or remove the password completely with Entra auth. Tier 2, Q27 explains how rotation works.

**Interviewer follow-up:** *How do you check who can read Secrets in the `checkout` namespace?*

**Answer:** For one identity: `kubectl auth can-i get secrets -n checkout --as=<user>`. For the whole picture, list the RoleBindings and ClusterRoleBindings in that namespace that give `get`, `list` or `watch` on secrets, or `create` on pods. With Azure RBAC for Kubernetes, also check Azure role assignments at the cluster and namespace level. A tool such as `kubectl who-can` (a krew plugin) makes this faster.

---

## Operating and debugging

"The pod is broken," says Ritu. "What do you type first?"

"`kubectl delete pod`. The new one is fine."

"And what can you still read about the old one?"

### Q13. A pod is broken. Walk me through your kubectl debugging basics.

> **The idea:** Work from the outside to the inside. Check the status and events before you go into the container.

**Short answer:** Work from the outside to the inside.

1. `kubectl get pods -o wide` for status, restarts and node.
2. `kubectl describe pod` for **events**: scheduling, image pulls, failed probes, OOM kills.
3. `kubectl logs` (with `--previous` for the crashed copy, `-c` for one container).
4. `kubectl get events --sort-by=.lastTimestamp` for what happened in the namespace.
5. Go inside: `kubectl exec` if the image has a shell. If not, `kubectl debug` with an **ephemeral** (temporary) **container** that can see the pod's processes.
6. Test the network with `kubectl port-forward` and check endpoints.
7. Check permissions with `kubectl auth can-i`.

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

These are the first commands in CloudCart's on-call runbook:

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

**CloudCart's lesson from week 1:** the old habit was `kubectl exec -it <pod> -- bash`, then `apt-get install curl` inside a production container. Chiseled images made that impossible. People were annoyed for a week, and then everyone debugged better. Temporary debug containers keep debugging tools **out** of the production image. Each use is also recorded as an API call.

> **Interview tip:** say the **order** aloud: "status, events, logs, inside, network, resources, what changed". Interviewers score the method more than the commands.

**What great candidates add:**
- Events are kept only for a short time (about an hour by default). You may investigate a 3 a.m. problem at 9 a.m. So send events to Log Analytics or your monitoring tools.
- `kubectl debug node/<node>` gives a shell on the node itself (with the host files at `/host`), for kubelet logs and containerd state with `crictl`. It creates a privileged pod. Delete it afterwards, and limit who may do this.
- `kubectl get pod <pod> -o yaml` shows the **live** spec after mutating webhooks (automatic changes on creation). It often differs from Git (added sidecars, env vars from Workload ID).

**Red flags:**
- Running `kubectl delete pod` before reading the events.
- Installing tools into running production containers.
- Not knowing `--previous`.

**Interviewer follow-up:** *At 3 a.m. `order-worker` restarts every few minutes, but `kubectl logs` shows a clean startup and nothing else. What now?*

**Answer:** The current logs come from the **new** copy. `kubectl logs --previous` shows the one that died. If that is empty too, `kubectl describe pod` gives the reason and exit code under Last State:

- 137 with `OOMKilled` is memory;
- 137 without it is a SIGKILL after a failed liveness probe or a grace period that ran out;
- 143 is a SIGTERM that the app handled;
- 1 or 139 are app crashes.

Then check the events for "Liveness probe failed". A worker that blocks its only thread on a long Service Bus batch often fails an HTTP liveness check, because it cannot answer it.

**Interviewer follow-up:** *You don't have `exec` permission in production. How do you debug?*

**Answer:** That is good practice, not a barrier. First use logs, events, metrics and traces. For deeper work, get temporary extra rights through PIM (just-in-time access) for a role that allows `pods/ephemeralcontainers` in one namespace for one hour, with the session logged.

Or reproduce the problem in staging with the same image digest. Break-glass (emergency) access exists, and using it raises an alert.

---

### Q14. Decode these pod statuses: CrashLoopBackOff, OOMKilled, ImagePullBackOff, Pending and Evicted.

> **The idea:** Each status tells you which step went wrong. Read it as a clue about where to look next.

**Short answer:**

- **CrashLoopBackOff:** the container keeps stopping, and the kubelet waits longer between restarts (10 s, doubling, up to 5 minutes). Read the `--previous` logs and the exit code.
- **OOMKilled:** the container used more than its memory limit and the kernel killed it, **exit code 137** (128 + SIGKILL 9).
- **ImagePullBackOff** (after `ErrImagePull`): the node cannot download the image. The name or tag is wrong, ACR permission is missing, or there is no network path to the registry.
- **Pending:** the pod is not placed on a node or cannot start. Reasons: not enough requested CPU or memory, taints, affinity, an unbound PVC, a zone mismatch, or no IPs left.
- **Evicted:** the kubelet removed it because the node was running out of resources.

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

This is the guide CloudCart pinned in the on-call channel:

| Status or reason | What it means | First command | Usual CloudCart cause |
|---|---|---|---|
| `CrashLoopBackOff` | Container stops again and again. The kubelet waits longer each time | `kubectl logs --previous`, `describe` for exit code | Missing config key, database not reachable at start, liveness storm (Q9) |
| `OOMKilled`, exit **137** | Over its memory limit, killed by the kernel | `describe` → Last State | Amit's basket cache at midnight (Q10) |
| Exit **143** | SIGTERM, then exit | Usually a normal shutdown | Rolling update or scale-in |
| Exit **137** without OOMKilled | SIGKILL after `terminationGracePeriodSeconds` | Check shutdown time and liveness | App ignores SIGTERM |
| `ErrImagePull` → `ImagePullBackOff` | Download failed, retrying with waits | `describe` → Events | Spelling mistake in tag; kubelet identity has no **AcrPull** on `crcloudcart`; private endpoint DNS for ACR |
| `CreateContainerConfigError` | A ConfigMap or Secret key is missing | `describe` → Events | Key renamed in one environment only |
| `Pending`, `Insufficient cpu` | No node has enough **requested** capacity | `describe` → Events | Requests set too high; autoscaler at its maximum |
| `Pending`, `untolerated taint` | Only tainted (reserved) nodes have room | `describe` | App pod aimed at the `system` pool |
| `Pending`, `volume node affinity conflict` | The PVC's Azure Disk is in another zone | `describe`, `get pv` | Month-6 StatefulSet after a drain |
| `Pending` and nodes cannot be added | Subnet out of IPs with flat Azure CNI | Autoscaler events, subnet usage | Month-3 crisis (Tier 2, Q18) |
| `Evicted` | Node low on memory, disk or process IDs | `describe node` | CoreDNS went over its small memory request while a batch job filled the node (Q11) |
| `Terminating` for ever | Finalizer, or node cannot be reached | `get pod -o yaml` → finalizers | Node lost; disk detach stuck |

**ACR pulls on AKS:** the node's **kubelet identity** downloads images, not the pod. Give it `AcrPull` with `az aks update --attach-acr crcloudcart`. If ACR has public access turned off, the nodes must resolve `crcloudcart.azurecr.io` to the private endpoint.

A missing private DNS zone link gives an `ImagePullBackOff` that looks like a login error (see [Azure: private DNS zones](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16)).

> **Mini-challenge:** a pod shows `Running`, `RESTARTS 14`, `READY 0/1`, and `describe` says "Last State: Terminated, Reason: Error, Exit Code: 139". What happened?

<details><summary>Answer</summary>

Exit 139 is 128 + 11, SIGSEGV: a segmentation fault (the program read memory it may not use). This usually happens in native code. Examples: a native library, a base image mismatch such as glibc vs musl (two C libraries), or the wrong CPU architecture.

It is an app or image bug, not Kubernetes. Check the `--previous` logs and whether the image was built for the node's CPU type.
</details>

**What great candidates add:**
- Exit codes above 128 mean "killed by signal (code − 128)". 137 is 9 (KILL), 143 is 15 (TERM), 139 is 11 (SEGV).
- The CrashLoopBackOff wait resets after the container runs well for a while (10 minutes in standard Kubernetes). So a pod that crashes every hour never builds up a long wait.
- The **cluster autoscaler** and **NAP** watch `Pending` pods. If no new node could solve the problem (a taint nobody accepts, an unbound PVC), they do not add nodes.

**Red flags:**
- "CrashLoopBackOff is a Kubernetes error."
- Treating every 137 as out of memory.
- Deleting `Pending` pods to "retry".

**Interviewer follow-up:** *At 3 a.m. a new release of `catalog-api` shows `ImagePullBackOff` on some nodes and Running on others. The image exists in ACR. Explain.*

**Answer:** Different nodes download in different ways. Likely causes:

- a new node pool (from NAP or a recent upgrade) whose kubelet identity has no `AcrPull`;
- nodes in a subnet whose route table or firewall blocks the ACR data endpoint (`*.data.azurecr.io` for geo-replicas);
- a CPU type mismatch: an `arm64` node pool and an image built only for `amd64`.

`kubectl describe pod` gives the exact error text, and `kubectl get pods -o wide` shows which nodes fail. Fix the identity, the outgoing traffic rule or the multi-architecture build. Do not just retry.

**Interviewer follow-up:** *A pod is `Pending` with "0/12 nodes are available: 12 node(s) had volume node affinity conflict." What happened, and what's the quick fix?*

**Answer:** The pod's PVC is bound to an Azure Disk in one zone, say zone 1. No node in zone 1 that can take pods has room, or the zone-1 nodes were drained. A disk lives in one zone.

Quick fix: add capacity in that zone (scale the zone-1 pool, or let NAP create nodes there). Real fix: use zone-redundant storage where supported. Use `WaitForFirstConsumer` binding (create the disk only when the pod has a node). Use one node pool per zone so the autoscaler can grow the right zone. This is the month-6 story in Chapter 7.

---

### Q15. What are the control plane components, and on AKS what does Microsoft run for you?

> **The idea:** One part receives requests, one stores state, and others act on it. On AKS you share this work with Microsoft.

**Short answer:** The control plane (the part that makes decisions) has these parts:

- **kube-apiserver:** the only front door. It checks who you are and what you may do, and runs admission checks. It is the only part that talks to **etcd**.
- **etcd:** a consistent key-value database that holds all cluster state.
- **kube-scheduler:** puts waiting pods on nodes (first filter, then score).
- **kube-controller-manager:** runs the loops that keep reality equal to the plan (Deployments, ReplicaSets, endpoints, nodes, Jobs).
- **cloud-controller-manager:** talks to Azure for load balancers, routes and node life cycle.

On each node there are the **kubelet**, the container runtime (**containerd**), **kube-proxy** or Cilium, and the CNI and CSI plugins. On AKS, Microsoft runs and patches the control plane. You choose its tier and version. You own the nodes, add-ons, workloads and upgrade timing.

**Full answer:**

Think of an airport control tower. **etcd** is the **flight log**, the one true record. The **API server** is the **radio**: everyone talks through it, and nobody writes in the log directly.

The **scheduler** gives out **gates**. The **controllers** are **supervisors** who compare the plan with reality and fix the difference, for ever. The **kubelet** is the **ground crew** at each gate.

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
| kube-apiserver | Login, permission, admission, validation, storage | Slow or 429 under load | Microsoft; grows with the tier |
| etcd | State copied between servers with the Raft method | Losing the majority means read-only or down | Microsoft; you never touch it |
| kube-scheduler | Filter and score nodes for waiting pods | Pods stay Pending | Microsoft |
| kube-controller-manager | Make actual state match wanted state | Differences are not corrected | Microsoft |
| cloud-controller-manager | Azure load balancers, routes, node life cycle | Services stuck Pending with no IP | Microsoft, acting with **your** cluster identity's permissions |
| kubelet | Runs pods on its node, reports status | Node NotReady | **You** upgrade it, through node image and version upgrades |
| containerd | Downloads images, runs containers (2.x on AKS 1.36 and later) | Download or start failures | You, through node images |
| kube-proxy or Cilium | Service routing | Service traffic gets lost | DaemonSets managed by AKS on your nodes |

**AKS tiers:**

- **Free** has no uptime SLA (promise) and suits small development clusters.
- **Standard** adds an SLA backed by money and a control plane sized for production.
- **Premium** adds **long-term support** (LTS) for a version.

Kubernetes **1.38** (16 December 2026) is the latest release of the open-source project. On AKS it is planned for February 2027. AKS supports **1.35 to 1.37** (1.34 on LTS, long-term support, only). The portal and CLI choose N-1 (one version behind the latest) by default.

CloudCart's month-1 surprise was that production ran on the **Free** tier. There was no SLA. A CI script listed every pod in every namespace every few seconds and slowed the API server for everyone.

**API Priority and Fairness:** the API server puts requests in queues by priority level and source. A client that sends too much gets **429 Too Many Requests**, so it cannot block the kubelets and controllers.

The real fix for CloudCart's CI script was a **watch** (get told about changes) instead of calling `list` again and again. It also got its own service account, so the traffic could be traced.

> 🔗 **Deep dive:** all the parts, tiers and upgrade timing are in [Chapter 2](#k8s-control-plane). Cluster upgrades with no downtime are a Tier 3 topic.

**What great candidates add:**
- Kubernetes is **level-triggered**: controllers read the current state again and fix it. So a missed event is not lost for ever. That is why deleting a pod "fixes" things: the ReplicaSet controller notices that one is missing.
- Only the API server talks to etcd. Someone may ask "how do you back up etcd on AKS?" The answer is "you cannot and do not need to. Back up your **manifests** (GitOps) and your **data** (volumes and databases)."
- `kubectl get --raw /readyz?verbose` and `/livez` show the API server's health checks. On AKS some are restricted.

**Red flags:**
- "The scheduler starts the containers." (The kubelet does.)
- "We SSH to the master node on AKS."
- Free tier in production.

**Interviewer follow-up:** *At 3 a.m. `kubectl` commands take 20 seconds and some return 429. Pods are still serving. What's happening, and what's at risk?*

**Answer:** The API server is overloaded, or it is slowing down a noisy client. Running pods keep serving, because traffic does not need the API server every second. Everything that **changes** is at risk: rollouts, autoscaling, moving pods after a node failure, endpoint updates.

I would find the noisy client in the API server audit logs or the "requests by user agent" metrics in Azure Monitor. Then I turn it off or fix it. Examples: a CronJob that calls `list pods` across the whole cluster, or a badly set up operator in a tight loop.

If the cluster is on the Free tier, moving to Standard is part of the fix.

**Interviewer follow-up:** *If the whole AKS control plane went away for ten minutes, what would users notice?*

**Answer:** Probably nothing at first. Running pods keep running, kube-proxy rules or eBPF tables stay in place, and traffic flows. Some things stop. New pods are not placed, failed pods are not replaced, and HPA and KEDA cannot scale. Endpoints do not update when pods die. Certificates or tokens that need renewal cannot be issued.

So if a node fails **during** the outage, users notice. That is why both the SLA tier and nodes in several zones matter.

---

### Q16. What happens, step by step, between `kubectl apply` and a pod serving traffic?

> **The idea:** Nothing calls the next part directly. Each part watches the API server, does one job and writes the result back.

**Short answer:**

1. `kubectl` sends the object to the **API server**.
2. The API server **authenticates** you (on AKS, an Entra token through kubelogin) and **authorises** you (Kubernetes RBAC or Azure RBAC).
3. It runs **mutating** admission (may change the object), then **validating** admission (may reject it), including Pod Security Admission and policy webhooks.
4. It checks the structure and saves it in **etcd**.
5. Controllers watching the API react. The **Deployment controller** creates a ReplicaSet, and the **ReplicaSet controller** creates pods.
6. The **scheduler** gives each pod a node.
7. That node's **kubelet** asks **containerd** to create the sandbox, the **CNI** to set up its network, then downloads images and starts containers.
8. When the **readiness probe** passes, the **EndpointSlice controller** adds the pod IP, and kube-proxy or Cilium starts sending Service traffic to it.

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

Everything works by **watching**. No part calls another directly. Each part watches the API server for the objects it cares about and writes its results back. So Kubernetes survives the restart of any single controller: the controller just reads the state again.

**Where it can stop, and what you would see:**

| Step | Failure | Symptom |
|---|---|---|
| Authentication | Expired Entra token, kubelogin missing | `Unauthorized` |
| Authorisation | No RBAC permission | `Forbidden: User ... cannot create deployments` |
| Admission | Breaks PSA `restricted`, or a policy blocks an unsigned image | Error on `apply`, or for a Deployment, a ReplicaSet with `FailedCreate` events |
| Scheduling | No node fits | Pod `Pending` with reasons |
| Image | Download fails | `ImagePullBackOff` |
| Network | CNI cannot give an IP | `ContainerCreating` with "failed to allocate" events |
| Start | App crashes | `CrashLoopBackOff` |
| Ready | Readiness fails | `Running`, `0/1 Ready`, no endpoints |

> **Watch out!** For a **Deployment**, `kubectl apply` does not show when admission rejects the **pods**. The Deployment is accepted, and then the ReplicaSet controller fails to create pods. You see it only in `kubectl describe rs` or in events. CloudCart lost an hour to this in month 7, when PSA moved to `enforce: restricted`: "apply succeeded, but no pods appeared".

**What great candidates add:**
- `kubectl apply` is **declarative** (you describe the end state). It compares three things: the last applied file, the live object and the new file. **Server-side apply** moves this work to the API server and records which tool **owns each field**. GitOps controllers use this so they do not fight with HPAs over `replicas`.
- `--dry-run=server` runs authentication, authorisation and admission but saves nothing. It is the true way to test policies.
- Services see the pod **only** after readiness passes. When the pod stops, it is removed from them **with a delay**. That delay causes many rollout errors (Tier 3).

**Red flags:**
- "kubectl talks to the nodes."
- "The scheduler creates pods."
- Not mentioning admission at all.

**Interviewer follow-up:** *At 3 a.m. a GitOps sync of `checkout-api` reports success, but the old version is still serving. Where in this chain do you look?*

**Answer:** Between "Deployment saved" and "pods created". `kubectl get rs -n checkout` shows whether a new ReplicaSet exists. `kubectl describe rs` on it shows `FailedCreate` events if admission rejected the pods (PSA, an image signature policy, or a full ResourceQuota).

If the ReplicaSet has pods, check whether they are Pending or not Ready. "Sync succeeded" only means that the **Deployment object** matches Git. It does not mean the rollout finished.

So GitOps health checks should wait for the rollout status (Tier 2, Q35).

**Interviewer follow-up:** *Why doesn't the scheduler just start the container itself?*

**Answer:** Each part has one job, and failures stay separate. The scheduler only decides **where**, by writing that decision down. The kubelet on that node owns **how**: runtime, volumes, network, probes, restarts.

If the scheduler crashes, running pods are not affected, and a new scheduler picks up the waiting pods from the API server. If one kubelet dies, only its node is affected. You can replace each part, because they talk only through the state in the API server.

---

## Rapid-fire round

Listen to the small words.

"Exit 137?" asks Ritu.

"Out of memory," says the candidate.

"Always?"

"No. It's a SIGKILL. Out of memory is only one of the reasons."

| Question | One-line answer |
|---|---|
| Container vs VM in one line? | A container is a process that shares the host kernel. A VM has its own kernel on a hypervisor. |
| What makes a container? | Namespaces (see), cgroups (use), capabilities, seccomp and an LSM (do), overlayfs (root folder). |
| Root in the container is root on the host? | It is UID 0 on the shared kernel unless you use user namespaces. Namespaces, capabilities and seccomp limit it. |
| What creates an image layer? | Each instruction that changes files: `RUN`, `COPY`, `ADD`. |
| Deploy by tag or digest? | Digest in production. |
| Chiseled .NET runtime tag? | `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled`. |
| What do containers in a pod share? | Network namespace (IP and ports) and, if you choose, volumes. |
| Native sidecars stable since? | Kubernetes 1.33. |
| Who creates ReplicaSets? | Deployments. Never create them by hand. |
| One pod per node? | DaemonSet. |
| Stable names and a disk per replica? | StatefulSet with a headless Service. |
| Default Service type? | ClusterIP. |
| NodePort range? | 30000–32767. |
| Can you ping a ClusterIP? | No. It exists only as routing rules. |
| First check for a 503 with healthy pods? | The EndpointSlices: does the selector match any Ready pod? |
| Are namespaces a security boundary? | Not alone. Add RBAC, network policies, PSA and quotas. |
| Liveness should check the database? | Never. |
| Readiness failing does what? | Removes the pod from Service endpoints. No restart. |
| Startup probe does what? | Makes the other probes wait until the app has started. |
| Request vs limit? | Request: scheduling and CPU share. Limit: slow down (CPU) or kill (memory). |
| CPU limits on APIs? | Usually not. They cause throttling and p99 spikes. |
| Memory limit? | Always. Equal to the request is the safe default. |
| In-place pod resize GA? | Kubernetes 1.35. |
| QoS classes? | Guaranteed, Burstable, BestEffort. Worked out, never set. |
| Exit 137? | SIGKILL: out of memory, or killed after the grace period. |
| Exit 143? | SIGTERM, a normal shutdown. |
| CrashLoopBackOff cap? | The wait doubles from 10 s up to 5 minutes. |
| Are Secrets encrypted? | Base64 in the object. Encrypted at rest in etcd. Protect with RBAC or keep them in Key Vault. |
| `list secrets` is read-only? | No. It returns the values. |
| Debug a shell-less image? | `kubectl debug` with an ephemeral container and `--target`. |
| Who talks to etcd? | Only the API server. |
| AKS tiers? | Free (no SLA), Standard (SLA), Premium (adds LTS). |
| Latest Kubernetes, AKS range? | 1.37. AKS supports 1.35–1.37 (1.34 on LTS only), default N-1. |
| `apply` succeeded but no pods? | Check the ReplicaSet for `FailedCreate`: admission or quota. |

## Where to go next

- [Tier 2](#k8s-interview-tier2): CNI and IP planning, kube-proxy modes, CoreDNS, and Gateway API and the move from ingress-nginx. Also AGC, cert-manager, Workload ID, Key Vault CSI, network policies and PSA. Also Entra RBAC, HPA, KEDA, VPA, NAP, PDBs and GitOps.
- [Tier 3](#k8s-interview-tier3): investigations, upgrades with no downtime, the rollout 502 race, multi-cluster disaster recovery and AKS vs ACA.
- [AKS and kubectl cheat sheet](#k8s-cheatsheet) and [the CloudCart story](#k8s-story).
- Chapters: [containers](#k8s-containers), [control plane](#k8s-control-plane), [pod lifecycle](#k8s-pod-lifecycle), [networking](#k8s-networking), [secrets and config](#k8s-secrets-config), [stateful storage](#k8s-stateful-storage), [security](#k8s-security).
- Related tracks: [Services: where do services live?](#services-compute), [Services: zero-downtime deployments](#services-deployments), [Design Patterns: health endpoint monitoring](#dp-ops-security/h-pattern-health-endpoint-monitoring), [System Design: scaling out and statelessness](#sd-scaling), [Security: secure SDLC and image signing](#sec-devsecops).

## Summary

- A container is a Linux process that shares the host kernel; a virtual machine has its own.
- Namespaces limit what it sees, and cgroups limit what it uses.
- Readiness controls traffic; liveness restarts, so keep it about the process only.
- Requests reserve capacity. Over the memory limit a container is killed; over the CPU limit it is slowed.
- A Secret is only encoded, so protect it with other controls.
- For a broken pod, check status, events and logs first.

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
