---
title: Chapter 1 · What a container really is: Linux internals and OCI images
track: Kubernetes and AKS
date: 2026-12-02
summary: Why a container is an ordinary Linux process wearing namespaces, cgroups v2 and an OverlayFS root filesystem, how the OCI specs, containerd and runc turn an image into that process, why root in a container is not a breakout, and how CloudCart cut 1.2 GB .NET images to about 90 MB with multi-stage chiseled builds, scanning and a private, geo-replicated Azure Container Registry pulled through the kubelet's managed identity.
---

## In short

A container is **not a small virtual machine**. It is an ordinary Linux process, started by an ordinary system call, that the kernel has been told to lie to. The lies come from three kernel features, and once you can name them you can debug almost anything a container does:

1. **Namespaces** control what the process can **see**: its own process tree (PID), its own network stack (net), its own mount table (mount), its own host name (UTS), its own shared-memory objects (IPC) and, optionally, its own idea of who is root (user).
2. **cgroups v2** control what the process can **use**: how much CPU time it gets (`cpu.weight`, `cpu.max`), how much memory it may hold before the kernel kills it (`memory.max`), and how many processes it may fork (`pids.max`).
3. **A layered root filesystem**, usually **OverlayFS**, gives the process its own `/`, stacked from read-only image layers plus one thin writable layer.

Everything else is packaging and plumbing. The **OCI image spec** says what an image is (a manifest, a config and a stack of tar layers, all addressed by SHA-256 digest). The **OCI runtime spec** says how to turn an unpacked image into a running process. On every AKS node, the **kubelet** asks **containerd** (2.x on AKS 1.36 and later) through the CRI, containerd starts a **shim**, and the shim runs **runc**, which makes the namespaces and cgroups and then `exec`s your program.

Key facts to anchor on:

- Containers share the **host kernel**. A virtual machine brings its own. That single difference explains the speed, the density and the weaker isolation.
- **Root in a container is still UID 0 on the host kernel** unless user namespaces are in play, but it is root with most capabilities dropped, a seccomp filter and no route to host devices. "I'm root in the pod" is a finding, not a breakout. A breakout means escaping the namespaces, usually through a kernel or runtime bug or through a privileged pod.
- **Image size is a scale-out problem, not a disk problem.** Every new node must pull every image before a pod can start. A 1.2 GB image turns a 40-second scale-out into minutes.
- For .NET 10, build with the SDK image in one stage and ship on a **chiseled** runtime image such as `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled`: Ubuntu-based, distroless, non-root, with no shell and no package manager.
- **Azure Container Registry** Premium gives you private endpoints and geo-replication. AKS pulls with the **kubelet's managed identity** holding **AcrPull**, so there's no registry password anywhere.

