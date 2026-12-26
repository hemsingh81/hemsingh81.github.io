---
title: Chapter 1 · What a container really is: Linux internals and OCI images
track: Kubernetes and AKS
date: 2026-12-02
summary: Why a container is an ordinary Linux process wearing namespaces, cgroups v2 and an OverlayFS root filesystem, how the OCI specs, containerd and runc turn an image into that process, why root in a container is not a breakout, and how CloudCart cut 1.2 GB .NET images to about 90 MB with multi-stage chiseled builds, scanning and a private, geo-replicated Azure Container Registry pulled through the kubelet's managed identity.
---

"It's just a small VM, right?" Two teams at CloudCart think so in your first week, and it sounds right. A container has its own name, its own files and its own list of programs. After this chapter you can look at a running machine and prove what a container really is. Then slow starts, big images and security worries become problems that you can fix.

## Learning objectives

After reading this page, you'll be able to:

- Explain a container as a Linux process with namespaces and cgroups.
- Describe how an image becomes a running process.
- Compare containers with virtual machines and choose between them.
- Build a small, safe image for a .NET service.
- Find why a pod fails to start or pull its image.

## In short

A container is **not a small virtual machine**. It is an ordinary Linux process (a running program). An ordinary system call (a request to the kernel) starts it.

The kernel (the core of Linux) then shows it a limited, private view of the machine. Three kernel features do this. Once you can name them, you can find the fault in almost anything a container does:

1. **Namespaces** control what the process can **see**:
   - its own process list (PID);
   - its own network setup (net);
   - its own list of mounted disks and folders (mount);
   - its own host name (UTS);
   - its own shared-memory objects (IPC);
   - if you choose, its own idea of who is root, the all-powerful user (user).
2. **cgroups v2** control what the process can **use**:
   - how much CPU time it gets (`cpu.weight`, `cpu.max`);
   - how much memory it may hold before the kernel kills it (`memory.max`);
   - how many processes it may create (`pids.max`).
3. **A layered root filesystem**, usually **OverlayFS**, gives the process its own `/`. It is built from read-only image layers plus one thin writable layer on top.

Everything else is packaging and connecting parts:

- The **OCI image spec** (open standard) says what an image is. It is a manifest (list of parts), a config and a stack of tar layers. Each part is named by its SHA-256 digest (a fingerprint of its content).
- The **OCI runtime spec** says how to turn an unpacked image into a running process.

On every AKS node, this chain starts a container:

1. The **kubelet** (the agent on the node) asks **containerd** (2.x on AKS 1.36 and later) through the CRI (the standard interface between them).
2. containerd starts a **shim** (a small helper process).
3. The shim runs **runc**, which creates the namespaces and cgroups.
4. runc then `exec`s (starts) your program.

Key facts to remember:

- Containers share the **host kernel**. A virtual machine brings its own. This one difference explains why containers are fast, why many fit on one machine, and why they are separated less strongly.
- **Root in a container is still UID 0 (the root user number) on the host kernel**, unless user namespaces are used. But most of its capabilities (special powers) are removed. It also has a seccomp filter (a block list for system calls) and no way to reach host devices. "I'm root in the pod" is a problem to fix, not a breakout. A breakout means escaping the namespaces. That usually happens through a bug in the kernel or runtime, or through a privileged (full power) pod.
- **A big image is a problem for scaling out, not for disk space.** Every new node must download every image before a pod can start. A 1.2 GB image turns a 40-second scale-out into minutes.
- For .NET 10, build with the SDK image in one stage. Run on a **chiseled** runtime image such as `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled`. It is based on Ubuntu, very small (distroless), runs as non-root, and has no shell and no package manager.
- **Azure Container Registry** Premium gives you private endpoints and geo-replication (copies in other regions). AKS downloads images with the **kubelet's managed identity** (an Azure identity with no password) that holds the **AcrPull** role. So there's no registry password anywhere.

