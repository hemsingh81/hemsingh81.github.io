---
title: Chapter 7 · StatefulSets and persistent storage on Azure
track: Kubernetes and AKS
date: 2026-12-02
summary: Why a StatefulSet lost its disk on a routine node drain, how PersistentVolumes, claims, StorageClasses and CSI drivers really attach Azure Disks and Azure Files to pods, why an LRS disk pins a pod to one zone, when ZRS, Premium SSD v2, Azure Files NFS or Azure Container Storage fit, how snapshots and Azure Backup for AKS protect volumes, and why most databases and brokers belong in managed Azure services instead of your cluster.
---

## In short

A container's own filesystem is a whiteboard. It's wiped every time the container is replaced, and Kubernetes replaces containers all the time: on a crash, a rollout, a node upgrade or a scale-down. Anything you need to keep must live somewhere that outlives the pod. In Kubernetes that somewhere is a **PersistentVolume**, and on AKS it's almost always an **Azure Disk** or an **Azure Files** share attached through a **CSI driver**.

The vocabulary in one breath:

- A **PersistentVolumeClaim (PVC)** is a request: "I need 128 GiB of fast, single-writer storage."
- A **StorageClass** is the menu: which CSI driver, which Azure SKU, which reclaim policy, and *when* to create the disk.
- A **PersistentVolume (PV)** is the real thing the claim is bound to: one specific Azure managed disk or file share.
- A **StatefulSet** is the controller for pods that need a stable name and their *own* volume each. `search-0` always gets `data-search-0`, even after it moves to another node.

Five facts drive almost every design decision in this chapter:

1. **An LRS Azure Disk lives in one availability zone.** A pod using it can only run on a node in that zone. If no node in that zone has room, the pod stays `Pending`.
2. **The built-in AKS storage classes use the `Delete` reclaim policy.** Delete the claim and Azure deletes the disk. That's a sensible default for scratch data and a dangerous one for anything you can't rebuild.
3. **`volumeBindingMode: WaitForFirstConsumer`** makes Kubernetes choose the node first and create the disk in that node's zone second. Without it, the disk can be born in a zone where the pod can't run.
4. **Azure Files is a network file system.** It's the right answer for shared files and the wrong answer for a database's write-ahead log.
5. **The best stateful workload on AKS is often the one you didn't put there.** Azure Database for PostgreSQL, Azure SQL, Cosmos DB and Service Bus give you replication, backups, patching and zone redundancy you'd otherwise have to build and run yourself.

This chapter follows CloudCart through month 6, when a routine node image upgrade cost them a search index and about 3,100 loyalty messages. By the end you'll know exactly what Kubernetes and Azure did at each step, and how to make the next drain boring.