> 🔗 **Deep dive:** if you need the gentle version first, the Services track explains containers with the shipping-container analogy in [Containers 101: the shipping container of software](#services-compute/h-containers-101-the-shipping-container-of-software) and introduces the registry in [Where images live: Azure Container Registry](#services-compute/h-where-images-live-azure-container-registry). This chapter starts where those stop: at the kernel.

## The cluster crisis

### Week 1, Monday 09:30: the 1.2 GB image

It's your first Monday as CloudCart's principal platform architect. CloudCart sells groceries and household goods across the UK and the EU. About 40 engineers run around 30 .NET and Node.js services on a patchwork of overloaded VMs and App Service plans. The plan, already approved by **Mahesh Ranganathan**, the CTO, is to move them onto **Azure Kubernetes Service**.

At 09:30 the small meeting room by the kitchen still smells of the toast someone burnt at nine. Sarita has the registry open on the big screen before you've found a chair. "Before you look at the cluster," she says, "look at what we ship to it." The first number on the screen is 1.21 GB. By Friday that one number will have cost CloudCart an eleven-minute scale-out, a security alarm that took a cluster off the network, and a week of arguments. All three will turn out to have the same cause.

A contractor stood up a pilot cluster, `aks-cloudcart-prod-uks` in UK South, before you arrived. Three services already run on it: `catalog-api`, `basket-api` and `order-worker`. **Sarita Paranjape**, the platform team lead, walks you through it. Her first slide is a list of images in the registry `crcloudcart`:

| Image | Size | Base | Critical and high CVEs (illustrative) |
|---|---|---|---|
| `catalog-api` | 1.21 GB | `dotnet/sdk:10.0` | 37 |
| `basket-api` | 1.18 GB | `dotnet/sdk:10.0` | 37 |
| `order-worker` | 812 MB | `dotnet/aspnet:10.0` plus `apt-get install` of curl, vim, procps and a JDK "for a tool" | 21 |
| `storefront-bff` | 1.04 GB | `node:22` full image | 29 |

Across all images, the scanner lists several hundred findings of every severity. Nobody has looked at them in detail, because nobody knows which ones matter.

The reason is simple and very human. The first Dockerfile anyone wrote at CloudCart was copied from a blog post. It used the SDK image because `dotnet publish` needs the SDK, and it never switched to a smaller image for the final stage. Every service since then copied the first Dockerfile. The system made the big image the easy path.

```mermaid
pie title Where the 1.2 GB in catalog-api comes from, illustrative
  "dotnet SDK, compilers and MSBuild" : 610
  "Ubuntu userland and apt caches" : 230
  "NuGet package cache left in the image" : 240
  "ASP.NET Core runtime" : 95
  "The actual catalog-api code" : 35
```

*About 3 per cent of the image is CloudCart's code. The rest is tools for building it, shipped to production for no reason.*

### Tuesday 14:00: the scale-out that took eleven minutes

On Tuesday afternoon, a supermarket chain's price-match campaign sends a spike of traffic to the catalogue. The Horizontal Pod Autoscaler does its job: it asks for 18 more `catalog-api` pods. The cluster autoscaler does its job: it adds four nodes. **Indira Bhagat**, the SRE and on-call lead, watches the new pods sit in `ContainerCreating` for minutes.

```mermaid
timeline
  title Week 1, Tuesday, the catalogue spike
  section Traffic
    14.00 : Price-match campaign goes live
    14.02 : catalog-api p99 latency passes 2 seconds
  section Kubernetes reacts
    14.03 : HPA raises replicas from 6 to 24
    14.03 : 18 pods Pending, cluster autoscaler adds 4 nodes
    14.06 : New nodes Ready
  section The slow part
    14.06 : Every new node starts pulling a 1.21 GB image
    14.13 : First new pod passes readiness
    14.17 : All 24 pods Ready, the spike is nearly over
```

*The autoscalers reacted in three minutes. The image pull took the other eight.*

Indira's question at the review is sharp: "Kubernetes scaled fine. Why did the pods take eight minutes to start?" The answer is in the node's events: `Pulling image "crcloudcart.azurecr.io/catalog-api:1.4.2"` followed, minutes later, by `Successfully pulled image ... in 6m48s`. Each new node had an empty image cache. Each had to download and decompress over a gigabyte of layers, and most of those bytes were the SDK.

### Wednesday 11:15: "someone broke out of a container"

On Wednesday, **Shekhar Phadke**, the security engineer, posts in the platform channel: "Possible container breakout on the pilot cluster. A developer has a root shell inside `order-worker` and can read files under `/proc`. Pulling the cluster from the network until we know more."

You ask Shekhar for ten minutes first. In a shared session you run:

```bash
kubectl exec -n checkout deploy/order-worker -- id
# uid=0(root) gid=0(root) groups=0(root)

kubectl exec -n checkout deploy/order-worker -- cat /proc/1/cmdline | tr '\0' ' '
# dotnet OrderWorker.dll

kubectl exec -n checkout deploy/order-worker -- cat /proc/self/status | grep -E 'CapEff|NoNewPrivs|Seccomp'
# CapEff: 00000000a80425fb
# NoNewPrivs: 0
# Seccomp: 2
```

The process is root. But PID 1 is `dotnet OrderWorker.dll`, not the node's `systemd`, so the shell sees the container's PID namespace, not the host's. The effective capability set is the runtime's reduced default, not the full set. Seccomp mode 2 means a filter is active. There is no host filesystem mounted. What the developer has is **root inside the container's namespaces**: bad hygiene, a real finding, but not an escape.

Shekhar relaxes, then asks the right follow-up: "So what *would* a real breakout look like, and how close are we?" That question drives half of this chapter.

### Friday: what you write on the whiteboard

On Friday you run a one-hour session for the whole engineering team. The root cause behind all three incidents is one belief: a container is a lightweight VM. If it's a VM, shipping the SDK feels normal, being root feels like owning the box, and image size feels like a disk problem. None of that is true.

You write four lines on the whiteboard:

1. **A container is a process.** Find it with `ps` on the node.
2. **Namespaces decide what it sees. cgroups decide what it gets.** Both are kernel features you can read in `/proc` and `/sys/fs/cgroup`.
3. **An image is a stack of tarballs plus a JSON config.** Smaller stacks pull faster and carry fewer CVEs.
4. **The registry is part of the runtime path.** If the node can't pull fast and privately, nothing scales.

```mermaid
flowchart LR
  Belief["Belief<br/>a container is a small VM"] --> B1["Ship the SDK,<br/>VMs have tools"]
  Belief --> B2["Root means<br/>owning the box"]
  Belief --> B3["Size is a disk<br/>problem"]
  B1 --> R1["1.2 GB images,<br/>hundreds of CVEs"]
  B3 --> R2["Eight-minute<br/>image pulls"]
  B2 --> R3["Breakout scare,<br/>network pulled"]
  Truth["Truth<br/>a container is a process"] --> F1["Multi-stage,<br/>chiseled images"]
  Truth --> F2["Non-root, dropped<br/>capabilities, seccomp"]
  Truth --> F3["Private, nearby<br/>registry"]
```

*One wrong mental model produced three different incidents. Fix the model and the fixes follow.*

## Under the hood

### A container is a process in a costume

Here's the analogy you use on Friday. Think of a large office building with one shared electricity supply, one lift system and one set of foundations: that's the **kernel**. Each company rents a floor. Each floor has its own reception, its own room numbering, its own phone extensions and its own nameplate on the door: those are the **namespaces**. The building manager meters each floor's electricity and cuts it off if a floor goes over its contract: that's **cgroups**. Each floor is fitted out from a standard catalogue kit, with the company's own furniture added on top: that's the **layered filesystem**.

A virtual machine is a different building with its own foundations.

```mermaid
mindmap
  root((A container))
    Namespaces
      PID, own process tree
      net, own interfaces and ports
      mount, own filesystem view
      UTS, own host name
      IPC, own shared memory
      user, own idea of root
    cgroups v2
      cpu.weight and cpu.max
      memory.max and memory.events
      pids.max
    Root filesystem
      read-only image layers
      thin writable layer
      OverlayFS merge
    Security filters
      dropped capabilities
      seccomp profile
      AppArmor or SELinux
    Packaging
      OCI image
      OCI runtime bundle
```

*Six namespaces, a cgroup, a stacked filesystem and a few filters. No hypervisor anywhere.*

You can prove it on any AKS node. Every container on the node shows up in the node's process list, with a normal host PID:

```bash
# On a node (see "Hands-on" in step 6 for how to get there safely)
ps -eo pid,ppid,user,comm --forest | grep -A2 containerd-shim
#  41872     1 root     containerd-shim
#  41901 41872 65532    pause
#  42210 41872 1654     dotnet
```

The `dotnet` process is PID 42210 on the host. Inside its container, it believes it is PID 1. Both are true, from different namespaces.

**In plain English:** a container is a normal program running on a normal Linux machine. The kernel gives it a private view of the machine and a budget, and starts it from a private set of files. Nothing is emulated and nothing boots.

Where the office analogy breaks: real floors have real walls. A container's walls are bookkeeping inside one kernel, so a flaw in the building manager's books affects every floor at once. That's the whole security story of this chapter in one sentence.

#### Worked example: one process, two numbers

Indira wants proof, not a metaphor. On the node that hosts `catalog-api`:

1. `kubectl get pod -n catalog -o wide` names the node.
2. On the node, `crictl ps --name catalog-api` gives the container ID, and `crictl inspect` on that ID gives the host PID: 42210.
3. `grep NSpid /proc/42210/status` prints `NSpid: 42210 1`. The kernel itself records both numbers: 42210 in the node's PID namespace, 1 in the container's.

Outcome: one process, one kernel, two names.

> **Boundary check:** "a container is a process" is the Linux story. Windows node pools use Windows job objects and silos instead. With Pod Sandboxing the app runs inside a small VM, so `ps` on the node shows the VM's process, not `dotnet`.

**Edge cases and exceptions:**

- **`shareProcessNamespace: true`** puts every container in a pod into one PID namespace. The pause process becomes PID 1, sidecars can see (and signal) the app, and they can read each other's `/proc/PID/root`. Use it for debugging tools, and remember it widens what a compromised sidecar can touch.
- **`hostPID: true`** gives the pod the node's PID namespace. It sees every process on the node, including other pods'. Treat it as privileged, which is how [Chapter 8](#k8s-security) treats it.

### Linux namespaces: what a process can see

A **namespace** wraps a global kernel resource so that processes inside it get their own isolated instance. The kernel exposes three system calls for this: `clone()` creates a process in new namespaces, `unshare()` moves the calling process into new namespaces, and `setns()` joins an existing one. Every process's namespaces are visible as symbolic links under `/proc/PID/ns/`.

Linux has eight namespace types today: mount, UTS, IPC, PID, network, user, cgroup and time. Containers routinely use the first six, plus the cgroup namespace so that `/sys/fs/cgroup` inside a container shows only its own subtree.

```mermaid
flowchart TB
  subgraph host["Node kernel, shared by everything"]
    subgraph podns["Pod sandbox namespaces, held by the pause process"]
      NET["net namespace<br/>eth0 10.244.3.17, lo"]
      IPC["IPC namespace"]
      UTS["UTS namespace<br/>hostname basket-api-7c9f"]
    end
    subgraph c1["Container basket-api"]
      PID1["PID namespace<br/>dotnet is PID 1"]
      MNT1["mount namespace<br/>OverlayFS root"]
    end
    subgraph c2["Container log-shipper sidecar"]
      PID2["PID namespace<br/>shipper is PID 1"]
      MNT2["mount namespace<br/>its own root"]
    end
  end
  c1 --> podns
  c2 --> podns
```

*Containers in one pod share the pod's network, IPC and UTS namespaces, which is why they can talk over localhost. Each keeps its own mount namespace and, by default, its own PID namespace.*

That diagram explains the **pause container** you see in `crictl ps -a` output. Kubernetes creates a tiny process first, the **pod sandbox**, purely to own the pod's shared namespaces. Your app containers then join those namespaces. If your app container restarts, the pod keeps its IP address, because the network namespace belongs to the sandbox, not to your app.

**In plain English:** namespaces are filters on what a process can see. Each one hides one kind of thing: other processes, other network interfaces, other mounts, the real host name. A pod is a small group of processes that agree to share some filters and keep others private.

**The everyday analogy:** a family sharing a holiday flat. They share one front door and postal address (net), one fridge (IPC) and one name on the doorbell (UTS). Each person keeps their own suitcase and wardrobe (mount) and, unless they agree otherwise, their own diary (PID). Where the analogy breaks: in the flat, people choose what to share. In a pod, Kubernetes decides, and you can only change it through pod-spec fields such as `shareProcessNamespace` and `hostNetwork`.

#### Worked example: the sidecar that couldn't start

Bhaskar adds a metrics sidecar to `basket-api`. It scrapes `http://localhost:8080/metrics` from the app, which works first time, because the two containers share one network namespace and `localhost` means the pod. Then he gives the sidecar its own small web server on port 8080 too:

| Step | What happens |
|---|---|
| Pod starts | `basket-api` binds `0.0.0.0:8080` in the shared net namespace |
| Sidecar starts | `bind: address already in use` on 8080, then exits |
| Kubelet | Restarts the sidecar with back-off: `CrashLoopBackOff` |
| Fix | Sidecar moves to 9090. Same IP, different port, because the port space belongs to the pod, not the container |

> **Boundary check:** namespaces hide things; they don't limit or protect anything on their own. Plenty of the kernel isn't namespaced at all: the kernel itself, loaded modules, most `vm.*` settings, `/proc/meminfo` and the wall clock (the time namespace only covers the monotonic and boot clocks). Limits come from cgroups, and protection comes from capabilities, seccomp and your pod settings.

**Edge cases and exceptions:**

- **`free`, `top` and `nproc` lie.** They read node-wide files, so a container with a 512 MiB limit on a 32 GiB node "has" 32 GiB. Trust `/sys/fs/cgroup/memory.max` instead. The .NET runtime reads the cgroup files directly, so its GC and `Environment.ProcessorCount` respect your limits even when `free` doesn't.
- **Container restart versus pod replacement.** A restarted container keeps the pod's IP, because the sandbox holds the net namespace. A *replaced* pod (rollout, eviction, node drain) gets a new IP. Code that caches peer pod IPs breaks on the second, not the first.
- **`hostNetwork: true`** puts the pod in the node's net namespace. Two such pods on one node can't both use a port, and the pod sees every interface on the node. Only node agents should need it.

> **Mini-challenge:** Bhaskar runs `cat /proc/meminfo` inside `basket-api` and sees `MemTotal: 32 GiB`. The pod's memory limit is 384 MiB. He concludes the limit isn't applied. Is he right, and what does the .NET GC think the limit is?

<details><summary>Answer</summary>

He isn't right. `/proc/meminfo` isn't namespaced, so it shows the node's memory. The limit is in the cgroup: `cat /sys/fs/cgroup/memory.max` prints `402653184` (384 MiB). The .NET runtime reads the cgroup, not `/proc/meminfo`, so the GC sizes its heap from 384 MiB. Tools that read `/proc/meminfo`, such as `free`, are the ones being fooled.

</details>

#### PID: its own process tree

In a new PID namespace, the first process gets PID 1 and the namespace can't see processes outside it. The host can still see every process inside it, with different numbers. PID 1 has two special duties in Linux, and both bite containers:

- **It must reap zombies.** When a child process exits, its parent must call `wait()`. If PID 1 doesn't, dead children pile up as zombies. A .NET or Node.js app that starts helper processes and never reaps them will slowly fill the PID table, until the cgroup's `pids.max` stops new forks.
- **It gets no default signal handlers.** The kernel doesn't apply default actions for signals sent to PID 1 from inside its namespace unless the process installs a handler. A shell script as PID 1 that doesn't trap `SIGTERM` will ignore the kubelet's polite stop request, wait out the grace period, and then be killed with `SIGKILL`. The .NET host handles `SIGTERM` correctly; `sh -c "dotnet app.dll"` in front of it does not pass the signal on.

> **Watch out!** `ENTRYPOINT dotnet Basket.Api.dll` in shell form (no brackets) runs your app under `/bin/sh -c`, which becomes PID 1 and swallows `SIGTERM`. Always use the exec form, `ENTRYPOINT ["dotnet", "Basket.Api.dll"]`. Chiseled images make this mistake impossible, because they have no shell. Chapter 3 ([k8s-pod-lifecycle](#k8s-pod-lifecycle)) covers what happens after the signal arrives.

#### net: its own network stack

A new network namespace starts with only a loopback interface, its own routing table, its own iptables or nftables rules and its own port space. That's why two pods on the same node can both listen on port 8080.

To connect the namespace to anything, the **CNI plugin** creates a **veth pair**: a virtual cable with one end (`eth0`) inside the pod's namespace and the other end in the host namespace, attached to a bridge or routed directly. On AKS, the Azure CNI or Cilium plugin does this wiring and assigns the pod IP. The details of Azure CNI Overlay, Cilium and eBPF belong to [Chapter 4](#k8s-networking); for now, remember that a pod's network is just a namespace plus a veth pair.

#### mount: its own filesystem view

The mount namespace was the first namespace Linux added. It gives the process its own mount table. The runtime builds the container's root filesystem (an OverlayFS mount), mounts `/proc`, `/sys`, `/dev` and any volumes into it, and then calls `pivot_root` so the process sees that tree as `/`. The host's `/` simply isn't in the process's mount table.

This is why `hostPath` volumes are dangerous. A `hostPath` mount punches a hole from the container's mount namespace straight into the host filesystem. Mount `/` from the host into a pod running as root, and the namespace boundary no longer protects anything.

#### UTS and IPC

**UTS** (the name comes from the old "UNIX Time-sharing System" structure) isolates the host name and NIS domain name. Kubernetes sets the host name to the pod name. **IPC** isolates System V IPC objects and POSIX message queues, so one pod's shared-memory segments can't collide with another's. Both are shared by all containers in a pod.

#### user: its own idea of root

The **user namespace** maps user and group IDs inside the namespace to different IDs outside it. With a user namespace, a process can be UID 0 inside the container while being an unprivileged UID such as 165536 on the host. Capabilities granted inside a user namespace apply only to resources owned by that namespace.

This is the one namespace that changes the meaning of "root in a container". Without it, container root is host UID 0 with a reduced capability set. With it, container root is a nobody on the host. Kubernetes exposes it with `hostUsers: false` in the pod spec. The feature was beta and enabled by default from 1.33; it needs kernel and runtime support on the node, and some volume types behave differently under it. Check the current Kubernetes and AKS docs for its status on your version and node OS before you depend on it.

> **Boundary check:** a user namespace shrinks the damage of a *namespace* escape; it doesn't rescue a pod that asked for host access. Kubernetes doesn't allow `hostUsers: false` together with `hostNetwork`, `hostPID` or `hostIPC`, and a privileged log shipper still needs a different answer.

#### Try it: build a container by hand with unshare

Ten minutes with `unshare` does more for a team's mental model than any slide. Run this on any Linux VM or WSL 2 box where you have `sudo` (not on a production node):

```bash
# 1. Make a minimal root filesystem from an image, without running it
mkdir -p /tmp/mini && cd /tmp/mini
docker export "$(docker create mcr.microsoft.com/azurelinux/busybox:1.36)" | tar -x
# (any small, trusted image works; you just need a directory with /bin/sh in it)

# 2. Start a shell in new PID, mount, UTS, IPC and net namespaces
sudo unshare --pid --fork --mount-proc --mount --uts --ipc --net \
  chroot /tmp/mini /bin/sh

# Inside the new namespaces:
hostname cloudcart-lab      # changes only this UTS namespace
ps                          # PID 1 is your shell; the host's processes are invisible
ip link                     # only "lo", and it is DOWN
```

In a second terminal on the host:

```bash
# Find the shell from outside; it has an ordinary host PID
pgrep -f "chroot /tmp/mini" -a

# Compare namespace identities: different inode numbers mean different namespaces
sudo ls -l /proc/self/ns/ | awk '{print $9, $11}'
sudo ls -l /proc/"$(pgrep -nf 'bin/sh')"/ns/ | awk '{print $9, $11}'

# List every namespace on the box and which process owns it
sudo lsns -t pid -t net -t uts

# Join the "container" from outside, exactly as kubectl exec does underneath
sudo nsenter -t "$(pgrep -nf 'bin/sh')" --pid --mount --uts --net /bin/sh
```

`nsenter` is the key insight. `kubectl exec` does not SSH into anything. It asks the kubelet, which asks containerd, to start a new process that **joins** the target container's existing namespaces with `setns()`. That's all a shell "inside" a container is.

> **Try this yourself:** in the `unshare` shell, run `hostname` and `ip link`, then exit and run them on the host. Then repeat the `unshare` command without `--net` and run `ip link` again. Watch the host's real interfaces appear. One missing flag, one missing wall.

### cgroups v2: what a process can use

Namespaces stop a process from *seeing* its neighbours. They don't stop it from *starving* them. A process in its own PID and network namespaces can still eat every CPU cycle and every byte of RAM on the node. That's the job of **control groups**.

A cgroup is a directory in a special filesystem, mounted at `/sys/fs/cgroup`. Put a process's PID into a cgroup's `cgroup.procs` file, and the limits written in that directory's control files apply to it and its children.

**In plain English:** a cgroup is a budget. The kernel counts how much CPU time, memory and how many processes a group of processes uses, and enforces the numbers you wrote down.

**The everyday analogy:** a shared office kitchen. `cpu.weight` is the rota: when the kettle is busy, people with a bigger share go first, and when it's free, anyone can use it. `cpu.max` is a kitchen timer that locks your cupboard after five minutes in every ten, even when the kitchen is empty. `memory.max` is your fridge shelf: overfill it and someone throws your lunch away. Where the analogy breaks: the kernel doesn't throw away *some* of the food. It kills a whole process.

**cgroups v2** is the unified hierarchy: one tree, one set of rules, with each controller (cpu, memory, io, pids) enabled per subtree. cgroups v1 had a separate tree per controller, which made memory and I/O accounting inconsistent. Azure Linux 3.0 and Ubuntu 22.04 and 24.04 nodes run cgroups v2, and upstream Kubernetes has moved v1 support into maintenance and then towards removal; check the release notes for your version.

#### How the kubelet lays out the tree

The kubelet, using the systemd cgroup driver, builds a hierarchy by **QoS class**. Pods whose every container has requests equal to limits are **Guaranteed**. Pods with some requests or limits are **Burstable**. Pods with none are **BestEffort**.

```mermaid
flowchart TB
  Root["/sys/fs/cgroup"] --> Sys["system.slice<br/>containerd, kubelet, sshd"]
  Root --> KP["kubepods.slice<br/>node allocatable"]
  KP --> G["kubepods-podUID.slice<br/>Guaranteed pods sit here directly"]
  KP --> BU["kubepods-burstable.slice"]
  KP --> BE["kubepods-besteffort.slice"]
  BU --> P1["kubepods-burstable-podUID.slice<br/>basket-api pod"]
  P1 --> S1["cri-containerd-ID.scope<br/>pause"]
  P1 --> S2["cri-containerd-ID.scope<br/>basket-api"]
  BE --> P2["kubepods-besteffort-podUID.slice<br/>a pod with no requests"]
```

*The cgroup tree mirrors Kubernetes' QoS classes. The node's `system.slice` sits beside `kubepods.slice`, and the gap between them is what AKS reserves for the OS and the kubelet.*

#### CPU: weight and max

Two files matter for CPU:

- **`cpu.weight`** (1 to 10,000, default 100) is a *relative share* under contention. If two cgroups both want the whole CPU, one with weight 200 gets twice the time of one with weight 100. When the CPU is idle, weight doesn't limit anything. Kubernetes derives `cpu.weight` from the container's **CPU request**.
- **`cpu.max`** holds two numbers: `QUOTA PERIOD` in microseconds. `50000 100000` means "at most 50 ms of CPU time in every 100 ms window", which is half a core. `max 100000` means no limit. Kubernetes writes `cpu.max` from the container's **CPU limit**.

The conversion from a request to a weight has changed between runtime versions, so don't memorise one formula. Under the classic conversion, a request of `250m` becomes a weight of about 10 and a request of `1` becomes about 39. What matters is the ratio between pods, not the number.

The CPU limit is where people get hurt. The scheduler's period is 100 ms. A .NET service with eight busy threads and a limit of `500m` can burn its whole 50 ms quota in the first 6 or 7 ms of the period, and then **every thread is frozen** for the remaining 93 ms. Average CPU looks like 40 per cent. p99 latency looks terrible. You can see it directly:

```bash
cat /sys/fs/cgroup/kubepods.slice/kubepods-burstable.slice/kubepods-burstable-pod*/cri-containerd-*.scope/cpu.stat
# usage_usec 912334871
# nr_periods 288104
# nr_throttled 61877        <- periods where the quota ran out
# throttled_usec 4102998711 <- total time frozen
```

That's the month 2 throttling crisis in [Chapter 3](#k8s-pod-lifecycle), and this file is where it is diagnosed.

#### Worked example: two pods, one busy core

Illustrative numbers. A node has two cores to spare. `basket-api` requests `250m` (weight about 10) and a reporting job requests `1` (weight about 39). Neither has a CPU limit.

| Situation | `basket-api` gets | Reporting job gets | Why |
|---|---|---|---|
| Reporting idle, basket busy | Both cores if it wants them | Nothing | Weight never limits when nobody else wants the CPU |
| Both flat out | About 20 per cent (10 out of 49) | About 80 per cent | Weights split contended time in proportion |
| Basket given a `500m` limit, reporting idle | At most half a core | Nothing | `cpu.max` caps it even though the node is idle |

The third row is the one that hurts. The node is idle, the service is slow, and every dashboard says CPU is fine.

#### Memory: max, high and the OOM killer

Memory is not compressible. You can make a process wait for CPU, but you can't make it give back memory it's using. The files:

- **`memory.max`** is the hard ceiling, written from the container's **memory limit**. When the cgroup tries to go over it and the kernel can't reclaim enough page cache, the **OOM killer** kills a process *inside that cgroup*. Kubernetes reports it as `OOMKilled`, exit code 137 (128 plus signal 9).
- **`memory.high`** is a soft throttle: above it, the kernel reclaims aggressively and slows the cgroup down. Kubernetes uses it only with the Memory QoS feature, which has been alpha for a long time; check the current docs before relying on it.
- **`memory.current`** is what's in use now, including page cache.
- **`memory.events`** counts `high`, `max` and `oom_kill` events. A rising `oom_kill` counter is the ground truth for "did the kernel kill something here?".

```bash
cd /sys/fs/cgroup/kubepods.slice/kubepods-burstable.slice/kubepods-burstable-pod*/cri-containerd-*.scope/
cat memory.max        # 536870912  (512Mi limit)
cat memory.current    # 498114560
cat memory.events     # low 0  high 0  max 1421  oom 3  oom_kill 3
cat pids.max          # the per-pod or per-container fork limit
```

There's a second, node-level killer. If the *node* runs low on memory, the **kubelet** evicts whole pods before the kernel has to step in, starting with pods using more than they requested. That's eviction, not OOM, and it shows up as `Evicted` with a reason. Chapter 2 ([k8s-control-plane](#k8s-control-plane)) tells the story of CoreDNS being evicted that way.

> **Boundary check:** cgroups as Kubernetes uses them cover CPU, memory and process count. They don't cap network bandwidth, open files or disk space. Ephemeral disk is policed by the kubelet's eviction logic, not by the kernel, and the kubelet doesn't set I/O limits for you.

**Edge cases and exceptions:**

- **Page cache counts.** `memory.current` includes file cache, so a log-heavy container can look close to its limit. The kernel reclaims clean cache before it kills anything, so watch `memory.events` for real kills rather than alerting on `memory.current`.
- **A memory-backed `emptyDir` is memory.** A volume with `medium: Memory` is tmpfs, and what you write there counts against the container's memory. Fill it and you get `OOMKilled`, not "disk full".
- **Who dies on OOM.** On cgroups v2, Kubernetes 1.28 and later set `memory.oom.group`, so an OOM kill takes out every process in the container, not just the biggest child. Check your version's behaviour and the kubelet setting that opts out, if a helper process should die alone.

> **Mini-challenge:** `catalog-api` (request `500m`, no limit) and `search-indexer` (request `1500m`, no limit) share a node with exactly two spare cores. Both want as much CPU as they can get. Roughly how much does each get, and what changes if the indexer finishes?

<details><summary>Answer</summary>

Weights follow the requests, so the split is about 500 to 1500, or one quarter and three quarters: roughly half a core for `catalog-api` and one and a half for the indexer. When the indexer finishes, nobody else wants the CPU, so `catalog-api` can use both cores. Weight is only a tie-breaker under contention, never a ceiling.

</details>

> **Aha!** The .NET garbage collector reads the cgroup's `memory.max` at start-up and sizes its heap limit from it (by default a percentage of the limit; check the .NET GC docs for the current default and the `DOTNET_GCHeapHardLimitPercent` setting). So a memory limit changes *how .NET behaves*, not just when it dies. Set no limit, and the GC sizes itself from the whole node.

#### How Kubernetes maps requests and limits to cgroup files

| You write in the pod spec | The kubelet and runtime write | Effect |
|---|---|---|
| `resources.requests.cpu: 250m` | `cpu.weight` (about 10) | Fair share under contention. Also used by the scheduler to place the pod. |
| `resources.limits.cpu: 500m` | `cpu.max` = `50000 100000` | Hard throttle every 100 ms period. |
| `resources.requests.memory: 384Mi` | nothing on the container cgroup | Used by the scheduler and by the kubelet's eviction ranking. |
| `resources.limits.memory: 512Mi` | `memory.max` = `536870912` | OOM kill above it. |
| (pod-level) | `pids.max` on the pod slice | Fork-bomb protection, if the kubelet's pod PID limit is set. |

Notice the asymmetry. A **memory request** writes nothing into the kernel. It's a promise to the scheduler. A **memory limit** is enforced by the kernel. A **CPU request** is enforced, softly, by the kernel through `cpu.weight`. That's why CloudCart's rule, which Chapter 3 justifies, is: memory request equals memory limit; CPU request always set; CPU limit usually not set for latency-sensitive services.

### OverlayFS: how layers become a root filesystem

An image is a stack of layers. Each layer is a tarball of file changes: files added, files changed and files deleted. The runtime must present that stack to the process as one ordinary directory tree, and it must do it without copying a gigabyte per container. Linux's **OverlayFS** does exactly that.

An OverlayFS mount has four parts:

- **`lowerdir`**: one or more read-only directories, one per image layer, stacked with the top layer first.
- **`upperdir`**: one writable directory, unique to this container.
- **`workdir`**: scratch space OverlayFS needs for atomic operations.
- **`merged`**: the mount point the container sees as `/`.

```mermaid
flowchart BT
  L1["Layer 1, read-only<br/>Ubuntu noble chiseled base"] --> L2["Layer 2, read-only<br/>ASP.NET Core runtime"]
  L2 --> L3["Layer 3, read-only<br/>published basket-api files"]
  L3 --> UP["upperdir, writable<br/>this container only"]
  UP --> M["merged view<br/>what the process sees as /"]
  W["workdir<br/>OverlayFS scratch"] -.-> UP
```

*Reads fall through the stack from the top until a file is found. Writes always land in the upper layer.*

Three rules explain almost every OverlayFS surprise:

1. **Reads fall through.** If a file exists in the upper layer, you get that one. Otherwise OverlayFS looks in each lower layer from the top down. Lookups are cheap, and the same lower layers are shared, read-only, by every container on the node that uses that image. Ten pods of `basket-api` on a node share one copy of its layers on disk and in the page cache.
2. **Writes copy up.** The first time a process writes to a file that lives in a lower layer, OverlayFS copies the *whole file* into the upper layer and then modifies the copy. Appending one line to a 2 GB file in a lower layer copies 2 GB first. That's why databases and logs belong on volumes, not in the container filesystem.
3. **Deletes are whiteouts.** You can't delete from a read-only layer, so OverlayFS records a deletion as a **whiteout**, a special character device with the same name in the upper layer. The same trick is used inside image layers: `RUN rm -rf /root/.nuget` in a later Dockerfile instruction adds a whiteout, but **the bytes still ship** in the earlier layer. Deleting a file in a later layer never makes an image smaller.

That third rule is why CloudCart's images were so big. The original Dockerfile did `RUN dotnet restore` in one layer and `RUN rm -rf /root/.nuget/packages` in a later one. The 240 MB NuGet cache was "deleted" and still downloaded to every node.

**In plain English:** an image is a pile of read-only snapshots. OverlayFS shows the pile to the container as one normal folder, and catches every write in a private sheet on top, so a hundred containers can share one copy of the image.

**The everyday analogy:** a printed street map with sheets of tracing paper laid over it. You draw new roads on the top sheet. To "remove" a printed road, you paint white over it on the tracing paper; the road is still printed underneath, and anyone who lifts the sheet sees it. That white paint is a whiteout. Where the analogy breaks: to change a road that's printed on the map, OverlayFS first copies the *entire* road onto your sheet. On paper you'd just draw over the bit you need.

#### Worked example: the log file that filled a node

An early `order-worker` build wrote its own log file to `/app/logs/worker.log` inside the container (illustrative numbers):

1. Every write lands in the container's `upperdir`, on the node's OS disk.
2. At 200 MB an hour, a pod that lives for three days writes about 14 GB.
3. Ten replicas on one node approach the disk's eviction threshold. The kubelet reports `DiskPressure` and starts evicting pods, including innocent neighbours.
4. Fix: log to stdout, which the runtime rotates, and set `readOnlyRootFilesystem: true` so a future change can't quietly reintroduce the file.

> **Boundary check:** OverlayFS is built for read-mostly roots. Each container's upper layer is private, so two containers can't share data through it; use a volume. And it's a poor home for anything write-heavy, such as a database or a queue, because copy-up and the node's disk become your performance.

**Edge cases and exceptions:**

- **Upper-layer writes are ephemeral storage.** They count against the pod's `ephemeral-storage` limit, and exceeding it gets the pod evicted, not just the write refused.
- **A read-only root breaks hidden writers.** With `readOnlyRootFilesystem: true`, anything that writes to the image (a temp file, a cache, a PID file) fails with "read-only file system". Mount an `emptyDir` exactly where the app writes, as the production YAML does for `/tmp`.
- **Metadata changes copy up too.** A `chmod`, `chown` or `touch` on a lower-layer file copies the whole file, at run time and at build time.

> **Mini-challenge:** a Dockerfile does `COPY tools/indexer.bin /app/` (300 MB) and then, on the next line, `RUN chmod +x /app/indexer.bin`. How big is the image, and how would you write it instead?

<details><summary>Answer</summary>

About 600 MB for that file alone. The `chmod` changes metadata, so the build copies the whole file up into a new layer, and both layers ship. Write `COPY --chmod=755 tools/indexer.bin /app/` (BuildKit supports it) so the permission is set in the same layer, or set it in an earlier, discarded build stage.

</details>

You can see the layers on an AKS node. containerd's OverlayFS snapshotter keeps them under its state directory:

```bash
# On the node: the merged mount for each running container
mount -t overlay | head -3
# overlay on /run/containerd/io.containerd.runtime.v2.task/k8s.io/ID/rootfs type overlay
#   (rw,relatime,lowerdir=/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/412/fs:
#    .../snapshots/398/fs:.../snapshots/377/fs,upperdir=.../snapshots/455/fs,workdir=.../snapshots/455/work)
```

Each numbered snapshot is one unpacked layer. The kubelet's **image garbage collector** removes unused ones when the disk passes a high-water mark (85 per cent by default upstream). With small OS disks and fat images, it runs constantly, and the next pod has to pull again.

### OCI: the three specs that made containers portable

In 2015 the container world agreed to stop arguing about formats. The **Open Container Initiative** (OCI) publishes three specifications, and every tool you use, from Docker and BuildKit to containerd, ACR and the kubelet, speaks them:

| Spec | What it defines | The analogy |
|---|---|---|
| **Image spec** | What an image is: a **manifest** listing a **config** blob and an ordered list of **layer** blobs, each named by its SHA-256 digest. An **image index** points to one manifest per platform (linux/amd64, linux/arm64). | The packing list and the sealed crates |
| **Runtime spec** | How to run an unpacked image: a **bundle** directory holding `config.json` (process, environment, mounts, namespaces, cgroup limits, capabilities, seccomp) and a `rootfs`. Also the container lifecycle states. | The assembly instructions |
| **Distribution spec** | The HTTP API a registry exposes: push and pull blobs and manifests, list tags, plus referrers for signatures and SBOMs. | The postal service |

The most important idea in the image spec is **content addressing**. A layer's name *is* the hash of its bytes. A manifest's name is the hash of the manifest. So `basket-api@sha256:9f2c...` refers to exactly one set of bytes forever, whereas the tag `basket-api:1.4.2` is just a movable pointer to a digest. Tags are for humans; digests are for production. A Deployment pinned to a digest can't silently change when somebody re-pushes a tag.

The image **config** blob carries what the runtime needs to know: the default `Entrypoint` and `Cmd`, environment variables, the working directory, the `User`, exposed ports and the ordered list of layer diffs. When you set `USER app` in a Dockerfile, it lands here, and the kubelet's `runAsNonRoot` check reads it.

**In plain English:** the OCI specs are the shared contract that lets any builder, registry and runtime work together. The big idea is that an image's name can be the fingerprint of its bytes. Where the postal analogy breaks: a parcel's label is written by the sender, but an OCI blob's "label" is computed from its contents. Change one byte and it's a different parcel.

#### Worked example: the tag that meant two things

Illustrative. A hotfix for `basket-api` is pushed under the *same* tag, `1.4.2`, and the Deployment says `imagePullPolicy: IfNotPresent`:

| Node | Has `1.4.2` cached? | What runs |
|---|---|---|
| Six existing nodes | Yes, the old bytes | The old code, silently |
| Two new nodes from the autoscaler | No, so they pull | The hotfix |

Half the fleet has the fix and half doesn't, and every dashboard says "1.4.2". Pinning `basket-api@sha256:...` makes the mix impossible: a new digest is a new Deployment revision, rolled out and rolled back like any other change.

> **Boundary check:** a digest pins bytes, not behaviour. The same image behaves differently with different environment variables, config files and secrets. And a digest proves *what* you're running, never *who* built it; that's signing's job.

**Edge cases and exceptions:**

- **Two kinds of digest.** A multi-platform image has an *index* digest and one *manifest* digest per platform. Both are valid pins. Pin the index if you run amd64 and arm64 pools, or each pool needs its own manifest.
- **Retention can delete what you pinned.** When a tag moves, the old manifest becomes untagged. A registry retention policy for untagged manifests (CloudCart's Bicep keeps them 30 days) eventually deletes it. Running pods are fine because nodes cached it; the next node that scales out gets `ImagePullBackOff`. Keep deployed digests tagged, for example with the Git commit, so retention never touches them.

### containerd, the shim and runc: who actually starts your process

Kubernetes doesn't run containers. It asks a **container runtime** to, through the **Container Runtime Interface** (CRI), a gRPC API. On AKS that runtime is **containerd**. The AKS version table lists containerd **2.3.x** on Ubuntu 24.04 and **2.2.4** on Azure Linux 3.0 for Kubernetes 1.36 and 1.37; older Ubuntu 22.04 node images on 1.34 and 1.35 still carry 1.7.x. containerd in turn delegates the actual namespace-and-cgroup work to a low-level OCI runtime, **runc**.

```mermaid
sequenceDiagram
  participant K as kubelet
  participant C as containerd CRI plugin
  participant R as crcloudcart.azurecr.io
  participant S as containerd-shim-runc-v2
  participant RC as runc
  participant P as dotnet process
  K->>C: RunPodSandbox for basket-api pod
  C->>S: start shim for the sandbox
  S->>RC: runc create and start pause, new net, IPC, UTS namespaces
  C->>C: call the CNI plugin to wire eth0 into the sandbox net namespace
  K->>C: PullImage basket-api at digest sha256 9f2c
  C->>R: GET manifest, then GET each missing layer blob
  R-->>C: layers, verified against their digests
  C->>C: unpack layers into OverlayFS snapshots
  K->>C: CreateContainer in the sandbox, then StartContainer
  C->>C: write the OCI bundle, config.json plus rootfs
  C->>S: create task
  S->>RC: runc create, namespaces, cgroup, mounts, capabilities, seccomp
  RC->>P: exec dotnet Basket.Api.dll as UID 1654
  RC-->>S: runc exits, the shim stays as parent
  S-->>K: container running, status via CRI events
```

*runc is a short-lived tool: it builds the cage, starts the process inside it and exits. The shim stays behind as the process's parent so containerd itself can restart without killing your containers.*

A few details in that diagram are worth slowing down for:

- **The shim** (`containerd-shim-runc-v2`) is the container's parent process after runc exits. It holds the container's stdio, collects the exit code and reports it. Because of the shim, you can upgrade or restart containerd on a node without restarting every pod.
- **runc's sequence** is fixed by the runtime spec: create namespaces (or join the sandbox's), set up the cgroup and write its limits, mount the rootfs and `pivot_root` into it, mount `/proc` and friends, drop capabilities, apply the seccomp filter and `no_new_privs`, switch to the configured UID, then `execve` the entrypoint. After `execve`, the process is *your* program, and runc is gone.
- **The OCI runtime states** are simple, and they're what `crictl inspect` shows you underneath the richer Kubernetes container states covered in Chapter 3.

```mermaid
stateDiagram-v2
  [*] --> creating: runc create starts
  creating --> created: namespaces, cgroup and rootfs ready, process paused before exec
  created --> running: runc start, execve the entrypoint
  running --> stopped: process exits or is killed
  created --> stopped: start failed
  stopped --> [*]: runc delete, cgroup and mounts removed
```

*The `created` state is a real pause point: everything is in place, but your code has not run yet. Hooks run here.*

The design has a security consequence. runc is a privileged program that touches the host to build the cage, so **bugs in runc are host bugs**. CVE-2019-5736 let a malicious container overwrite the host's runc binary through `/proc/self/exe`. CVE-2024-21626 ("Leaky Vessels") leaked a host file descriptor into the container's working directory. Both were fixed quickly, and both are why node image upgrades matter (Chapter 2).

**In plain English:** the kubelet says what it wants, containerd fetches and prepares it, runc builds the sandbox and starts your program, and a small shim stays behind to watch it.

**The everyday analogy:** a theatre. containerd is the stage manager. runc is the set builder: builds the set, lets the actor walk on, and goes home. The shim is the stagehand who stays in the wings all night, holding the actor's coat and noting the moment they leave. Where the analogy breaks: if the stage manager leaves mid-show, the play carries on, because the stagehand, not the stage manager, is the actor's parent.

#### Worked example: reading the error tells you the step

Every pod start failure names the stage that broke:

| What `kubectl get pod` shows | Where it failed | A typical CloudCart cause |
|---|---|---|
| `ErrImagePull`, then `ImagePullBackOff` | containerd pulling from the registry | AcrPull missing, or private DNS for a data endpoint |
| `CreateContainerConfigError` | The kubelet, before the runtime is called | A missing Secret or ConfigMap, or `runAsNonRoot` with a root image |
| `CreateContainerError` | containerd creating the container | A volume mount that can't be set up |
| `RunContainerError` or `StartError` | runc's final `execve` | `exec format error` (an arm64 image on amd64) or a missing entrypoint binary |

> **Boundary check:** the shim makes a containerd restart safe for running containers. It doesn't survive a node reboot or a kernel panic. Those take every pod on the node with them, which is why replicas spread across nodes and zones.

**Edge cases and exceptions:**

- **Shell-form entrypoints on chiseled images.** `ENTRYPOINT dotnet Basket.Api.dll` becomes `/bin/sh -c ...`, and chiseled images have no `/bin/sh`, so the container fails at `execve` with "no such file or directory".

> **Mini-challenge:** after a node image upgrade, one pod shows `StartError` with `exec format error`, while its replicas on other nodes run fine. What happened?

<details><summary>Answer</summary>

The failing pod landed on an arm64 node, and the image only has an amd64 manifest (or the build produced the wrong architecture). runc started fine and the kernel refused to execute the binary. Build a multi-platform image with `--platform linux/amd64,linux/arm64`, or keep the workload off arm64 pools with a node selector on `kubernetes.io/arch`.

</details>

### Containers vs virtual machines

The Services track covers the beginner version of this comparison in [Q15. Containers vs virtual machines: what's the difference?](#services-interview-junior/h-q15-containers-vs-virtual-machines-what-s-the-difference). Here's the platform architect's version.

```mermaid
flowchart TB
  subgraph vm["Two virtual machines"]
    HW1["Physical host"] --> HV["Hypervisor"]
    HV --> G1["Guest kernel A"]
    HV --> G2["Guest kernel B"]
    G1 --> A1["basket-api"]
    G2 --> A2["catalog-api"]
  end
  subgraph ct["Two containers on one AKS node"]
    HW2["Node VM"] --> K["One Linux kernel"]
    K --> NS1["namespaces plus cgroup<br/>basket-api"]
    K --> NS2["namespaces plus cgroup<br/>catalog-api"]
  end
```

*The VM boundary is a hypervisor and a whole second kernel. The container boundary is a set of kernel data structures inside one kernel. Note that an AKS node is itself a VM: you get both layers.*

| Dimension | Container | Virtual machine |
|---|---|---|
| Kernel | Shared with the host | Its own |
| Start time | Milliseconds to start the process, plus the image pull | Tens of seconds to boot an OS |
| Density | Hundreds per node, limited by memory and pod-IP planning | Tens per host |
| Isolation boundary | Kernel namespaces, cgroups, capabilities, seccomp, LSMs | Hardware virtualisation |
| Attack surface across the boundary | The whole Linux system-call interface | A much smaller hypervisor interface |
| Typical escape | Kernel bug, runtime bug, or a privileged pod | Rare hypervisor bug |
| Image | Layers of files, no kernel | A disk with a kernel and bootloader |

On AKS, **a container is a process-level boundary inside a VM-level boundary**. The node VM separates CloudCart from other Azure customers; the container separates CloudCart's services from each other, only as well as the kernel and your pod settings allow. For untrusted code, AKS offers **Pod Sandboxing**, which runs each pod in its own lightweight Kata Containers VM with its own kernel; check the current docs for its status and supported VM sizes.

**In plain English:** a VM gets its own copy of the operating system's core; a container borrows the host's. Borrowing is fast and dense; owning is better isolated.

#### Worked example: two requests, two answers

In week 2, two requests reach you. The data team wants to run suppliers' uploaded Python scripts that clean price files. The catalogue team wants a new `catalog-search` API. Same cluster, different answers: `catalog-search` is CloudCart's own reviewed code, so a hardened container is enough. The supplier scripts are untrusted code, so they go to Pod Sandboxing on a dedicated pool, with no identity and no network egress, because one kernel bug reachable from them would otherwise reach every pod on the node.

> **Boundary check:** Pod Sandboxing adds a kernel boundary per pod at a cost: more memory per pod, slower starts and some features unavailable. Check the current docs for what isn't supported before you move a workload onto it.

### Root in a container vs a real breakout

Back to Shekhar's question: what would a real breakout look like?

First, what root in a container *does* get you, with the default settings containerd applies:

- **UID 0, but a reduced capability set.** Linux splits root's power into about 40 capabilities. containerd's default keeps around 14 of them (things like `CHOWN`, `DAC_OVERRIDE`, `SETUID`, `SETGID`, `NET_BIND_SERVICE`, `KILL`) and drops the dangerous ones: no `SYS_ADMIN`, no `SYS_MODULE`, no `SYS_PTRACE`, no `NET_ADMIN`, no `SYS_TIME`. The `CapEff` mask Shekhar saw decodes to that default list.
- **A seccomp filter**, if the pod uses `seccompProfile: RuntimeDefault`, blocking dozens of rarely needed system calls such as `kexec_load`, `open_by_handle_at` and `bpf`. Kubernetes doesn't apply it unless you ask, which is one reason the restricted Pod Security level requires it.
- **AppArmor or SELinux**, depending on the node OS, as a further mandatory access layer.
- **No host devices and no host filesystem**, unless the pod spec mounts them.

What it *does* mean is real risk: root inside the container can modify any file in the container, bind to low ports, `chown` files on writable volumes, and, crucially, it is **root on the host kernel** for any vulnerability that ignores namespaces. Every kernel bug reachable through an allowed system call becomes a root-on-the-host bug. Running as non-root closes most of that door.

```mermaid
flowchart TD
  Start{"Shell in a container<br/>reports uid 0"} --> Q1{"Is PID 1 the node's<br/>init or the app?"}
  Q1 -->|"the app"| Q2{"privileged true, or hostPID,<br/>hostNetwork, hostPath of /?"}
  Q1 -->|"node init"| Real["Real breakout or<br/>host-level pod: incident"]
  Q2 -->|"yes"| Equiv["Equivalent to node root:<br/>treat as compromise"]
  Q2 -->|"no"| Q3{"Unexpected capabilities<br/>like SYS_ADMIN in CapEff?"}
  Q3 -->|"yes"| Risky["Escalation path likely:<br/>fix the pod spec today"]
  Q3 -->|"no"| Hyg["Root in the container:<br/>hygiene finding, run non-root"]
```

*Shekhar's Wednesday scare ended in the bottom-right box. The decision tree is now in CloudCart's security runbook.*

A **real breakout** comes from one of four doors:

1. **A privileged pod.** `privileged: true` turns off almost every protection: all capabilities, all devices, no seccomp. Mount the host's disk device, and you own the node. Add `hostPID: true` and you can `nsenter` into PID 1's namespaces, which are the host's. Most "container escapes" in pen-test reports are this, and Shekhar's month 7 test in [Chapter 8](#k8s-security) finds exactly that.
2. **A dangerous mount.** `hostPath: /`, or a mounted container runtime socket, gives the container control of the host or of the runtime that creates containers.
3. **A runtime bug.** runc's CVE-2019-5736 and CVE-2024-21626 are the famous ones. The fix is patching nodes, which on AKS means node image upgrades.
4. **A kernel bug.** For example, CVE-2022-0185, a heap overflow in the filesystem context code that could be reached by an unprivileged user who could create a user namespace. Kernel bugs are the reason seccomp, non-root and dropped capabilities matter even when nothing is "privileged": each one removes reachable kernel code.

**In plain English:** being root inside a container is like being in charge of your own flat. It matters, but it isn't the keys to the building. A breakout is getting the building's keys.

**The everyday analogy:** a hotel guest can rearrange their room and lock their own door. The ways to the rest of the hotel are a master key handed out at reception (a privileged pod), a door left open to the plant room (a dangerous mount) or a fault in the building's locks (a runtime or kernel bug). Where the analogy breaks: in a hotel, a faulty lock affects one door. In a kernel, one bug affects every room at once.

#### Worked example: three pod specs, three verdicts

| Pod | What it has | Verdict |
|---|---|---|
| `order-worker` in week 1 | UID 0, default capabilities, no seccomp profile | Hygiene finding: fix this sprint |
| A vendor log shipper | `privileged: true`, `hostPath: /var/log` | Node root on demand: isolate it in `platform`, replace if possible |
| `basket-api` after Friday | UID 1654, `drop: ["ALL"]`, `RuntimeDefault`, read-only root | What a compromise is allowed to look like: contained to the app |

> **Boundary check:** non-root and dropped capabilities stop an attacker becoming the node. They don't stop the attacker *being the app*: reading what the app can read, calling what its identity can call. That's why identity scoping and network policy in [Chapter 8](#k8s-security) still matter for a perfectly hardened pod.

**Edge cases and exceptions:**

- **`NET_RAW` is in the runtime's default set.** It lets a process craft raw packets, which some networks let a pod abuse against its neighbours. `drop: ["ALL"]` removes it; modern kernels can still `ping` without it.
- **Mounted sockets are worse than root.** A pod that mounts the container runtime's socket can ask the runtime to start a privileged container, with no root needed inside its own.
- **`allowPrivilegeEscalation: false` matters with setuid binaries.** Without it, a non-root process can still gain root through a setuid program in the image. Chiseled images ship none, but other bases do.

> **Mini-challenge:** a vendor's monitoring agent asks for `hostPath` mounts of `/proc` and `/run/containerd/containerd.sock`, read-only, and promises it "only reads". Shekhar asks which mount worries you more. What do you say?

<details><summary>Answer</summary>

The socket. "Read-only" on a socket mount only stops the file being replaced; the agent can still *talk* to containerd through it, and containerd will create containers, including privileged ones, on request. Host `/proc` read-only leaks information about every process on the node, which is serious but not control. Ask for a version that uses the kubelet or metrics APIs, or confine it to the `platform` namespace on a dedicated pool.

</details>

CloudCart's response, decided that Friday and enforced from Chapter 8 onwards: every pod runs non-root, drops all capabilities, uses the `RuntimeDefault` seccomp profile, forbids privilege escalation, has a read-only root filesystem where possible, and never runs privileged outside the `platform` namespace. You'll see each of those lines in the YAML in step 5.

> **Interview tip:** when someone says "containers aren't a security boundary", don't argue and don't agree. Say: "They're a boundary whose strength depends on configuration. Non-root, no added capabilities, seccomp and no host mounts make the remaining attack surface the kernel's system-call interface. If that isn't enough for the threat, add a VM boundary, such as Pod Sandboxing or a separate node pool or cluster." That's the answer a staff interviewer wants.

### Building small images: multi-stage .NET 10

The fix for CloudCart's 1.2 GB images starts with a **multi-stage build**. A Dockerfile can have several `FROM` lines. Each starts a new stage with a fresh filesystem. Only the **final** stage becomes the image you ship. Earlier stages can be as fat as they like, because their layers are thrown away; you copy just the build output across with `COPY --from`.

```mermaid
flowchart LR
  subgraph build["Stage 1: build, discarded"]
    SDK["dotnet sdk 10.0 image<br/>about 800 MB"] --> RES["dotnet restore<br/>cached layer"]
    RES --> PUB["dotnet publish<br/>Release, no apphost"]
  end
  subgraph test["Stage 2: test, optional, discarded"]
    TST["dotnet test<br/>fails the build on red"]
  end
  subgraph final["Stage 3: final, shipped"]
    RT["aspnet 10.0-noble-chiseled<br/>runtime only"] --> APP["COPY publish output<br/>USER app, port 8080"]
  end
  PUB --> TST
  PUB -->|"COPY --from=build"| APP
```

*The SDK, the NuGet cache and the test tools never reach the final image. Only the published DLLs cross the stage boundary.*

Three habits make the build fast as well as small:

- **Copy project files before source.** `COPY *.csproj` then `RUN dotnet restore`, then `COPY . .`. The restore layer is cached until a package reference changes, so a code-only change skips restore entirely.
- **Use BuildKit cache mounts** for the NuGet folder (`RUN --mount=type=cache,target=/root/.nuget/packages`). The cache lives on the build machine, never in a layer.
- **Build for the target platform explicitly** (`--platform linux/amd64` or arm64), so ARM-based node pools don't get emulated images by accident.

**The everyday analogy:** a bakery bakes in a kitchen full of mixers, ovens and flour sacks, and delivers only the cake in a box. A single-stage image is delivering the cake with the kitchen still attached.

#### Worked example: one line of C# changes

Bhaskar fixes a typo in a basket validation message and pushes:

1. The project-file `COPY` and the `dotnet restore` layer are unchanged, so BuildKit reuses them: restore takes zero seconds.
2. `COPY src/` and `dotnet publish` re-run, because the source changed.
3. In the final stage, the base layers are identical, so only the top layer (the published app, a few MB) is new.
4. On the cluster, every node already has the base layers. Each pulls only that small new layer, so a rollout across 40 nodes moves a few hundred MB in total, not 40 GB.

> **Boundary check:** multi-stage builds remove *build tools*, not vulnerable *dependencies*. A vulnerable NuGet package you reference still ships, and still needs updating.

**Edge cases and exceptions:**

- **Cache mounts need a persistent builder.** On fresh CI runners the NuGet cache mount starts empty every time. Export the build cache to the registry (`--cache-to` and `--cache-from`) if restore time matters.
- **Build secrets leak through `ARG`.** Build arguments are recorded in the image history. Pass a private feed token with `RUN --mount=type=secret` instead.
- **Native AOT doesn't cross-compile freely.** `$BUILDPLATFORM` works for ordinary .NET apps; an AOT build usually needs to run on the target OS and architecture.

The full Dockerfile is in step 5.

### Chiseled and distroless images

A **distroless** image contains your app and its runtime dependencies, and nothing else: no shell, no package manager, no `curl`, no `apt`. Fewer files means fewer CVEs to scan, a smaller attack surface after compromise ("living off the land" needs land), and a smaller pull.

Microsoft's **chiseled** .NET images are distroless images built from Ubuntu with Canonical's "chisel" tool, which slices out just the files each package needs. For .NET 10, the default tags are Ubuntu-based (Debian images are no longer published), and the chiseled runtime tag looks like `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled`. Ubuntu 26.04 `-resolute` chiseled tags have also been available since April 2026. The chiseled images:

- run as a **non-root user** called `app` (UID 1654) by default;
- listen on port **8080** by default, so non-root can bind without `NET_BIND_SERVICE`;
- have **no shell and no package manager**, so `kubectl exec ... -- sh` fails by design;
- come in variants: `-chiseled` (smallest), `-chiseled-extra` (adds ICU globalisation and time-zone data), and `runtime-deps` chiseled images for self-contained and Native AOT apps. Check the .NET container docs for the current list.

```mermaid
quadrantChart
  title Base image choices for CloudCart .NET services
  x-axis Small attack surface --> Large attack surface
  y-axis Hard to debug in place --> Easy to debug in place
  quadrant-1 Convenient but risky
  quadrant-2 Ideal but rare
  quadrant-3 Production default
  quadrant-4 Avoid
  sdk full image: [0.92, 0.9]
  aspnet Ubuntu full: [0.62, 0.72]
  aspnet chiseled extra: [0.25, 0.22]
  aspnet chiseled: [0.18, 0.18]
  runtime-deps chiseled with AOT: [0.08, 0.12]
  aspnet plus curl and vim: [0.78, 0.82]
```

*Chiseled images trade in-place debuggability for a tiny surface. Ephemeral debug containers buy the debuggability back.*

The "no shell" objection comes up in every team. The answer is **`kubectl debug`** with an **ephemeral container**: you attach a temporary container, with whatever tools you want, to the running pod, sharing its process namespace, without changing the image:

```bash
kubectl debug -n basket pod/basket-api-7c9f8d6b5-x2kqp -it \
  --image=mcr.microsoft.com/dotnet/sdk:10.0 \
  --target=basket-api -- bash
# Inside: ps shows the app's dotnet process; dotnet-counters and dotnet-dump work against it
```

CloudCart's results after a fortnight of Dockerfile changes (illustrative numbers from CloudCart's registry, not a benchmark):

#### Worked example: why order-worker needed the extra variant

On the plain chiseled image, `order-worker` crashed at start-up with `TimeZoneNotFoundException` for `Europe/London`, which it needs for delivery slot cut-offs. The plain chiseled images leave out time-zone data and ICU, and run .NET in globalisation-invariant mode (check the .NET container docs for the current details). `-chiseled-extra` adds both back for about 20 MB (illustrative), which is still a small fraction of the old image.

> **Boundary check:** distroless takes away the attacker's tools, not the attacker's foothold. A bug in your own code is exactly as exploitable on a chiseled image; what changes is how little else there is to use afterwards.

**Edge cases and exceptions:**

- **Exec probes need a binary.** A probe like `["sh", "-c", "curl localhost:8080/healthz"]` can never succeed on a chiseled image. Use `httpGet` probes.
- **Debug containers are a permission.** `kubectl debug` needs rights on `pods/ephemeralcontainers`, and whoever holds them can attach any image to a production pod. Grant it like you'd grant `exec`.

| Image | Before | After | Base after |
|---|---|---|---|
| `catalog-api` | 1.21 GB | 94 MB | `aspnet:10.0-noble-chiseled` |
| `basket-api` | 1.18 GB | 91 MB | `aspnet:10.0-noble-chiseled` |
| `order-worker` | 812 MB | 88 MB | `aspnet:10.0-noble-chiseled-extra` (needs time zones) |
| `storefront-bff` | 1.04 GB | 160 MB | a distroless Node.js image |

The typical .NET service went from about 800 MB of compressed and uncompressed baggage to about 90 MB. The re-run of Tuesday's spike, in a load test the following week, showed new pods Ready about 40 seconds after their node joined, instead of eight minutes.

```mermaid
pie title catalog-api after the change, about 94 MB, illustrative
  "Chiseled Ubuntu userland" : 14
  "ASP.NET Core runtime" : 45
  "Third-party NuGet assemblies" : 30
  "catalog-api code" : 5
```

*Now the runtime is the biggest slice, and it's the slice Microsoft patches for you.*

### Image scanning: what it finds and what it misses

A scanner reads the image's files and package databases, builds a list of components (often as an SBOM), and matches their versions against vulnerability databases. CloudCart runs two:

- **In CI**, an open-source scanner such as Trivy fails the build on any fixable critical or high finding in the final image.
- **In the registry**, **Microsoft Defender for Containers** performs agentless vulnerability assessment of images in ACR and of images running in the cluster, so new CVEs in old images still surface. It's billed per worker-node vCore; check the current pricing page rather than trusting any number in a blog.

What scanners are good at: OS packages (from the dpkg or rpm database) and language packages they can see (`*.deps.json` for .NET, `package-lock.json` for Node.js).

What they miss:

- **Software installed without a package manager**, such as a binary fetched with `curl`. The scanner can't see its version.
- **Reachability.** CVEs in code you never call are still reported. Prioritise "fix available" and "in the runtime path".
- **Configuration.** A clean image run as root with `privileged: true` is still dangerous. Scanning images is not scanning pods. That's admission policy's job, in [Chapter 8](#k8s-security).
- **Time.** A clean image today has CVEs next month. Rebuild on base-image updates, not only on code changes.

**The everyday analogy:** a scanner is a food-recall list checked against the ingredients label. It can tell you a recalled ingredient is in the tin. It can't tell you whether you'll ever eat that part, and it can't see ingredients that aren't on the label.

**Edge cases and exceptions:**

- **Backported fixes look unfixed.** Ubuntu often patches a library without changing its upstream version number. A scanner that ignores distro advisories reports it as vulnerable; one that reads them doesn't. Two scanners disagreeing about the same image is usually this.
- **A rebuild is a new digest.** Patching the base image does nothing until the new digest is deployed. Track "running digest age", not just "latest build is clean".

> **Mini-challenge:** after the chiseled migration, the CI scanner fails `basket-api` on a high-severity CVE in an old `System.Text.Json` version that no project references directly. What's going on, and what's the fix?

<details><summary>Answer</summary>

It's a transitive dependency: some package `basket-api` references pulls in the old version. The base image can't fix it, because it's in the app's own `*.deps.json`. Pin a patched version centrally (in `Directory.Packages.props`, with transitive pinning on), rebuild, and confirm the scanner sees the new version.

</details>

That last point is what ACR Tasks automate, below. Signing images, generating SBOMs and verifying them at admission are covered properly in the Security track: see [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label) and [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images). This chapter doesn't repeat them.

### Azure Container Registry for CloudCart

The registry is on the critical path of every pod start. If the node can't reach it, can't authenticate to it, or pulls from it slowly, nothing scales. Think of it as a central warehouse with a depot in each region, staff badges instead of door keys, and a private road from each depot to the shops. CloudCart's registry is `crcloudcart`, on the **Premium** SKU, because Premium is the tier that supports private endpoints and geo-replication.

```mermaid
flowchart LR
  subgraph build["Build"]
    GH["GitHub Actions<br/>OIDC, no secrets"] --> Tasks["ACR Tasks<br/>build and base-image triggers"]
  end
  subgraph uks["UK South"]
    ACR["Azure Container Registry<br/>crcloudcart, Premium"]
    PE["Private Endpoint<br/>registry and data endpoints"]
    AKS["Azure Kubernetes Service<br/>aks-cloudcart-prod-uks"]
    MI["kubelet managed identity<br/>AcrPull"]
  end
  subgraph ukw["UK West"]
    REP["Geo-replica<br/>of crcloudcart"]
  end
  Tasks --> ACR
  ACR -->|"geo-replication"| REP
  AKS --> MI
  MI -->|"pull via"| PE
  PE --> ACR
  Def["Microsoft Defender for Cloud<br/>registry scanning"] -.-> ACR
```

*One registry name, two regions, private pulls only, and an identity instead of a password.*

#### ACR Tasks

**ACR Tasks** build images inside Azure, next to the registry. `az acr build` runs a "quick task" from a local or Git context. A defined task can trigger on a Git commit, on a schedule, or, most usefully, on a **base image update**: when the base image the task depends on changes (for example a new patch of `aspnet:10.0-noble-chiseled` arrives in a mirrored repository), ACR rebuilds every dependent image automatically. That closes the "clean today, vulnerable next month" gap. CloudCart's pipeline still builds and tests in GitHub Actions; ACR Tasks own the scheduled and base-triggered rebuilds.

#### Geo-replication

Geo-replication makes one registry, with one login server name (`crcloudcart.azurecr.io`), exist in several regions. A node pulls from the replica closest to it, so a disaster-recovery cluster in UK West doesn't drag images across the country, and the registry survives a regional outage. Pushes go to one replica and replicate asynchronously, so a just-pushed image may not be in the other region for a short while; pin deployments to digests and let the pull retry. Each replica adds cost (illustratively, roughly the price of another Premium registry per region; check the pricing page).

#### Private endpoint

With a **private endpoint**, the registry gets private IP addresses in CloudCart's VNet, and public network access is turned off. Two subtleties catch everyone:

- A registry has **two** kinds of endpoint: the **REST endpoint** (`crcloudcart.azurecr.io`, for authentication and manifests) and **data endpoints** for blobs, one per replica region (`crcloudcart.uksouth.data.azurecr.io`). The private endpoint must cover all of them, and DNS must resolve each of them to a private IP in every VNet that pulls.
- **DNS is the real work.** The `privatelink.azurecr.io` private DNS zone must be linked to the VNets where nodes live, or nodes resolve the public address and get refused. The general pattern, including the CNAME chain and hub DNS, is in [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) and the locked-down registry Bicep in [Azure Container Registry, locked down (Bicep)](#sec-devsecops/h-5-azure-container-registry-locked-down-bicep).

#### AcrPull through the kubelet's managed identity

An AKS cluster has two identities that matter here. The **cluster identity** manages Azure resources such as load balancers. The **kubelet identity**, a user-assigned managed identity attached to the node VMs, is what the kubelet uses to **pull images**. Grant the kubelet identity the **AcrPull** role on the registry and you need no registry password, no `imagePullSecrets` and no admin user.

The token exchange looks like this:

```mermaid
sequenceDiagram
  participant KL as kubelet on a node
  participant CP as ACR credential provider plugin
  participant IMDS as IMDS 169.254.169.254
  participant E as Microsoft Entra ID
  participant ACR as crcloudcart.azurecr.io
  KL->>CP: credentials for crcloudcart.azurecr.io
  CP->>IMDS: token for the kubelet identity, resource management.azure.com
  IMDS->>E: platform-held credential for the node VM identity
  E-->>IMDS: Entra access token
  IMDS-->>CP: Entra access token
  CP->>ACR: POST oauth2 exchange, Entra token for an ACR refresh token
  ACR->>ACR: check AcrPull role assignment for the identity
  ACR-->>CP: ACR refresh token
  CP-->>KL: username and refresh token, cached until expiry
  KL->>ACR: GET oauth2 token scope repository basket-api pull
  ACR-->>KL: short-lived access token for that repository
  KL->>ACR: GET manifest and blobs with the access token
```

*No password exists anywhere in this flow. The kubelet's identity is proved by the platform, and ACR turns that proof into short-lived, repository-scoped tokens. Shape only: the exact token audience and endpoint paths are implementation details; check the current ACR authentication docs.*

`az aks update --attach-acr crcloudcart` creates the role assignment for you. If you use the newer ABAC repository-permissions mode on a registry, the role names and scoping differ; check the current ACR docs. And note what this identity is *not*: it's the node's identity, shared by every pod on the node, and it should only ever pull. Pods that need to call Azure services get their own identities through **Workload Identity**, covered in [7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod) and in [Chapter 8](#k8s-security).

> **Aha!** If a pod sits in `ImagePullBackOff` with `401 Unauthorized`, the cause is almost always the role assignment (missing, or still propagating) or the identity (a cluster rebuilt with a new kubelet identity). If it fails with a timeout or `no such host`, it's network or DNS, usually the private endpoint's data endpoint. Read the error before you touch the role.

#### Worked example: a DR node's first pull

Illustrative. During a DR test, a fresh node in UK West starts a `basket-api` pod:

1. The kubelet resolves `crcloudcart.azurecr.io` through the `privatelink.azurecr.io` zone linked to the UK West VNet, and gets a private IP.
2. The credential provider swaps the kubelet identity's Entra token for an ACR token. The AcrPull role assignment on the registry is what lets that exchange succeed.
3. The manifest points at blobs, which the node fetches from the **UK West** data endpoint, `crcloudcart.ukwest.data.azurecr.io`, also on a private IP.
4. About 90 MB arrives over the backbone in seconds, and the pod starts.

> **Boundary check:** geo-replication protects against losing a region's *registry*, not against a bad image. A broken image replicates to every region within minutes. Rollback is a digest change, not a failover.

**Edge cases and exceptions:**

- **Replication lag.** An image pushed seconds ago may not be in UK West yet. A pull by digest fails and retries; a pull by a moved tag might quietly get the old image.
- **`--attach-acr` needs rights you may not have.** It creates a role assignment, so whoever runs it needs permission to assign roles on the registry. In CloudCart's IaC the assignment is created once, in Bicep.
- **New role assignments take time.** A freshly granted AcrPull can take minutes to apply. A cluster rebuilt minutes before a demo shows `401` until it does.

> **Mini-challenge:** the staging cluster is deleted and recreated from the same Bicep on Thursday night. On Friday every new pod shows `ImagePullBackOff` with `401 Unauthorized`, though the Bicep still grants AcrPull to "the kubelet identity". What changed?

<details><summary>Answer</summary>

The new cluster has a new kubelet identity, unless the Bicep supplies a pre-created user-assigned one. The role assignment in the registry still names the old identity's principal ID. Either pass a user-assigned kubelet identity that outlives the cluster, or make the role assignment read the new cluster's `identityProfile.kubeletidentity.objectId`, then check with `az aks check-acr`.

</details>

## Boundaries, trade-offs and anti-patterns

### When to use it

Containers are the right packaging when:

- **You run many small services** that need to start fast, scale horizontally and share hardware densely. That's CloudCart's 30 services.
- **You want one artefact from laptop to production.** The same digest that passed tests is the one that runs. No "works on the build agent" drift.
- **The workload is a Linux process with clear inputs and outputs**: an HTTP API, a queue worker, a scheduled job.
- **You can rebuild often.** Containers reward teams that rebuild on every base-image patch. They punish teams that treat images as pets.

Chiseled or distroless bases are right for every production .NET and Node.js service that doesn't need to shell out to OS tools at runtime.

### When NOT to use it

- **Untrusted code on shared nodes.** If customers, partners or AI agents submit code you will execute, a namespace boundary is not enough. Use a VM boundary: Pod Sandboxing, dedicated node pools with strict policy, or a separate cluster.
- **Workloads that need their own kernel**: custom kernel modules, a different kernel version, kernel tuning that would affect neighbours.
- **Big, stateful, licence-bound software** that the vendor supports only on a VM (some commercial databases and ERP systems). Containerising it gives you all the complexity and none of the support.
- **Chiseled images for apps that shell out** to tools such as `ffmpeg`. Ship a purpose-built image with only those binaries, not a full OS image.

### Hard boundaries and costs

| Boundary | What it means for CloudCart |
|---|---|
| Shared kernel | One kernel bug affects every pod on the node. Node image upgrades are a security control, not housekeeping. |
| PID 1 duties | The entrypoint must handle `SIGTERM` and reap children. Use the exec form, never a shell wrapper. |
| Copy-up cost | Writes to big files in image layers copy the whole file. Logs go to stdout; data goes to volumes. |
| Whiteouts | Deleting in a later layer never shrinks an image. Use multi-stage builds. |
| `memory.max` is final | Over the limit means `OOMKilled`, exit 137. No swap rescue on standard AKS node configurations. |
| `cpu.max` throttles in 100 ms periods | CPU limits on multi-threaded services cause latency spikes even at low average CPU. |
| Image pull on every new node | Image size and registry proximity set your scale-out floor. Big images, slow autoscaling. |
| Registry is on the critical path | A private registry needs private DNS for both REST and data endpoints in every VNet that pulls. |
| Container OS lifecycle | Base images age. Azure Linux 2.0 node images were removed on 2026-03-31, and pools still on them can't scale. Images follow the same law. |

> **Mini-challenge:** a developer adds `RUN rm -rf /app/tests` as the last line of a single-stage Dockerfile to "make the image smaller". The image size doesn't change. Why, and what's the right fix?
>
> <details><summary>Answer</summary>
>
> The test files were added in an earlier layer, and layers are immutable. The `rm` in a later layer only adds whiteout entries in a new layer, so the earlier layer's bytes still ship and still get pulled. The fix is a multi-stage build that never copies the tests into the final stage, or a `.dockerignore` that keeps them out of the build context.
>
> </details>

## AKS vs Azure Container Apps lens

Everything in this chapter still happens on Azure Container Apps. ACA runs your OCI image on Kubernetes-based infrastructure that Microsoft operates, so namespaces, cgroups and OverlayFS are all there. What changes is **who can see and change them**.

| Concern | On AKS, you... | On ACA, Microsoft... | What you gain or lose with ACA |
|---|---|---|---|
| Node OS, kernel and containerd | Choose the node OS (Azure Linux 3.0 for CloudCart) and own node image upgrades | Runs and patches the hosts | Gain: no node patching. Lose: no choice of kernel, OS or runtime version. |
| cgroup limits | Set any requests and limits per container | Offers fixed CPU and memory combinations per container | Gain: simpler sizing. Lose: fine-grained tuning, CPU without limits. |
| Security context | Choose UID, capabilities, seccomp, read-only rootfs, privileged | Applies its own hardening; privileged containers aren't offered | Gain: safe defaults you can't break. Lose: you can't run node-level agents or privileged tools. |
| Node access and debugging | `kubectl debug node`, `crictl`, `nsenter`, cgroup files | Gives you console and log streaming into your container | Lose: kernel-level forensics. You can't read `cpu.stat` yourself. |
| Image pulls | Configure the kubelet identity, AcrPull, private endpoints, node image caching | Pulls with a managed identity you assign to the app | Similar: both are password-free with a managed identity. |
| Image size impact | Drives node scale-out time | Drives replica start time and scale-from-zero latency | Same rule: small images matter even more when you scale from zero. |
| Untrusted code | Pod Sandboxing or separate pools | Dynamic sessions offer sandboxed execution; check the current docs | ACA can be simpler for this specific case. |

```mermaid
quadrantChart
  title Container-level control vs operational effort
  x-axis Low operational effort --> High operational effort
  y-axis Little control of the container runtime --> Full control of the container runtime
  quadrant-1 Full control, you run it
  quadrant-2 Rare sweet spot
  quadrant-3 Managed and opinionated
  quadrant-4 Worst of both
  AKS Standard with custom pools: [0.82, 0.9]
  AKS Automatic: [0.48, 0.62]
  Azure Container Apps: [0.2, 0.25]
  App Service for containers: [0.15, 0.15]
  VMs running Docker by hand: [0.9, 0.55]
```

*ACA gives up runtime control in exchange for not running nodes. For most CloudCart services, the image work in this chapter is identical on both.*

**In plain English:** ACA still runs your container as a Linux process with namespaces and cgroups. You just can't open the bonnet.

> **Mini-challenge:** Malini's loyalty squad, in month 10, asks whether they can skip the chiseled-image work "because ACA handles containers for us". What do you tell them?

<details><summary>Answer</summary>

No. The image is the one thing ACA can't optimise for you. On ACA a fat image hurts *more*, because every scale from zero waits for the pull and the start-up, and the caller waits with it. The same multi-stage, chiseled, digest-pinned image is right on both platforms.

</details>

The image work in this chapter is **platform-neutral**: a 90 MB chiseled image built from a multi-stage Dockerfile and pulled privately with a managed identity is correct for AKS, ACA and App Service alike. The kernel work (namespaces, cgroups, debug containers on nodes) is what you only get to touch on AKS. Mahesh's month 10 debate in [Chapter 11](#k8s-aks-vs-aca) weighs exactly that, and the broader compute choice is in [Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) and [Q36. Azure Container Apps vs AKS: how do you choose?](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

## Production YAML and commands

### 1. The .NET 10 Dockerfile

This is CloudCart's template for every ASP.NET Core service. It lives in the service template repository, so the easy path is now the right path.

```dockerfile
# syntax=docker/dockerfile:1
# ---------- Stage 1: restore and publish (discarded) ----------
FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:10.0 AS build
ARG TARGETARCH
WORKDIR /src

# Copy only project files first so restore is cached until dependencies change
COPY Directory.Packages.props NuGet.config ./
COPY src/Basket.Api/Basket.Api.csproj src/Basket.Api/
COPY src/Basket.Domain/Basket.Domain.csproj src/Basket.Domain/
RUN --mount=type=cache,id=nuget,target=/root/.nuget/packages \
    dotnet restore src/Basket.Api/Basket.Api.csproj -a $TARGETARCH

# Now the source; a code change starts here
COPY src/ src/
RUN --mount=type=cache,id=nuget,target=/root/.nuget/packages \
    dotnet publish src/Basket.Api/Basket.Api.csproj \
      -c Release -a $TARGETARCH --no-restore \
      -p:UseAppHost=false \
      -o /app/publish

# ---------- Stage 2: tests (discarded; CI targets this stage) ----------
FROM build AS test
COPY tests/ tests/
RUN --mount=type=cache,id=nuget,target=/root/.nuget/packages \
    dotnet test tests/Basket.Api.Tests/Basket.Api.Tests.csproj -c Release

# ---------- Stage 3: the shipped image ----------
# Pin by digest in CI (Renovate or Dependabot bumps it); the tag is shown for readability
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled AS final
WORKDIR /app
COPY --from=build --chown=app:app /app/publish .

# Chiseled images already default to the non-root "app" user (UID 1654) and port 8080.
# Stating them makes the intent reviewable and lets runAsNonRoot verify a numeric UID.
USER 1654
ENV ASPNETCORE_HTTP_PORTS=8080 \
    DOTNET_gcServer=0
EXPOSE 8080

# Exec form: dotnet is PID 1 and receives SIGTERM directly. There is no shell to wrap it.
ENTRYPOINT ["dotnet", "Basket.Api.dll"]
```

`DOTNET_gcServer=0` (workstation GC) suits small containers with one or two cores; measure before copying it to large services. Add a `.dockerignore` that excludes `bin/`, `obj/`, `.git/`, `tests/` (except when building the test stage) and any `.env` file.

### 2. ACR with Bicep

The shape of CloudCart's registry: Premium, admin user off, anonymous pull off, public access off, a geo-replica, dedicated data endpoints, and a private endpoint. Property names follow the `Microsoft.ContainerRegistry/registries` schema; the API version shown is an example, so check the current docs.

```bicep
param location string = 'uksouth'
param replicaLocation string = 'ukwest'
param peSubnetId string
param acrDnsZoneId string          // privatelink.azurecr.io, linked to node VNets
param kubeletIdentityPrincipalId string

resource acr 'Microsoft.ContainerRegistry/registries@2025-04-01' = {   // API version: example, check the docs
  name: 'crcloudcart'
  location: location
  sku: { name: 'Premium' }          // needed for private endpoints and geo-replication
  properties: {
    adminUserEnabled: false          // no shared username and password
    anonymousPullEnabled: false
    publicNetworkAccess: 'Disabled'
    dataEndpointEnabled: true        // regional data endpoints, e.g. crcloudcart.uksouth.data.azurecr.io
    zoneRedundancy: 'Enabled'
    policies: {
      retentionPolicy: { status: 'enabled', days: 30 }   // untagged manifests cleaned up
    }
  }
}

resource replica 'Microsoft.ContainerRegistry/registries/replications@2025-04-01' = {
  parent: acr
  name: replicaLocation
  location: replicaLocation
  properties: { zoneRedundancy: 'Enabled' }
}

resource pe 'Microsoft.Network/privateEndpoints@2024-05-01' = {
  name: 'pe-crcloudcart'
  location: location
  properties: {
    subnet: { id: peSubnetId }
    privateLinkServiceConnections: [
      {
        name: 'acr'
        properties: {
          privateLinkServiceId: acr.id
          groupIds: [ 'registry' ]   // covers the REST endpoint and the data endpoints
        }
      }
    ]
  }
}

resource peDns 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = {
  parent: pe
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [ { name: 'acr', properties: { privateDnsZoneId: acrDnsZoneId } } ]
  }
}

// AcrPull for the AKS kubelet identity: pull only, nothing else
var acrPullRoleId = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '7f951dda-4ed3-4680-a7ca-43fe172d538d')
resource pull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: acr
  name: guid(acr.id, kubeletIdentityPrincipalId, acrPullRoleId)
  properties: {
    roleDefinitionId: acrPullRoleId
    principalId: kubeletIdentityPrincipalId
    principalType: 'ServicePrincipal'
  }
}
```

The replica needs its own private endpoint in UK West's VNet for the DR cluster; it's omitted here for length.

### 3. Build, scan and rebuild with ACR Tasks

```bash
# One-off build inside Azure, next to the registry (a "quick task")
az acr build --registry crcloudcart \
  --image basket-api:{{.Run.ID}} \
  --platform linux/amd64 \
  --target final .

# A task that rebuilds basket-api whenever its base image updates, and on commits to main.
# A registry with public access disabled needs an agent pool or trusted-services access for tasks;
# check the current ACR Tasks networking docs.
az acr task create --registry crcloudcart --name basket-api-rebuild \
  --image "basket-api:{{.Run.ID}}" \
  --context https://github.com/cloudcart/basket-api.git#main \
  --file Dockerfile --target final \
  --base-image-trigger-enabled true \
  --base-image-trigger-type Runtime \
  --commit-trigger-enabled true \
  --git-access-token "$GIT_PAT_FROM_KEY_VAULT"     # or use a managed identity for the source; never a literal

# Read the digest you just pushed, and deploy by digest, not by tag
az acr repository show --name crcloudcart --image basket-api:ca1f \
  --query digest -o tsv

# Scan in CI before pushing (open-source example)
trivy image --severity CRITICAL,HIGH --ignore-unfixed --exit-code 1 \
  crcloudcart.azurecr.io/basket-api:ca1f
```

### 4. Attach ACR to AKS, then prove the pull path

```bash
# Grant AcrPull on crcloudcart to the cluster's kubelet identity
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --attach-acr crcloudcart

# Confirm which identity the kubelet uses, and that it holds AcrPull
KUBELET_ID=$(az aks show -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --query identityProfile.kubeletidentity.objectId -o tsv)
az role assignment list --assignee "$KUBELET_ID" \
  --scope "$(az acr show -n crcloudcart --query id -o tsv)" -o table

# End-to-end check from the cluster: DNS, network path and authentication
az aks check-acr -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --acr crcloudcart.azurecr.io
```

### 5. The basket-api Deployment, hardened

Every line that relates to this chapter is commented. Probes, rollout strategy and graceful termination are explained fully in [Chapter 3](#k8s-pod-lifecycle); they're included here because a Deployment without them is not production YAML.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: basket-api
  namespace: basket
  labels:
    app.kubernetes.io/name: basket-api
    app.kubernetes.io/part-of: cloudcart
spec:
  replicas: 3
  revisionHistoryLimit: 5
  selector:
    matchLabels:
      app.kubernetes.io/name: basket-api
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 25%
      maxUnavailable: 0
  template:
    metadata:
      labels:
        app.kubernetes.io/name: basket-api
    spec:
      automountServiceAccountToken: false     # this pod does not call the Kubernetes API
      enableServiceLinks: false               # no legacy env vars for every Service in the namespace
      terminationGracePeriodSeconds: 30
      securityContext:                        # pod level: applies to every container
        runAsNonRoot: true                    # kubelet refuses to start a UID 0 process
        runAsUser: 1654                       # the chiseled image's "app" user
        runAsGroup: 1654
        fsGroup: 1654
        seccompProfile:
          type: RuntimeDefault                # containerd's default system-call filter
      containers:
        - name: basket-api
          # Pinned by digest: the same bytes that passed CI, on every node, forever
          image: crcloudcart.azurecr.io/basket-api@sha256:9f2c4e7d1b0a3c58e6f9d2a4b7c1e0f3a5d8b6c9e2f1a4d7b0c3e6f9a2d5b8c1
          imagePullPolicy: IfNotPresent       # digests never change, so the node cache is safe
          ports:
            - name: http
              containerPort: 8080             # non-root can bind above 1024 without capabilities
          env:
            - name: DOTNET_gcServer
              value: "0"
          resources:
            requests:
              cpu: 250m                       # becomes cpu.weight: fair share under contention
              memory: 384Mi                   # scheduler and eviction ranking only
            limits:
              memory: 384Mi                   # becomes memory.max; equal to the request, so no surprise OOMs
              # No CPU limit: avoids cpu.max throttling on a latency-sensitive API (see Chapter 3)
          securityContext:                    # container level
            allowPrivilegeEscalation: false   # sets no_new_privs: setuid binaries can't gain root
            readOnlyRootFilesystem: true      # nothing writes into the OverlayFS upper layer
            privileged: false
            capabilities:
              drop: ["ALL"]                   # remove even the runtime's default set
          startupProbe:
            httpGet: { path: /healthz/startup, port: http }
            periodSeconds: 2
            failureThreshold: 30              # up to 60 s to start, then liveness takes over
          readinessProbe:
            httpGet: { path: /healthz/ready, port: http }
            periodSeconds: 5
            failureThreshold: 3
          livenessProbe:
            httpGet: { path: /healthz/live, port: http }   # process health only, never the database
            periodSeconds: 10
            failureThreshold: 3
          volumeMounts:
            - name: tmp
              mountPath: /tmp                 # .NET needs a writable temp directory
      volumes:
        - name: tmp
          emptyDir:
            sizeLimit: 64Mi                   # caps scratch space; counted against the pod's ephemeral storage
```

If the image ever contains `USER root` or no numeric user, `runAsNonRoot: true` makes the kubelet refuse to start it with `CreateContainerConfigError`. That's the guardrail you want: a mistake fails at deploy, not at a pen test.

> **Mini-challenge:** a reviewer suggests adding `limits.cpu: 250m` to `basket-api` "to be tidy, since the request is 250m". What would the kernel do differently, and would you accept the change?

<details><summary>Answer</summary>

The kubelet would write `cpu.max` as `25000 100000`: a quarter of a core per 100 ms period, enforced even on an idle node. A multi-threaded .NET API burns that quota in a few milliseconds under load and then freezes for the rest of each period, so p99 latency climbs while average CPU looks low. Decline it: CloudCart's rule is no CPU limit on latency-sensitive services unless throttling has been measured and accepted.

</details>

### 6. Hands-on: find a real pod's namespaces and cgroups on AKS

This uses a node debug pod, which runs with host namespaces. Do it on a non-production pool, and treat the permission to run it as a privileged operation (Chapter 8 restricts it).

```bash
# Which node is basket-api on?
NODE=$(kubectl get pod -n basket -l app.kubernetes.io/name=basket-api \
  -o jsonpath='{.items[0].spec.nodeName}')

# Start a debug pod on that node; the node's filesystem appears at /host
kubectl debug node/"$NODE" -it --image=mcr.microsoft.com/azurelinux/busybox:1.36
chroot /host

# The runtime's view
crictl pods --name basket-api
crictl ps --name basket-api
CID=$(crictl ps --name basket-api -q | head -1)
PID=$(crictl inspect --output go-template --template '{{.info.pid}}' "$CID")

# Namespaces: compare the app with the pause container and with the host
ls -l /proc/"$PID"/ns
ls -l /proc/1/ns
lsns -p "$PID"

# Enter only the network namespace and look around with the node's tools
nsenter -t "$PID" -n ip addr
nsenter -t "$PID" -n ss -tlnp

# The cgroup: path, limits and live counters
cat /proc/"$PID"/cgroup                      # 0::/kubepods.slice/kubepods-burstable.slice/...
CG=/sys/fs/cgroup$(cut -d: -f3 /proc/"$PID"/cgroup)
cat "$CG"/memory.max "$CG"/memory.current "$CG"/memory.events
cat "$CG"/cpu.weight "$CG"/cpu.max "$CG"/cpu.stat
cat "$CG"/pids.max "$CG"/pids.current

# The capabilities, user and seccomp state the runtime actually applied
grep -E 'Uid|CapEff|NoNewPrivs|Seccomp' /proc/"$PID"/status

# The OverlayFS mount behind the container's /
grep "$CID" /proc/mounts | head -1
exit; exit

# Debug pods are named node-debugger-NODE-xxxxx and are not cleaned up for you
kubectl get pods -o name | grep "node-debugger-$NODE" | xargs -r kubectl delete
```

> **Try this yourself:** run the `cat "$CG"/cpu.stat` line twice, 60 seconds apart, while you load-test the service. If `nr_throttled` climbs, the container has a CPU limit that's too low for its thread count. Now you know where Chapter 3's p99 story comes from.

### Production checklist

- [ ] Every Dockerfile is multi-stage; the final stage is a chiseled or distroless image, pinned by digest.
- [ ] `ENTRYPOINT` uses the exec form; no shell wrapper as PID 1.
- [ ] Images run as a numeric non-root user; pods set `runAsNonRoot: true`.
- [ ] Containers drop `ALL` capabilities, set `allowPrivilegeEscalation: false`, use `seccompProfile: RuntimeDefault` and a read-only root filesystem with an `emptyDir` for `/tmp`.
- [ ] No `privileged`, `hostPID`, `hostNetwork` or `hostPath` outside the `platform` namespace, enforced by policy (Chapter 8).
- [ ] Memory request equals memory limit; CPU request set; CPU limit only where you've measured that throttling is acceptable.
- [ ] CI scans the final image and fails on fixable critical and high findings; Defender for Containers scans the registry and running images.
- [ ] ACR Tasks rebuild images when base images update; Renovate or Dependabot bumps base digests.
- [ ] `crcloudcart` is Premium, admin user off, anonymous pull off, public access off, with private endpoints and DNS for the REST and data endpoints in every node VNet.
- [ ] Geo-replica in the DR region; deployments reference digests so asynchronous replication can't serve a different image.
- [ ] The kubelet identity holds only AcrPull; no `imagePullSecrets` anywhere; pods use Workload Identity for Azure access.
- [ ] Image size budget: alert when a service's image grows past 150 MB, and review it.

## War stories

> **War story:** *The `sh -c` that ate SIGTERM.* A team wrapped their service's start command in a small shell script to set environment variables. Every rollout dropped requests for exactly 30 seconds per pod. The shell was PID 1, didn't trap `SIGTERM`, and didn't forward it to the .NET process, which never began graceful shutdown. After the 30-second grace period, the kubelet sent `SIGKILL` to everything. **Lesson:** use the exec form, set environment variables in the pod spec, and if you truly need a wrapper, `exec` the final process so it becomes PID 1.

> **War story:** *The registry that was private everywhere except one VNet.* A platform team put a private endpoint on their registry and disabled public access on a Friday afternoon. On Monday, a newly added node pool in a second VNet couldn't pull anything: `dial tcp: lookup myregistry.westeurope.data.azurecr.io: no such host`. The private DNS zone was linked to the first VNet only, and nobody had tested the data endpoint, because existing nodes had every image cached. **Lesson:** test pulls from an empty node in every VNet after any registry networking change, and remember the data endpoints. This is a general Azure pattern; the details are in [Fix 1: link the zone to every spoke](#az-private-endpoints-dns/h-fix-1-link-the-zone-to-every-spoke).

## Interview corner

**Q1. What is a container, at the Linux level?**

An ordinary process that the kernel isolates with namespaces (what it can see: PID, net, mount, UTS, IPC and optionally user), limits with a cgroup (what it can use: `cpu.weight`, `cpu.max`, `memory.max`, `pids.max`), and gives a root filesystem made from read-only image layers plus a writable layer through OverlayFS. A runtime such as runc sets all that up from an OCI bundle, drops capabilities, applies seccomp and then `exec`s the entrypoint. There's no hypervisor and no second kernel, which is why it starts in milliseconds and why kernel bugs matter. More in [k8s-interview-tier1](#k8s-interview-tier1).

**Q2. How do Kubernetes requests and limits turn into kernel settings?**

The CPU request becomes `cpu.weight`, a relative share that matters only under contention. The CPU limit becomes `cpu.max`, a quota per 100 ms period that freezes all threads once it runs out, which is why CPU limits hurt latency. The memory limit becomes `memory.max`; going over it triggers the OOM killer inside that cgroup, which shows up as `OOMKilled` with exit 137. The memory request writes nothing to the kernel; it's used by the scheduler and by kubelet eviction. QoS class (Guaranteed, Burstable, BestEffort) decides where the pod sits in the cgroup tree and its OOM score.

**Q3. A pen tester has root in your pod. Is that a breakout?**

Not by itself. I check whether the pod is privileged or uses host namespaces or `hostPath`, what `CapEff` shows, whether seccomp is on, and what PID 1 is. If it's root in the container's own namespaces with default capabilities, it's a hygiene finding: run non-root, drop all capabilities, add `RuntimeDefault` seccomp, and block privilege escalation. A real breakout needs a privileged pod, a dangerous mount, a runtime bug like runc's CVE-2024-21626, or a kernel bug. The remediation for those is policy plus node patching, and a VM boundary such as Pod Sandboxing for untrusted code.

**Q4. Why do image size and the registry affect autoscaling?**

A new node has an empty image cache. Before any pod starts there, the kubelet must pull and unpack every layer. With 1.2 GB images, that's minutes, so the autoscalers react quickly and the pods still arrive late. The fix is multi-stage builds on chiseled images (about 90 MB for CloudCart's .NET services), a registry in the same region with geo-replicas for DR, private endpoints so pulls stay on the backbone, and pinning by digest so cached layers are reused safely. Autoscaling itself is in [Chapter 9](#k8s-autoscaling).

**Q5. How does AKS pull from a private ACR without a password?**

The kubelet uses the node pool's kubelet managed identity. A credential provider gets an Entra token for that identity from IMDS, exchanges it at the registry for an ACR refresh token, then gets a short-lived, repository-scoped access token to pull. The identity needs the AcrPull role on the registry, which `az aks update --attach-acr` creates. With a private endpoint, DNS must resolve both the REST endpoint and each regional data endpoint to private IPs in every VNet with nodes. Workload pods never use this identity; they get their own through Workload Identity.

## Check your understanding

**1. Inside a container, `ps` shows `dotnet` as PID 1. On the node it's PID 42210. Which is the real PID?**

<details><summary>Answer</summary>

Both. They're the same process seen from two PID namespaces. `/proc/42210/status` lists both numbers on its `NSpid` line.

</details>

**2. What does a memory *request* write into the kernel?**

<details><summary>Answer</summary>

Nothing. It's used by the scheduler to place the pod and by the kubelet to rank pods for eviction. Only the memory *limit* becomes a kernel setting, `memory.max`.

</details>

**3. What happens if you delete a 240 MB folder in the last line of a single-stage Dockerfile?**

<details><summary>Answer</summary>

The image doesn't shrink. The later layer only records a whiteout, and the earlier layer, with all 240 MB, still ships and is still pulled. Use a multi-stage build.

</details>

**4. A pod has `privileged: false` but mounts the node's container runtime socket. Is it safe?**

<details><summary>Answer</summary>

No. Through the socket it can ask the runtime to start a new, privileged container. Treat a runtime socket mount as node root.

</details>

**5. You can pin `basket-api` by tag or by digest. Which do you choose for production, and why?**

<details><summary>Answer</summary>

The digest. A tag can be moved, so nodes with and without a cached copy can run different bytes under the same name. A digest always means the same bytes, and changing it is a visible rollout.

</details>

**6. A new node pool in a second VNet gets `no such host` for `crcloudcart.uksouth.data.azurecr.io`. Role problem or network problem?**

<details><summary>Answer</summary>

Network, specifically DNS. The `privatelink.azurecr.io` zone isn't linked to the new VNet, so the data endpoint doesn't resolve privately. A role problem shows up as `401`, not as a lookup failure.

</details>

## Key takeaways

1. **A container is a process.** Namespaces decide what it sees, cgroups v2 decide what it gets, and OverlayFS gives it a root filesystem.
2. **`kubectl exec` is `setns()`.** Learn `unshare`, `nsenter`, `lsns`, `crictl` and the files under `/sys/fs/cgroup`, and the cluster stops being magic.
3. **Requests and limits are kernel settings.** CPU limits throttle in 100 ms periods; memory limits kill. Memory request equals limit, CPU request always, CPU limit rarely.
4. **OCI made images portable and content-addressed.** Deploy by digest; tags are for humans.
5. **containerd, the shim and runc** turn an image into a process. runc bugs are host bugs, so node image upgrades are security work.
6. **Root in a container isn't a breakout,** but it widens every kernel bug. Non-root, drop all capabilities, `RuntimeDefault` seccomp, no privileged pods, and a VM boundary for untrusted code.
7. **Multi-stage builds on chiseled .NET 10 images** take services from around 800 MB to about 90 MB (illustrative), cut CVEs and make scale-out fast.
8. **The registry is part of the runtime.** Premium ACR, private endpoints with DNS for data endpoints, geo-replication, base-image rebuilds with ACR Tasks, and AcrPull through the kubelet's managed identity.

> 🔗 **Deep dive:** next, [Chapter 2](#k8s-control-plane) follows a single `kubectl apply` from your laptop through the API server, etcd, the scheduler and the kubelet to the containerd calls you've just learned. The whole story starts in [The CloudCart story](#k8s-story), and the commands from this chapter are collected in the [AKS and kubectl cheat sheet](#k8s-cheatsheet).

## Sources

- Linux man-pages: [namespaces(7)](https://man7.org/linux/man-pages/man7/namespaces.7.html), [pid_namespaces(7)](https://man7.org/linux/man-pages/man7/pid_namespaces.7.html), [user_namespaces(7)](https://man7.org/linux/man-pages/man7/user_namespaces.7.html), [unshare(1)](https://man7.org/linux/man-pages/man1/unshare.1.html), [nsenter(1)](https://man7.org/linux/man-pages/man1/nsenter.1.html), [capabilities(7)](https://man7.org/linux/man-pages/man7/capabilities.7.html) and [cgroups(7)](https://man7.org/linux/man-pages/man7/cgroups.7.html)
- Linux kernel documentation: [Control Group v2](https://docs.kernel.org/admin-guide/cgroup-v2.html) and [Overlay filesystem](https://docs.kernel.org/filesystems/overlayfs.html)
- Kubernetes docs: [About cgroup v2](https://kubernetes.io/docs/concepts/architecture/cgroups/), [Resource management for pods and containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/), [Pod quality of service classes](https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/), [Configure a security context](https://kubernetes.io/docs/tasks/configure-pod-container/security-context/), [User namespaces](https://kubernetes.io/docs/concepts/workloads/pods/user-namespaces/), [Container runtime interface](https://kubernetes.io/docs/concepts/architecture/cri/), [Ephemeral containers](https://kubernetes.io/docs/concepts/workloads/pods/ephemeral-containers/) and [Debugging a node with kubectl](https://kubernetes.io/docs/tasks/debug/debug-cluster/kubectl-node-debug/)
- Kubernetes blog: [Kubernetes v1.37 release](https://kubernetes.io/blog/2026/08/26/kubernetes-v1-37-release/)
- Open Container Initiative: [Image spec](https://github.com/opencontainers/image-spec), [Runtime spec](https://github.com/opencontainers/runtime-spec) and [Distribution spec](https://github.com/opencontainers/distribution-spec)
- containerd: [containerd.io](https://containerd.io/) and [runc](https://github.com/opencontainers/runc)
- Microsoft Learn: [Supported Kubernetes versions in AKS](https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions), [Azure Linux support cycle](https://learn.microsoft.com/en-us/azure/azure-linux/support-cycle), [Pod Sandboxing on AKS](https://learn.microsoft.com/azure/aks/use-pod-sandboxing) and [Connect to AKS nodes for troubleshooting](https://learn.microsoft.com/azure/aks/node-access)
- Microsoft Learn: [.NET 10 default images use Ubuntu](https://learn.microsoft.com/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu), [Containerize a .NET app](https://learn.microsoft.com/dotnet/core/docker/build-container) and [.NET container images](https://learn.microsoft.com/dotnet/core/docker/container-images)
- .NET blog: [What's new for .NET in Ubuntu 26.04](https://devblogs.microsoft.com/dotnet/whats-new-for-dotnet-in-ubuntu-2604/)
- Microsoft Learn: [Azure Container Registry service tiers](https://learn.microsoft.com/azure/container-registry/container-registry-skus), [ACR Tasks overview](https://learn.microsoft.com/azure/container-registry/container-registry-tasks-overview), [Base image update triggers](https://learn.microsoft.com/azure/container-registry/container-registry-tasks-base-images), [Geo-replication](https://learn.microsoft.com/azure/container-registry/container-registry-geo-replication), [Private Link for ACR](https://learn.microsoft.com/azure/container-registry/container-registry-private-link), [Dedicated data endpoints](https://learn.microsoft.com/azure/container-registry/container-registry-dedicated-data-endpoints) and [Authenticate with ACR from AKS](https://learn.microsoft.com/azure/aks/cluster-container-registry-integration)
- Microsoft Learn: [Defender for Containers overview](https://learn.microsoft.com/azure/defender-for-cloud/defender-for-containers-introduction) and [Defender for Cloud pricing](https://azure.microsoft.com/pricing/details/defender-for-cloud/)
- NVD: [CVE-2019-5736](https://nvd.nist.gov/vuln/detail/CVE-2019-5736), [CVE-2024-21626](https://nvd.nist.gov/vuln/detail/CVE-2024-21626) and [CVE-2022-0185](https://nvd.nist.gov/vuln/detail/CVE-2022-0185)
- AKS engineering blog: [blog.aks.azure.com](https://blog.aks.azure.com/)