> 🔗 **Deep dive:** If you need an easier first lesson, read the Services track. It explains containers with the shipping-container example in [Containers 101: the shipping container of software](#services-compute/h-containers-101-the-shipping-container-of-software). It introduces the registry in [Where images live: Azure Container Registry](#services-compute/h-where-images-live-azure-container-registry). This chapter starts where those stop: at the kernel.

## Words you need

| Word | Simple meaning |
|---|---|
| Kernel | The core of the operating system, which controls the machine |
| Process | A program that is running |
| Host or node | The machine that runs the containers |
| Namespace | A kernel feature that limits what a process can see |
| cgroup | A kernel feature that limits what a process can use |
| Image | The packaged files a container starts from |
| Layer | One set of file changes inside an image |
| Registry | A server that stores images |
| Pod | One or more containers that run together |
| Root | The all-powerful user in Linux |
| Capability | One special power of root |
| Sidecar | A helper container in the same pod as your app |
| CVE | A known security problem with an ID number |
| OOM | Out of memory |
| Digest | A fingerprint that names exact content |

## The cluster crisis

Three things go wrong in CloudCart's first week: images are too big, scaling is slow, and a root shell scares the team.

### Week 1, Monday 09:30: the 1.2 GB image

It's your first Monday as CloudCart's principal platform architect. CloudCart sells groceries and household goods across the UK and the EU. About 40 engineers run around 30 .NET and Node.js services.

These run on a mix of overloaded VMs and App Service plans. **Vikram**, the CTO, has already approved the plan: move them to **Azure Kubernetes Service**.

At 09:30 the small meeting room by the kitchen still smells of toast that someone burnt at nine. Ritu has the registry open on the big screen before you've found a chair. "Before you look at the cluster," she says, "look at what we send to it." The first number on the screen is 1.21 GB. By Friday that one number will have caused:

- an eleven-minute scale-out;
- a security alarm that nearly took a cluster off the network;
- a week of arguments.

All three will turn out to have the same cause.

A contractor set up a pilot cluster, `aks-cloudcart-prod-uks` in UK South, before you joined. Three services already run on it: `catalog-api`, `basket-api` and `order-worker`. **Ritu**, the platform team lead, shows you around. Her first slide lists the images in the registry `crcloudcart`:

| Image | Size | Base | Critical and high CVEs (illustrative) |
|---|---|---|---|
| `catalog-api` | 1.21 GB | `dotnet/sdk:10.0` | 37 |
| `basket-api` | 1.18 GB | `dotnet/sdk:10.0` | 37 |
| `order-worker` | 812 MB | `dotnet/aspnet:10.0` plus `apt-get install` of curl, vim, procps and a JDK "for a tool" | 21 |
| `storefront-bff` | 1.04 GB | `node:22` full image | 29 |

Across all images, the scanner lists several hundred problems of every level. Nobody has studied them, because nobody knows which ones matter.

The reason is simple and very human. The first Dockerfile (build recipe) at CloudCart was copied from a blog post. It used the SDK image (the build tools), because `dotnet publish` needs the SDK.

It never switched to a smaller image for the final stage. Every later service copied that first Dockerfile. So making a big image was the easiest thing to do.

```mermaid
pie title Where the 1.2 GB in catalog-api comes from, illustrative
  "dotnet SDK, compilers and MSBuild" : 610
  "Ubuntu userland and apt caches" : 230
  "NuGet package cache left in the image" : 240
  "ASP.NET Core runtime" : 95
  "The actual catalog-api code" : 35
```

*About 3 per cent of the image is CloudCart's code. The rest is tools for building it, sent to production for no reason.*

### Tuesday 14:00: the scale-out that took eleven minutes

On Tuesday afternoon, a supermarket chain runs a price-match campaign. It sends a sudden burst of traffic to the catalogue. The Horizontal Pod Autoscaler does its job: it asks for 18 more `catalog-api` pods.

The cluster autoscaler does its job: it adds four nodes. **Kiran**, the SRE and on-call lead, watches the new pods stay in `ContainerCreating` for minutes.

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
    14.14 : First new pod passes readiness
    14.17 : All 24 pods Ready, the spike is nearly over
```

*The autoscalers needed three minutes. The image download took the next eight.*

At the review, Kiran asks a direct question: "Kubernetes scaled fine. Why did the pods take eight minutes to start?" The answer is in the node's events. First comes `Pulling image "crcloudcart.azurecr.io/catalog-api:1.4.2"`.

Minutes later comes `Successfully pulled image ... in 6m48s`. Each new node had no saved images. Each had to download and unpack more than a gigabyte of layers. Most of that was the SDK.

### Wednesday 11:15: "someone broke out of a container"

On Wednesday, **Sanjay**, the security engineer, writes in the platform channel: "Possible container breakout on the pilot cluster. A developer has a root shell inside `order-worker` and can read files under `/proc`. Pulling the cluster from the network until we know more."

You ask Sanjay for ten minutes first. Together, on a shared screen, you run:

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

The process is root. But look at the details:

- PID 1 (the first process) is `dotnet OrderWorker.dll`, not the node's `systemd`. So the shell sees the container's process list, not the host's.
- The set of active capabilities is the runtime's smaller default, not the full set.
- Seccomp mode 2 means a filter is active.
- No files from the host are mounted.

So the developer has **root inside the container's namespaces**. It is bad practice and a real finding, but not an escape.

Sanjay relaxes. Then he asks the right next question: "So what *would* a real breakout look like, and how close are we?" That question drives half of this chapter.

### Friday: what you write on the whiteboard

On Friday you run a one-hour session for the whole engineering team.

"But it has its own host name and its own files," says a developer from the catalogue team. "What else can it be?"

"A program that can't see its neighbours," you say.

All three incidents have one root cause: people believe a container is a small VM. If it's a VM, then:

- sending the SDK to production feels normal;
- being root feels like owning the machine;
- image size feels like a disk problem.

None of that is true.

For this session, you write four lines on the whiteboard:

1. **A container is a process.** Find it with `ps` on the node.
2. **Namespaces decide what it sees. cgroups decide what it gets.** Both are kernel features. You can read them in `/proc` and `/sys/fs/cgroup`.
3. **An image is a stack of tarballs (packed files) plus a JSON config.** Smaller stacks download faster and have fewer CVEs.
4. **The registry is part of running the app.** If the node can't download fast and privately, nothing scales.

```mermaid
flowchart LR
  Belief["Belief<br/>a container is a small VM"] --> B1["Ship the SDK,<br/>VMs have tools"]
  Belief --> B2["Root means<br/>owning the box"]
  Belief --> B3["Size is a disk<br/>problem"]
  B1 --> R1["1.2 GB images,<br/>hundreds of CVEs"]
  B3 --> R2["Eight-minute<br/>image pulls"]
  B2 --> R3["Breakout scare,<br/>network nearly cut"]
  Truth["Truth<br/>a container is a process"] --> F1["Multi-stage,<br/>chiseled images"]
  Truth --> F2["Non-root, dropped<br/>capabilities, seccomp"]
  Truth --> F3["Private, nearby<br/>registry"]
```

*One wrong idea caused three different incidents. Correct the idea and the fixes follow.*

## Under the hood

Keep three questions in mind: what can the process see, what can it use, and where do its files come from? Each one has its own Linux feature.

Then you'll follow the path from image to running process, and learn to build smaller images.

### A container is a process in a costume

This is the example you use on Friday. Think of a large office building. It has one electricity supply, one set of lifts and one base: that's the **kernel**.

Each company rents one floor. Each floor has its own reception, room numbers, phone extensions and name on the door: those are the **namespaces**. The building manager measures each floor's electricity.

A floor that uses more than its contract gets cut off: that's **cgroups**. Each floor starts with the same standard furniture kit, and the company adds its own on top: that's the **layered filesystem**.

A virtual machine is a different building with its own base.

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

*Six namespaces, a cgroup, a stacked filesystem and a few filters. There is no hypervisor (VM software) anywhere.*

You can prove it on any AKS node. Every container on the node appears in the node's process list, with a normal host PID:

```bash
# On a node (see "Hands-on" in step 6 for how to get there safely)
ps -eo pid,ppid,user,comm --forest | grep -A2 containerd-shim
#  41872     1 root     containerd-shim
#  41901 41872 65532    pause
#  42210 41872 1654     dotnet
```

The `dotnet` process is PID 42210 on the host. Inside its container, it thinks it is PID 1. Both are true, seen from different namespaces.

**In plain English:** a container is a normal program on a normal Linux machine. The kernel gives it a private view of the machine and a budget. It starts from its own private set of files. Nothing is imitated and nothing boots.

But real floors have real walls. A container's walls are only records inside one kernel. So one bug in the kernel affects every floor at once. That sentence is the whole security lesson of this chapter.

#### Worked example: one process, two numbers

Kiran wants proof, not a story. On the node that runs `catalog-api`:

1. `kubectl get pod -n catalog -o wide` shows the node's name.
2. On the node, `crictl ps --name catalog-api` gives the container ID. `crictl inspect` on that ID gives the host PID: 42210.
3. `grep NSpid /proc/42210/status` prints `NSpid: 42210 1`. The kernel itself records both numbers: 42210 in the node's PID namespace, 1 in the container's.

Result: one process, one kernel, two numbers.

> **Boundary check:** "a container is a process" is true on Linux. Windows node pools use Windows job objects and silos instead. With Pod Sandboxing the app runs inside a small VM. Then `ps` on the node shows the VM's process, not `dotnet`.

**Edge cases and exceptions:**

- **`shareProcessNamespace: true`** puts every container in a pod into one PID namespace. The pause process becomes PID 1. Sidecars can see the app and send it signals. They can also read each other's `/proc/PID/root`. Use it for debugging tools. Remember that a hacked sidecar can then touch more.
- **`hostPID: true`** gives the pod the node's PID namespace. It sees every process on the node, including other pods'. Treat it as privileged, as [Chapter 8](#k8s-security) does.

### Linux namespaces: what a process can see

A **namespace** takes a kernel resource that is normally shared by all. It gives the processes inside it their own separate copy. The kernel offers three system calls for this:

- `clone()` creates a process in new namespaces;
- `unshare()` moves the current process into new namespaces;
- `setns()` joins an existing one.

You can see each process's namespaces as links under `/proc/PID/ns/`.

Linux has eight namespace types today: mount, UTS, IPC, PID, network, user, cgroup and time. Containers normally use the first six, plus the cgroup namespace. With it, `/sys/fs/cgroup` inside a container shows only its own part.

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

*Containers in one pod share the pod's network, IPC and UTS namespaces. That is why they can talk over localhost. Each keeps its own mount namespace and, by default, its own PID namespace.*

In the output of `crictl ps -a` you'll find a container that nobody on your team wrote: the **pause container**. Kubernetes first creates a tiny process, the **pod sandbox**. Its only job is to hold the pod's shared namespaces.

Your app containers then join them. If your app container restarts, the pod keeps its IP address. This is because the network namespace belongs to the sandbox, not to your app.

**In plain English:** namespaces are filters on what a process can see. Each one hides one kind of thing: other processes, other network cards, other mounts, the real host name. A pod is a small group of processes that share some filters and keep others private.

**The everyday analogy:** a family sharing a holiday flat.

- They share one front door and address (net), one fridge (IPC) and one name on the doorbell (UTS).
- Each person keeps their own suitcase and wardrobe (mount).
- Each keeps their own diary (PID), unless they agree to share.

In the flat, people choose what to share. In a pod, Kubernetes decides. You can only change it through pod settings such as `shareProcessNamespace` and `hostNetwork`.

#### Worked example: the sidecar that couldn't start

Amit adds a metrics sidecar (a helper that collects numbers) to `basket-api`. It reads `http://localhost:8080/metrics` from the app. This works the first time, because the two containers share one network namespace, so `localhost` means the pod. Then he gives the sidecar its own small web server, also on port 8080:

| Step | What happens |
|---|---|
| Pod starts | `basket-api` takes `0.0.0.0:8080` in the shared net namespace |
| Sidecar starts | `bind: address already in use` on 8080, then it exits |
| Kubelet | Restarts the sidecar with growing waits: `CrashLoopBackOff` |
| Fix | Sidecar moves to 9090. Same IP, different port, because the ports belong to the pod, not the container |

> **Boundary check:** namespaces hide things. By themselves they don't limit or protect anything. Much of the system has no namespace at all: the kernel itself, loaded modules, most `vm.*` settings, `/proc/meminfo` and the wall clock. (The time namespace covers only the monotonic and boot clocks.) Limits come from cgroups. Protection comes from capabilities, seccomp and your pod settings.

**Edge cases and exceptions:**

- **`free`, `top` and `nproc` give wrong answers.** They read files for the whole node. So a container with a 512 MiB limit on a 32 GiB node seems to have 32 GiB. Trust `/sys/fs/cgroup/memory.max` instead. The .NET runtime reads the cgroup files directly. So its GC (memory cleaner) and `Environment.ProcessorCount` follow your limits, even when `free` doesn't.
- **Container restart is not the same as pod replacement.** A restarted container keeps the pod's IP, because the sandbox holds the net namespace. A *replaced* pod (rollout, eviction, node drain) gets a new IP. Code that saves other pods' IPs breaks on replacement, not on restart.
- **`hostNetwork: true`** puts the pod in the node's net namespace. Two such pods on one node can't both use the same port. The pod also sees every network card on the node. Only node agents should need it.

> **Mini-challenge:** Amit runs `cat /proc/meminfo` inside `basket-api` and sees `MemTotal: 32 GiB`. The pod's memory limit is 384 MiB. He decides the limit isn't applied. Is he right? What does the .NET GC think the limit is?

<details><summary>Answer</summary>

He isn't right. `/proc/meminfo` has no namespace, so it shows the node's memory. The limit is in the cgroup: `cat /sys/fs/cgroup/memory.max` prints `402653184` (384 MiB).

The .NET runtime reads the cgroup, not `/proc/meminfo`. So the GC sizes its heap (managed memory) from 384 MiB. Tools that read `/proc/meminfo`, such as `free`, are the ones that get it wrong.

</details>

#### PID: its own process tree

In a new PID namespace, the first process gets PID 1. The namespace can't see processes outside it. The host can still see every process inside it, with different numbers. In Linux, PID 1 has two special duties, and both cause trouble in containers:

- **It must clean up zombies** (finished child processes that are still listed). When a child process exits, its parent must call `wait()`. If PID 1 doesn't, dead children collect as zombies. Suppose a .NET or Node.js app starts helper processes and never cleans them up. The process table slowly fills, until the cgroup's `pids.max` stops new processes.
- **It gets no default signal handlers.** A signal is a message sent to a process, such as "please stop". For signals sent from inside its namespace, the kernel does nothing to PID 1 unless the process has its own handler. A shell script as PID 1 that doesn't catch `SIGTERM` (the stop signal) will ignore the kubelet's polite request. It waits until the grace period (time allowed to finish) ends. Then it is killed with `SIGKILL` (forced stop). The .NET host handles `SIGTERM` correctly. But `sh -c "dotnet app.dll"` in front of it does not pass the signal on.

> **Watch out!** `ENTRYPOINT dotnet Basket.Api.dll` in shell form (no brackets) runs your app under `/bin/sh -c`. The shell becomes PID 1 and `SIGTERM` never reaches your app. Always use the exec form, `ENTRYPOINT ["dotnet", "Basket.Api.dll"]`. Chiseled images make this mistake impossible, because they have no shell. Chapter 3 ([k8s-pod-lifecycle](#k8s-pod-lifecycle)) explains what happens after the signal arrives.

#### net: its own network stack

A new network namespace starts with only a loopback (self) network card. It has its own routing table, its own firewall rules (iptables or nftables) and its own set of ports. That's why two pods on the same node can both listen on port 8080.

To connect the namespace to anything, the **CNI plugin** (network plug-in) creates a **veth pair**. This is a virtual cable. One end (`eth0`) is inside the pod's namespace.

The other end is in the host, joined to a bridge or routed directly. On AKS, the Azure CNI or Cilium plug-in does this and gives the pod its IP. [Chapter 4](#k8s-networking) covers Azure CNI Overlay, Cilium and eBPF.

For now, remember: a pod's network is a namespace plus a veth pair.

#### mount: its own filesystem view

The mount namespace was the first namespace Linux added. It gives the process its own list of mounts. The runtime does this:

1. builds the container's root filesystem (an OverlayFS mount);
2. mounts `/proc`, `/sys`, `/dev` and any volumes into it;
3. calls `pivot_root`, so the process sees that tree as `/`.

The host's `/` is simply not in the process's mount list.

This is why `hostPath` volumes are dangerous. A `hostPath` mount opens a hole from the container straight into the host's files. Mount the host's `/` into a pod running as root, and the namespace wall protects nothing.

#### UTS and IPC

**UTS** (the name comes from the old "UNIX Time-sharing System" structure) separates the host name and NIS domain name. Kubernetes sets the host name to the pod name. **IPC** separates System V IPC objects and POSIX message queues.

These are ways for processes to share memory and messages. So one pod's shared memory can't clash with another's. All containers in a pod share both.

#### user: its own idea of root

The **user namespace** maps user and group IDs inside the namespace to different IDs outside it. So a process can be UID 0 (root) inside the container. On the host it is a normal, weak user such as UID 165536. Capabilities given inside a user namespace work only on things that namespace owns.

This is the one namespace that changes what "root in a container" means:

- Without it, container root is host UID 0 with fewer capabilities.
- With it, container root has no special power on the host.

In Kubernetes you turn it on with `hostUsers: false` in the pod spec. The feature was beta and on by default from 1.33. The node's kernel and runtime must support it, and some volume types behave differently. Check the current Kubernetes and AKS docs for your version and node OS before you depend on it.

> **Boundary check:** a user namespace reduces the damage of a *namespace* escape. It doesn't save a pod that asked for host access. Kubernetes doesn't allow `hostUsers: false` together with `hostNetwork`, `hostPID` or `hostIPC`. A privileged log shipper still needs a different solution.

#### Try it: build a container by hand with unshare

Ten minutes with `unshare` teaches a team more than any slide. Run this on any Linux VM or WSL 2 machine where you have `sudo` (not on a production node):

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

`nsenter` is the key idea. `kubectl exec` does not SSH (remote login) into anything. It asks the kubelet, which asks containerd, to start a new process. That process **joins** the container's existing namespaces with `setns()`. A shell "inside" a container is nothing more than that.

> **Try this yourself:** in the `unshare` shell, run `hostname` and `ip link`. Then exit and run them on the host. Then repeat the `unshare` command without `--net` and run `ip link` again. The host's real network cards appear. One missing option means one missing wall.

### cgroups v2: what a process can use

Namespaces stop a process from *seeing* its neighbours. They don't stop it from *taking all the resources* from them. A process with its own PID and network namespaces can still use every CPU cycle and every byte of memory on the node. For example, one heavy report can make the basket slow for every customer. **Control groups** (cgroups) solve this.

A cgroup is a folder in a special filesystem at `/sys/fs/cgroup`. Put a process's PID into the folder's `cgroup.procs` file. The limits written in that folder then apply to it and its child processes.

**In plain English:** a cgroup is a budget. The kernel counts the CPU time, memory and number of processes that a group uses. It then enforces the numbers you wrote.

**The everyday analogy:** a shared office kitchen.

- `cpu.weight` is the turn order: when the kettle is busy, people with a bigger share go first. When it's free, anyone can use it.
- `cpu.max` is a timer that locks your cupboard after five minutes in every ten, even when the kitchen is empty.
- `memory.max` is your fridge shelf: put too much in it and someone throws your lunch away.

But the kernel doesn't throw away *some* of the food. It kills a whole process.

**cgroups v2** is one single tree with one set of rules. Each controller (cpu, memory, io, pids) is turned on for each branch. cgroups v1 had a separate tree for each controller, so memory and I/O counting did not match.

Azure Linux 3.0 and Ubuntu 22.04 and 24.04 nodes run cgroups v2. The Kubernetes project has stopped adding to v1 support and is moving to remove it. Check the release notes for your version.

#### How the kubelet lays out the tree

The kubelet, using the systemd cgroup driver, builds the tree by **QoS class** (quality of service group):

- **Guaranteed**: in every container, requests (reserved amount) equal limits (maximum amount).
- **Burstable**: the pod has some requests or limits.
- **BestEffort**: the pod has none.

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

*The cgroup tree follows Kubernetes' QoS classes. The node's `system.slice` sits next to `kubepods.slice`. The difference between them is what AKS keeps for the OS and the kubelet.*

#### CPU: weight and max

Two files matter for CPU:

- **`cpu.weight`** (1 to 10,000, default 100) is a *relative share* when the CPU is busy. Say two cgroups both want the whole CPU. The one with weight 200 gets twice the time of the one with weight 100. When the CPU is free, weight doesn't limit anything. Kubernetes sets `cpu.weight` from the container's **CPU request**.
- **`cpu.max`** holds two numbers: `QUOTA PERIOD` in microseconds. `50000 100000` means "at most 50 ms of CPU time in every 100 ms window", which is half a core. `max 100000` means no limit. Kubernetes writes `cpu.max` from the container's **CPU limit**.

Different runtime versions turn a request into a weight in different ways, so don't memorise one formula. With the classic method, a request of `250m` becomes a weight of about 10, and a request of `1` becomes about 39. The ratio between pods matters, not the number itself.

The CPU limit is where people get hurt. The scheduler works in periods of 100 ms. Take a .NET service with eight busy threads and a limit of `500m`:

1. It can use its whole 50 ms budget in the first 6 or 7 ms of the period.
2. Then **every thread is frozen** for the remaining 93 ms.
3. Average CPU looks like 40 per cent. p99 latency looks terrible.

You can see it directly:

```bash
cat /sys/fs/cgroup/kubepods.slice/kubepods-burstable.slice/kubepods-burstable-pod*/cri-containerd-*.scope/cpu.stat
# usage_usec 912334871
# nr_periods 288104
# nr_throttled 61877        <- periods where the quota ran out
# throttled_usec 4102998711 <- total time frozen
```

This is the month 2 throttling (slowing) crisis in [Chapter 3](#k8s-pod-lifecycle). This file is where you find it.

#### Worked example: two pods, one busy core

Illustrative numbers. A node has two free cores. `basket-api` requests `250m` (weight about 10). A reporting job requests `1` (weight about 39). Neither has a CPU limit.

| Situation | `basket-api` gets | Reporting job gets | Why |
|---|---|---|---|
| Reporting idle, basket busy | Both cores if it wants them | Nothing | Weight never limits when nobody else wants the CPU |
| Both working at full speed | About 20 per cent (10 out of 49) | About 80 per cent | Weights split busy time in proportion |
| Basket given a `500m` limit, reporting idle | At most half a core | Nothing | `cpu.max` limits it even though the node is idle |

The third row is the harmful one. The node is idle, the service is slow, and every dashboard says CPU is fine.

#### Memory: max, high and the OOM killer

Memory can't be squeezed. You can make a process wait for CPU. You can't make it give back memory it is using. For example, a basket service that waits for the CPU gets slow. One that goes over its memory limit gets killed. The files:

- **`memory.max`** is the hard maximum, set from the container's **memory limit**. Suppose the cgroup tries to go over it and the kernel can't free enough page cache (file data kept in memory). Then the **OOM killer** (out-of-memory killer) kills a process *inside that cgroup*. Kubernetes reports it as `OOMKilled`, exit code 137 (128 plus signal 9).
- **`memory.high`** is a soft limit. Above it, the kernel frees memory hard and slows the cgroup down. Kubernetes uses it only with the Memory QoS feature, which has been alpha (early test) for a long time. Check the current docs before you depend on it.
- **`memory.current`** is what's in use now, including page cache.
- **`memory.events`** counts `high`, `max` and `oom_kill` events. If the `oom_kill` counter is rising, the kernel really did kill something here.

```bash
cd /sys/fs/cgroup/kubepods.slice/kubepods-burstable.slice/kubepods-burstable-pod*/cri-containerd-*.scope/
cat memory.max        # 536870912  (512Mi limit)
cat memory.current    # 498114560
cat memory.events     # low 0  high 0  max 1421  oom 3  oom_kill 3
cat pids.max          # the per-pod or per-container fork limit
```

There's a second killer, at node level. If the *node* runs low on memory, the **kubelet** evicts (removes) whole pods before the kernel has to act. It starts with pods using more than they requested.

"My pod was OOMKilled," says Amit, and points at the word `Evicted`.

"Then it wasn't OOMKilled," says Kiran. "The kernel kills inside one container, at its own limit. The kubelet removes whole pods, because the node is short."

An eviction always comes with a reason. Chapter 2 ([k8s-control-plane](#k8s-control-plane)) tells how CoreDNS (cluster DNS) was evicted this way.

> **Boundary check:** as Kubernetes uses them, cgroups cover CPU, memory and number of processes. They don't limit network speed, open files or disk space. The kubelet's eviction rules control temporary disk, not the kernel. The kubelet also doesn't set I/O limits for you.

**Edge cases and exceptions:**

- **Page cache counts.** `memory.current` includes file cache. So a container that writes many logs can look close to its limit. The kernel frees unchanged cache before it kills anything. So watch `memory.events` for real kills, and don't alert on `memory.current`.
- **A memory-backed `emptyDir` is memory.** A volume with `medium: Memory` is tmpfs (a disk held in memory). What you write there counts as the container's memory. Fill it and you get `OOMKilled`, not "disk full".
- **Who dies on OOM.** On cgroups v2, Kubernetes 1.28 and later set `memory.oom.group`. So an OOM kill stops every process in the container, not only the biggest child. If a helper process should die alone, check your version's behaviour and the kubelet setting that turns this off.

> **Mini-challenge:** `catalog-api` (request `500m`, no limit) and `search-indexer` (request `1500m`, no limit) share a node with exactly two free cores. Both want as much CPU as they can get. About how much does each get? What changes if the indexer finishes?

<details><summary>Answer</summary>

Weights follow the requests. So the split is about 500 to 1500, or one quarter and three quarters. That is about half a core for `catalog-api` and one and a half for the indexer.

When the indexer finishes, nobody else wants the CPU, so `catalog-api` can use both cores. Weight only decides who goes first when both want CPU. It is never a maximum.

</details>

> **Aha!** The .NET garbage collector (memory cleaner) reads the cgroup's `memory.max` at start-up. It sets its heap limit from that number. By default this is a percentage of the limit; check the .NET GC docs for the current default and the `DOTNET_GCHeapHardLimitPercent` setting. So a memory limit changes *how .NET behaves*, not only when it dies. With no limit, the GC sizes itself from the whole node.
#### How Kubernetes maps requests and limits to cgroup files

| You write in the pod spec | The kubelet and runtime write | Effect |
|---|---|---|
| `resources.requests.cpu: 250m` | `cpu.weight` (about 10) | A fair share when the CPU is busy. The scheduler also uses it to choose a node. |
| `resources.limits.cpu: 500m` | `cpu.max` = `50000 100000` | A hard slow-down in every 100 ms period. |
| `resources.requests.memory: 384Mi` | nothing on the container cgroup | The scheduler uses it. The kubelet uses it to rank pods for eviction. |
| `resources.limits.memory: 512Mi` | `memory.max` = `536870912` | OOM kill above it. |
| (pod-level) | `pids.max` on the pod slice | Stops a flood of new processes (fork bomb), if the kubelet's pod PID limit is set. |

Notice that the two resources work differently:

- A **memory request** writes nothing into the kernel. It's only a promise to the scheduler.
- The kernel enforces a **memory limit**.
- The kernel enforces a **CPU request**, gently, through `cpu.weight`.

That's why CloudCart has this rule, which Chapter 3 explains:

- memory request equals memory limit;
- CPU request is always set;
- CPU limit is usually not set for services that must answer fast.

### OverlayFS: how layers become a root filesystem

An image is a stack of layers. Each layer is a tarball of file changes: files added, changed and deleted. The runtime must show that stack to the process as one normal folder tree. It must do this without copying a gigabyte for every container. Linux's **OverlayFS** does exactly that.

An OverlayFS mount has four parts:

- **`lowerdir`**: one or more read-only folders, one for each image layer, with the top layer first.
- **`upperdir`**: one folder that can be written to, only for this container.
- **`workdir`**: temporary space OverlayFS needs so that changes happen completely or not at all.
- **`merged`**: the mount point the container sees as `/`.

```mermaid
flowchart BT
  L1["Layer 1, read-only<br/>Ubuntu noble chiseled base"] --> L2["Layer 2, read-only<br/>ASP.NET Core runtime"]
  L2 --> L3["Layer 3, read-only<br/>published basket-api files"]
  L3 --> UP["upperdir, writable<br/>this container only"]
  UP --> M["merged view<br/>what the process sees as /"]
  W["workdir<br/>OverlayFS scratch"] -.-> UP
```

*Reads search the stack from the top until the file is found. Writes always go to the upper layer.*

Three rules explain almost every OverlayFS surprise:

1. **Reads search downwards.** If a file is in the upper layer, you get that one. If not, OverlayFS looks in each lower layer from the top down. This is cheap. Every container on the node that uses the image shares the same read-only lower layers. For example, ten `basket-api` pods on a node share one copy of its layers, on disk and in the page cache.
2. **Writes copy up.** A process may write to a file that is in a lower layer. The first time, OverlayFS copies the *whole file* to the upper layer and then changes the copy. Adding one line to a 2 GB file in a lower layer copies 2 GB first. That's why databases and logs belong on volumes (separate disks), not inside the container.
3. **Deletes are whiteouts.** You can't delete from a read-only layer. So OverlayFS records a delete as a **whiteout**, a special marker file with the same name in the upper layer. Image layers use the same trick. `RUN rm -rf /root/.nuget` in a later Dockerfile line adds a whiteout, but **the bytes are still shipped** in the earlier layer. Deleting a file in a later layer never makes an image smaller.

The third rule is why CloudCart's images were so big. The first Dockerfile ran `RUN dotnet restore` in one layer and `RUN rm -rf /root/.nuget/packages` in a later one. The 240 MB NuGet cache (saved packages) was "deleted", but every node still downloaded it.

**In plain English:** an image is a pile of read-only snapshots. OverlayFS shows the pile to the container as one normal folder. It catches every write on a private sheet on top. So a hundred containers can share one copy of the image.

**The everyday analogy:** a printed street map with sheets of tracing paper over it.

- You draw new roads on the top sheet.
- To "remove" a printed road, you paint white over it on the tracing paper. The road is still printed underneath. Anyone who lifts the sheet sees it. That white paint is a whiteout.

There's one difference. To change a printed road, OverlayFS first copies the *whole* road onto your sheet. On paper you'd just draw over the part you need.

#### Worked example: the log file that filled a node

An early version of `order-worker` wrote its own log file to `/app/logs/worker.log` inside the container (illustrative numbers):

1. Every write goes into the container's `upperdir`, on the node's OS disk.
2. At 200 MB an hour, a pod that lives for three days writes about 14 GB.
3. Ten copies on one node get close to the disk's eviction limit. The kubelet reports `DiskPressure` (disk almost full). It starts removing pods, including ones that did nothing wrong.
4. Fix: write logs to stdout (normal screen output), which the runtime rotates (cleans up). Also set `readOnlyRootFilesystem: true`, so a later change can't quietly bring the file back.

> **Boundary check:** OverlayFS is made for files that are mostly read. Each container's upper layer is private, so two containers can't share data through it; use a volume. It is also a bad place for heavy writing, such as a database or a queue. Then copy-up and the node's disk decide your speed.

**Edge cases and exceptions:**

- **Upper-layer writes are temporary storage.** They count against the pod's `ephemeral-storage` limit. Go over it and the pod is evicted, not only the write refused.
- **A read-only root breaks hidden writes.** With `readOnlyRootFilesystem: true`, any write into the image fails with "read-only file system". This includes a temp file, a cache or a PID file. Mount an `emptyDir` (empty temporary folder) exactly where the app writes, as the production YAML does for `/tmp`.
- **Changing file details copies the file too.** A `chmod`, `chown` or `touch` on a lower-layer file copies the whole file, while running and while building.

> **Mini-challenge:** a Dockerfile does `COPY tools/indexer.bin /app/` (300 MB). On the next line it does `RUN chmod +x /app/indexer.bin`. How big is the image, and how would you write it instead?

<details><summary>Answer</summary>

About 600 MB for that file alone. The `chmod` changes file details. So the build copies the whole file into a new layer, and both layers are shipped.

Write `COPY --chmod=755 tools/indexer.bin /app/` (BuildKit supports it), so the permission is set in the same layer. Or set it in an earlier build stage that is thrown away.

</details>

You can see the layers on an AKS node. containerd's OverlayFS snapshotter keeps them in its own data folder:

```bash
# On the node: the merged mount for each running container
mount -t overlay | head -3
# overlay on /run/containerd/io.containerd.runtime.v2.task/k8s.io/ID/rootfs type overlay
#   (rw,relatime,lowerdir=/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/412/fs:
#    .../snapshots/398/fs:.../snapshots/377/fs,upperdir=.../snapshots/455/fs,workdir=.../snapshots/455/work)
```

Each numbered snapshot is one unpacked layer. The kubelet's **image garbage collector** removes unused ones when the disk gets too full (85 per cent by default in open-source Kubernetes). With small OS disks and big images, it runs all the time. Then the next pod has to download again.

### OCI: the three specs that made containers portable

In 2015 the container world agreed to stop arguing about formats. The **Open Container Initiative** (OCI) publishes three specifications (written standards). Every tool you use follows them, from Docker and BuildKit to containerd, ACR and the kubelet:

| Spec | What it defines | The analogy |
|---|---|---|
| **Image spec** | What an image is. A **manifest** lists a **config** file and an ordered list of **layer** files. Each is named by its SHA-256 digest. An **image index** points to one manifest for each platform (linux/amd64, linux/arm64). | The packing list and the sealed boxes |
| **Runtime spec** | How to run an unpacked image. A **bundle** folder holds `config.json` (process, environment, mounts, namespaces, cgroup limits, capabilities, seccomp) and a `rootfs`. It also defines the container's life states. | The building instructions |
| **Distribution spec** | The HTTP API of a registry: upload and download files and manifests, list tags, plus referrers (linked items) for signatures and SBOMs (ingredient lists). | The postal service |

The most important idea in the image spec is **content addressing**. A layer's name *is* the hash (fingerprint) of its bytes. A manifest's name is the hash of the manifest.

So `basket-api@sha256:9f2c...` means exactly one set of bytes, for ever. The tag `basket-api:1.4.2` is only a label that can be moved to another digest.

"But my tag says `1.4.2`," says Amit. "That's one version too, isn't it?"

"It's a sticker," says Ritu. "Somebody can put it on another box tomorrow."

Tags are for people. Digests are for production. A Deployment pinned (fixed) to a digest can't change silently when someone uploads the same tag again.

The image **config** file holds what the runtime needs to know:

- the default `Entrypoint` and `Cmd` (start command);
- environment variables and the working folder;
- the `User` and the exposed ports;
- the ordered list of layer changes.

When you set `USER app` in a Dockerfile, it is saved here. The kubelet's `runAsNonRoot` check reads it.

**In plain English:** the OCI specs are a shared agreement. It lets any build tool, registry and runtime work together. The big idea is that an image's name can be the fingerprint of its bytes. In the post, the sender writes a parcel's label. An OCI file's "label" is calculated from its content. Change one byte and it's a different parcel.

#### Worked example: the tag that meant two things

Illustrative. An urgent fix for `basket-api` is uploaded under the *same* tag, `1.4.2`. The Deployment says `imagePullPolicy: IfNotPresent` (download only if the node doesn't have it):

| Node | Has `1.4.2` cached? | What runs |
|---|---|---|
| Six existing nodes | Yes, the old bytes | The old code, silently |
| Two new nodes from the autoscaler | No, so they download | The fix |

Two servers have the fix and six don't, and every dashboard says "1.4.2". Pinning `basket-api@sha256:...` makes this mix impossible. A new digest is a new Deployment version. You roll it out and roll it back like any other change.

> **Boundary check:** a digest fixes the bytes, not the behaviour. The same image behaves differently with different environment variables, config files and secrets. A digest proves *what* you're running, never *who* built it. Signing does that job.

**Edge cases and exceptions:**

- **Two kinds of digest.** An image for several platforms has one *index* digest and one *manifest* digest for each platform. Both work as pins. Pin the index if you run amd64 and arm64 pools. Otherwise each pool needs its own manifest.
- **Clean-up can delete what you pinned.** When a tag moves, the old manifest has no tag. A registry clean-up rule for untagged manifests (CloudCart's Bicep keeps them 30 days) deletes it later. Running pods are fine, because their nodes saved it. The next new node gets `ImagePullBackOff`. Keep a tag on every deployed digest, for example the Git commit. Then clean-up never touches it.

### containerd, the shim and runc: who actually starts your process

Kubernetes doesn't run containers itself. It asks a **container runtime** to do it, through the **Container Runtime Interface** (CRI), a gRPC API. On AKS the runtime is **containerd**. The AKS version table lists:

- containerd **2.3.x** on Ubuntu 24.04 and **2.2.4** on Azure Linux 3.0, for Kubernetes 1.36 and 1.37;
- 1.7.x on older Ubuntu 22.04 node images, on 1.34 and 1.35.

containerd then gives the real namespace and cgroup work to a low-level OCI runtime, **runc**.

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

*runc lives only for a short time. It builds the walls, starts the process inside and exits. The shim stays as the process's parent. So containerd can restart without killing your containers.*

Some details in that diagram deserve a closer look:

- **The shim** (`containerd-shim-runc-v2`) is the container's parent process after runc exits. It holds the container's input and output, collects the exit code and reports it. Because of the shim, you can upgrade or restart containerd on a node without restarting every pod.
- **runc's steps** are fixed by the runtime spec:
  1. create namespaces (or join the sandbox's);
  2. set up the cgroup and write its limits;
  3. mount the root filesystem and `pivot_root` into it;
  4. mount `/proc` and similar folders;
  5. drop capabilities, then apply the seccomp filter and `no_new_privs`;
  6. switch to the set UID, then `execve` (run) the entrypoint.

  After `execve`, the process is *your* program, and runc is gone.
- **The OCI runtime states** are simple. `crictl inspect` shows them. They sit under the more detailed Kubernetes container states in Chapter 3.

```mermaid
stateDiagram-v2
  [*] --> creating: runc create starts
  creating --> created: namespaces, cgroup and rootfs ready, process paused before exec
  created --> running: runc start, execve the entrypoint
  running --> stopped: process exits or is killed
  created --> stopped: start failed
  stopped --> [*]: runc delete, cgroup and mounts removed
```

*The `created` state is a real pause: everything is ready, but your code has not run yet. Hooks (extra scripts) run here.*

This design affects security. runc is a powerful program that works on the host to build the walls. So **bugs in runc are host bugs**:

- CVE-2019-5736 let a harmful container overwrite the host's runc program through `/proc/self/exe`.
- CVE-2024-21626 ("Leaky Vessels") left an open link to a host file inside the container's working folder.

Both were fixed quickly. Both show why node image upgrades matter (Chapter 2).

**In plain English:** the kubelet says what it wants. containerd downloads and prepares it. runc builds the sandbox and starts your program. A small shim stays to watch it.

**The everyday analogy:** a theatre.

- containerd is the stage manager.
- runc is the set builder. It builds the set, lets the actor walk on, and goes home.
- The shim is the helper who waits at the side all night, holds the actor's coat and writes down when they leave.

If the stage manager leaves during the show, the play continues. The helper, not the stage manager, is the actor's parent.

#### Worked example: reading the error tells you the step

Every pod start failure names the step that broke:

| What `kubectl get pod` shows | Where it failed | A typical CloudCart cause |
|---|---|---|
| `ErrImagePull`, then `ImagePullBackOff` | containerd downloading from the registry | AcrPull missing, or private DNS for a data endpoint |
| `CreateContainerConfigError` | The kubelet, before the runtime is called | A missing Secret or ConfigMap, or `runAsNonRoot` with a root image |
| `CreateContainerError` | containerd creating the container | A volume mount that can't be set up |
| `RunContainerError` or `StartError` | runc's final `execve` | `exec format error` (an arm64 image on amd64) or a missing start program |

> **Boundary check:** the shim keeps running containers safe when containerd restarts. It doesn't survive a node reboot or a kernel crash. Those stop every pod on the node. That is why copies of a service are spread across nodes and zones.

**Edge cases and exceptions:**

- **Shell-form entrypoints on chiseled images.** `ENTRYPOINT dotnet Basket.Api.dll` becomes `/bin/sh -c ...`. Chiseled images have no `/bin/sh`. So the container fails at `execve` with "no such file or directory".

> **Mini-challenge:** after a node image upgrade, one pod shows `StartError` with `exec format error`. Its copies on other nodes run fine. What happened?

<details><summary>Answer</summary>

The failing pod was placed on an arm64 node, and the image only has an amd64 manifest (or the build made the wrong processor type). runc started fine, but the kernel refused to run the program.

Build an image for both platforms with `--platform linux/amd64,linux/arm64`. Or keep the workload off arm64 pools with a node selector on `kubernetes.io/arch`.

</details>

### Containers vs virtual machines

The Services track has the beginner version of this comparison in [Q15. Containers vs virtual machines: what's the difference?](#services-interview-junior/h-q15-containers-vs-virtual-machines-what-s-the-difference). Here's the platform architect's version.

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

*A VM's wall is a hypervisor and a whole second kernel. A container's wall is a set of records inside one kernel. Note that an AKS node is itself a VM, so you get both walls.*

| Dimension | Container | Virtual machine |
|---|---|---|
| Kernel | Shared with the host | Its own |
| Start time | Milliseconds to start the process, plus the image download | Tens of seconds to boot an operating system |
| Density (how many fit) | Hundreds per node, limited by memory and pod IP planning | Tens per host |
| Isolation boundary (the wall) | Kernel namespaces, cgroups, capabilities, seccomp, LSMs | Hardware virtualisation |
| Attack surface across the wall (what an attacker can reach) | The whole set of Linux system calls | A much smaller hypervisor interface |
| Typical escape | Kernel bug, runtime bug, or a privileged pod | A rare hypervisor bug |
| Image | Layers of files, no kernel | A disk with a kernel and boot program |

On AKS, **a container is a process-level wall inside a VM-level wall**. The node VM separates CloudCart from other Azure customers. The container separates CloudCart's services from each other, for example `basket-api` from `catalog-api`.

It does this only as well as the kernel and your pod settings allow. For untrusted code, AKS offers **Pod Sandboxing**. It runs each pod in its own small Kata Containers VM with its own kernel.

Check the current docs for its status and supported VM sizes.

**In plain English:** a VM gets its own copy of the operating system's core. A container borrows the host's. Borrowing is fast and fits more on one machine. Owning gives better separation.

#### Worked example: two requests, two answers

In week 2, two requests reach you:

- The data team wants to run suppliers' uploaded Python scripts that clean price files.
- The catalogue team wants a new `catalog-search` API.

"Why do the scripts get their own small VMs, and we don't?" asks a developer from the catalogue team.

"Because we've reviewed your code," says Sanjay. "We haven't written or read theirs."

So for `catalog-search`, a hardened (made secure) container is enough. The supplier scripts are untrusted code. They go to Pod Sandboxing on their own pool, with no identity and no outgoing network. Otherwise one kernel bug could let them reach every pod on the node.

> **Boundary check:** Pod Sandboxing adds a separate kernel for each pod, and that has a cost. Each pod uses more memory, starts more slowly, and some features don't work. Check the current docs for what isn't supported before you move a workload to it.

### Root in a container vs a real breakout

Back to Sanjay's question: what would a real breakout look like?

First, what root in a container *does* give you, with containerd's default settings:

- **UID 0, but fewer capabilities.** Linux splits root's power into about 40 capabilities. containerd keeps around 14 of them by default (such as `CHOWN`, `DAC_OVERRIDE`, `SETUID`, `SETGID`, `NET_BIND_SERVICE`, `KILL`). It drops the dangerous ones: no `SYS_ADMIN`, no `SYS_MODULE`, no `SYS_PTRACE`, no `NET_ADMIN`, no `SYS_TIME`. The `CapEff` value Sanjay saw means exactly that default list.
- **A seccomp filter**, if the pod uses `seccompProfile: RuntimeDefault`. It blocks many rarely needed system calls, such as `kexec_load`, `open_by_handle_at` and `bpf`. Kubernetes doesn't apply it unless you ask. That is one reason the restricted Pod Security level requires it.
- **AppArmor or SELinux**, depending on the node OS, as another layer of access rules.
- **No host devices and no host files**, unless the pod spec mounts them.

It *does* still mean real risk. Root inside the container can:

- change any file in the container;
- use low port numbers;
- `chown` (change the owner of) files on writable volumes;
- most importantly, act as **root on the host kernel** if a weakness ignores namespaces.

Every kernel bug that can be reached through an allowed system call becomes a root-on-the-host bug. Running as non-root closes most of that door.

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

*Sanjay's Wednesday scare ended in the bottom-right box. The decision tree is now in CloudCart's security runbook (step-by-step guide).*

A **real breakout** comes through one of four doors:

1. **A privileged pod.** `privileged: true` turns off almost every protection: all capabilities, all devices, no seccomp. Mount the host's disk, and you control the node. Add `hostPID: true` and you can `nsenter` into PID 1's namespaces, which are the host's. Most "container escapes" in pen-test reports are this. Sanjay's month 7 test in [Chapter 8](#k8s-security) finds exactly that.
2. **A dangerous mount.** `hostPath: /`, or a mounted runtime socket (its control connection), gives the container control of the host or of the runtime that creates containers.
3. **A runtime bug.** runc's CVE-2019-5736 and CVE-2024-21626 are the famous ones. The fix is patching nodes, which on AKS means node image upgrades.
4. **A kernel bug.** For example, CVE-2022-0185. It was a memory overflow in filesystem code. A normal user who could create a user namespace could reach it. Kernel bugs are why seccomp, non-root and dropped capabilities matter even when nothing is "privileged". Each one reduces the kernel code an attacker can reach.

**In plain English:** being root inside a container is like being in charge of your own flat. It matters, but you don't have the keys to the building. A breakout means getting the building's keys.

**The everyday analogy:** a hotel guest can move things in their room and lock their own door. They can reach the rest of the hotel in three ways:

- a master key handed out at reception (a privileged pod);
- a door left open to the machine room (a dangerous mount);
- a fault in the building's locks (a runtime or kernel bug).

In a hotel, a bad lock affects one door. In a kernel, one bug affects every room at once.

#### Worked example: three pod specs, three verdicts

| Pod | What it has | Verdict |
|---|---|---|
| `order-worker` in week 1 | UID 0, default capabilities, no seccomp profile | Poor practice: fix this sprint |
| A log shipper from another company | `privileged: true`, `hostPath: /var/log` | Can get root on the node at any time: keep it in `platform`, replace if possible |
| `basket-api` after Friday | UID 1654, `drop: ["ALL"]`, `RuntimeDefault`, read-only root | How a hacked pod should look: the damage stays inside the app |

> **Boundary check:** non-root and dropped capabilities stop an attacker taking over the node. They don't stop the attacker *acting as the app*. The attacker can still read what the app reads and call what its identity can call. That's why limited identities and network policy in [Chapter 8](#k8s-security) still matter for a perfectly secured pod.

**Edge cases and exceptions:**

- **`NET_RAW` is in the runtime's default set.** It lets a process build raw network packets. On some networks a pod can use this against its neighbours. `drop: ["ALL"]` removes it. Modern kernels can still `ping` without it.
- **A mounted socket is worse than root.** A pod that mounts the container runtime's socket can ask the runtime to start a privileged container. It doesn't need root inside its own.
- **`allowPrivilegeEscalation: false` matters with setuid programs.** (A setuid program runs with its owner's power.)
  Without this setting, a non-root process can still become root through such a program. Chiseled images include none, but other base images do.

> **Mini-challenge:** another company's monitoring agent asks for `hostPath` mounts of `/proc` and `/run/containerd/containerd.sock`, read-only. It promises it "only reads". Sanjay asks which mount worries you more. What do you say?

<details><summary>Answer</summary>

The socket. "Read-only" on a socket mount only stops the file being replaced. The agent can still *talk* to containerd through it. containerd will then create containers, including privileged ones, when asked.

Read-only host `/proc` leaks information about every process on the node. That is serious, but it is not control. Ask for a version that uses the kubelet or metrics APIs.

Or keep it in the `platform` namespace on its own pool.

</details>

CloudCart decided its response that Friday, and enforces it from Chapter 8 onwards. Every pod:

- runs as non-root and drops all capabilities;
- uses the `RuntimeDefault` seccomp profile;
- forbids privilege escalation (gaining more power);
- has a read-only root filesystem where possible;
- never runs privileged outside the `platform` namespace.

You'll see each of these lines in the YAML in step 5.

> **Interview tip:** Someone may say "containers aren't a security boundary". Don't argue and don't agree. Say: "They're a boundary whose strength depends on the settings. Use non-root, no added capabilities, seccomp and no host mounts. Then the main thing left to attack is the kernel's system calls. If that isn't enough for the threat, add a VM boundary. Examples are Pod Sandboxing, or a separate node pool or cluster." That's the answer a staff-level interviewer wants.

### Building small images: multi-stage .NET 10

The fix for CloudCart's 1.2 GB images starts with a **multi-stage build**. A Dockerfile can have several `FROM` lines. Each one starts a new stage with a fresh, empty set of files.

Only the **final** stage becomes the image you ship. Earlier stages can be very big, because their layers are thrown away. You copy only the build result across with `COPY --from`.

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

*The SDK, the NuGet cache and the test tools never reach the final image. Only the published DLLs (compiled files) move to the next stage.*

Three habits make the build fast as well as small:

- **Copy project files before source code.** Do `COPY *.csproj`, then `RUN dotnet restore`, then `COPY . .`. The restore layer is saved until a package reference changes. So a change only to code skips restore completely.
- **Use BuildKit cache mounts** for the NuGet folder (`RUN --mount=type=cache,target=/root/.nuget/packages`). The cache stays on the build machine, never in a layer.
- **Name the target platform** (`--platform linux/amd64` or arm64), so ARM node pools don't get the wrong images by accident.

"But I need the SDK," says Amit. "Without it, nothing compiles."

"You need it to build," you say. "The customer never needs it to shop."

**The everyday analogy:** a bakery works in a kitchen full of mixers, ovens and flour bags, and delivers only the cake in a box. A single-stage image delivers the cake with the whole kitchen attached.

#### Worked example: one line of C# changes

Amit fixes a spelling mistake in a basket error message and pushes:

1. The project-file `COPY` and the `dotnet restore` layer haven't changed. So BuildKit uses them again, and restore takes zero seconds.
2. `COPY src/` and `dotnet publish` run again, because the source changed.
3. In the final stage, the base layers are identical. So only the top layer (the published app, a few MB) is new.
4. On the cluster, every node already has the base layers. Each downloads only the small new layer. So a rollout across 40 nodes moves a few hundred MB in total, not 40 GB.

> **Boundary check:** multi-stage builds remove *build tools*, not weak *dependencies* (libraries your code uses). A NuGet package with a security problem is still shipped, and still needs an update.

**Edge cases and exceptions:**

- **Cache mounts need a build machine that stays.** On a fresh CI runner the NuGet cache starts empty every time. If restore time matters, save the build cache to the registry (`--cache-to` and `--cache-from`).
- **Build secrets leak through `ARG`.** Build arguments are saved in the image history. Pass a private feed token with `RUN --mount=type=secret` instead.
- **Native AOT can't always build for another platform.** `$BUILDPLATFORM` works for ordinary .NET apps. An AOT build (compiled fully in advance) usually needs to run on the target OS and processor type.

The full Dockerfile is in step 5.

### Chiseled and distroless images

A **distroless** image contains your app and what it needs to run, and nothing else: no shell, no package manager, no `curl`, no `apt`. Fewer files means:

- fewer CVEs to scan;
- less for an attacker to use after breaking in;
- a smaller download.

Microsoft's **chiseled** .NET images are distroless images built from Ubuntu. Canonical's "chisel" tool cuts out only the files each package needs. For .NET 10, the default tags are based on Ubuntu (Debian images are no longer published).

The chiseled runtime tag looks like `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled`. Ubuntu 26.04 `-resolute` chiseled tags have also been available since April 2026. The chiseled images:

- run as a **non-root user** called `app` (UID 1654) by default;
- listen on port **8080** by default, so non-root can use it without `NET_BIND_SERVICE`;
- have **no shell and no package manager**, so `kubectl exec ... -- sh` fails on purpose;
- come in several versions. `-chiseled` is the smallest. `-chiseled-extra` adds ICU (language and region data) and time-zone data. `runtime-deps` chiseled images are for self-contained and Native AOT apps. Check the .NET container docs for the current list.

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

*Chiseled images are harder to debug inside, but give attackers very little. Temporary debug containers give the debugging back.*

Every team says "but there is no shell". The answer is **`kubectl debug`** with an **ephemeral (temporary) container**. You attach a temporary container, with any tools you want, to the running pod. It shares the app's process list, and the image doesn't change:

```bash
kubectl debug -n basket pod/basket-api-7c9f8d6b5-x2kqp -it \
  --image=mcr.microsoft.com/dotnet/sdk:10.0 \
  --target=basket-api -- bash
# Inside: ps shows the app's dotnet process; dotnet-counters and dotnet-dump work against it
```

CloudCart's results after two weeks of Dockerfile changes (illustrative numbers from CloudCart's registry, not a benchmark):

| Image | Before | After | Base after |
|---|---|---|---|
| `catalog-api` | 1.21 GB | 94 MB | `aspnet:10.0-noble-chiseled` |
| `basket-api` | 1.18 GB | 91 MB | `aspnet:10.0-noble-chiseled` |
| `order-worker` | 812 MB | 88 MB | `aspnet:10.0-noble-chiseled-extra` (needs time zones) |
| `storefront-bff` | 1.04 GB | 160 MB | a distroless Node.js image |

The typical .NET service went from about 800 MB of extra weight (compressed and uncompressed) to about 90 MB. The next week, a load test repeated Tuesday's spike. New pods were Ready about 40 seconds after their node joined, instead of eight minutes.

```mermaid
pie title catalog-api after the change, about 94 MB, illustrative
  "Chiseled Ubuntu userland" : 14
  "ASP.NET Core runtime" : 45
  "Third-party NuGet assemblies" : 30
  "catalog-api code" : 5
```

*Now the runtime is the biggest slice, and Microsoft patches that slice for you.*

#### Worked example: why order-worker needed the extra variant

On the plain chiseled image, `order-worker` crashed at start-up with `TimeZoneNotFoundException` for `Europe/London`. It needs this time zone for delivery slot cut-off times. The plain chiseled images leave out time-zone data and ICU.

They run .NET in globalisation-invariant mode (no language or region rules). Check the .NET container docs for the current details. `-chiseled-extra` adds both back for about 20 MB (illustrative), which is still a small part of the old image.

> **Boundary check:** distroless removes the attacker's tools, not the attacker's way in. A bug in your own code can be attacked just as easily on a chiseled image. The difference is that there is very little else to use afterwards.

**Edge cases and exceptions:**

- **Exec probes need a program.** A probe like `["sh", "-c", "curl localhost:8080/healthz"]` can never succeed on a chiseled image. Use `httpGet` probes.
- **Debug containers need permission control.** `kubectl debug` needs rights on `pods/ephemeralcontainers`. Anyone with these rights can attach any image to a production pod. Give it as carefully as you give `exec`.

### Image scanning: what it finds and what it misses

A scanner reads the image's files and package databases. It builds a list of components (often as an SBOM, an ingredient list). Then it compares their versions with databases of known security problems. CloudCart runs two:

- **In CI** (the automatic build), use an open-source scanner such as Trivy. It fails the build if the final image has a critical or high problem that can be fixed.
- **In the registry**, **Microsoft Defender for Containers** checks images in ACR and images running in the cluster, with no agent to install. So new CVEs in old images are still found. You pay per worker-node vCore. Check the current pricing page, not a number from a blog.

Scanners are good at:

- OS packages (from the dpkg or rpm database);
- language packages they can see (`*.deps.json` for .NET, `package-lock.json` for Node.js).

They miss:

- **Software installed without a package manager**, such as a program downloaded with `curl`. The scanner can't see its version.
- **Whether the code is ever used.** CVEs in code you never call are still reported. For example, the compiler in week 1's `basket-api` image never ran in production, and the scanner still counted its problems. Fix first the ones with a fix available and in code that runs.
- **Settings.** A clean image run as root with `privileged: true` is still dangerous. Scanning images is not the same as checking pods. That is the job of admission policy (rules checked before a pod starts), in [Chapter 8](#k8s-security).
- **Time.** An image that is clean today has CVEs next month. Rebuild when the base image updates, not only when your code changes.

**The everyday analogy:** a scanner compares a food recall list with the ingredients label. It can tell you a recalled ingredient is in the tin. It can't tell you if you'll ever eat that part. It can't see ingredients that are not on the label.

**Edge cases and exceptions:**

- **Fixes added to old versions look unfixed.** Ubuntu often patches a library without changing its original version number. A scanner that ignores Ubuntu's security notices reports it as vulnerable. A scanner that reads them doesn't. When two scanners disagree about the same image, this is usually why.
- **A rebuild is a new digest.** Patching the base image does nothing until the new digest is deployed. Track how old the running digest is, not only "the latest build is clean".

> **Mini-challenge:** after the move to chiseled images, the CI scanner fails `basket-api`. It reports a high CVE in an old `System.Text.Json` version that no project references directly. What's going on, and what's the fix?

<details><summary>Answer</summary>

It's a transitive dependency (a library used by your library). Some package that `basket-api` references brings in the old version. The base image can't fix it, because it's in the app's own `*.deps.json`.

Set a fixed, patched version in one central place (in `Directory.Packages.props`, with transitive pinning on). Rebuild, and check that the scanner sees the new version.

</details>

ACR Tasks, described below, automate the rebuild part. The Security track teaches signing images, creating SBOMs and checking them at admission: see [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label) and [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images). This chapter doesn't repeat them.

### Azure Container Registry for CloudCart

Every pod start depends on the registry. Nothing scales if the node can't reach it, can't sign in to it, or downloads from it slowly. Think of a central warehouse with a store room in each region.

Staff use badges, not door keys. A private road links each store room to the shops. CloudCart's registry is `crcloudcart`, on the **Premium** SKU (price level).

Premium is the level that supports private endpoints and geo-replication.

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

*One registry name, two regions, private downloads only, and an identity instead of a password.*

#### ACR Tasks

**ACR Tasks** build images inside Azure, next to the registry. `az acr build` runs a "quick task" from a local or Git folder. A saved task can start:

- on a Git commit;
- on a schedule;
- most usefully, on a **base image update**.

A base image update means the image your task builds on has changed. For example, a new patch of `aspnet:10.0-noble-chiseled` arrives in a copied (mirrored) repository. ACR then rebuilds every image that depends on it, automatically.

This solves the "clean today, vulnerable next month" problem. CloudCart's pipeline still builds and tests in GitHub Actions. ACR Tasks do the scheduled rebuilds and the base-image rebuilds.

> **Why Azure Container Registry, and not Docker Hub?** CloudCart's images are private, and AKS pulls them with a managed identity, so no password exists. Docker Hub needs an account with a token and has no private network path. Without login, it allows 100 pulls in 6 hours for each address, and a big scale-out can use that up. **I'd change when** CloudCart publishes an open-source tool for everybody. [Duel in detail](#why-docker/h-azure-container-registry-docker-hub-or-amazon-ecr)

#### Geo-replication

Geo-replication puts one registry, with one login server name (`crcloudcart.azurecr.io`), in several regions.

- A node downloads from the closest copy (replica). So a disaster-recovery cluster in UK West doesn't pull images across the country.
- The registry keeps working if one region fails.
- Uploads go to one replica and are copied to the others later (asynchronously). So a new image may not be in the other region for a short while. Pin deployments to digests and let the download retry.
- Each replica adds cost (illustratively, about the price of another Premium registry per region; check the pricing page).

#### Private endpoint

With a **private endpoint**, the registry gets private IP addresses in CloudCart's VNet. Public network access is turned off. Two details confuse everyone:

- A registry has **two** kinds of endpoint. The **REST endpoint** (`crcloudcart.azurecr.io`) handles sign-in and manifests. **Data endpoints** handle the layer files, one for each replica region (`crcloudcart.uksouth.data.azurecr.io`). The private endpoint must cover all of them. In every VNet that downloads, DNS must give a private IP for each of them.
- **DNS is the real work.** The `privatelink.azurecr.io` private DNS zone must be linked to the VNets where nodes are. If not, nodes get the public address and are refused. The general pattern, with the CNAME chain and hub DNS, is in [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain). The locked-down registry Bicep is in [Azure Container Registry, locked down (Bicep)](#sec-devsecops/h-5-azure-container-registry-locked-down-bicep).

#### AcrPull through the kubelet's managed identity

An AKS cluster has two identities that matter here:

- The **cluster identity** manages Azure resources such as load balancers.
- The **kubelet identity** is a user-assigned managed identity attached to the node VMs. The kubelet uses it to **download images**.

Give the kubelet identity the **AcrPull** role on the registry. Then you need no registry password, no `imagePullSecrets` and no admin user.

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

*No password exists anywhere in this flow. The platform proves the kubelet's identity. ACR turns that proof into short-lived tokens that work only for one repository. This shows the outline only. The exact token audience and endpoint paths are internal details; check the current ACR authentication docs.*

`az aks update --attach-acr crcloudcart` creates the role assignment for you. A registry may use the newer ABAC repository-permissions mode. Then the role names and scope are different; check the current ACR docs.

Note what this identity is *not*. It is the node's identity, shared by every pod on the node, and it should only ever download images. Pods that call Azure services get their own identities through **Workload Identity**.

See [7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod) and [Chapter 8](#k8s-security).

> **Aha!** A pod is stuck in `ImagePullBackOff`. Read the error before you touch the role.
> - `401 Unauthorized`: almost always the role assignment (missing, or not yet active) or the identity (a rebuilt cluster has a new kubelet identity).
> - A timeout or `no such host`: network or DNS, usually the private endpoint's data endpoint.

#### Worked example: a DR node's first pull

Illustrative. During a DR (disaster recovery) test, a new node in UK West starts a `basket-api` pod:

1. The kubelet looks up `crcloudcart.azurecr.io` through the `privatelink.azurecr.io` zone linked to the UK West VNet, and gets a private IP.
2. The credential provider swaps the kubelet identity's Entra token for an ACR token. The AcrPull role on the registry is what allows this swap.
3. The manifest lists the layer files. The node downloads them from the **UK West** data endpoint, `crcloudcart.ukwest.data.azurecr.io`, also on a private IP.
4. About 90 MB arrives over Microsoft's main network in seconds, and the pod starts.

> **Boundary check:** geo-replication protects you if one region's *registry* fails, not if an image is bad. A broken image is copied to every region within minutes. To roll back, change the digest. A failover does not help.

**Edge cases and exceptions:**

- **Copy delay.** An image uploaded seconds ago may not be in UK West yet. A download by digest fails and tries again. A download by a moved tag might silently get the old image.
- **`--attach-acr` needs rights you may not have.** It creates a role assignment. So the person who runs it needs permission to give roles on the registry. In CloudCart's IaC (infrastructure code) the assignment is created once, in Bicep.
- **New role assignments take time.** A new AcrPull can take minutes to start working. A cluster rebuilt minutes before a demo shows `401` until it does.

> **Mini-challenge:** the staging cluster is deleted and created again from the same Bicep on Thursday night. On Friday every new pod shows `ImagePullBackOff` with `401 Unauthorized`. The Bicep still gives AcrPull to "the kubelet identity". What changed?

<details><summary>Answer</summary>

The new cluster has a new kubelet identity, unless the Bicep supplies a user-assigned one made earlier. The role assignment on the registry still names the old identity's principal ID. You have two fixes.

Pass a user-assigned kubelet identity that lives longer than the cluster. Or make the role assignment read the new cluster's `identityProfile.kubeletidentity.objectId`. Then check with `az aks check-acr`.

</details>

## Boundaries, trade-offs and anti-patterns

One fact decides most of this part: all pods on a node share one kernel.

**Think of it like this:** flats in one building have their own doors, but they share the same foundations. A crack below affects everyone.

> [!WARNING]
> Don't run untrusted code on shared nodes. A namespace wall is not enough to protect the other pods.

### When to use it

Containers are the right packaging when:

- **You run many small services** that must start fast, scale out, and share machines closely. That's CloudCart's 30 services.
- **You want one package from laptop to production.** The same digest that passed tests is the one that runs. No "it worked on the build machine" differences.
- **The workload is a Linux process with clear inputs and outputs**: an HTTP API, a queue worker, a scheduled job.
- **You can rebuild often.** Containers reward teams that rebuild on every base-image patch. They punish teams that look after each image by hand and never replace it.

Chiseled or distroless bases are right for every production .NET and Node.js service that doesn't need to run OS tools while it works.

### When NOT to use it

- **Untrusted code on shared nodes.** If customers, partners or AI agents send code that you will run, a namespace wall is not enough. For example, the suppliers' price scripts from week 2. Use a VM wall: Pod Sandboxing, separate node pools with strict policy, or a separate cluster.
- **Workloads that need their own kernel**: custom kernel modules, a different kernel version, or kernel tuning that would affect neighbours.
- **Big software that keeps data and has strict licences**, which the maker supports only on a VM (some commercial databases and ERP systems). In a container you get all the complexity and no support.
- **Chiseled images for apps that call outside tools** such as `ffmpeg`. Build an image with only those programs added, not a full OS image.

### Hard boundaries and costs

| Boundary | What it means for CloudCart |
|---|---|
| Shared kernel | One kernel bug affects every pod on the node. So node image upgrades protect security. They are not just tidying. |
| PID 1 duties | The entrypoint must handle `SIGTERM` and clean up child processes. Use the exec form, never a shell script around it. |
| Copy-up cost | A write to a big file in an image layer copies the whole file. Send logs to stdout; put data on volumes. |
| Whiteouts | Deleting in a later layer never makes an image smaller. Use multi-stage builds. |
| `memory.max` is final | Over the limit means `OOMKilled`, exit 137. Standard AKS node settings have no swap (disk used as memory) to save you. |
| `cpu.max` throttles in 100 ms periods | CPU limits on services with many threads cause delay spikes, even when average CPU is low. |
| Image pull on every new node | Image size and distance to the registry set the fastest you can scale out. Big images mean slow autoscaling. |
| Registry is on the critical path | A private registry needs private DNS for both REST and data endpoints in every VNet that downloads. |
| Container OS lifecycle | Base images get old. Azure Linux 2.0 node images are removed from 2026-10-31, and pools still using them can't add nodes. Images follow the same rule. |

> **Mini-challenge:** a developer adds `RUN rm -rf /app/tests` as the last line of a single-stage Dockerfile to "make the image smaller". The image size doesn't change. Why, and what's the right fix?
>
> <details><summary>Answer</summary>
>
> The test files were added in an earlier layer, and layers can't be changed. The `rm` in a later layer only adds whiteout markers in a new layer. So the earlier layer is still shipped and downloaded. The fix is a multi-stage build that never copies the tests into the final stage. Or use a `.dockerignore` file that keeps them out of the build.
>
> </details>

## AKS vs Azure Container Apps lens

Everything in this chapter still happens on Azure Container Apps (ACA). ACA runs your OCI image on Kubernetes-based systems that Microsoft operates. So namespaces, cgroups and OverlayFS are all there. What changes is **who can see them and change them**.

| Concern | On AKS, you... | On ACA, Microsoft... | What you gain or lose with ACA |
|---|---|---|---|
| Node OS, kernel and containerd | Choose the node OS (Azure Linux 3.0 for CloudCart) and do the node image upgrades | Runs and patches the machines | Gain: no node patching. Lose: no choice of kernel, OS or runtime version. |
| cgroup limits | Set any requests and limits for each container | Offers fixed CPU and memory pairs for each container | Gain: simpler sizing. Lose: fine tuning, and CPU without limits. |
| Security context | Choose UID, capabilities, seccomp, read-only rootfs, privileged | Applies its own security settings; privileged containers aren't offered | Gain: safe defaults you can't break. Lose: you can't run node-level agents or privileged tools. |
| Node access and debugging | `kubectl debug node`, `crictl`, `nsenter`, cgroup files | Gives you a console and live logs for your container | Lose: deep kernel investigation. You can't read `cpu.stat` yourself. |
| Image pulls | Set up the kubelet identity, AcrPull, private endpoints, node image caching | Downloads with a managed identity you give to the app | Similar: both need no password, thanks to a managed identity. |
| Image size impact | Decides how long node scale-out takes | Decides replica start time and the delay when scaling up from zero | Same rule: small images matter even more when you scale from zero. |
| Untrusted code | Pod Sandboxing or separate pools | Dynamic sessions offer sandboxed running of code; check the current docs | ACA can be simpler for this one case. |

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

*With ACA you give up control of the runtime, and you don't have to run nodes. For most CloudCart services, the image work in this chapter is the same on both.*

**In plain English:** ACA still runs your container as a Linux process with namespaces and cgroups. You just can't look inside the machinery.

> **Mini-challenge:** in month 10, Divya's loyalty squad asks if they can skip the chiseled-image work "because ACA handles containers for us". What do you tell them?

<details><summary>Answer</summary>

No. The image is the one thing ACA can't improve for you. On ACA a big image hurts *more*. Every scale from zero waits for the download and the start-up, and the caller waits too. The same multi-stage, chiseled, digest-pinned image is right on both platforms.

</details>

The image work in this chapter is **the same on every platform**. A 90 MB chiseled image, built from a multi-stage Dockerfile and downloaded privately with a managed identity, is right for AKS, ACA and App Service.

The kernel work (namespaces, cgroups, debug containers on nodes) is something you can only touch on AKS. Vikram's month 10 debate in [Chapter 11](#k8s-aks-vs-aca) weighs exactly that. The wider compute choice is in [Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) and [Q36. Azure Container Apps vs AKS: how do you choose?](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

## Production YAML and commands

These are CloudCart's real files and commands: a Dockerfile, a registry, a hardened Deployment and checks you can run.

> [!TIP]
> Deploy images by digest, a fixed fingerprint of the content. A tag can point to a different image later.

### 1. The .NET 10 Dockerfile

This is CloudCart's template for every ASP.NET Core service. It is stored in the service template repository, so the easy way is now the right way.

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

`DOTNET_gcServer=0` (workstation GC) suits small containers with one or two cores. Measure before you copy it to large services. Add a `.dockerignore` that leaves out `bin/`, `obj/`, `.git/`, `tests/` (except when building the test stage) and any `.env` file.

### 2. ACR with Bicep

This is the outline of CloudCart's registry:

- Premium, with admin user, anonymous download and public access all off;
- a geo-replica and dedicated data endpoints;
- a private endpoint.

The property names follow the `Microsoft.ContainerRegistry/registries` schema. The API version shown is an example, so check the current docs.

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

The replica needs its own private endpoint in UK West's VNet for the DR cluster. It is left out here to keep the code short.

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

Every line linked to this chapter has a comment. [Chapter 3](#k8s-pod-lifecycle) explains probes, rollout strategy and clean shutdown fully. They're included here because a Deployment without them is not ready for production.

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

The image might contain `USER root` or no numeric user. Then `runAsNonRoot: true` makes the kubelet refuse to start it, with `CreateContainerConfigError`. That's the safety check you want: a mistake fails at deploy time, not at a pen test.

> **Mini-challenge:** a reviewer suggests adding `limits.cpu: 250m` to `basket-api` "to be tidy, since the request is 250m". What would the kernel do differently, and would you accept the change?

<details><summary>Answer</summary>

The kubelet would write `cpu.max` as `25000 100000`. That is a quarter of a core in every 100 ms period, even on an idle node. A .NET API with many threads uses up that budget in a few milliseconds under load.

Then it freezes for the rest of each period. So p99 latency rises while average CPU looks low. Say no.

CloudCart's rule: no CPU limit on services that must answer fast, unless you have measured the throttling and accepted it.

</details>

### 6. Hands-on: find a real pod's namespaces and cgroups on AKS

This uses a node debug pod, which runs with the host's namespaces. Do it on a non-production pool. Treat permission to run it as very powerful access (Chapter 8 limits it).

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

> **Try this yourself:** run the `cat "$CG"/cpu.stat` line twice, 60 seconds apart, while you load-test the service. If `nr_throttled` goes up, the container's CPU limit is too low for its number of threads. Now you know where Chapter 3's p99 story comes from.

### Production checklist

"Twelve points," says Ritu. "Which one is first?"

"The first one," you say. "Small images make the next Tuesday shorter, and Sanjay's list of findings too."

- [ ] Every Dockerfile is multi-stage. The final stage is a chiseled or distroless image, pinned by digest.
- [ ] `ENTRYPOINT` uses the exec form. No shell script as PID 1.
- [ ] Images run as a numeric non-root user. Pods set `runAsNonRoot: true`.
- [ ] Containers drop `ALL` capabilities, set `allowPrivilegeEscalation: false`, use `seccompProfile: RuntimeDefault` and a read-only root filesystem with an `emptyDir` for `/tmp`.
- [ ] No `privileged`, `hostPID`, `hostNetwork` or `hostPath` outside the `platform` namespace, enforced by policy (Chapter 8).
- [ ] Memory request equals memory limit. CPU request is set. CPU limit only where you have measured that throttling is acceptable.
- [ ] CI scans the final image and fails on critical and high problems that can be fixed. Defender for Containers scans the registry and running images.
- [ ] ACR Tasks rebuild images when base images update. Renovate or Dependabot updates base digests.
- [ ] `crcloudcart` is Premium, with admin user, anonymous pull and public access off. It has private endpoints and DNS for the REST and data endpoints in every node VNet.
- [ ] A geo-replica in the DR region. Deployments use digests, so delayed copying can't serve a different image.
- [ ] The kubelet identity has only AcrPull. No `imagePullSecrets` anywhere. Pods use Workload Identity for Azure access.
- [ ] Image size budget: alert when a service's image grows past 150 MB, and review it.

## War stories

Both teams did something sensible. Read what they changed, and guess what broke before you reach the lesson.

> **War story:** *The `sh -c` that ate SIGTERM.* A team put a small shell script around their service's start command to set environment variables. Every rollout dropped requests for exactly 30 seconds per pod.
> - The shell was PID 1. It didn't catch `SIGTERM` and didn't pass it to the .NET process.
> - So .NET never began a clean shutdown.
> - After the 30-second grace period, the kubelet sent `SIGKILL` to everything.
>
> **Lesson:** use the exec form, and set environment variables in the pod spec. If you really need a script, `exec` the final process so it becomes PID 1.

> **War story:** *The registry that was private everywhere except one VNet.* On a Friday afternoon, a platform team added a private endpoint to their registry and turned off public access. On Monday, a new node pool in a second VNet couldn't download anything: `dial tcp: lookup myregistry.westeurope.data.azurecr.io: no such host`. The private DNS zone was linked to the first VNet only. Nobody had tested the data endpoint, because the old nodes already had every image saved. **Lesson:** after any registry network change, test a download from an empty node in every VNet. Remember the data endpoints. This is a general Azure pattern. The details are in [Fix 1: link the zone to every spoke](#az-private-endpoints-dns/h-fix-1-link-the-zone-to-every-spoke).

## Interview corner

Practise explaining containers aloud here. Try each question before you read the answer.

**Q1. What is a container, at the Linux level?**

It is an ordinary process that the kernel separates and limits:

- Namespaces control what it can see: PID, net, mount, UTS, IPC and, if wanted, user.
- A cgroup controls what it can use: `cpu.weight`, `cpu.max`, `memory.max`, `pids.max`.
- OverlayFS gives it a root filesystem, made of read-only image layers plus a writable layer.

A runtime such as runc sets this up from an OCI bundle. It drops capabilities, applies seccomp and then `exec`s the entrypoint. There's no hypervisor and no second kernel. That's why it starts in milliseconds, and why kernel bugs matter. More in [k8s-interview-tier1](#k8s-interview-tier1).

**Q2. How do Kubernetes requests and limits turn into kernel settings?**

- The CPU request becomes `cpu.weight`, a relative share that matters only when the CPU is busy.
- The CPU limit becomes `cpu.max`, a budget for each 100 ms period. When it runs out, all threads freeze. That is why CPU limits harm response time.
- The memory limit becomes `memory.max`. Going over it starts the OOM killer inside that cgroup. You see `OOMKilled` with exit 137.
- The memory request writes nothing to the kernel. The scheduler and kubelet eviction use it.

The QoS class (Guaranteed, Burstable, BestEffort) decides where the pod sits in the cgroup tree and its OOM score (who gets killed first).

**Q3. A pen tester has root in your pod. Is that a breakout?**

Not by itself. I check:

- is the pod privileged, or does it use host namespaces or `hostPath`;
- what `CapEff` shows;
- is seccomp on;
- what PID 1 is.

If it's root in the container's own namespaces with default capabilities, it's poor practice. Fix it: run non-root, drop all capabilities, add `RuntimeDefault` seccomp and block privilege escalation. A real breakout needs a privileged pod, a dangerous mount, a runtime bug like runc's CVE-2024-21626, or a kernel bug.

The answer to those is policy plus node patching. For untrusted code, add a VM wall such as Pod Sandboxing.

**Q4. Why do image size and the registry affect autoscaling?**

A new node has no saved images. Before any pod starts there, the kubelet must download and unpack every layer. With 1.2 GB images, that takes minutes. So the autoscalers react quickly, but the pods still arrive late. The fix:

- multi-stage builds on chiseled images (about 90 MB for CloudCart's .NET services);
- a registry in the same region, with geo-replicas for DR;
- private endpoints, so downloads stay on Microsoft's main network;
- pinning by digest, so saved layers are reused safely.

Autoscaling itself is in [Chapter 9](#k8s-autoscaling).

**Q5. How does AKS pull from a private ACR without a password?**

The kubelet uses the node pool's kubelet managed identity:

1. A credential provider gets an Entra token for that identity from IMDS.
2. It swaps the token at the registry for an ACR refresh token.
3. It then gets a short-lived access token for one repository, and downloads.

The identity needs the AcrPull role on the registry. `az aks update --attach-acr` creates it. With a private endpoint, DNS must give private IPs for both the REST endpoint and each regional data endpoint, in every VNet with nodes. Application pods never use this identity. They get their own through Workload Identity.

## Check your understanding

**1. Inside a container, `ps` shows `dotnet` as PID 1. On the node it's PID 42210. Which is the real PID?**

<details><summary>Answer</summary>

Both. They're the same process seen from two PID namespaces. `/proc/42210/status` lists both numbers on its `NSpid` line.

</details>

**2. What does a memory *request* write into the kernel?**

<details><summary>Answer</summary>

Nothing. The scheduler uses it to choose a node, and the kubelet uses it to rank pods for eviction. Only the memory *limit* becomes a kernel setting, `memory.max`.

</details>

**3. What happens if you delete a 240 MB folder in the last line of a single-stage Dockerfile?**

<details><summary>Answer</summary>

The image doesn't get smaller. The later layer only records a whiteout. The earlier layer, with all 240 MB, is still shipped and downloaded. Use a multi-stage build.

</details>

**4. A pod has `privileged: false` but mounts the node's container runtime socket. Is it safe?**

<details><summary>Answer</summary>

No. Through the socket it can ask the runtime to start a new, privileged container. Treat a runtime socket mount as root on the node.

</details>

**5. You can pin `basket-api` by tag or by digest. Which do you choose for production, and why?**

<details><summary>Answer</summary>

The digest. A tag can be moved. So nodes with and without a saved copy can run different bytes under the same name. A digest always means the same bytes, and changing it is a rollout you can see.

</details>

**6. A new node pool in a second VNet gets `no such host` for `crcloudcart.uksouth.data.azurecr.io`. Role problem or network problem?**

<details><summary>Answer</summary>

Network, and more exactly DNS. The `privatelink.azurecr.io` zone isn't linked to the new VNet, so the data endpoint doesn't get a private address. A role problem shows as `401`, not as a failed name lookup.

</details>

## Key takeaways

1. **A container is a process.** Namespaces decide what it sees, cgroups v2 decide what it gets, and OverlayFS gives it a root filesystem.
2. **`kubectl exec` is `setns()`.** Learn `unshare`, `nsenter`, `lsns`, `crictl` and the files under `/sys/fs/cgroup`. Then the cluster stops feeling like magic.
3. **Requests and limits are kernel settings.** CPU limits slow you in 100 ms periods; memory limits kill. Memory request equals limit, always set a CPU request, rarely a CPU limit.
4. **OCI made images portable and named by content.** Deploy by digest; tags are for people.
5. **containerd, the shim and runc** turn an image into a process. runc bugs are host bugs, so node image upgrades are security work.
6. **Root in a container isn't a breakout,** but it makes every kernel bug worse. Use non-root, drop all capabilities, use `RuntimeDefault` seccomp, no privileged pods, and a VM wall for untrusted code.
7. **Multi-stage builds on chiseled .NET 10 images** take services from around 800 MB to about 90 MB (illustrative). They reduce CVEs and make scale-out fast.
8. **The registry is part of running the app.** Use Premium ACR with geo-replication, and private endpoints with DNS for data endpoints. Rebuild on base-image changes with ACR Tasks. Pull with AcrPull through the kubelet's managed identity.

> 🔗 **Deep dive:** Next, [Chapter 2](#k8s-control-plane) follows one `kubectl apply` from your laptop to the containerd calls you've just learned. It goes through the API server, etcd, the scheduler and the kubelet. The whole story starts in [The CloudCart story](#k8s-story). The commands from this chapter are collected in the [AKS and kubectl cheat sheet](#k8s-cheatsheet).

## Next steps

- [Chapter 2 · Control plane vs worker nodes](#k8s-control-plane)
- [Chapter 8 · Zero Trust AKS security and identity](#k8s-security)

## Sources

- Linux man-pages: [namespaces(7)](https://man7.org/linux/man-pages/man7/namespaces.7.html), [pid_namespaces(7)](https://man7.org/linux/man-pages/man7/pid_namespaces.7.html), [user_namespaces(7)](https://man7.org/linux/man-pages/man7/user_namespaces.7.html), [unshare(1)](https://man7.org/linux/man-pages/man1/unshare.1.html), [nsenter(1)](https://man7.org/linux/man-pages/man1/nsenter.1.html), [capabilities(7)](https://man7.org/linux/man-pages/man7/capabilities.7.html) and [cgroups(7)](https://man7.org/linux/man-pages/man7/cgroups.7.html)
- Linux kernel documentation: [Control Group v2](https://docs.kernel.org/admin-guide/cgroup-v2.html) and [Overlay filesystem](https://docs.kernel.org/filesystems/overlayfs.html)
- Kubernetes docs: [About cgroup v2](https://kubernetes.io/docs/concepts/architecture/cgroups/) and [Resource management for pods and containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/). Also [Pod quality of service classes](https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/), [Configure a security context](https://kubernetes.io/docs/tasks/configure-pod-container/security-context/) and [User namespaces](https://kubernetes.io/docs/concepts/workloads/pods/user-namespaces/). Also [Container runtime interface](https://kubernetes.io/docs/concepts/architecture/cri/), [Ephemeral containers](https://kubernetes.io/docs/concepts/workloads/pods/ephemeral-containers/) and [Debugging a node with kubectl](https://kubernetes.io/docs/tasks/debug/debug-cluster/kubectl-node-debug/)
- Kubernetes blog: [Kubernetes v1.37 release](https://kubernetes.io/blog/2026/08/26/kubernetes-v1-37-release/)
- Open Container Initiative: [Image spec](https://github.com/opencontainers/image-spec), [Runtime spec](https://github.com/opencontainers/runtime-spec) and [Distribution spec](https://github.com/opencontainers/distribution-spec)
- containerd: [containerd.io](https://containerd.io/) and [runc](https://github.com/opencontainers/runc)
- Microsoft Learn: [Supported Kubernetes versions in AKS](https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions), [Azure Linux support cycle](https://learn.microsoft.com/en-us/azure/azure-linux/aks-support-cycle), [Pod Sandboxing on AKS](https://learn.microsoft.com/azure/aks/use-pod-sandboxing) and [Connect to AKS nodes for troubleshooting](https://learn.microsoft.com/azure/aks/node-access)
- Microsoft Learn: [.NET 10 default images use Ubuntu](https://learn.microsoft.com/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu), [Containerize a .NET app](https://learn.microsoft.com/dotnet/core/docker/build-container) and [.NET container images](https://learn.microsoft.com/dotnet/core/docker/container-images)
- .NET blog: [What's new for .NET in Ubuntu 26.04](https://devblogs.microsoft.com/dotnet/whats-new-for-dotnet-in-ubuntu-2604/)
- Microsoft Learn: [Azure Container Registry service tiers](https://learn.microsoft.com/azure/container-registry/container-registry-skus), [ACR Tasks overview](https://learn.microsoft.com/azure/container-registry/container-registry-tasks-overview) and [Base image update triggers](https://learn.microsoft.com/azure/container-registry/container-registry-tasks-base-images). Also [Geo-replication](https://learn.microsoft.com/azure/container-registry/container-registry-geo-replication), [Private Link for ACR](https://learn.microsoft.com/azure/container-registry/container-registry-private-link) and [Dedicated data endpoints](https://learn.microsoft.com/azure/container-registry/container-registry-dedicated-data-endpoints). Also [Authenticate with ACR from AKS](https://learn.microsoft.com/azure/aks/cluster-container-registry-integration)
- Microsoft Learn: [Defender for Containers overview](https://learn.microsoft.com/azure/defender-for-cloud/defender-for-containers-introduction) and [Defender for Cloud pricing](https://azure.microsoft.com/pricing/details/defender-for-cloud/)
- NVD: [CVE-2019-5736](https://nvd.nist.gov/vuln/detail/CVE-2019-5736), [CVE-2024-21626](https://nvd.nist.gov/vuln/detail/CVE-2024-21626) and [CVE-2022-0185](https://nvd.nist.gov/vuln/detail/CVE-2022-0185)
- AKS engineering blog: [blog.aks.azure.com](https://blog.aks.azure.com/)