> 🔗 **Deep dive:** Kubernetes Secrets and Key Vault CSI, which use the same CSI machinery for secrets rather than data, are in [Chapter 6 · ConfigMaps, Secrets and Key Vault integration](#k8s-secrets-config). The termination sequence a drain triggers is in [Chapter 3 · Pods, deployments and pod lifecycle mastery](#k8s-pod-lifecycle). Zone and region failure domains, Azure Backup and storage redundancy are covered for the whole estate in [Failure domains: rack, datacentre, zone, region, geography](#az-bcdr/h-failure-domains-rack-datacentre-zone-region-geography) and [Storage redundancy and what failover actually does](#az-bcdr/h-storage-redundancy-and-what-failover-actually-does).

## The cluster crisis

### Month 6, Saturday 02:00: the boring maintenance window

By month 6, CloudCart's platform looks respectable. **Sarita Paranjape's** platform team has split the cluster `aks-cloudcart-prod-uks` into `system`, `apps` and `batch` pools. Probes are fixed, requests and limits are sane, and Key Vault CSI has replaced the base64 Secrets that used to sit in Git. The team has a planned maintenance window: every second Saturday at 02:00, the `apps` pool gets the latest node image. Nodes are cordoned, drained and replaced one at a time, with one surge node. It has happened six times without anyone noticing.

Two stateful workloads run on the `apps` pool:

- **`search`**, a three-replica OpenSearch StatefulSet in the `catalog` namespace. It holds the product search index for about 400,000 products. Each replica has a 256 GiB Premium SSD claim from the built-in `managed-csi-premium` class. The index has one replica per shard, so losing one pod's data loses nothing on paper.
- **`rabbitmq`**, a single-replica StatefulSet in the `platform` namespace. During the migration in month 1, a contractor installed it from a public Helm chart so `order-worker` could fan out "points earned" and "your order has shipped" messages. It has one 64 GiB claim from the default `managed-csi` class, which made a Standard SSD LRS disk in **zone 2**, and it uses classic (non-replicated) queues. It was meant to be "just for now" until the flows moved to Service Bus. Nobody came back to it.

**Indira Bhagat**, the SRE and on-call lead, is asleep. A colleague on her rota is on call.

### What happened, minute by minute

```mermaid
timeline
  title Month 6, the drain that lost two kinds of state
  section Saturday early hours
    02.00 : Node image upgrade starts on the apps pool
    02.14 : Node apps-2 in zone 2 drained, rabbitmq-0 evicted
    02.16 : rabbitmq-0 Pending, volume node affinity conflict
    02.31 : Node apps-4 in zone 2 drained, search-1 evicted
    02.33 : search-1 Pending, volume node affinity conflict
    03.20 : On-call engineer deletes both PVCs to unstick the pods
    03.21 : Azure deletes both managed disks, reclaim policy Delete
    03.24 : Both pods start in zone 1 on new empty disks
  section Saturday morning
    07.40 : Customer support reports missing points and missing emails
    08.15 : Indira opens an incident
    09.30 : Search returns partial results, two shards missing
    15.45 : Index rebuilt from the catalog database
```

*Every step after 02.00 was Kubernetes and Azure doing exactly what they were configured to do.*

Both stateful pods had disks in zone 2, both got stuck the same way, and both lost their disks to the same well-meant fix. The consequences were different, so they're worth pulling apart.

**Why the pods got stuck.** `search-1`'s disk was an LRS Premium SSD created in **zone 2**, because that's where `search-1` was first scheduled. When `apps-4` (zone 2) was drained, the scheduler looked for another zone 2 node with 12 GiB of free memory. The only other zone 2 node was `apps-2`, which had just been replaced and was already full of rescheduled pods. The surge node had come up in zone 1. The scheduler reported:

```text
0/7 nodes are available: 2 node(s) had volume node affinity conflict,
3 node(s) didn't match Pod's node affinity/selector, 2 Insufficient memory.
```

`rabbitmq-0` had hit the same wall eighteen minutes earlier: its disk was in zone 2 as well, and it had been evicted from `apps-2` while that node was being replaced.

**Why the disks were lost.** After 47 minutes of two `Pending` pods and a yellow cluster health page, the on-call engineer found a forum answer: *"delete the PVC, the StatefulSet will recreate it"*. That's true. The StatefulSets did recreate both claims, in zone 1, where there was room. But the built-in classes have a reclaim policy of **Delete**, so when each claim went, its PersistentVolume went, and the Azure managed disk went with it. No snapshot existed. Both pods started on empty disks.

**Failure 1: RabbitMQ lost its messages.** About **3,100 messages** that had been published but not yet consumed (points credits and shipping emails, held back by a slow downstream email provider) were on that disk. A single broker with classic queues has no other copy. They were gone. The StatefulSet kept the broker's *name* stable. Nothing kept its *data* safe.

**Failure 2: the search index lost shards.** OpenSearch should have recovered from replicas. It didn't, because two of the indices had been created by a reindex job months earlier with `number_of_replicas: 0` to make it faster, and nobody had set them back. Two shards existed only on `search-1`. The full rebuild from the catalog database took a little over six hours, during which search showed partial results.

### The slow database nobody had told anyone about

While reviewing the incident, Sarita's team ran an inventory of everything in the cluster that wrote to a volume. They found a third problem that hadn't failed yet.

**Malini Gadgil's** loyalty squad, in early prototyping, was running a single PostgreSQL pod in the cluster for their rules engine. They'd wanted the database to "move freely between zones", so they'd put its data directory on the built-in `azurefile-csi` class: an SMB share on Standard Azure Files. It worked in development. Under a load test it fell over. The illustrative numbers from their test:

| Measure (illustrative, from CloudCart's own load test) | Azure Files SMB, Standard | Premium SSD disk |
|---|---|---|
| `pgbench` transactions per second | about 180 | about 2,900 |
| Commit latency, p99 | about 140 ms | about 4 ms |
| Behaviour under a burst | WAL writes queue, connections pile up | steady |

The developer who set it up had done what the documentation for "shared, zone-independent storage" suggested. The system allowed it: nothing in the platform said "this storage class is not for databases".

### What the review found

Sarita runs a blameless review. She opens by saying: "The on-call engineer followed a reasonable-looking answer at 3 a.m. with no runbook. The defaults deleted the disk. We fix the defaults and write the runbook." Then **you**, as the new principal platform architect, present the inventory.

```mermaid
pie title Month 6, the 11 workloads that wrote to a volume
  "Rebuildable caches and indexes" : 4
  "Message broker, RabbitMQ" : 1
  "Databases in pods" : 2
  "Shared upload and media folders" : 2
  "Scratch space for batch jobs" : 2
```

*Only four of the eleven needed to be on AKS at all, and none of them had a documented recovery path.*

The findings, in the order you present them:

- **No disk was protected.** Every PersistentVolume used a built-in class with `reclaimPolicy: Delete`. Deleting a claim, a namespace or a Helm release deleted real data.
- **No snapshots, no backups.** Nothing in the cluster was backed up. The team had assumed "Azure Disks are replicated three times" meant "backed up". LRS keeps three copies in one datacentre, which protects against a failed drive, not against a `kubectl delete`.
- **Zone-blind scheduling.** The `search` StatefulSet had no topology spread constraints and its pool had no spare capacity per zone, so a drain could strand a pod in a zone with no room.
- **A single copy of the broker.** RabbitMQ ran as one replica with classic queues on one zonal disk. One disk was the only copy of every unconsumed message.
- **The wrong storage for the job.** A database on SMB Azure Files, chosen for portability, would have failed its first real load.
- **The deeper question.** Two databases and a broker were running in the cluster because nobody had asked whether Azure already ran that thing as a managed service.

```mermaid
flowchart TD
  W["A workload<br/>that writes data"] --> Q1{"Can we rebuild it<br/>from another source?"}
  Q1 -->|"yes"| Q2{"Does it need to<br/>survive a pod move?"}
  Q2 -->|"no"| EPH["emptyDir or<br/>ephemeral NVMe"]
  Q2 -->|"yes"| PVC1["PVC on a disk<br/>Delete is acceptable"]
  Q1 -->|"no"| Q3{"Is there a managed<br/>Azure service for it?"}
  Q3 -->|"yes"| MAN["Move it out:<br/>PostgreSQL, Azure SQL,<br/>Service Bus"]
  Q3 -->|"no"| Q4{"Does it replicate<br/>itself across zones?"}
  Q4 -->|"yes"| STS["StatefulSet<br/>zonal disks, spread,<br/>snapshots, Retain"]
  Q4 -->|"no"| ZRS["StatefulSet on<br/>ZRS disks, Retain,<br/>backed up"]
```

*The month 6 decision tree. Most of CloudCart's state left by the "managed service" branch.*

The rest of this chapter explains what Kubernetes and Azure were actually doing at each of those steps, so that you can make choices instead of accepting defaults.

## Under the hood

### Stateless and stateful: hotel rooms and houses

A **stateless** workload is a hotel guest. Any room will do. When you check out, the room is cleaned and given to someone else, and you don't care which room you get next time. `basket-api` and `catalog-api` are stateless: everything they need to remember is in a database or a cache somewhere else, so Kubernetes can kill, move and multiply them freely. That freedom is the whole point of Kubernetes.

A **stateful** workload is a family living in a house. They need *their* house, with *their* furniture, at a known address. If they move, the furniture has to move with them, and you can't have two families moving into the same house at once. Databases, message brokers, search engines and anything that writes its own files to disk are stateful.

Kubernetes was built for hotel guests first. Stateful support came later, and it works by giving the family a **removal van** (the volume, which can be detached and re-attached) and a **permanent address** (the StatefulSet's stable name). What it can't do is make the van faster, make it cross zone boundaries if the furniture is zonal, or stop you from sending the furniture to the tip.

The useful test isn't "does this thing write to disk?" but "**where is the authoritative copy of this data, and what happens to it when the pod disappears?**"

| Workload at CloudCart | Where the truth lives | What a pod loss costs |
|---|---|---|
| `basket-api` | Azure Cache for Redis and Azure SQL | nothing, another replica answers |
| `search` (OpenSearch) | the catalog database, the index is derived | a rebuild, hours of degraded search |
| `rabbitmq`, one replica, one disk | that one disk | the unconsumed messages, if the disk goes |
| loyalty PostgreSQL pod | the pod's volume | the database, unless backed up |
| `batch` image resizing | Blob Storage, scratch on the node | the job retries |

### Volume types: what survives what

Kubernetes has many volume types, but four matter for this chapter.

- **The container's writable layer.** Files written to the container's own filesystem live in a containerd snapshot on the node. They disappear when the *container* is replaced, even if the pod stays. You met this layer in [Chapter 1 · What a container really is: Linux internals and OCI images](#k8s-containers).
- **`emptyDir`.** A directory the kubelet creates on the node when the pod starts. It survives container restarts inside the pod, which makes it useful for scratch files and for sharing files between a container and its sidecar. It is **deleted when the pod leaves the node**, for any reason, including a drain. With `medium: Memory` it's a tmpfs that counts against the pod's memory limit.
- **`hostPath`.** A directory on the node itself. It survives pod deletion but is tied to one node, is a serious security risk (Chapter 8 explains why the `restricted` Pod Security level forbids it), and disappears with the node when AKS replaces it during an upgrade. Treat it as forbidden for application data.
- **`persistentVolumeClaim`.** A reference to a PersistentVolume that exists independently of any pod or node. This is the only one of the four that can follow a pod to another node.

```mermaid
stateDiagram-v2
  [*] --> Running: pod scheduled, volumes set up
  Running --> Running: container restart, emptyDir and PVC kept
  Running --> Evicted: drain, eviction or node loss
  Evicted --> EmptyDirGone: emptyDir deleted with the pod
  Evicted --> PvcDetached: PVC volume detached from the node
  PvcDetached --> Rescheduled: new pod scheduled in a compatible zone
  Rescheduled --> Running: same PV attached and mounted again
  EmptyDirGone --> [*]
```

*What happens to each kind of volume when a pod is evicted. Only the PVC path comes back with its data.*

> **Aha!** RabbitMQ was running as a StatefulSet, so people assumed it was durable. A StatefulSet gives a pod a stable *name*. Only a `volumeClaimTemplates` entry gives it stable *storage*, and only the application's own replication gives it a second copy. Plenty of Helm charts ship with persistence switched off by default, which gives you a StatefulSet with the memory of a Deployment. Check the values of every stateful chart.

### PersistentVolume, claim and StorageClass: the cloakroom ticket

Think of a theatre cloakroom.

- The **StorageClass** is the sign above the counter that lists what kinds of storage the cloakroom offers ("standard hook", "locked cabinet", "shared rail") and the rules for each, including what happens to your coat if you lose your ticket.
- The **PersistentVolumeClaim** is the ticket a pod hands in: "one locked cabinet, 256 GiB, for one person at a time". It lives in the pod's namespace.
- The **PersistentVolume** is the actual cabinet. It's a cluster-wide object that points at one real Azure resource, such as `/subscriptions/.../disks/pvc-3f9c...`.
- The **binding** is the cloakroom attendant clipping the ticket to the cabinet. Once bound, the claim and the volume belong to each other exclusively until the claim is deleted.

```mermaid
classDiagram
  class StorageClass {
    provisioner disk.csi.azure.com
    parameters skuName
    reclaimPolicy Delete or Retain
    volumeBindingMode
    allowVolumeExpansion
  }
  class PersistentVolumeClaim {
    namespace catalog
    accessModes ReadWriteOnce
    resources.requests.storage 256Gi
    storageClassName
  }
  class PersistentVolume {
    csi.volumeHandle Azure disk ID
    nodeAffinity zone
    claimRef
    persistentVolumeReclaimPolicy
  }
  class AzureManagedDisk {
    sku Premium_LRS or Premium_ZRS
    zone 1, 2 or 3
    size and performance tier
  }
  StorageClass <.. PersistentVolumeClaim : names
  PersistentVolumeClaim "1" -- "1" PersistentVolume : bound to
  PersistentVolume --> AzureManagedDisk : points at
  StorageClass ..> PersistentVolume : template for
```

*The claim is namespaced and owned by the app team. The volume and the class are cluster-scoped and owned by the platform team.*

There are two ways a volume comes into existence:

- **Static provisioning.** An administrator creates the Azure disk and a PV that points at it by hand, and a claim binds to it. You use this to adopt an existing disk, such as one restored from a snapshot or retained from a deleted claim.
- **Dynamic provisioning.** A claim names a StorageClass, and the CSI driver behind that class creates a new Azure disk to order. This is the normal case on AKS.

AKS ships a set of built-in StorageClasses so that claims work on day one. The exact list changes over time, so run `kubectl get storageclass` on your own cluster, but you'll typically see:

| Built-in class (check your cluster) | Driver | Azure storage | Typical use |
|---|---|---|---|
| `managed-csi` (also the `default`) | Azure Disk CSI | Standard SSD, LRS | general single-writer volumes |
| `managed-csi-premium` | Azure Disk CSI | Premium SSD, LRS | latency-sensitive single-writer volumes |
| `azurefile-csi` | Azure Files CSI | Standard file share, SMB | shared, low-throughput files |
| `azurefile-csi-premium` | Azure Files CSI | Premium file share, SMB | shared files with steadier performance |

All of them use `reclaimPolicy: Delete`. That's the single most important line in this table, and it's not in the table: you have to read it from the class.

### Reclaim policy: what happens when the ticket is torn up

When a claim is deleted, the bound volume is "released", and its **reclaim policy** decides what happens next.

- **`Delete`**: the CSI driver deletes the underlying Azure disk or file share. The data is gone. For dynamically provisioned volumes, this is the default unless the StorageClass says otherwise.
- **`Retain`**: the PV moves to `Released` and the Azure resource stays. Nothing can bind to it automatically, because it still remembers its old claim. An administrator has to inspect it, then either delete it or clear its `claimRef` so a new claim can adopt it.

`Retain` is your seatbelt. It turns a mistaken `kubectl delete pvc`, `helm uninstall` or `kubectl delete namespace` from data loss into a ticket on a platform engineer's board. The cost is that retained disks keep billing until someone cleans them up, which is why every `Retain` class needs an owner and a regular sweep for orphaned disks (you'll find the command later).

You can also change the reclaim policy of an existing PV in place. CloudCart's first action after the incident was to patch every remaining PV to `Retain`, which takes effect immediately and doesn't touch the pod.

> **Watch out!** A StorageClass's reclaim policy is copied into each PV *when the PV is created*. Changing the class later doesn't change existing volumes. Patch the PVs as well.

### volumeBindingMode: deciding where before deciding what

A StorageClass has a `volumeBindingMode`, and on a zonal cloud it's the difference between a working StatefulSet and a pod that can never be scheduled.

- **`Immediate`**: the moment the claim is created, the driver provisions the disk. It doesn't yet know which node the pod will land on, so it picks a zone (often the first one, or one at random). If the scheduler later wants to place the pod in a zone that lacks capacity, or where the pod's own affinity rules don't allow it, the pod can never run with that disk.
- **`WaitForFirstConsumer`**: the claim stays `Pending` until a pod that uses it is scheduled. The scheduler chooses a node, considering CPU, memory, affinity and spread constraints, and only then does the driver create the disk **in that node's zone**. The pod and its disk are born together, in the right place.

```mermaid
sequenceDiagram
  participant U as StatefulSet controller
  participant API as kube-apiserver
  participant S as kube-scheduler
  participant P as CSI external-provisioner
  participant AZ as Azure Resource Manager
  participant A as CSI external-attacher
  participant K as kubelet on apps-5
  U->>API: create pod search-1 and PVC data-search-1
  API-->>P: PVC is Pending, WaitForFirstConsumer
  S->>API: bind search-1 to node apps-5 in zone 2
  S->>API: annotate PVC with selected-node apps-5
  P->>AZ: CreateVolume, Premium_ZRS, 256 GiB, topology from apps-5
  AZ-->>P: managed disk created
  P->>API: create PV, bind it to data-search-1
  A->>AZ: ControllerPublish, attach disk to the apps-5 VM
  AZ-->>A: attached at LUN 0
  K->>K: NodeStage, format ext4 once and mount to a global path
  K->>K: NodePublish, bind mount into the pod
  K->>API: containers start, pod Running
```

*Dynamic provisioning with `WaitForFirstConsumer`. The scheduler decides first, so the disk is created where the pod already is.*

AKS's built-in disk classes use `WaitForFirstConsumer`, which is why `search-1` was born in a sensible zone in the first place. The problem in month 6 wasn't the *first* placement. It was the *second* one: once a zonal disk exists, every later placement of that pod is bound to its zone forever.

### How a zonal disk pins a pod

When the Azure Disk CSI driver creates an LRS disk, it writes the disk's zone into the PV as a **node affinity** rule:

```yaml
# Part of the PV the driver creates (shape only, check your own cluster's output)
spec:
  nodeAffinity:
    required:
      nodeSelectorTerms:
        - matchExpressions:
            - key: topology.disk.csi.azure.com/zone
              operator: In
              values:
                - uksouth-2
```

From then on, the scheduler's `VolumeBinding` and `VolumeZone` checks filter out every node outside `uksouth-2` for any pod using that claim. That's what "volume node affinity conflict" means: *"I'd love to put you on that node, but your disk can't follow you there."*

Three things make this bite during a drain:

1. **The drain removes capacity in exactly the wrong zone.** You cordon a zone 2 node; its pods must go somewhere. Stateless pods go anywhere. The stateful pod can only use the remaining zone 2 nodes.
2. **Surge nodes land wherever the scale set puts them.** A surge node in zone 1 doesn't help a zone 2 disk.
3. **The cluster autoscaler can help, but only if the pool can grow in that zone.** If the pool is a single scale set spread over three zones, the autoscaler asks for "one more node" and Azure picks the zone. With one node pool **per zone**, the autoscaler can grow the zone that needs it. [Chapter 9 · Autoscaling pods, nodes and events](#k8s-autoscaling) covers this, and how NAP handles it.

```mermaid
flowchart LR
  subgraph z1["Zone 1"]
    N1["apps-1<br/>room"]
    SURGE["surge node<br/>room"]
  end
  subgraph z2["Zone 2"]
    N2["apps-2<br/>full after drain"]
    N4["apps-4<br/>cordoned"]
    D2["LRS disk<br/>data-search-1"]
  end
  subgraph z3["Zone 3"]
    N3["apps-3<br/>room"]
  end
  P["search-1<br/>Pending"] -.->|"allowed by disk"| N2
  P -.->|"blocked, wrong zone"| N1
  P -.->|"blocked, wrong zone"| N3
  D2 --- N4
```

*Plenty of capacity in the cluster, none of it where the disk is. That's a volume node affinity conflict.*

There are three ways out, and you'll usually combine them:

- **Keep spare capacity per zone** for stateful pools, or use one pool per zone so the autoscaler can grow the right zone.
- **Use ZRS disks**, which can attach to a node in any zone of the region. The pod is no longer pinned.
- **Run software that replicates across zones itself** (OpenSearch with replicas spread by zone awareness, Kafka with rack awareness) so that a stuck replica degrades capacity, not availability.

### CSI: the standard plug socket

Before CSI, every storage vendor's code lived *inside* Kubernetes itself ("in-tree" volume plugins), so a bug fix for Azure Disks meant waiting for a Kubernetes release. The **Container Storage Interface** turned storage into a plug socket: a gRPC contract that any vendor implements in its own containers, on its own release cycle. AKS migrated the old in-tree `kubernetes.io/azure-disk` and `kubernetes.io/azure-file` plugins to CSI years ago, and the built-in classes now point at `disk.csi.azure.com` and `file.csi.azure.com`.

A CSI driver has two halves:

- The **controller plugin** runs as a Deployment (on AKS, managed for you in `kube-system`). It talks to Azure Resource Manager to create, delete, attach, detach, resize and snapshot disks. It's surrounded by small upstream **sidecars** that watch Kubernetes objects and call the driver: `external-provisioner` (PVCs to `CreateVolume`), `external-attacher` (VolumeAttachments to `ControllerPublishVolume`), `external-resizer` and `external-snapshotter`.
- The **node plugin** runs as a DaemonSet on every node. It does the local work: find the attached device, format it the first time, mount it to a global staging path (`NodeStageVolume`), then bind-mount it into each pod's directory (`NodePublishVolume`). A `node-driver-registrar` sidecar tells the kubelet the driver exists.

```mermaid
flowchart TB
  subgraph cp["AKS control plane, managed by Azure"]
    API["kube-apiserver"]
  end
  subgraph ctrl["CSI controller plugin"]
    PROV["external-provisioner"]
    ATT["external-attacher"]
    RES["external-resizer"]
    SNAP["external-snapshotter"]
    DRV["disk.csi.azure.com<br/>controller"]
  end
  subgraph node["Every node"]
    KUBELET["kubelet"]
    NDRV["disk.csi.azure.com<br/>node plugin"]
  end
  ARM["Azure Resource Manager<br/>managed disks"]
  API --> PROV
  API --> ATT
  API --> RES
  API --> SNAP
  PROV --> DRV
  ATT --> DRV
  RES --> DRV
  SNAP --> DRV
  DRV --> ARM
  KUBELET --> NDRV
```

*The controller half talks to Azure. The node half talks to Linux. Both are just containers.*

Why should a platform architect care about the plumbing? Because each arrow is a place where time passes and things fail. Attaching an Azure disk to a VM is an Azure control-plane operation that commonly takes tens of seconds and occasionally much longer. Detaching it from a node that has died (rather than been drained cleanly) can wait for Kubernetes to decide the node is gone. Every VM size has a **maximum number of data disks** it can attach, so a node full of StatefulSet replicas can run out of disk slots before it runs out of CPU. When a stateful pod is slow to start after a move, `kubectl describe pod` and `kubectl get volumeattachment` usually show which arrow it's stuck on.

> **Try this yourself:** on a test cluster, run `kubectl get csidrivers`, `kubectl get pods -n kube-system -l app=csi-azuredisk-node -o wide` and `kubectl get volumeattachment`. Create a claim with a `WaitForFirstConsumer` class and watch it stay `Pending` until a pod uses it.

### StatefulSet guarantees: a name, an order and a volume each

A Deployment treats its pods as interchangeable. They get random names (`basket-api-7c9d8-x2kq4`), start in any order, and if they share a claim they all mount the same volume. A **StatefulSet** makes three promises a Deployment doesn't.

**1. Stable identity.** Pods are named `<statefulset>-<ordinal>`: `search-0`, `search-1`, `search-2`. Together with a **headless Service** (one with `clusterIP: None`), each pod gets its own DNS name, such as `search-1.search-headless.catalog.svc.cluster.local`. When `search-1` is rescheduled, the replacement is also `search-1`, with the same DNS name and the same volume. Clustered software that lists its peers by name (OpenSearch seed hosts, RabbitMQ peer discovery, Kafka broker IDs) depends on this.

**2. Stable storage per pod.** A StatefulSet has `volumeClaimTemplates`. For each ordinal, the controller creates a claim named `<template>-<statefulset>-<ordinal>`, such as `data-search-1`, and that claim is always mounted by the pod with that ordinal. Scaling down from three to two **does not delete** `data-search-2` by default; scaling back up re-attaches it. The `persistentVolumeClaimRetentionPolicy` field lets you choose `Retain` or `Delete` separately for when the StatefulSet is deleted (`whenDeleted`) and when it's scaled down (`whenScaled`). The default is `Retain` for both, which is what you want for anything precious.

**3. Ordered, one-at-a-time changes.** With the default `podManagementPolicy: OrderedReady`, pods are created in order 0, 1, 2, each waiting until the previous one is Running and Ready, and removed in reverse order. Rolling updates go from the highest ordinal down, one pod at a time, waiting for readiness. A `partition` in the update strategy lets you update only ordinals at or above a number, which is a built-in canary for stateful software. `podManagementPolicy: Parallel` drops the ordering for start-up and scale, which is usually right for systems like OpenSearch that discover each other anyway.

There's a fourth, quieter promise that explains a lot of confusing behaviour: **at most one pod per identity**. The controller won't create a new `search-1` until the old `search-1` is confirmed deleted. If a node becomes unreachable (rather than being drained), the old pod sits in `Terminating` because the API server can't confirm it has stopped. The StatefulSet waits. This protects you from two copies of the same replica writing to the same data, which for a database is far worse than downtime. It's also why force-deleting a stuck stateful pod (`--grace-period=0 --force`) is a decision to take on purpose, not a habit: you're telling Kubernetes "I promise the old one is dead".

```mermaid
stateDiagram-v2
  [*] --> Pending: ordinal created, PVC bound or provisioned
  Pending --> Running: volume attached, containers started
  Running --> Ready: readiness probe passes
  Ready --> Terminating: drain, rollout or scale down
  Terminating --> Gone: containers exit, volume detached
  Terminating --> StuckTerminating: node unreachable
  StuckTerminating --> Gone: node confirmed gone or force delete
  Gone --> Pending: same name, same PVC, next node in the disk zone
  Ready --> [*]: StatefulSet deleted, PVC kept by default
```

*One identity, one volume, at most one pod at a time. The `StuckTerminating` path is where people reach for `--force`.*

What a StatefulSet does **not** do is just as important:

- It doesn't replicate your data. Three replicas are three independent disks. Replication is the application's job (OpenSearch replicas, PostgreSQL streaming replication, RabbitMQ quorum queues).
- It doesn't back anything up.
- It doesn't move a zonal disk to another zone.
- It doesn't let you change `volumeClaimTemplates` on an existing StatefulSet. The field is immutable. Changing the storage class or size template means deleting the StatefulSet with `--cascade=orphan` (which leaves the pods and claims running), then recreating it, and resizing or migrating each claim by hand.

### What a drain does to a stateful pod

A node image upgrade drains each node. For a stateful pod, a drain is a short, multi-step journey with two Azure calls in the middle.

```mermaid
sequenceDiagram
  participant OP as AKS upgrade or kubectl drain
  participant API as kube-apiserver
  participant K1 as kubelet on apps-4
  participant CSI as Azure Disk CSI controller
  participant AZ as Azure Resource Manager
  participant S as kube-scheduler
  participant K2 as kubelet on apps-6
  OP->>API: cordon apps-4
  OP->>API: evict search-1, eviction API checks the PDB
  API-->>OP: allowed, minAvailable still met
  API->>K1: search-1 deletionTimestamp set
  K1->>K1: preStop hook, then SIGTERM, wait up to the grace period
  K1->>K1: NodeUnpublish and NodeUnstage, unmount the disk
  CSI->>AZ: ControllerUnpublish, detach disk from apps-4
  AZ-->>CSI: detached
  S->>API: schedule new search-1, only nodes in the disk zone qualify
  CSI->>AZ: ControllerPublish, attach disk to apps-6
  AZ-->>CSI: attached
  K2->>K2: NodeStage and NodePublish, mount, start containers
```

*A clean drain moves the disk with the pod. Every step between eviction and start is downtime for that replica.*

Three controls make this journey safe:

- **A PodDisruptionBudget.** The eviction API refuses to evict a pod if doing so would break the budget. For a three-replica search cluster, `maxUnavailable: 1` means a drain will wait rather than take down two replicas at once. Without a PDB, a drain can evict all replicas on a node in one go, and the upgrade can drain the next node before the first replica is back.
- **A termination path the application understands.** `terminationGracePeriodSeconds` must be long enough for the software to flush and leave its cluster cleanly. OpenSearch and RabbitMQ both want more than the default 30 seconds under load. Chapter 3 covers the termination sequence in depth.
- **Readiness that means "rejoined".** The rollout and the next drain step wait for readiness. If the readiness probe only checks that the HTTP port is open, the next node may be drained while the cluster is still re-replicating shards. A better probe checks the application's own health (for OpenSearch, that the node has joined the cluster).

> **Watch out!** AKS's node upgrade respects PDBs, but it won't wait forever. If a PDB can never be satisfied (for example, `minAvailable: 3` on a three-replica StatefulSet), the drain blocks and the upgrade fails or times out. Check the current AKS docs for the drain timeout and the "undrainable node" behaviour on your version. A PDB that allows zero disruptions isn't safety. It's a blocked upgrade.

### Azure Disks: fast, single-writer, and zonal unless you pay for ZRS

An **Azure managed disk** is block storage: the node sees it as a raw device (`/dev/sdc`), formats it with ext4 or xfs, and mounts it. That makes it fast and fully POSIX, with real `fsync` semantics, which is what databases need. It also means one writer at a time: the access mode is **ReadWriteOnce** (one node) or, better, **ReadWriteOncePod** (one pod, enforced by Kubernetes).

Shared disks (`maxShares`) do exist, but they hand the same block device to several VMs and leave coordination to cluster-aware software such as a clustered filesystem. They aren't a way to get ReadWriteMany for ordinary apps.

The choices that matter on AKS:

| Option | Redundancy | Pinned to a zone? | Performance model | Notes, check the current docs |
|---|---|---|---|---|
| Standard SSD LRS | 3 copies in one datacentre | yes | tied to size tier | cheap, fine for low-I/O volumes |
| Premium SSD LRS | 3 copies in one datacentre | yes | IOPS and throughput tied to size tier | the classic choice for databases on VMs |
| Premium SSD ZRS, Standard SSD ZRS | synchronous copies across zones | no, attaches to a node in any zone | similar tiers, slightly higher write latency | removes volume node affinity conflicts |
| Premium SSD v2 | LRS | yes | IOPS, throughput and size set independently | low latency, no host caching, zonal VMs only |
| Ultra Disk | LRS | yes | highest, set independently | for very demanding I/O, more limits |

Two Azure redundancy facts sit underneath this table. **LRS** keeps three copies inside one datacentre, so it survives a failed drive or rack, not a zone outage. **ZRS** keeps copies across three or more availability zones, so the disk survives the loss of a zone and can be attached to a VM in another zone. Neither is a backup: a deleted disk is deleted in every copy.

How each option answers CloudCart's problems:

- **ZRS removes the pin.** A ZRS disk's PV gets no single-zone node affinity, so `search-1` could have moved to the zone 1 surge node. The trade-off is slightly higher write latency, because writes are acknowledged across zones, and ZRS isn't available for every disk type in every region. For most single-replica stateful workloads, that's a good trade.
- **Premium SSD v2 fixes the performance model.** With Premium SSD v1, performance comes in size tiers: to get more IOPS you buy a bigger disk. Premium SSD v2 lets you set capacity, IOPS and throughput separately, and change performance without downtime. It's the better choice when a disk needs high IOPS but little space. At the time of writing it's LRS and zonal, doesn't support host caching, and has region and VM-size restrictions. Check the current docs before designing around it.
- **Size the disk for the tier you need.** On Premium SSD v1, a small disk is a slow disk. CloudCart's illustrative example: their 256 GiB search disks sat in a tier that capped IOPS well below what an index merge needed. Moving to a larger tier, or to Premium SSD v2 with IOPS set explicitly, fixed merge stalls that had been blamed on OpenSearch.

> **Interview tip:** when someone says "use ZRS so the pod can fail over to another zone", ask what the *application* does during that failover. A ZRS disk lets one pod restart in another zone with its data. It doesn't give you a hot standby. For a database, that's minutes of downtime and crash recovery, compared with seconds for a managed service's zone-redundant high availability.

**Volume expansion.** If the StorageClass has `allowVolumeExpansion: true`, you can raise `spec.resources.requests.storage` on the claim, and the CSI resizer grows the Azure disk and then the filesystem. Disks only grow, never shrink. Some disk types or sizes need the disk detached to resize, and some can grow online. Check the current docs for your disk type.

### Azure Files: shared, flexible, and a network away

**Azure Files** is a managed file share. Instead of a block device, the node mounts a network filesystem, so many pods on many nodes can read and write the same files at once. That's **ReadWriteMany**, and it's the reason to choose Files.

There are two protocols:

- **SMB** (the default in `azurefile-csi`) works on Standard and Premium shares, with Linux and Windows nodes. It's flexible and familiar. It's also chatty: file opens, locks and metadata operations each involve round trips.
- **NFS 4.1** works on Premium (SSD) shares only, Linux only, and needs network access through a private endpoint or service endpoint (check the current docs for the exact network requirements). It's usually the better fit for Linux workloads with many small files, and its POSIX permission behaviour is more natural for Linux software.

Where Azure Files shines at CloudCart:

- product image uploads that several `catalog-api` replicas write and a CDN origin reads;
- a shared folder of ML model files that inference pods read at start-up;
- legacy apps that expect a shared folder and can't be changed yet.

Where it fails is exactly what the loyalty squad found. A database calls `fsync` constantly, to make each commit durable. On a local or attached block device, `fsync` is a short trip to the disk. On a network filesystem, each `fsync` becomes a network round trip to a storage service, plus the service's own durability work. Multiply that by every commit, add SMB's metadata chatter, and the write-ahead log becomes a queue. Standard file shares run on HDD-backed storage with throughput and IOPS limits per share, which makes it worse. Premium shares help, NFS helps more, but no network filesystem makes a transactional database's commit path as fast as a block device.

```mermaid
quadrantChart
  title Azure storage options for AKS, sharing vs commit latency
  x-axis Single writer --> Many writers
  y-axis Slow commits --> Fast commits
  quadrant-1 Shared and fast, rare
  quadrant-2 Databases and logs
  quadrant-3 Avoid for stateful apps
  quadrant-4 Shared content
  Premium SSD v2: [0.12, 0.92]
  Premium SSD LRS: [0.15, 0.8]
  Premium SSD ZRS: [0.2, 0.72]
  Local NVMe ephemeral: [0.1, 0.97]
  Azure Files NFS Premium: [0.82, 0.45]
  Azure Files SMB Premium: [0.85, 0.35]
  Azure Files SMB Standard: [0.88, 0.15]
  Blob via BlobFuse: [0.75, 0.08]
```

*Illustrative placement, not a benchmark. Block storage for commit-heavy workloads, file shares for sharing.*

Azure Files has its own redundancy options (LRS, ZRS, GRS and GZRS depending on tier), but it doesn't support the read-access variants RA-GRS or RA-GZRS. A ZRS file share is a reasonable way to give a shared folder zone resilience.

> **Mini-challenge:** the loyalty squad asks: "If Azure Files is too slow for PostgreSQL, can we put PostgreSQL on a ZRS Premium disk instead and call it highly available?" What do you tell them?
>
> <details><summary>Answer</summary>
>
> A ZRS disk gives you *zone-resilient storage*, not a *highly available database*. If the zone with the pod fails, Kubernetes can restart the pod in another zone and attach the same disk, but PostgreSQL then runs crash recovery, clients reconnect, and the whole thing depends on spare capacity, a working cluster and someone's runbook. You still own backups, point-in-time restore, minor-version patching, failover testing and monitoring. Azure Database for PostgreSQL flexible server with zone-redundant high availability gives you a standby in another zone, managed failover and automated backups with point-in-time restore. For a system of record, that's the answer unless you have a hard reason to run it yourself.
>
> </details>

### Azure Container Storage: volumes as a platform service

**Azure Container Storage** is Microsoft's Kubernetes-native storage orchestration layer for AKS. Instead of one Azure disk per claim through the CSI driver, it manages storage pools from the Kubernetes side, and its headline use case is **local NVMe** on storage-optimised VM sizes: very low latency, very high IOPS storage that lives on the node itself.

Hedge everything about it carefully, because its scope has changed between versions. Earlier versions also pooled Azure Disks and Azure Elastic SAN behind Kubernetes storage classes. More recent versions have focused on local NVMe and ephemeral disks, and pricing and support have changed along the way. **Check the current docs for which backing stores, features and prices the current version supports before you design around it.**

The design rule doesn't depend on the version: **local NVMe is ephemeral.** Its data lives on the VM and is lost when the VM is deallocated, replaced in an upgrade or moved by Azure. That's fine, and excellent, for:

- caches and scratch space for batch jobs;
- search or analytics replicas that can be rebuilt from replicas on other nodes;
- databases that replicate themselves synchronously across nodes and zones, run by a team that knows how to rebuild a replica.

It's never the only copy of anything.

### Snapshots: a photo of the disk

Kubernetes models disk snapshots with three objects from the external snapshotter: a **VolumeSnapshotClass** (which driver and options), a **VolumeSnapshot** (a namespaced request: "snapshot claim `data-search-1`") and a **VolumeSnapshotContent** (the real Azure snapshot, cluster-scoped, like a PV). To restore, you create a new claim with a `dataSource` pointing at the snapshot, and the CSI driver creates a new disk from it.

On AKS, the Azure Disk CSI driver creates Azure **incremental snapshots**, which store only the changed blocks since the previous snapshot. Two things to remember:

- **Snapshots are crash-consistent.** It's as if someone pulled the power cord at that instant. Most databases and search engines recover from that, but in-flight work may be lost and recovery takes time. For application consistency, quiesce or flush first (OpenSearch has its own snapshot API to a repository such as Blob Storage, which is usually the better tool for an index).
- **A snapshot is not off-site.** By default it lives in the same subscription and region as the disk. Anyone with rights to delete the resource group can delete the snapshots too. That's why backup vaults exist.

### Azure Backup for AKS: cluster state and volumes together

**Azure Backup for AKS** backs up both the Kubernetes resources (Deployments, ConfigMaps, claims and so on, filtered by namespace or label) and the CSI disk volumes, using a **Backup vault**, a **backup extension** installed in the cluster, and **trusted access** between the vault and the cluster. Volume backups are taken as disk snapshots; resource backups are written to a blob container in a storage account you provide. Restores can go to the same cluster or a different one, optionally into different namespaces.

Its feature set has grown over time. At the time of writing, check the current docs for: which volume types it supports (Azure Disk CSI has long been supported; Azure Files support has differed), whether a **vault tier** (copies held in the vault, rather than only snapshots in your subscription) and cross-region restore are available in your region, retention limits, and pricing. Treat it as the default for "restore this namespace, with its disks, after someone deletes it", and treat the application's own backups as the default for "restore this database to 14:32 yesterday".

```mermaid
flowchart LR
  subgraph aks["aks-cloudcart-prod-uks"]
    EXT["Backup extension"]
    PVC["PVCs on<br/>Azure Disk CSI"]
    OBJ["Namespaces, Deployments,<br/>StatefulSets, ConfigMaps"]
  end
  VAULT["Backup vault<br/>policy and retention"]
  SNAPS["Incremental disk<br/>snapshots"]
  BLOB["Azure Storage<br/>blob container"]
  RESTORE["Same or alternate<br/>AKS cluster"]
  VAULT -->|"trusted access"| EXT
  EXT --> OBJ
  EXT --> PVC
  OBJ --> BLOB
  PVC --> SNAPS
  SNAPS --> RESTORE
  BLOB --> RESTORE
```

*Azure Backup for AKS: resources to blob storage, volumes to snapshots, both restorable together. Check the current docs for vault-tier and cross-region support.*

The open-source alternative is **Velero**, which does the same job with your own configuration and storage. Microsoft's backup extension is itself based on Velero concepts. Pick one, test restores quarterly, and remember that a backup you've never restored is a hope, not a backup.

> 🔗 **Deep dive:** the difference between Azure Backup and Azure Site Recovery, vault types, immutability and cross-region restore is covered in [Azure Backup vs Azure Site Recovery](#az-bcdr/h-azure-backup-vs-azure-site-recovery). "DR is a data problem first" applies here as much as anywhere: [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).

## Boundaries, trade-offs and anti-patterns

### When to use it

Run a StatefulSet with persistent volumes on AKS when **all** of these are true:

- **There's no managed Azure service that fits**, or the managed service is missing a capability you genuinely need (a specific search engine, an extension, a version).
- **The software replicates itself**, or the data can be rebuilt from somewhere else in an acceptable time. A search index rebuilt from the catalog database is a good fit. The only copy of the orders table is not.
- **Your team has operated it before**, ideally through a mature **operator** (a controller that encodes the software's day-two knowledge: scaling, upgrades, failover, backups). Strimzi for Kafka, the OpenSearch operator, CloudNativePG for PostgreSQL and the RabbitMQ Cluster Operator are examples. An operator is the difference between "we run a StatefulSet" and "we run a database".
- **You've written down the recovery path**, tested it, and know your recovery time.

CloudCart's keep-list after month 6:

| Workload | Why it stays on AKS | How it's made safe |
|---|---|---|
| `search` (OpenSearch) | no managed equivalent they wanted; rebuildable | replicas spread by zone, ZRS disks, `Retain`, nightly OpenSearch snapshots to Blob Storage |
| Redis for rate-limit counters | disposable, latency-critical, cheap | `emptyDir`, no persistence on purpose, documented as disposable |
| batch scratch space | fast temporary files for image processing | `emptyDir` or local NVMe, never the only copy |
| an internal artefact cache | rebuildable, saves egress | Standard SSD, `Delete` is acceptable |

> 🔗 **Deep dive:** if you do need Kafka itself rather than a Kafka-compatible service, the AKS approach with Strimzi is in [Self-hosted on AKS with Strimzi: topics and brokers as code](#messaging-kafka/h-8-self-hosted-on-aks-with-strimzi-topics-and-brokers-as-code).

### When NOT to use it

**Don't run your system-of-record databases on AKS by default.** Use the managed services: Azure Database for PostgreSQL flexible server, Azure SQL Database, Azure SQL Managed Instance or Cosmos DB. They give you, without you writing a line of YAML:

- zone-redundant high availability with a managed failover;
- automated backups with point-in-time restore, and geo-redundant backup options;
- minor-version patching in maintenance windows you choose;
- storage that grows, performance you can change, and monitoring that knows the engine;
- Entra authentication, private endpoints and auditing.

To build the same on AKS, you need an operator, a backup pipeline, a restore drill, an upgrade process, zone-aware scheduling, alerting and someone on call who understands the engine at 3 a.m. That's a product, not a pod. The Databases in Depth track goes deeper into what the engines are doing underneath, starting from [The ShopScale story and cross-link map](#db-story). PostgreSQL connection pooling, which matters as soon as hundreds of pods connect to one database, is covered in [Chapter 6 · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale), and moving an in-cluster database to a managed one without downtime is covered in [Chapter 10 · Zero-downtime cross-engine and cloud migrations](#db-cloud-migrations).

**Don't run a message broker on AKS when Service Bus fits.** CloudCart's RabbitMQ existed because a contractor knew it, not because anything needed it. What `order-worker` actually needed was a durable queue with retries, dead-lettering, sessions for per-customer ordering and scheduled delivery. Service Bus does all of that as a managed service, and CloudCart already ran the `orders` queue on it.

| Need | RabbitMQ on AKS | Azure Service Bus |
|---|---|---|
| Durability | quorum queues on persistent volumes, configured and operated by you | built in |
| Zone resilience | three or more replicas spread across zones, plus disks | built in, check the tier's zone support in the current docs |
| Dead-lettering and retries | dead letter exchanges and TTL tricks you configure | built in, per queue and subscription |
| Ordering per key | single active consumer or consistent-hash exchanges | sessions |
| Upgrades and patching | your job, rolling restarts of a quorum cluster | Microsoft's job |
| Identity | users, vhosts and permissions, or an OAuth 2.0 plugin | Entra ID and managed or workload identity |
| Flexible routing, AMQP 0-9-1 ecosystem, plugins | strong | topics and filters cover most cases |
| Cost model | nodes, disks and your time | per tier and usage |

RabbitMQ still makes sense when you need its routing model, an existing AMQP 0-9-1 estate, on-premises parity or a plugin. If you choose it, choose it on purpose: quorum queues, persistence, three replicas spread across zones, a PDB and the RabbitMQ Cluster Operator. CloudCart moved the "points earned" and "shipping email" flows to two new Service Bus queues in two sprints and deleted the RabbitMQ StatefulSet.

> 🔗 **Deep dive:** the full comparison is in the Messaging track. Start with [Question zero: do you need a broker at all?](#messaging-choosing/h-question-zero-do-you-need-a-broker-at-all) and [The side-by-side table](#messaging-choosing/h-the-side-by-side-table) in [Chapter 7 · Choosing a broker](#messaging-choosing). When RabbitMQ is and isn't the right call is in [When RabbitMQ is the right call](#messaging-rabbitmq/h-when-rabbitmq-is-the-right-call) and [When it isn't](#messaging-rabbitmq/h-when-it-isn-t), and durability settings in [Durability is three switches, not one](#messaging-rabbitmq/h-durability-is-three-switches-not-one).

**Don't use Azure Files for databases, write-ahead logs or anything that calls `fsync` on every write.** Use it for sharing.

**Don't use `hostPath` for data.** It's tied to a node that AKS will replace at the next upgrade, and it's a security hole.

```mermaid
quadrantChart
  title Who should own this state at CloudCart
  x-axis Low operational know-how --> Deep operational know-how
  y-axis Rebuildable data --> Irreplaceable data
  quadrant-1 Run it yourself with an operator, carefully
  quadrant-2 Managed service, no debate
  quadrant-3 Disposable, emptyDir is fine
  quadrant-4 Good fit for AKS StatefulSets
  Orders database: [0.3, 0.95]
  Loyalty rules database: [0.2, 0.85]
  RabbitMQ before: [0.25, 0.7]
  Search index: [0.7, 0.3]
  Rate limit Redis: [0.6, 0.08]
  Batch scratch: [0.4, 0.05]
  Kafka with Strimzi: [0.85, 0.6]
```

*The top-left quadrant is where most month 6 surprises came from: irreplaceable data, run by a team that had never operated that software.*

### Hard boundaries and costs

| Boundary | What it means in practice |
|---|---|
| LRS disks are zonal | A pod using one can only run in that zone. Plan capacity per zone or use ZRS. |
| One writer per Azure disk | ReadWriteOnce or ReadWriteOncePod. Shared disks need cluster-aware software. |
| Data disks per VM | Each VM size has a maximum number of attachable data disks. Dense StatefulSet pools can hit it before CPU. Check the VM size's limits. |
| Attach and detach take time | Usually tens of seconds, sometimes minutes, longer after an unclean node failure. This is part of every stateful pod move. |
| Premium SSD v1 performance follows size | A small disk is a slow disk. Premium SSD v2 decouples them, with its own restrictions. |
| Volumes only grow | You can expand a claim, never shrink it. Shrinking means a new volume and a data copy. |
| `volumeClaimTemplates` is immutable | Changing class or size template means orphan-delete and recreate the StatefulSet, then migrate claims. |
| `Retain` keeps billing | A retained or orphaned disk costs the same as an attached one until someone deletes it. |
| Snapshots are crash-consistent | Use the application's own backup for transactional consistency and point-in-time restore. |
| Azure Files is a network filesystem | Every `fsync` is a network round trip, and Standard shares have per-share limits. |
| Local NVMe is ephemeral | Lost when the VM is replaced or deallocated. Never the only copy. |

The anti-patterns, in one list:

- **"StatefulSet means durable."** It means a stable name. Check that every replica has a claim and that the software is configured to persist.
- **"Delete the PVC to unstick the pod."** With `Delete`, that deletes the data. The runbook answer is: find out *why* it's Pending, then add capacity in the disk's zone.
- **"LRS is three copies, so it's backed up."** Three copies of a deleted disk is zero copies.
- **"Use Azure Files so it can move between zones."** Use ZRS disks for that.
- **"Zero replicas makes the reindex faster."** It also makes every shard a single point of failure. Set replicas back as part of the job.
- **"One PDB per StatefulSet, `minAvailable` equal to replicas."** That blocks every upgrade.
- **Helm chart defaults in production.** Read the persistence, replica and storage class values of every stateful chart before it reaches production.

## AKS vs Azure Container Apps lens

Azure Container Apps takes a strong position on state: **it doesn't want your app to hold any.** There are no StatefulSets, no per-replica persistent block disks and no volume claims. What it offers instead:

- **Ephemeral storage** per replica, scoped to the replica's lifetime, for scratch files.
- **Azure Files mounts**, defined at the environment level and mounted into apps, for shared files. SMB is the long-standing option; check the current docs for NFS support and its requirements.
- **Managed services for everything else**, reached with managed identity: Azure Database for PostgreSQL, Azure SQL, Cosmos DB, Service Bus, Blob Storage and Azure Cache for Redis.

| Concern | AKS | Azure Container Apps |
|---|---|---|
| Per-replica persistent block disk | yes, StatefulSet with `volumeClaimTemplates` | no |
| Shared file storage | Azure Files CSI, SMB or NFS | Azure Files mounts at environment level |
| Stable replica identity and DNS | yes, headless Service plus StatefulSet | no, replicas are anonymous |
| Zone-aware disk placement and spread | yours to design | not applicable |
| Snapshots and volume backup | VolumeSnapshots, Azure Backup for AKS | back up the managed services and file shares instead |
| Running a database or broker in the platform | possible, with operators and effort | not a supported pattern |

What you lose on ACA is the *option* to run a search engine, a broker or a database next to your apps. What you gain is that nobody on the team can accidentally do it. For Malini's loyalty squad that's a feature: they'd already shown that in-cluster PostgreSQL wasn't something they wanted to own. Their rules engine moved to Azure Database for PostgreSQL flexible server, and in month 10 the squad's services became one of the first candidates for ACA. Mahesh's full AKS vs ACA debate is in [Chapter 11 · When AKS beats Azure Container Apps, and when it doesn't](#k8s-aks-vs-aca), and the basics of each platform are in [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) and [4. Azure Kubernetes Service: owning the building](#services-compute/h-4-azure-kubernetes-service-aks-owning-the-building).

> **Interview tip:** "Can I run a StatefulSet on Container Apps?" is a good probe. The strong answer is "no, and that's deliberate. If the workload truly needs per-replica disks and stable identity, it's an AKS workload, or better, a managed service. If it only needs shared files, Azure Files mounts work on both."

## Production YAML and commands

Everything below is from CloudCart's month 6 fix. Names match the rest of the track: cluster `aks-cloudcart-prod-uks`, registry `crcloudcart`, namespaces `catalog` and `platform`.

### 1. StorageClasses the platform team owns

CloudCart stops using built-in classes for anything stateful and publishes three of its own. App teams choose by name, and the names say what they promise.

```yaml
# Zone-resilient, protected, general-purpose stateful storage.
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: cc-disk-zrs-retain
  annotations:
    cloudcart.io/owner: platform-team
    cloudcart.io/use-for: "stateful workloads that must survive a zone move"
provisioner: disk.csi.azure.com
parameters:
  skuName: Premium_ZRS          # zone-redundant: the PV is not pinned to one zone
  cachingMode: ReadOnly         # check the docs: caching options differ by disk type
  fsType: ext4
reclaimPolicy: Retain           # deleting a PVC never deletes data
volumeBindingMode: WaitForFirstConsumer
allowVolumeExpansion: true
---
# High-IOPS zonal storage: capacity, IOPS and throughput set separately.
# Shape only, check the current docs: Premium SSD v2 parameter names, zonal VM
# requirements and region availability.
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: cc-disk-pv2-retain
provisioner: disk.csi.azure.com
parameters:
  skuName: PremiumV2_LRS
  DiskIOPSReadWrite: "6000"     # illustrative, sized to the workload
  DiskMBpsReadWrite: "250"      # illustrative
  cachingMode: None             # Premium SSD v2 does not support host caching
reclaimPolicy: Retain
volumeBindingMode: WaitForFirstConsumer
allowVolumeExpansion: true
---
# Shared files for Linux workloads, NFS on Premium Azure Files.
# Shape only, check the current docs for NFS network requirements.
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: cc-files-nfs-shared
provisioner: file.csi.azure.com
parameters:
  protocol: nfs
  skuName: Premium_ZRS
mountOptions:
  - nconnect=4
reclaimPolicy: Retain
volumeBindingMode: Immediate    # file shares are not zonal, so there is nothing to wait for
allowVolumeExpansion: true
```

### 2. The search StatefulSet, done properly

```yaml
apiVersion: v1
kind: Service
metadata:
  name: search-headless
  namespace: catalog
  labels: { app: search }
spec:
  clusterIP: None                # headless: one DNS record per pod
  publishNotReadyAddresses: true # peers can find each other while the cluster forms
  selector: { app: search }
  ports:
    - name: transport
      port: 9300
---
apiVersion: v1
kind: Service
metadata:
  name: search
  namespace: catalog
spec:
  selector: { app: search }
  ports:
    - name: http
      port: 9200
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: search
  namespace: catalog
spec:
  maxUnavailable: 1              # drains and upgrades move one replica at a time
  selector:
    matchLabels: { app: search }
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: search
  namespace: catalog
spec:
  serviceName: search-headless
  replicas: 3
  podManagementPolicy: Parallel  # OpenSearch discovers peers itself
  updateStrategy:
    type: RollingUpdate
    rollingUpdate:
      partition: 0               # raise to 2 to canary a new version on search-2 only
  persistentVolumeClaimRetentionPolicy:
    whenDeleted: Retain          # deleting the StatefulSet keeps the data
    whenScaled: Retain           # scaling down keeps the data
  selector:
    matchLabels: { app: search }
  template:
    metadata:
      labels: { app: search }
    spec:
      nodeSelector:
        agentpool: apps
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone   # one replica per zone
          whenUnsatisfiable: DoNotSchedule
          labelSelector:
            matchLabels: { app: search }
      terminationGracePeriodSeconds: 120             # time to leave the cluster cleanly
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        runAsGroup: 1000
        fsGroup: 1000                                # the volume is writable by the app user
        fsGroupChangePolicy: OnRootMismatch          # avoid a slow recursive chown on every start
        seccompProfile: { type: RuntimeDefault }
      automountServiceAccountToken: false
      containers:
        - name: opensearch
          image: crcloudcart.azurecr.io/mirror/opensearch:2.19.1   # example pinned tag, mirrored into ACR
          env:
            - name: cluster.name
              value: cloudcart-search
            - name: node.name
              valueFrom: { fieldRef: { fieldPath: metadata.name } }
            - name: discovery.seed_hosts
              value: search-0.search-headless,search-1.search-headless,search-2.search-headless
            - name: cluster.initial_cluster_manager_nodes
              value: search-0,search-1,search-2
            - name: OPENSEARCH_JAVA_OPTS
              value: "-Xms6g -Xmx6g"                 # about half the memory limit
          ports:
            - { name: http, containerPort: 9200 }
            - { name: transport, containerPort: 9300 }
          resources:
            requests: { cpu: "2", memory: 12Gi }
            limits: { memory: 12Gi }                 # memory limit equals request, no CPU limit
          startupProbe:
            tcpSocket: { port: 9200 }
            periodSeconds: 10
            failureThreshold: 30                     # up to five minutes to recover shards
          readinessProbe:
            exec:                                    # ready only when this node has joined the cluster
              command: ["sh", "-c", "curl -s localhost:9200/_cluster/health?local=true | grep -vq red"]
            periodSeconds: 10
          livenessProbe:
            tcpSocket: { port: 9300 }                # liveness checks the process, never dependencies
            periodSeconds: 20
            failureThreshold: 6
          securityContext:
            allowPrivilegeEscalation: false
            capabilities: { drop: ["ALL"] }
            readOnlyRootFilesystem: true
          volumeMounts:
            - { name: data, mountPath: /usr/share/opensearch/data }
            - { name: tmp, mountPath: /tmp }
            - { name: logs, mountPath: /usr/share/opensearch/logs }
      volumes:
        - name: tmp
          emptyDir: { sizeLimit: 1Gi }
        - name: logs
          emptyDir: { sizeLimit: 2Gi }
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOncePod"]            # one pod, enforced by Kubernetes
        storageClassName: cc-disk-zrs-retain
        resources:
          requests:
            storage: 512Gi                           # sized for the performance tier as well as space
```

Notes on the choices:

- **ZRS plus one replica per zone** gives two layers: the application survives a zone loss because replicas are spread, and a stuck replica can move zones because its disk isn't pinned.
- **The readiness probe checks cluster membership**, so the next drain step waits until the node has rejoined. Liveness checks only the local process, as Chapter 3 taught.
- **`fsGroupChangePolicy: OnRootMismatch`** avoids Kubernetes walking every file on a 512 GiB volume to change its group on every start, which can add minutes to a pod move.
- **OpenSearch's own vm settings** (such as `vm.max_map_count`) are set at node level by the platform team rather than with a privileged init container in every pod. Chapter 8 explains why privileged init containers are a security finding.

### 3. Snapshots and a restore

```yaml
apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshotClass
metadata:
  name: cc-disk-snapshots
driver: disk.csi.azure.com
deletionPolicy: Retain          # deleting the VolumeSnapshot object keeps the Azure snapshot
parameters:
  incremental: "true"
---
apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshot
metadata:
  name: data-search-1-before-upgrade
  namespace: catalog
spec:
  volumeSnapshotClassName: cc-disk-snapshots
  source:
    persistentVolumeClaimName: data-search-1
---
# Restore: a new claim whose data comes from the snapshot.
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: data-search-1-restored
  namespace: catalog
spec:
  accessModes: ["ReadWriteOncePod"]
  storageClassName: cc-disk-zrs-retain
  dataSource:
    name: data-search-1-before-upgrade
    kind: VolumeSnapshot
    apiGroup: snapshot.storage.k8s.io
  resources:
    requests:
      storage: 512Gi
```

### 4. The commands from the month 6 runbook

```bash
# Which StorageClasses exist, and what do they do on delete?
kubectl get storageclass \
  -o custom-columns=NAME:.metadata.name,PROVISIONER:.provisioner,RECLAIM:.reclaimPolicy,BINDING:.volumeBindingMode

# Which PVs would be deleted with their claim? Patch them to Retain now.
kubectl get pv -o custom-columns=PV:.metadata.name,CLAIM:.spec.claimRef.name,NS:.spec.claimRef.namespace,POLICY:.spec.persistentVolumeReclaimPolicy
kubectl patch pv <pv-name> -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'

# Which zone is each PV pinned to? An empty column usually means ZRS or Files.
kubectl get pv -o custom-columns=PV:.metadata.name,ZONE:.spec.nodeAffinity.required.nodeSelectorTerms[0].matchExpressions[0].values[0]

# Why is the pod Pending? Read the events first, never delete the PVC.
kubectl describe pod search-1 -n catalog | sed -n '/Events/,$p'
kubectl get nodes -L topology.kubernetes.io/zone,agentpool
kubectl get volumeattachment | grep <pv-name>

# Is any workload still using emptyDir for data it cannot lose?
kubectl get statefulsets -A -o json | jq -r '.items[] | select((.spec.volumeClaimTemplates // []) | length == 0) | "\(.metadata.namespace)/\(.metadata.name) has no volumeClaimTemplates"'

# Orphaned disks that are still billing (run per node resource group).
NODE_RG=$(az aks show -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --query nodeResourceGroup -o tsv)
az disk list -g "$NODE_RG" --query "[?diskState=='Unattached'].{name:name, sizeGb:diskSizeGb, sku:sku.name, created:timeCreated}" -o table

# Make sure the CSI drivers and the snapshot controller are on (they are by default on current AKS).
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --enable-disk-driver --enable-file-driver --enable-snapshot-controller

# Azure Backup for AKS: install the backup extension. Shape only, check the current docs
# for the extension type, required storage account settings and trusted access steps.
az k8s-extension create --name azure-aks-backup \
  --extension-type microsoft.dataprotection.kubernetes \
  --scope cluster --cluster-type managedClusters \
  --cluster-name aks-cloudcart-prod-uks --resource-group rg-cloudcart-prod-uks \
  --release-train stable \
  --configuration-settings blobContainer=aksbackup storageAccount=stccbackupuks \
    storageAccountResourceGroup=rg-cloudcart-backup storageAccountSubscriptionId=<subscription-id>
```

The runbook's first line, added in bold after the incident: **"A Pending stateful pod is a capacity problem. Never delete its PVC. Page the platform on-call."**

### 5. Bicep: the loyalty database, moved out of the cluster

The loyalty squad's PostgreSQL moved to Azure Database for PostgreSQL flexible server with zone-redundant high availability, Entra-only authentication and private networking. Shape only: check the current API version and property names before you use it.

```bicep
param location string = 'uksouth'
param delegatedSubnetId string
param privateDnsZoneId string
param entraAdminGroupObjectId string

resource pg 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01' = {
  name: 'psql-cloudcart-loyalty-uks'
  location: location
  sku: {
    name: 'Standard_D4ds_v5'          // illustrative size
    tier: 'GeneralPurpose'
  }
  properties: {
    version: '17'                     // check the currently supported versions
    storage: {
      storageSizeGB: 256
      autoGrow: 'Enabled'
    }
    highAvailability: {
      mode: 'ZoneRedundant'           // a standby in another zone with managed failover
    }
    backup: {
      backupRetentionDays: 35
      geoRedundantBackup: 'Enabled'
    }
    authConfig: {
      activeDirectoryAuth: 'Enabled'
      passwordAuth: 'Disabled'        // pods connect with workload identity, no passwords
    }
    network: {
      delegatedSubnetResourceId: delegatedSubnetId
      privateDnsZoneArmResourceId: privateDnsZoneId
      publicNetworkAccess: 'Disabled'
    }
  }
}

resource admin 'Microsoft.DBforPostgreSQL/flexibleServers/administrators@2024-08-01' = {
  parent: pg
  name: entraAdminGroupObjectId
  properties: {
    principalType: 'Group'
    principalName: 'sg-loyalty-db-admins'
    tenantId: tenant().tenantId
  }
}
```

The pods reach it with Microsoft Entra Workload ID, which Chapter 8 sets up, so there's no password in a Secret or a Key Vault. Private networking and DNS for the server follow [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16).

```mermaid
flowchart LR
  subgraph before["Before month 6"]
    B1["Azure Kubernetes Service<br/>RabbitMQ, one replica, LRS disk"]
    B2["Azure Kubernetes Service<br/>PostgreSQL on Azure Files SMB"]
    B3["Azure Kubernetes Service<br/>search, LRS disks, Delete"]
  end
  subgraph after["After month 6"]
    A1["Service Bus<br/>points and shipping queues"]
    A2["Azure Database for PostgreSQL<br/>zone-redundant HA"]
    A3["Azure Kubernetes Service<br/>search, ZRS disks, Retain"]
    A4["Azure Storage<br/>OpenSearch snapshots"]
  end
  B1 --> A1
  B2 --> A2
  B3 --> A3
  A3 --> A4
```

*Three stateful workloads, three different answers. Only one stayed in the cluster.*

### Production checklist

- [ ] Every stateful workload is listed with its source of truth, recovery path, recovery time and owner.
- [ ] No system-of-record database or broker runs in the cluster without a written exception and an operator.
- [ ] Platform-owned StorageClasses exist with clear names; built-in classes aren't used for stateful workloads.
- [ ] Every class for precious data has `reclaimPolicy: Retain`; existing PVs have been patched to match.
- [ ] Disk classes use `WaitForFirstConsumer`.
- [ ] Stateful pods can move zones (ZRS) or have spare capacity per zone (one pool per zone, or headroom).
- [ ] StatefulSets spread replicas across zones with `topologySpreadConstraints`.
- [ ] Every StatefulSet has a PDB that allows exactly the disruption the software tolerates, never zero.
- [ ] Readiness probes check that the replica has rejoined its cluster; liveness checks only the process.
- [ ] `terminationGracePeriodSeconds` covers a clean shutdown under load.
- [ ] Access mode is `ReadWriteOncePod` for single-writer volumes.
- [ ] Helm chart persistence, replica and storage-class values are reviewed before production.
- [ ] Snapshots or Azure Backup for AKS are scheduled, and a restore has been tested this quarter.
- [ ] Application-level backups exist where point-in-time recovery matters.
- [ ] A weekly job lists unattached disks and released PVs, and someone owns cleaning them up.
- [ ] No database writes to Azure Files; no data lives in `hostPath`.
- [ ] The runbook says "never delete a PVC to unstick a pod" in bold.

## War stories

> **War story:** *The disks that outlived the project.* Months after switching to `Retain`, a finance review at a retailer found about 140 unattached Premium disks in a node resource group, from feature environments that had been deleted with `kubectl delete namespace`. `Retain` had done its job: nothing was lost. Nobody had done the other half of the job: nothing was cleaned up. The illustrative bill was a few thousand pounds a month. **Lesson:** `Retain` and an orphaned-disk sweep are one control, not two. Tag disks with the namespace and claim (the CSI driver can add tags through StorageClass parameters; check the docs), report unattached disks weekly, and delete after an agreed grace period.

> **War story:** *The zone outage that wasn't an outage, then was.* A team ran a self-managed database as a single-replica StatefulSet on an LRS disk in zone 1. During a zonal incident, the node in zone 1 became unreachable. The pod stuck in `Terminating`, the StatefulSet correctly refused to start a second copy, and even after a force delete the new pod couldn't schedule anywhere else, because the disk lived in the zone that was down. The database was down for as long as the zone was. **Lesson:** a single replica on a zonal disk inherits the zone's availability, whatever the cluster's SLA says. Use replicas spread across zones, a ZRS disk, or a managed service with zone-redundant HA.

> **War story:** *The template that wouldn't change.* A team needed bigger, faster disks for a StatefulSet and edited `volumeClaimTemplates` in the Helm values. The upgrade failed: `spec: Forbidden: updates to statefulset spec for fields other than ... are forbidden`. A colleague "fixed" it by deleting the StatefulSet and reinstalling, and because the chart's PVC retention was set to delete with the set, the claims went too. **Lesson:** resize existing claims by editing each PVC (with `allowVolumeExpansion`), and change the template with `kubectl delete statefulset --cascade=orphan` followed by a recreate, so pods and claims are untouched. Rehearse it on a copy first.

## Interview corner

**Q1. A StatefulSet pod is stuck in Pending after a node drain with "volume node affinity conflict". What's happening and what do you do?**

The pod's PersistentVolume is an LRS Azure Disk, which lives in one zone, and the PV carries a node affinity for that zone. The scheduler can only place the pod on a node in that zone, and none has enough free capacity. I'd confirm with `kubectl describe pod` and the PV's node affinity, then add capacity in that zone (scale the zone's pool or let the autoscaler or NAP add a node there). I would never delete the claim to unstick it, because with the default `Delete` reclaim policy that deletes the disk. Longer term: ZRS disks so the pod isn't pinned, spare capacity or one pool per zone, replicas spread across zones, and a PDB. There's more on this in [Interview bank · Tier 2, CNI, Gateway API, Workload ID, KEDA and GitOps](#k8s-interview-tier2).

**Q2. What does `volumeBindingMode: WaitForFirstConsumer` do, and why does it matter on Azure?**

It delays creating the volume until a pod that uses the claim is scheduled. The scheduler picks the node first, considering resources, affinity and spread constraints, and the CSI driver then creates the disk in that node's zone. With `Immediate`, the disk is created first, possibly in a zone where the pod can't run, and the pod is stuck forever. On a zonal cloud, every zonal disk class should use `WaitForFirstConsumer`.

**Q3. Should we run PostgreSQL on AKS?**

Usually not for a system of record. Azure Database for PostgreSQL flexible server gives zone-redundant HA, automated backups with point-in-time restore, patching and Entra authentication as a service. Running it on AKS means owning an operator, backups, restore drills, upgrades, zone-aware placement and 3 a.m. expertise. I'd consider AKS when there's a hard requirement the managed service can't meet and the team has run PostgreSQL with an operator such as CloudNativePG before. Whatever we choose, it never goes on Azure Files, because every `fsync` becomes a network round trip.

**Q4. What's the difference between a StatefulSet and a Deployment with a PVC?**

A Deployment's replicas share one claim (which only works with ReadWriteMany storage) or need one Deployment per volume. A StatefulSet gives each replica a stable name, a stable DNS entry through a headless Service, its own claim from `volumeClaimTemplates`, ordered rollout and an at-most-one guarantee per identity. Neither replicates data or backs it up. That's the application's job, plus snapshots or Azure Backup for AKS. Tier 1 covers the basics in [Interview bank · Tier 1, containers, pods, services, probes and resources](#k8s-interview-tier1), and multi-cluster DR for stateful workloads is in [Interview bank · Tier 3, forensics, zero-downtime upgrades, multi-cluster DR and AKS vs ACA](#k8s-interview-tier3).

## Key takeaways

1. **A StatefulSet gives a stable name, not durable data.** Only a claim from `volumeClaimTemplates`, and software configured to persist, makes it durable.
2. **Built-in classes delete the disk with the claim.** Use platform-owned classes with `Retain` for anything precious, patch existing PVs, and sweep orphaned disks.
3. **LRS disks pin pods to a zone.** Plan capacity per zone, use `WaitForFirstConsumer`, spread replicas, and use ZRS where a pod must be able to move.
4. **Block storage for commits, file storage for sharing.** Azure Disks (and Premium SSD v2 for IOPS) for databases and logs; Azure Files for shared content.
5. **Snapshots aren't backups until they're somewhere else and you've restored one.** Azure Backup for AKS for namespaces and volumes, application backups for point-in-time recovery.
6. **The best stateful workload is often a managed service.** Databases to Azure Database for PostgreSQL or Azure SQL, queues to Service Bus, and AKS for the few things that truly need to be there.
7. **Never delete a PVC to unstick a pod.**

## Sources

- Kubernetes: Persistent Volumes. https://kubernetes.io/docs/concepts/storage/persistent-volumes/
- Kubernetes: Storage Classes. https://kubernetes.io/docs/concepts/storage/storage-classes/
- Kubernetes: StatefulSets. https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/
- Kubernetes: Volume Snapshots. https://kubernetes.io/docs/concepts/storage/volume-snapshots/
- Kubernetes: Disruptions and PodDisruptionBudgets. https://kubernetes.io/docs/concepts/workloads/pods/disruptions/
- Container Storage Interface specification. https://github.com/container-storage-interface/spec
- AKS: storage concepts. https://learn.microsoft.com/azure/aks/concepts-storage
- AKS: Azure Disk CSI driver. https://learn.microsoft.com/azure/aks/azure-disk-csi
- AKS: Azure Files CSI driver. https://learn.microsoft.com/azure/aks/azure-files-csi
- AKS: use Premium SSD v2 disks. https://learn.microsoft.com/azure/aks/use-premium-v2-disks
- Azure managed disk types. https://learn.microsoft.com/azure/virtual-machines/disks-types
- Azure Storage redundancy. https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy
- Azure Container Storage overview. https://learn.microsoft.com/azure/storage/container-storage/
- Azure Backup for AKS overview. https://learn.microsoft.com/azure/backup/azure-kubernetes-service-backup-overview
- Azure Database for PostgreSQL flexible server, high availability. https://learn.microsoft.com/azure/postgresql/flexible-server/
- Azure Service Bus overview. https://learn.microsoft.com/azure/service-bus-messaging/
- AKS engineering blog. https://blog.aks.azure.com/
