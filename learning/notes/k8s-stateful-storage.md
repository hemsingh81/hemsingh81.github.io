---
title: Chapter 7 · StatefulSets and persistent storage on Azure
track: Kubernetes and AKS
date: 2026-12-02
summary: Why a StatefulSet lost its disk during a routine node drain, how PersistentVolumes, claims, StorageClasses and CSI drivers really attach Azure Disks and Azure Files to pods, why an LRS disk keeps a pod in one zone, when ZRS, Premium SSD v2, Azure Files NFS or Azure Container Storage fit, how snapshots and Azure Backup for AKS protect volumes, and why most databases and message brokers belong in managed Azure services, not in your cluster.
---

It's Saturday morning, and every light on the dashboard is green. In the same hour, fourteen customers write that something is missing from their accounts. After this page, you can say where a pod's data really lives and what can delete it. You can also decide which data shouldn't live in the cluster at all.

## Learning objectives

After reading this page, you'll be able to:

- Explain volumes, claims, storage classes and StatefulSets.
- Choose between Azure Disks and Azure Files.
- Predict how a zonal disk limits where a pod can run.
- Back up volumes and test that you can restore them.
- Decide when a managed service is better than a StatefulSet.

## In short

A container's own filesystem is like a whiteboard. It is wiped every time the container is replaced. Kubernetes replaces containers often: after a crash, a rollout, a node upgrade or a scale-down.

Anything you need to keep must live in a place that lasts longer than the pod. In Kubernetes, that place is a **PersistentVolume**. On AKS it is almost always an **Azure Disk** or an **Azure Files** share, attached by a **CSI driver** (a storage plugin).

The main words, quickly:

- A **PersistentVolumeClaim (PVC)** is a request: "I need 128 GiB of fast storage for one writer."
- A **StorageClass** is the menu: which CSI driver, which Azure SKU (product type), which reclaim policy, and *when* to create the disk.
- A **PersistentVolume (PV)** is the real thing that the claim is linked to: one specific Azure managed disk or file share.
- A **StatefulSet** manages pods that need a fixed name and their *own* volume each. `search-0` always gets `data-search-0`, even after it moves to another node.

Five facts decide almost every design choice in this chapter:

1. **An LRS Azure Disk lives in one availability zone** (one datacentre area). A pod that uses it can run only on a node in that zone. If no node there has room, the pod stays `Pending` (waiting).
2. **The built-in AKS storage classes use the `Delete` reclaim policy.** If you delete the claim, Azure deletes the disk. This is fine for temporary data. It is dangerous for anything you can't build again.
3. **`volumeBindingMode: WaitForFirstConsumer`** makes Kubernetes choose the node first and then create the disk in that node's zone. Without it, the disk may be created in a zone where the pod can't run.
4. **Azure Files is a network file system.** It is right for shared files and wrong for a database's write-ahead log (the file where changes are saved first).
5. **The best stateful workload on AKS is often one you did not put there.** Azure Database for PostgreSQL, Azure SQL, Cosmos DB and Service Bus give you copies, backups, patching and zone safety. Otherwise you must build and run these yourself.

The story is one Saturday night in month 6. At the end, you know exactly what Kubernetes and Azure did at each step, and how to make the next drain boring.

> 🔗 **Deep dive:** Kubernetes Secrets and Key Vault CSI use the same CSI system for secrets instead of data. See [Chapter 6 · ConfigMaps, Secrets and Key Vault integration](#k8s-secrets-config). A drain starts the shutdown steps in [Chapter 3 · Pods, deployments and pod lifecycle mastery](#k8s-pod-lifecycle). Zone and region failures, Azure Backup and storage copies are covered for the whole system in two places. These are [Failure domains: rack, datacentre, zone, region, geography](#az-bcdr/h-failure-domains-rack-datacentre-zone-region-geography) and [Storage redundancy and what failover actually does](#az-bcdr/h-storage-redundancy-and-what-failover-actually-does).

## Words you need

| Word | Simple meaning |
|---|---|
| Stateful | A program that keeps data of its own |
| Volume | A folder or disk given to a pod |
| PVC | A request for storage |
| PV | The real storage that answers the request |
| StorageClass | The settings for making new storage |
| Reclaim policy | What happens to the disk when the claim is deleted |
| Zone | A separate datacentre area inside a region |
| LRS | Three copies in one datacentre |
| ZRS | Copies spread across several zones |
| StatefulSet | A controller that gives each pod a fixed name and disk |
| Drain | Moving all pods off a node before replacing it |
| PDB | A rule that limits how many pods may be stopped at once |
| Snapshot | A copy of a disk at one moment |
| `fsync` | A command that forces data onto the disk |

## The cluster crisis

The maintenance job has run six times without any trouble. This is the next one.

### Month 6, Saturday 02:00: the boring maintenance window

It is Saturday, 07:40. A support agent writes in the incident channel: "Fourteen customers in the last hour say the points from Friday night's orders never arrived. Two say search can't find trainers they bought last week." Kiran, still in her dressing gown, opens the cluster dashboard.

Everything is green. Every pod is `Running`. This is worrying, because nothing is broken *now*.

Something broke at 02:14, somebody "fixed" it at 03:20, and the fix deleted the evidence. Six hours earlier, everything looked normal.

By month 6, CloudCart's platform looks good. **Ritu's** platform team has split the cluster `aks-cloudcart-prod-uks` into `system`, `apps` and `batch` node pools (groups of nodes). Probes are fixed, requests and limits are sensible, and Key Vault CSI has replaced the old base64 Secrets in Git.

The team has a planned maintenance time. Every second Saturday at 02:00, the `apps` pool gets the newest node image. Nodes are cordoned (closed to new pods), drained and replaced one at a time, with one extra (surge) node. This has happened six times and nobody noticed.

Two stateful workloads run on the `apps` pool:

- **`search`** is an OpenSearch StatefulSet with three copies in the `catalog` namespace. It holds the product search index for about 400,000 products. Each copy has a 256 GiB Premium SSD claim from the built-in `managed-csi-premium` class. The index has one replica (extra copy) per shard (part of the index). So, on paper, losing one pod's data loses nothing.
- **`rabbitmq`** is a StatefulSet with one copy in the `platform` namespace. During the move in month 1, a contractor installed it from a public Helm chart (a ready-made package). `order-worker` used it to send "points earned" and "your order has shipped" messages to several places. It has one 64 GiB claim from the default `managed-csi` class. That class made a Standard SSD LRS disk in **zone 2**. It uses classic queues (not copied to other servers). It was meant to be "just for now" until the flows moved to Service Bus. Nobody came back to it.

**Kiran**, the SRE (site reliability engineer) and on-call lead, is asleep. A colleague on her rota is on call.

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
    08.15 : Kiran opens an incident
    09.30 : Search returns partial results, two shards missing
    15.45 : Index rebuilt from the catalog database
```

*Every step after 02.00 was Kubernetes and Azure doing exactly what they were set up to do.*

Both stateful pods had disks in zone 2. Both got stuck in the same way, and both lost their disks to the same fix, made with good intentions. The results were different, so we look at each one.

**Why the pods got stuck.** `search-1`'s disk was an LRS Premium SSD in **zone 2**, because `search-1` was first placed there. The drain of `apps-4` (zone 2) meant the scheduler needed another zone 2 node with 12 GiB of free memory.

The only other zone 2 node was `apps-2`. It had just been replaced and was already full of moved pods. The extra surge node had started in zone 1. The scheduler reported:

```text
0/7 nodes are available:
2 node(s) had volume node affinity conflict,
3 node(s) didn't match Pod's node affinity/selector,
2 Insufficient memory.
```

`rabbitmq-0` had the same problem eighteen minutes earlier. Its disk was also in zone 2, and it was evicted (removed) from `apps-2` while that node was being replaced.

**Why the disks were lost.** Two pods had been `Pending` for 47 minutes and the health page was yellow. The on-call engineer found a forum answer: *"delete the PVC, the StatefulSet will recreate it"*. That is true.

The StatefulSets did create both claims again, in zone 1, where there was room. But the built-in classes have a reclaim policy of **Delete**. So when each claim was deleted, its PersistentVolume was deleted, and the Azure disk was deleted with it. No snapshot existed. Both pods started with empty disks.

**Failure 1: RabbitMQ lost its messages.** About **3,100 messages** were on that disk. They had been sent but not yet processed (points credits and shipping emails, waiting because an email provider was slow). A single broker (message server) with classic queues has no other copy.

The messages were gone. The StatefulSet kept the broker's *name* the same. Nothing kept its *data* safe.

**Failure 2: the search index lost shards.** OpenSearch should have recovered from replicas. It did not. Months earlier, a reindex job had created two indexes with `number_of_replicas: 0` to make it faster, and nobody changed them back.

Two shards existed only on `search-1`. Building the index again from the catalog database took a little over six hours. During that time, search showed only part of the results.

Kubernetes kept each pod's **identity** perfectly. It never promised to keep its **data**, and nobody had asked anything else to do that.

| | `rabbitmq` | `search` |
|---|---|---|
| What the StatefulSet kept | the name `rabbitmq-0` and its claim name | the name `search-1` and its claim name |
| Where a second copy should have lived | a quorum queue replica on another node | a shard replica on `search-0` or `search-2` |
| Why it didn't exist | one replica, classic queues | `number_of_replicas: 0` left behind by a reindex |
| What the deleted disk cost | about 3,100 messages, gone for good | six hours of partial search, rebuilt from the catalog |

> **Mini-challenge:** suppose the on-call engineer had done nothing at 03:20 and just waited. The node image upgrade finishes at about 04:30, and `apps-4` comes back, empty, in zone 2. What happens to `search-1` and `rabbitmq-0`?
>
> <details><summary>Answer</summary>
>
> Both pods are placed on the new zone 2 node. Their disks attach there, and they start with all their data. The scheduler tries `Pending` pods again when the cluster changes. So new space in the right zone solves the problem by itself. Waiting would have cost about an hour of weak search and late emails. Deleting the claims cost 3,100 messages and six hours of rebuilding. A stuck stateful pod is nearly always a space problem in one zone. Space problems go away. Deleted disks don't come back.
>
> </details>

### The slow database nobody had told anyone about

While reviewing the incident, Ritu's team listed everything in the cluster that wrote to a volume. They found a third problem that had not failed yet.

**Divya's** loyalty team was building an early version of their rules engine, with one PostgreSQL pod in the cluster. They wanted the database to "move freely between zones". So they put its data folder on the built-in `azurefile-csi` class: an SMB share on Standard Azure Files.

It worked in development. In a load test it failed. These are illustrative numbers from their test:

| Measure (illustrative, from CloudCart's own load test) | Azure Files SMB, Standard | Premium SSD disk |
|---|---|---|
| `pgbench` transactions per second | about 180 | about 2,900 |
| Commit latency, p99 | about 140 ms | about 4 ms |
| Behaviour under a burst | WAL writes queue, connections pile up | steady |

"We followed the documentation for shared storage that works in any zone," says Divya. "Nothing told us that this class isn't for databases."

That's true. The system allowed it.

This is why the gap is so large:

- Every PostgreSQL commit (saving a transaction) waits until its write-ahead log is forced to disk with `fsync`.
- At about 4 ms per flush, one connection can commit about 250 times a second.
- At about 140 ms, it can commit about 7 times a second.

For example, 70 saved orders on one connection need about 10 seconds. The details are in the Azure Files section below. For what the WAL (write-ahead log) is for, see [PostgreSQL: heaps, tuples and WAL](#db-storage-internals/h-postgresql-heaps-tuples-and-wal).

### What the review found

Ritu runs a blameless review (find causes, not guilty people). She starts by saying: "The on-call engineer followed an answer that looked reasonable, at 3 a.m., with no runbook. The default settings deleted the disk. We fix the defaults and write the runbook." Then **you**, as the new principal platform architect, present the list.

```mermaid
pie title Month 6, the 11 workloads that wrote to a volume
  "Rebuildable caches and indexes" : 4
  "Message broker, RabbitMQ" : 1
  "Databases in pods" : 2
  "Shared upload and media folders" : 2
  "Scratch space for batch jobs" : 2
```

*Only four of the eleven needed to be on AKS at all, and none of them had a written recovery plan.*

You present the findings in this order:

- **No disk was protected.** Every PersistentVolume used a built-in class with `reclaimPolicy: Delete`. Deleting a claim, a namespace or a Helm release deleted real data.
- **No snapshots and no backups.** Nothing in the cluster was backed up. The team had assumed that "Azure Disks keep three copies" meant "backed up". LRS keeps three copies in one datacentre. This protects you if a drive fails, not if someone runs `kubectl delete`.
- **Placement ignored zones.** The `search` StatefulSet had no rules to spread pods across zones, and the pool had no spare space in each zone. So a drain could leave a pod stuck in a zone with no room.
- **Only one copy of the broker.** RabbitMQ ran as one copy with classic queues on one disk in one zone. That disk was the only copy of every unprocessed message.
- **The wrong storage for the job.** A database on SMB Azure Files, chosen so it could move, would have failed under its first real load.
- **The bigger question.** Two databases and a broker ran in the cluster because nobody had asked if Azure already offered them as a managed service.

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

*The month 6 decision tree. Most of CloudCart's data left through the "managed service" branch.*

"Nobody in this room chose `Delete`," says Ritu. "It was the default."

So first look at what Kubernetes and Azure really did at each step. Then you can choose the values yourself.

## Under the hood

Begin with one question about every program: what does it lose when it has to move?

### Stateless and stateful: hotel rooms and houses

**In plain English:** you can stop and start a stateless program anywhere, because it keeps nothing that it can't get again. A stateful program keeps data on its own disk. So it matters where it runs and what happens to that disk.

A **stateless** workload is like a hotel guest. Any room is fine. When you leave, the room is cleaned and given to someone else, and you don't care which room you get next time.

`basket-api` and `catalog-api` are stateless. Everything they need to remember is in a database or cache somewhere else. So Kubernetes can stop, move and copy them freely. That freedom is the main point of Kubernetes.

A **stateful** workload is like a family in a house. They need *their* house, with *their* furniture, at a known address. If they move, the furniture must move too, and two families can't move into one house at the same time.

Databases, message brokers, search engines and anything that writes its own files to disk are stateful.

Kubernetes was built for hotel guests first. Support for stateful programs came later. It gives the family a **removal van** (the volume, which can be removed from one machine and attached to another) and a **permanent address** (the StatefulSet's fixed name).

It can't make the van faster. It can't take zone-bound furniture into another zone. And it can't stop you from throwing the furniture away.

The useful question is not "does this write to disk?". It is "**where is the main correct copy of this data, and what happens to it when the pod disappears?**"

But a family that loses its house knows at once. A stateful pod that loses its disk often starts happily on an empty one and shows `Running`. Kubernetes can't tell "a new database" from "your database, wiped". Only the application, or a person who reads its data, can.

| Workload at CloudCart | Where the truth lives | What a pod loss costs |
|---|---|---|
| `basket-api` | Azure Cache for Redis and Azure SQL | nothing, another replica answers |
| `search` (OpenSearch) | the catalog database, the index is derived | a rebuild, hours of degraded search |
| `rabbitmq`, one replica, one disk | that one disk | the unconsumed messages, if the disk goes |
| loyalty PostgreSQL pod | the pod's volume | the database, unless backed up |
| `batch` image resizing | Blob Storage, scratch on the node | the job retries |

> **Boundary check:** "stateless" describes the *pod*, not the whole *system*. `basket-api` is stateless only because Redis and Azure SQL hold its data. So if they are down, it is down too. Moving data out of the cluster does not remove it. It gives it to someone better able to keep it.

**Edge cases and exceptions:**

- **Session data in memory.** An API that keeps user sessions in its own memory is really stateful: every time a pod moves, users are logged out. For example, a customer is about to pay, the pod moves, and the shop asks for the password again. Move sessions to Redis, or use tokens, before you call it stateless.
- **Single leader programs.** A controller that holds a lease (a time-limited right to be leader) keeps nothing on disk but has a special *role*. Losing the pod is fine. Running two that both think they are leader is not. This is a coordination problem, covered in [Part C: leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain).

### Volume types: what survives what

Kubernetes has many volume types. You need to know four of them.

**In plain English:** every place a container can write to lasts for a different time. Some last as long as the container, some as long as the pod, some as long as the node, and some longer than all three. When you choose a volume type, you choose how long your data lasts.

**The everyday analogy:** a hospital ward.

- The **writable layer** is the patient's notepad. It is thrown away when they move to another bed.
- An **`emptyDir`** is the cabinet by the bed. It stays while the patient keeps that bed, even if they go out for an X-ray. It is emptied when they leave or move to another ward.
- **`hostPath`** is a note taped under the bed. It stays with the bed, not the patient, and the bed is thrown away at the next refit.
- A **PVC** is the medical record. It follows the patient to any ward.

- **The container's writable layer.** Files written to the container's own filesystem are stored on the node. They disappear when the *container* is replaced, even if the pod stays. You met this layer in [Chapter 1 · What a container really is: Linux internals and OCI images](#k8s-containers).
- **`emptyDir`.** A folder that the kubelet (the agent on each node) creates when the pod starts. It survives container restarts inside the pod. This is useful for temporary files and for sharing files between a container and its sidecar (helper container). It is **deleted when the pod leaves the node**, for any reason, including a drain. With `medium: Memory`, it is held in memory and counts against the pod's memory limit.
- **`hostPath`.** A folder on the node itself. It survives when the pod is deleted, but it belongs to one node. It is a serious security risk (Chapter 8 explains why the `restricted` Pod Security level forbids it). It disappears when AKS replaces the node in an upgrade. Never use it for application data.
- **`persistentVolumeClaim`.** A link to a PersistentVolume that exists without any pod or node. Of these four, only this one can follow a pod to another node.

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

*What happens to each kind of volume when a pod is evicted (removed from a node). Only the PVC keeps its data.*

#### Worked example: one drain, four volumes

This is what `search-1` had mounted at 02:31. Read the last column: the drain itself took nothing that mattered. The paths come from the production YAML later in this chapter:

| Mount in `search-1` | Volume type | After the drain of `apps-4` |
|---|---|---|
| `/usr/share/opensearch/data` | PVC `data-search-1` | the same disk, attached to the new node, every shard intact (until 03:21) |
| `/usr/share/opensearch/logs` | `emptyDir`, 2 GiB limit | empty; the old logs went with the node's directory |
| `/tmp` | `emptyDir`, 1 GiB limit | empty, which is exactly what you want for temp files |
| Anything else the process wrote | container writable layer | gone, though a read-only root left nothing there |

> **Boundary check:** a PVC survives the loss of the pod and the node. It does not survive a deleted claim with a `Delete` policy, a deleted disk, or a zone outage for a disk that lives in one zone. "Persistent" means "not tied to the pod's life", not "safe from every mistake".

**Edge cases and exceptions:**

- **`emptyDir` filling the node.** Without a `sizeLimit`, a log or temporary file that keeps growing can fill the node's disk. Then *other* pods are evicted. Set `sizeLimit` and an `ephemeral-storage` request. If a pod goes over the limit, the kubelet evicts only that pod.
- **`medium: Memory` counts as memory.** A memory-backed `emptyDir` counts against the container's memory limit. With a 2 GiB limit, a 1 GiB temporary file leaves only 1 GiB for the program. Then you get an `OOMKilled` (stopped for using too much memory) that is hard to understand unless you remember this.

> **Aha!** RabbitMQ ran as a StatefulSet, so people thought its data was safe. A StatefulSet gives a pod a fixed *name*. Only a `volumeClaimTemplates` entry gives it fixed *storage*, and only the application's own copying gives a second copy. Many Helm charts have storage turned off by default. Then you get a StatefulSet that forgets everything, like a Deployment. Check the settings of every stateful chart.

### PersistentVolume, claim and StorageClass: the cloakroom ticket

**In plain English:** an app asks for storage and describes what it needs. The platform's menu says how to make that kind of storage. A real disk is created and linked to the request. There are three objects, three owners and one disk.

Think of the coat room at a theatre.

- The **StorageClass** is the sign above the counter. It lists the kinds of storage on offer ("standard hook", "locked cabinet", "shared rail") and the rules for each. This includes what happens to your coat if you lose your ticket.
- The **PersistentVolumeClaim** is the ticket that a pod gives: "one locked cabinet, 256 GiB, for one person at a time". It lives in the pod's namespace.
- The **PersistentVolume** is the real cabinet. It belongs to the whole cluster and points to one real Azure resource, such as `/subscriptions/.../disks/pvc-3f9c...`.
- The **binding** is the worker clipping the ticket to the cabinet. After that, the claim and the volume belong only to each other until the claim is deleted.

In a real coat room, losing your ticket does not destroy your coat. In Kubernetes, deleting the claim can destroy the data, if the sign says `Delete`.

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

*The claim belongs to a namespace and to the app team. The volume and the class belong to the whole cluster and to the platform team.*

A volume can be created in two ways:

- **Static provisioning.** An administrator creates the Azure disk and a PV that points to it, by hand, and a claim links to it. Use this to take over an existing disk, such as one restored from a snapshot or kept after a claim was deleted.
- **Dynamic provisioning.** A claim names a StorageClass, and the CSI driver for that class creates a new Azure disk when asked. This is the normal way on AKS.

AKS comes with some built-in StorageClasses, so claims work from the first day. The list changes over time, so run `kubectl get storageclass` on your own cluster. You will usually see:

| Built-in class (check your cluster) | Driver | Azure storage | Typical use |
|---|---|---|---|
| `managed-csi` (also the `default`) | Azure Disk CSI | Standard SSD, LRS | general single-writer volumes |
| `managed-csi-premium` | Azure Disk CSI | Premium SSD, LRS | latency-sensitive single-writer volumes |
| `azurefile-csi` | Azure Files CSI | Standard file share, SMB | shared, low-throughput files |
| `azurefile-csi-premium` | Azure Files CSI | Premium file share, SMB | shared files with steadier performance |

"Where in this table does it say that the disk can be deleted?" asks Vikram.

"Nowhere," says Ritu. "All of them use `reclaimPolicy: Delete`. You only see it when you read the class itself."

#### Worked example: tracing `data-search-1` from claim to disk

If you can follow this chain from memory, most storage incidents only need you to read three objects for five minutes:

1. The pod `search-1` mounts a volume named `data`. It comes from the StatefulSet's `volumeClaimTemplates`.
2. That template created the claim `data-search-1` in namespace `catalog`. It asks for 256 GiB from `managed-csi-premium`.
3. `kubectl get pvc data-search-1 -n catalog` shows `Bound` (linked) and a volume name such as `pvc-3f9c...`.
4. `kubectl get pv pvc-3f9c... -o yaml` shows three facts that matter at 03:20. One is `persistentVolumeReclaimPolicy: Delete`. Another is a node affinity (a rule about which nodes are allowed) for `uksouth-2`. The third is a `volumeHandle`, which is the full resource ID of the Azure disk.
5. `az disk show --ids <volumeHandle>` shows the real disk, its SKU (`Premium_LRS`) and its zone (`2`).

The whole incident came from two of these facts: Delete and zone 2.

> **Boundary check:** the claim is a *request*. It does not promise anything about the hardware underneath. Two claims with the same class can get disks in different zones, with different speed levels if their sizes differ. If something matters, put it in a class that the platform team owns. Don't rely on what a team assumes.

**Edge cases and exceptions:**

- **No class named, no default.** A claim without `storageClassName` uses the cluster's default class. If you remove the default, such claims stay `Pending`. Name the class clearly.
- **`storageClassName: ""` does not mean "default".** An empty string means "do not create a disk. Link me to a PV made earlier that has no class". This is how you take over a kept or restored disk. It is also a common cause of a claim that waits forever.
- **Access mode does not match.** A claim may ask for `ReadWriteMany` (many writers) with a disk class. It never links to a disk, because Azure Disks don't offer that mode. The claim stays `Pending` with a creation error. Use Azure Files for shared access.

> **Mini-challenge:** an app team copies a PVC file from a blog. It has `storageClassName: ""`, `ReadWriteOnce` and 50 GiB. On CloudCart's cluster it stays `Pending` for an hour, with no events about creating a disk. Why?
>
> <details><summary>Answer</summary>
>
> The empty class name turns off automatic creation. The claim is waiting for a PV made earlier, with no class, at least 50 GiB and a matching access mode, and there is none. No CSI driver is asked to create a disk, so there are no events to read. Remove the line (to use the default class). Better still, name one of the platform's classes.
>
> </details>

### Reclaim policy: what happens when the ticket is torn up

When a claim is deleted, its volume is "released" (no longer linked). Its **reclaim policy** then decides what happens.

**In plain English:** the reclaim policy says what to do with the real disk when no claim uses it any more. You delete it, or keep it until a person decides.

**The everyday analogy:** a left luggage office. With one rule, bags not collected by closing time go straight into the rubbish. With the other rule, they go to a locked back room with a label, and a supervisor decides on Monday. The second rule costs shelf space. The first one sometimes costs someone their wedding dress.

- **`Delete`**: the CSI driver deletes the Azure disk or file share. The data is gone. For volumes created automatically, this is the default, unless the StorageClass says something else.
- **`Retain`**: the PV changes to `Released` and the Azure resource stays. Nothing can link to it automatically, because it still remembers its old claim. An administrator must check it. Then they delete it, or clear its `claimRef` (the link to the old claim) so a new claim can use it.

`Retain` is your seat belt. A wrong `kubectl delete pvc`, `helm uninstall` or `kubectl delete namespace` then becomes a ticket for a platform engineer, not data loss. For example, somebody deletes the wrong namespace at 17:00. At 17:05, all its disks are still there.

"And we pay for every disk that we keep?" asks Vikram.

"Until somebody removes it," says Ritu. "That somebody needs a name."

So every `Retain` class needs an owner and a regular check for orphaned disks (disks that nothing uses). You will find the command later.

You can also change the reclaim policy of an existing PV directly. CloudCart's first action after the incident was to change every remaining PV to `Retain`. This works at once and does not touch the pod.

> **Watch out!** A StorageClass's reclaim policy is copied into each PV *when the PV is created*. Changing the class later does not change existing volumes. Change the PVs too.

#### Worked example: replaying 03:20 with `Retain`

Same night, same forum answer, but the PVs had been changed to `Retain` the week before:

| Time | Action | With `Delete` (what happened) | With `Retain` (what would have happened) |
|---|---|---|---|
| 03:20 | `kubectl delete pvc data-search-1` | PV deleted, Azure disk deleted | PV moves to `Released`; disk untouched in zone 2 |
| 03:21 | StatefulSet recreates the claim | new empty disk in zone 1 | new empty disk in zone 1; the old disk still exists |
| 03:24 | `search-1` starts | empty index, shards lost | empty index, shards *temporarily* missing |
| 08:15 | Kiran opens the incident | nothing to recover | She recovers the disk (steps below) and `search-1` comes back in zone 2 once a node there has room |

Her recovery steps with `Retain`:

1. Scale `search` to one copy, so `search-1` stops.
2. Delete the new empty claim.
3. Clear the old PV's `claimRef`.
4. Create `data-search-1` again, with `volumeName` pointing at that PV.
5. Scale back up.

`Retain` would not have prevented the outage. It would have changed six hours of rebuilding and 3,100 lost messages into an hour of careful re-linking. That is the whole value of a seat belt.

> **Boundary check:** `Retain` protects you when the *claim* is deleted. It does nothing if someone deletes the Azure disk itself, deletes the node resource group, or deletes the cluster with its resources. For those cases you need snapshots or backups stored somewhere else, plus Azure resource locks or RBAC that keeps people away from the node resource group.

**Edge cases and exceptions:**

- **A `Released` PV does not link again by itself.** It still holds the old claim's ID in `claimRef`. Remove `claimRef` (or point it at the new claim) so a new claim can use it. If you don't, the new claim creates a new empty disk next to it.
- **`helm uninstall` and deleting a namespace.** Both delete claims. With `Retain`, the disks stay, but the PVs and claims no longer match. You will have to re-link them by hand as above. Keep the PV and claim names in your runbook.

### volumeBindingMode: deciding where before deciding what

A StorageClass has a `volumeBindingMode`. In a cloud with zones, it decides between a StatefulSet that works and a pod that can never be placed.

**In plain English:** should the disk be created as soon as someone asks for it, or only when we know which machine will use it? In a cloud where disks live in one zone, "later" is almost always right.

**The everyday analogy:** booking a wedding caterer before you book the venue. If you book the caterer first (`Immediate`), they may serve only the north of the city, while the only free venue is in the south. If you book the venue first (`WaitForFirstConsumer`), you hire a caterer who serves that venue.

- **`Immediate`**: the driver creates the disk as soon as the claim exists. It does not know yet which node the pod will use, so it picks a zone (often the first one, or a random one). Later, the scheduler may want a zone that has no space, or one that the pod's own rules don't allow. Then the pod can never run with that disk.
- **`WaitForFirstConsumer`**: the claim stays `Pending` until a pod that uses it is placed. The scheduler first chooses a node, looking at CPU, memory, affinity and spread rules. Only then does the driver create the disk **in that node's zone**. The pod and its disk start together, in the right place.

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

*Automatic creation with `WaitForFirstConsumer`. The scheduler decides first, so the disk is created where the pod already is.*

"Then this setting would have saved our Saturday," says Kiran.

"We already had it," says Ritu. "AKS's built-in disk classes use it, so `search-1` first started in a sensible zone."

The month 6 problem was not the *first* placement. It was the *second* one. Once a disk exists in one zone, the pod can only be placed in that zone from then on.

> **Boundary check:** `WaitForFirstConsumer` makes only the *first* placement smart. It can't move a disk later. It can't help a PV created by hand that already lives in a zone. Also, a claim shows `Pending` until a pod uses it. This worries people who think `Pending` means "broken".

**Edge cases and exceptions:**

- **Pods with `spec.nodeName` set.** These skip the scheduler. So the disk creator never learns the node, and the claim stays `Pending` forever. Use node affinity or a `nodeSelector` instead.
- **Limiting zones.** A class's `allowedTopologies` can limit the zones where disks are created, for example while one zone has no space. If you forget to remove it later, every new disk goes into only two of the three zones.

### How a zonal disk pins a pod

When the Azure Disk CSI driver creates an LRS disk, it writes the disk's zone into the PV as a **node affinity** rule:

**In plain English:** an LRS disk is physically in the datacentre of one zone, and a VM can attach only disks from its own zone. So Kubernetes writes "zone 2 only" on the volume. From then on, the pod that owns it can only live in zone 2.

**The everyday analogy:** a season ticket that works at only one stadium. You can sit in any seat there. But if that stadium is full, a free seat on the other side of town is no use to you.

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

After that, the scheduler's `VolumeBinding` and `VolumeZone` checks remove every node outside `uksouth-2` for any pod that uses that claim. That is what "volume node affinity conflict" means: *"I would like to put you on that node, but your disk can't go there."*

Three things make this a problem during a drain:

1. **The drain removes space in exactly the wrong zone.** You close a zone 2 node, so its pods must move. Stateless pods can go anywhere. The stateful pod can use only the other zone 2 nodes.
2. **Surge nodes appear wherever Azure puts them.** An extra node in zone 1 does not help a zone 2 disk.
3. **The cluster autoscaler (which adds nodes) can help only if the pool can grow in that zone.** Suppose one scale set is spread over three zones. The autoscaler asks for "one more node", and Azure picks the zone. With one node pool **per zone**, the autoscaler can grow the right zone. [Chapter 9 · Autoscaling pods, nodes and events](#k8s-autoscaling) covers this, and how NAP (automatic node creation) handles it.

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

*There is plenty of space in the cluster, but none where the disk is. That is a volume node affinity conflict.*

There are three ways out, and you usually combine them:

- **Keep spare space in each zone** for stateful pools, or use one pool per zone so the autoscaler can grow the right one.
- **Use ZRS disks**, which can attach to a node in any zone of the region. The pod is then not tied to one zone.
- **Run software that copies data across zones itself** (OpenSearch with replicas spread by zone, Kafka with rack awareness). Then one stuck copy lowers capacity but the service stays up.

#### Worked example: counting headroom per zone

Illustrative numbers for the two zone 2 nodes of the `apps` pool at 02:31:

| Zone 2 node | Memory free before the drain | After the drain |
|---|---|---|
| `apps-2` (just replaced) | 30 GiB | 4 GiB, refilled by pods evicted from elsewhere |
| `apps-4` (being drained) | 6 GiB | cordoned, nothing can land |

`search-1` needs 12 GiB in zone 2, and zone 2 has 4. Zones 1 and 3, including the new surge node, had tens of GiB free.

This rule would have saved the night. Look at **every pool that runs zone-bound stateful pods. In every zone, keep free at least the request of the largest stateful pod. Add room for the pods that a drained node pushes out**.

One pool per zone, or NAP with a zone requirement, lets the autoscaler actually add that room. The [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room) pattern is a cheap way to keep it.

> **Boundary check:** spreading copies across zones protects the *service*. It does not free any one copy from its zone. With LRS disks and `DoNotSchedule` spread, if a whole zone is short of space, a copy can stay `Pending` as long as the shortage lasts. That is acceptable only if the application can run with one copy less.

**Edge cases and exceptions:**

- **Zone numbers differ between subscriptions.** "Zone 2" in one subscription can be a different real datacentre in another. If you restore a disk into a disaster recovery (DR) subscription by zone number, it may not mean what you think. Check the mapping as shown in [CLI: zone mappings, Last Sync Time, failovers and test failover](#az-bcdr/h-cli-zone-mappings-last-sync-time-failovers-and-test-failover).

> **Mini-challenge:** Ritu suggests `whenUnsatisfiable: ScheduleAnyway` on the search spread rule "so pods never get stuck". Does that fix the 02:33 problem?
>
> <details><summary>Answer</summary>
>
> No. The spread rule did not block `search-1`. The disk's node affinity did, and that is a strict rule that no pod setting can relax. `ScheduleAnyway` would only let *new* copies crowd into one zone, which weakens the zone safety you wanted. The fixes are space in the disk's zone, or a ZRS disk.
>
> </details>

### CSI: the standard plug socket

Before CSI, the code for every storage vendor lived *inside* Kubernetes itself ("in-tree" plugins). So a bug fix for Azure Disks had to wait for a Kubernetes release. The **Container Storage Interface** (CSI) made storage like a standard plug socket.

It is a gRPC agreement that each vendor implements in its own containers, with its own release dates. AKS moved the old `kubernetes.io/azure-disk` and `kubernetes.io/azure-file` plugins to CSI years ago. The built-in classes now use `disk.csi.azure.com` and `file.csi.azure.com`.

A CSI driver has two parts:

**In plain English:** Kubernetes does not know how to talk to Azure's disk service. A CSI driver does. Kubernetes calls it with a standard set of actions: create, attach, mount, unmount, detach, delete.

A real plug socket works at once and remembers nothing. But every CSI call is a slow remote action that can fail halfway. So each call is tried again until Kubernetes sees the result it wants.

- The **controller plugin** runs as a Deployment (on AKS, managed for you in `kube-system`). It talks to Azure Resource Manager to create, delete, attach, detach, resize and snapshot disks. Small standard helper containers (**sidecars**) around it watch Kubernetes objects and call the driver: `external-provisioner` (turns PVCs into `CreateVolume`), `external-attacher` (turns VolumeAttachments into `ControllerPublishVolume`), `external-resizer` and `external-snapshotter`.
- The **node plugin** runs as a DaemonSet on every node. It does the local work. It finds the attached device and formats it the first time. It mounts it to a shared staging folder (`NodeStageVolume`), then links it into each pod's folder (`NodePublishVolume`). A `node-driver-registrar` sidecar tells the kubelet that the driver exists.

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

*The controller part talks to Azure. The node part talks to Linux. Both are just containers.*

Why should a platform architect care about these details? Because each arrow is a place where time passes and things fail.

- Attaching an Azure disk to a VM is an Azure operation. It often takes tens of seconds, and sometimes much longer.
- If a node died (not drained properly), detaching can wait until Kubernetes decides the node is gone.
- Every VM size has a **maximum number of data disks**. A node full of StatefulSet pods can run out of disk slots before CPU.

When a stateful pod starts slowly after a move, `kubectl describe pod` and `kubectl get volumeattachment` usually show which arrow it is stuck on.

> **Try this yourself:** on a test cluster, run `kubectl get csidrivers`, `kubectl get pods -n kube-system -l app=csi-azuredisk-node -o wide` and `kubectl get volumeattachment`. Create a claim with a `WaitForFirstConsumer` class and watch it stay `Pending` until a pod uses it.

#### Worked example: where 90 seconds go

Illustrative times for one clean move of `search-1` (yours will differ; measure them in a practice run):

| Step | Who does it | Typical share |
|---|---|---|
| SIGTERM to exit, within the grace period | OpenSearch | 10 to 40 s |
| Unmount, then detach from `apps-4` | node plugin, then controller via Azure | 10 to 30 s |
| Schedule on a zone 2 node | kube-scheduler | under a second, *if there's room* |
| Attach to the new VM | controller via Azure | 10 to 30 s |
| Mount, start, rejoin the cluster | node plugin, then OpenSearch | 20 to 60 s |

A stateless pod moves in seconds. A stateful pod takes a minute or two even when everything works. That is why the PDB and the readiness probe matter. They stop the next drain step from starting before this one has finished.

**Edge cases and exceptions:**

- **Data disk slots.** The node plugin tells the scheduler how many disks each node can attach. The scheduler then refuses to place more pods with disks on it. Pods stay `Pending` with a "max volume count" message, even with free CPU. For stateful pools, choose VM sizes with enough data disk slots (check the VM size's limits).
- **A node that died instead of being drained.** Kubernetes can't confirm that the disk is unmounted, so it waits before it forces the detach. If you know the VM is really gone, the `node.kubernetes.io/out-of-service` taint (a mark on the node) tells Kubernetes it may detach volumes and continue. Check how your AKS version behaves before you rely on it.

### StatefulSet guarantees: a name, an order and a volume each

A Deployment treats its pods as all the same. They get random names (`basket-api-7c9d8-x2kq4`) and start in any order. If they share a claim, they all mount the same volume. A **StatefulSet** makes three promises that a Deployment does not.

**In plain English:** a StatefulSet is for pods that are *not* all the same. Each pod has a fixed name, its own disk and a place in the order. Kubernetes never runs two copies of the same one.

**The everyday analogy:** a cricket batting order. Each player has a number, their own kit bag and a fixed place in the order. Number 3 does not walk out before number 2 is in. If number 3 is injured, the replacement wears number 3 and carries number 3's bag. There are never two number 3s on the field.

**1. Fixed identity.** Pods are named `<statefulset>-<ordinal>` (ordinal means its number): `search-0`, `search-1`, `search-2`. With a **headless Service** (one with `clusterIP: None`), each pod gets its own DNS name, such as `search-1.search-headless.catalog.svc.cluster.local`. When `search-1` is moved, the new pod is also `search-1`, with the same DNS name and volume. Cluster software that lists its members by name (OpenSearch seed hosts, RabbitMQ peer discovery, Kafka broker IDs) depends on this.

**2. Its own storage for each pod.** A StatefulSet has `volumeClaimTemplates`. For each number, the controller creates a claim named `<template>-<statefulset>-<ordinal>`, such as `data-search-1`. That claim is always mounted by the pod with that number. Scaling down from three to two **does not delete** `data-search-2` by default, and scaling up again attaches it again. The `persistentVolumeClaimRetentionPolicy` field lets you choose `Retain` or `Delete` for two cases: when the StatefulSet is deleted (`whenDeleted`) and when it is scaled down (`whenScaled`). The default for both is `Retain`, which is what you want for important data.

**3. Changes in order, one at a time.** With the default `podManagementPolicy: OrderedReady`, pods are created in order 0, 1, 2. Each waits until the one before is Running and Ready.

They are removed in reverse order. Rolling updates go from the highest number down, one pod at a time, waiting for readiness. A `partition` in the update strategy updates only pods with that number or higher, which is a built-in canary for stateful software.

`podManagementPolicy: Parallel` removes the order for start-up and scaling. This is usually right for systems like OpenSearch whose members find each other anyway.

There is a fourth, less visible promise that explains much confusing behaviour: **at most one pod per identity**.

- The controller does not create a new `search-1` until the old `search-1` is confirmed deleted.
- If a node can't be reached (not drained), the old pod stays in `Terminating`, because the API server can't confirm it has stopped. The StatefulSet waits.
- This stops two copies writing the same data, which for a database is much worse than downtime.
- So force deleting a stuck stateful pod (`--grace-period=0 --force`) should be a careful decision, not a habit. You are telling Kubernetes "I promise the old one is dead".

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

It is just as important to know what a StatefulSet does **not** do:

- It does not copy your data. Three pods have three separate disks. Copying data is the application's job (OpenSearch replicas, PostgreSQL streaming replication, RabbitMQ quorum queues).
- It does not back anything up.
- It does not move a zone-bound disk to another zone.
- It does not let you change `volumeClaimTemplates` on an existing StatefulSet. The field can't change. To change the storage class or size in the template, delete the StatefulSet with `--cascade=orphan`. This keeps the pods and claims running. Then create it again, and resize or move each claim by hand.

#### Worked example: scale down, scale up

The search team scales `search` from 3 to 2 for a quiet January, then back to 3 in March:

1. **Scale to 2.** `search-2` stops (highest number first). `data-search-2` stays, because `whenScaled: Retain`. Its disk is still billed.
2. **January.** OpenSearch copies `search-2`'s shards onto the other two.
3. **Scale to 3.** A new `search-2` starts, mounts the *same* `data-search-2` and finds shards that are two months old. OpenSearch throws away what it no longer needs and copies in new data. This works because OpenSearch tracks shard versions. A simple app would happily serve data that is two months old.

> **Boundary check:** a fixed identity helps only software that knows how to use it. The StatefulSet gives back the old disk exactly. The application decides whether old data on it is useful, harmful or ignored.

**Edge cases and exceptions:**

- **A broken rollout with `OrderedReady`.** If a new version never becomes Ready, the rollout stops at that pod and waits forever. Going back to the old template is not enough. You must also delete the stuck pod, so it is created again from the old settings.

> **Mini-challenge:** the node that hosts `rabbitmq-0` loses its network. The pod shows `Terminating` for ten minutes and nothing replaces it. An engineer asks: "Why doesn't Kubernetes just start another `rabbitmq-0` somewhere else, like a Deployment would?"
>
> <details><summary>Answer</summary>
>
> Because it can't prove that the old one has stopped. The node may be cut off from the API server but still running the pod and writing to the disk. Two `rabbitmq-0` pods writing the same data is split brain (two copies both think they are in charge). This is much worse than downtime. A Deployment would start a replacement at once, because its pods are all the same. The StatefulSet waits until the node is confirmed gone, or until someone force deletes the pod and accepts the risk. The general problem is covered in [Failover and split brain, in brief](#sd-replication-sharding/h-failover-and-split-brain-in-brief).
>
> </details>

### What a drain does to a stateful pod

A node image upgrade drains each node. For a stateful pod, a drain is a short trip with several steps and two Azure calls in the middle.

**In plain English:** a drain asks every pod to leave a node so the node can be replaced. For a stateful pod, this means shutting down cleanly, removing its disk, and attaching it to another machine.

**The everyday analogy:** moving hospital patients out of a ward for a deep clean. You move one patient at a time, with their records. You don't move the next one until the first is settled and stable in the new bed. A PDB is the senior nurse who says "no more than one patient moving at once".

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

*A clean drain moves the disk with the pod. Every step between eviction and start is downtime for that copy.*

Three controls make this safe:

- **A PodDisruptionBudget (PDB).** The eviction API (the request to remove a pod) refuses if it would break the budget. For a search cluster with three copies, `maxUnavailable: 1` means a drain waits instead of stopping two copies at once. Without a PDB, a drain can remove every copy on a node at once, and the upgrade can drain the next node before the first copy is back.
- **A shutdown that the application understands.** `terminationGracePeriodSeconds` must be long enough for the software to save its data and leave its cluster cleanly. OpenSearch and RabbitMQ both need more than the default 30 seconds under load. Chapter 3 covers the shutdown steps in detail.
- **Readiness that means "joined again".** The rollout and the next drain step wait for readiness. If the probe only checks that the HTTP port is open, the next node may be drained while the cluster is still copying shards. A better probe checks the application's own health (for OpenSearch, that the node has joined the cluster).

> **Watch out!** AKS's node upgrade respects PDBs, but it will not wait forever. If a PDB can never be met (for example `minAvailable: 3` on a StatefulSet with three copies), the drain is blocked and the upgrade fails or times out. Check the current AKS docs for the drain timeout and the "undrainable node" behaviour on your version. A PDB that allows no disruption is not safety. It blocks the upgrade.

**Edge cases and exceptions:**

- **A PDB that protects nothing.** CloudCart's `rabbitmq` had one copy. Any PDB that lets an upgrade happen must let that one pod leave. So with one copy, a PDB can only choose between "downtime" and "blocked upgrade". The fix is more copies, not a cleverer PDB.
- **Unhealthy pods can also block evictions.** By default, a pod that runs but is not Ready still counts against the budget. On current Kubernetes versions, `unhealthyPodEvictionPolicy: AlwaysAllow` on the PDB lets a drain remove pods that are already broken. Check that your version supports it.

> **Boundary check:** a PDB controls only *voluntary* evictions through the eviction API. A node crash, a kernel panic, an out-of-memory kill or a zone outage ignores it completely. It is a promise about maintenance, not about failure. The full details are in [PodDisruptionBudgets: how many may leave at once](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once).

### Azure Disks: fast, single-writer, and zonal unless you pay for ZRS

An **Azure managed disk** is block storage. The node sees it as a raw device (`/dev/sdc`), formats it with ext4 or xfs, and mounts it. So it is fast and behaves like a normal Linux disk (POSIX), with real `fsync`, which databases need.

It also means one writer at a time. The access mode is **ReadWriteOnce** (one node) or, better, **ReadWriteOncePod** (one pod, enforced by Kubernetes).

Shared disks (`maxShares`) do exist. They give the same raw disk to several VMs. The coordination is left to special cluster software, such as a clustered filesystem. They are not a way to get ReadWriteMany for normal apps.

**In plain English:** an Azure Disk is a hard drive plugged into one VM at a time. You choose how many copies Azure keeps (in one zone or several) and how fast it is.

**The everyday analogy:** a private garage. It is quick to reach and only yours, but only one person has the key. An LRS garage is on one street: if you move across town, it does not come with you. ZRS is the same garage with a branch in every district.

Read the third column first. On that Saturday, it decided everything:

| Option | Redundancy | Pinned to a zone? | Performance model | Notes, check the current docs |
|---|---|---|---|---|
| Standard SSD LRS | 3 copies in one datacentre | yes | tied to size tier | cheap, fine for low-I/O volumes |
| Premium SSD LRS | 3 copies in one datacentre | yes | IOPS and throughput tied to size tier | the classic choice for databases on VMs |
| Premium SSD ZRS, Standard SSD ZRS | synchronous copies across zones | no, attaches to a node in any zone | similar tiers, slightly higher write latency | removes volume node affinity conflicts |
| Premium SSD v2 | LRS | yes | IOPS, throughput and size set independently | low latency, no host caching, zonal VMs only |
| Ultra Disk | LRS | yes | highest, set independently | for very demanding I/O, more limits |

Two Azure facts are behind this table.

- **LRS** keeps three copies inside one datacentre. It survives a failed drive or rack, not a zone outage.
- **ZRS** keeps copies in three or more availability zones. The disk survives the loss of a zone and can attach to a VM in another zone.

"Three copies, and it's still not a backup?" asks Amit.

"A deleted disk is deleted in every copy," says Ritu. "That's true for both."

This is how each option answers CloudCart's problems:

- **ZRS removes the zone tie.** A ZRS disk's PV has no single zone rule, so `search-1` could have moved to the surge node in zone 1. The cost is slightly slower writes, because each write is confirmed across zones. ZRS is also not offered for every disk type in every region. For most stateful workloads with one copy, it is a good choice.
- **Premium SSD v2 fixes how speed works.** With Premium SSD v1, speed comes in size levels. To get more IOPS (reads and writes per second), you buy a bigger disk. Premium SSD v2 lets you set size, IOPS and throughput (MB per second) separately. You can change speed without downtime. It is better when a disk needs high IOPS but little space. At the time of writing it is LRS and zone-bound, has no host caching, and has limits by region and VM size. Check the current docs before you design around it.
- **Choose a disk size for the speed level you need.** On Premium SSD v1, a small disk is a slow disk. CloudCart's illustrative example: the 256 GiB search disks were in a level that limited IOPS to much less than an index merge needed. Moving to a bigger level, or to Premium SSD v2 with a set IOPS, fixed merge stalls that people had blamed on OpenSearch.

> **Interview tip:** someone may say "use ZRS so the pod can fail over to another zone". Ask what the *application* does during that failover. A ZRS disk lets one pod restart in another zone with its data. It does not give you a ready standby. For a database, that means minutes of downtime and crash recovery. A managed service with zone-redundant high availability takes seconds.

**Making a volume bigger.** If the StorageClass has `allowVolumeExpansion: true`, you can raise `spec.resources.requests.storage` on the claim. The CSI resizer then grows the Azure disk and then the filesystem. Disks only grow, never shrink.

Some disk types or sizes must be detached to resize, and some can grow while running. Check the current docs for your disk type.

> **Boundary check:** no disk type protects you from your own mistakes. LRS, ZRS and Premium SSD v2 all copy deletes, damaged data and a bad schema change at once. Copies answer "what if hardware fails?". Only snapshots and backups answer "what if *we* fail?"

**Edge cases and exceptions:**

- **`ReadWriteOnce` is per node, not per pod.** Two pods on the same node can both mount such a disk and damage it. `ReadWriteOncePod` closes this gap. Use it for every volume with one writer.
- **Growing a claim inside a StatefulSet.** If you grow each claim, the template still has the old size, so a new pod gets the small disk. To update the template, delete the set with `--cascade=orphan` and create it again.

### Azure Files: shared, flexible, and a network away

**Azure Files** is a managed file share. The node does not get a raw device. It mounts a network filesystem, so many pods on many nodes can read and write the same files at once. This is **ReadWriteMany**, and it is the reason to choose Files.

**In plain English:** Azure Files is a shared network drive. Everyone can open the same folder at once, but every read and write travels over the network to a storage service.

**The everyday analogy:** a shared filing cabinet down the corridor. Everyone can use it, which is the point. But a clerk who must walk there and back for every line in an account book gets little work done. The corridor is a network, and two clerks can edit the same file at once unless the software uses locks.

There are two protocols (ways to talk to the share):

- **SMB** (the default in `azurefile-csi`) works on Standard and Premium shares, with Linux and Windows nodes. It is flexible and well known. It also sends many small messages: opening files, locks and file information each need round trips.
- **NFS 4.1** works only on Premium (SSD) shares and only on Linux. It needs network access through a private endpoint or service endpoint (check the current docs for the exact network rules). It usually fits Linux workloads with many small files better, and its file permissions behave more like normal Linux.

Azure Files works well at CloudCart for:

- product image uploads that several `catalog-api` pods write and that a CDN (a network that serves files close to users) reads;
- a shared folder of machine learning model files that prediction pods read at start-up;
- old apps that expect a shared folder and can't be changed yet.

> **Why Azure Files, and not Blob Storage, for product images?** Several `catalog-api` pods write into one folder, and old apps expect a path. Azure Files gives them that without new code. For a new app, I'd start with Blob Storage: each image has its own URL, and a signed link opens exactly one file. **I'd change when** `catalog-api` can write through the Blob SDK and no old program needs the folder. [Duel in detail](#why-storage/h-blob-storage-or-azure-files)

It fails in exactly the case the loyalty team found. A database calls `fsync` all the time, to make each commit permanent. On a local or attached disk, `fsync` is a short trip to the disk.

On a network filesystem, each `fsync` is a network round trip to a storage service, plus the service's own saving work. Multiply that by every commit, add SMB's extra messages, and the write-ahead log becomes a queue.

Standard file shares use hard disks and have speed limits per share, which makes it worse. Premium shares help, and NFS helps more. But no network filesystem makes a transactional database commit as fast as a block disk.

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

*The positions are illustrative, not measured. Use block storage for heavy commit workloads and file shares for sharing.*

Azure Files has its own copy options (LRS, ZRS, GRS and GZRS, depending on the tier). It does not support the read-access versions RA-GRS or RA-GZRS. A ZRS file share is a reasonable way to keep a shared folder safe if a zone fails.

> **Boundary check:** ReadWriteMany means many writers *can* mount the share. It does not coordinate their writes. Two `catalog-api` pods that write the same file name at once still conflict. For example, two pods save two different pictures as `shoe.jpg`, and only one picture is left. Use unique file names, or a lock that the application understands.

**Edge cases and exceptions:**

- **SMB and Linux permissions.** On SMB, file owner and mode come from mount settings, so `chown` and `chmod` don't stay. Software that checks the permissions of its data folder, including PostgreSQL, may refuse to start. NFS behaves like a normal Linux filesystem.

> **Mini-challenge:** the loyalty team asks: "If Azure Files is too slow for PostgreSQL, what about a ZRS Premium disk? Can we put PostgreSQL on it and call it highly available?" What do you tell them?
>
> <details><summary>Answer</summary>
>
> A ZRS disk gives you *storage that survives a zone failure*, not a *highly available database*. If the pod's zone fails, Kubernetes can restart the pod in another zone and attach the same disk. But PostgreSQL then runs crash recovery and clients must connect again. All of it depends on spare space, a working cluster and someone's runbook. You still own backups, point-in-time restore (go back to an exact time), small version updates, failover tests and monitoring. Azure Database for PostgreSQL flexible server with zone-redundant high availability gives you a standby in another zone, managed failover and automatic backups with point-in-time restore. For a system of record (the main official data), that is the answer, unless you have a strong reason to run it yourself.
>
> </details>

### Azure Container Storage: volumes as a platform service

**Azure Container Storage** is Microsoft's storage management layer for AKS, built for Kubernetes. It does not create one Azure disk per claim through the CSI driver. Instead, it manages pools of storage from the Kubernetes side.

Its main use is **local NVMe** (very fast drives inside the VM) on storage-focused VM sizes. This gives very low delay and very high IOPS from the node itself.

**In plain English:** it lets claims use the very fast drives built into some VMs. The problem is that those drives belong to the VM, so the data is lost when the VM is gone.

Be careful with any claim about it, because what it covers has changed between versions. Earlier versions also pooled Azure Disks and Azure Elastic SAN behind Kubernetes storage classes. Newer versions focus on local NVMe and temporary disks.

Prices and support have also changed. **Check the current docs for which storage types, features and prices the current version supports before you design around it.**

"Those are the fastest drives here," says Divya. "Can our database have them?"

"Yes," says Ritu. "Until the next upgrade."

The design rule is the same in every version: **local NVMe is temporary.** Its data lives on the VM. It is lost when the VM is stopped and released, replaced in an upgrade, or moved by Azure. That is fine, and very good, for:

- caches and temporary space for batch jobs;
- search or analytics copies that can be rebuilt from copies on other nodes;
- databases that copy data themselves, at once, across nodes and zones, run by a team that knows how to rebuild a copy.

It must never hold the only copy of anything.

> **Boundary check:** an upgrade replaces every node. So with local NVMe, every node image upgrade fully rebuilds every copy, one node at a time. If your software needs an hour to rebuild a copy and you have twelve nodes, your upgrade takes at least twelve hours.

### Snapshots: a photo of the disk

Kubernetes describes disk snapshots with three objects from the external snapshotter:

- a **VolumeSnapshotClass** (which driver and which options);
- a **VolumeSnapshot** (a request in a namespace: "snapshot claim `data-search-1`");
- a **VolumeSnapshotContent** (the real Azure snapshot, for the whole cluster, like a PV).

To restore, you create a new claim with a `dataSource` that points to the snapshot. The CSI driver creates a new disk from it.

**In plain English:** a snapshot saves a copy of a disk at one moment, at low cost, so you can make a new disk from it later. It is the "undo" button for a volume.

On AKS, the Azure Disk CSI driver creates Azure **incremental snapshots**. They store only the blocks that changed since the last snapshot. Remember two things:

- **Snapshots are crash-consistent.** It is like the power being cut at that moment. Most databases and search engines can recover from that, but unfinished work may be lost and recovery takes time. To get a clean copy, stop or flush writes first. OpenSearch has its own snapshot API that saves to a store such as Blob Storage, which is usually better for an index.
- **A snapshot is not stored elsewhere.** By default it is in the same subscription and region as the disk. Anyone who can delete the resource group can delete the snapshots too. That is why backup vaults exist.

#### Worked example: a snapshot before every upgrade

After month 6, the upgrade pipeline takes a snapshot of each `search` claim before it drains the pool. This is how you restore `search-1` from one:

1. Scale `search` to one copy, so `search-1` stops. Then delete `data-search-1` on purpose. Its PV is `Retain`, so the old disk stays as a backup plan.
2. Create `data-search-1` again with a `dataSource` that points to `data-search-1-before-upgrade`. It must be at least 512 GiB (a restore can't be smaller than the source).
3. Scale back to three. The disk is created from the snapshot in the zone where `search-1` is placed (a snapshot is not tied to one zone; check the current docs). OpenSearch then catches up from the other copies.

**Edge cases and exceptions:**

- **Several volumes, several moments.** Snapshots of three claims are taken a few seconds apart, not at one instant. Software may need all volumes from the same moment. Then use its own backup, or look at volume group snapshots. These are beta, a test stage, at the time of writing; check the current docs.
- **`deletionPolicy: Delete` on the snapshot class.** Then deleting the namespace also deletes the Azure snapshots. CloudCart's class uses `Retain` for this reason.

> **Boundary check:** a snapshot restores a whole disk to one moment. It can't give you "the database as it was at 14:32" unless a snapshot was taken at 14:32. Point-in-time recovery needs the database's log-based backups.

### Azure Backup for AKS: cluster state and volumes together

**Azure Backup for AKS** backs up both the Kubernetes objects (Deployments, ConfigMaps, claims and so on, filtered by namespace or label) and the CSI disk volumes. It uses:

- a **Backup vault** (the place that manages backups);
- a **backup extension** installed in the cluster;
- **trusted access** between the vault and the cluster.

Volume backups are disk snapshots. Object backups are written to a blob container in a storage account that you provide. You can restore to the same cluster or another one, and into different namespaces if you want.

**In plain English:** it saves both parts of an app, the YAML that describes it and the disks it writes to. So you can put everything back after a deletion.

**The everyday analogy:** movers who photograph each room before packing. The boxes are the disks, and the photos are the Kubernetes objects. If you unpack without the photos, the furniture goes into the wrong rooms.

Its features have grown over time. Check the current docs for:

- which volume types it supports (Azure Disk CSI has been supported for a long time; Azure Files support has differed);
- whether a **vault tier** (copies kept in the vault, not only snapshots in your subscription) and restore to another region are available in your region;
- how long copies can be kept, and the price.

Use it by default for "restore this namespace, with its disks, after someone deletes it". Use the application's own backups by default for "restore this database to 14:32 yesterday".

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

*Azure Backup for AKS: objects go to blob storage and volumes go to snapshots, and both can be restored together. Check the current docs for vault tier and cross-region support.*

The open-source option is **Velero**. It does the same job with your own settings and storage. Microsoft's backup extension is also based on Velero ideas. Choose one and test restores every three months. A backup that you have never restored is only a hope.

> **Boundary check:** a cluster backup holds only what Kubernetes knows. Secrets in Key Vault, DNS records, managed databases, role assignments and the cluster's own settings are outside it. A practice restore into an empty cluster quickly shows what is missing. For example, the app is back with all its disks, but its DNS name still points to the old cluster.

> **Mini-challenge:** someone runs `kubectl delete namespace catalog` by mistake. CloudCart has nightly Azure Backup for AKS and `Retain` on every PV. Which one gets `search` back faster, and why would you use the other at all?
>
> <details><summary>Answer</summary>
>
> The backup restore. In one action it creates the StatefulSet, Services, PDB and claims *and* the disks again, as they were last night. The kept PVs have newer data. But re-linking three of them by hand and writing the deleted objects again takes longer and is easy to get wrong. Use the kept disks when last night's data is not good enough, and the backup when speed matters.
>
> </details>

> 🔗 **Deep dive:** [Azure Backup vs Azure Site Recovery](#az-bcdr/h-azure-backup-vs-azure-site-recovery) covers the difference between these two services. It also covers vault types, immutability (copies that can't be changed) and restore to another region. "DR is a data problem first" is true here too (DR means disaster recovery). See [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first).

### When disk work slows the whole node

A disk has a limit on operations per second (**IOPS**) and on data per second. Everything on that disk shares the limit. When it's full, work that looks unrelated waits too.

**An everyday example:** one narrow stairway serves the whole building. A family moving furniture slows everyone, even people who carry nothing.

On an AKS node, the operating system disk holds container images, logs and temporary `emptyDir` files. In a busy hour, new pods pull images while old pods write many logs. If the disk reaches its limit, the kubelet and container runtime respond slowly. The node can even show `NotReady`.

Search engines are a second case. They write new files and later **merge** them in the background. Updates and large reloads cause much merging, which uses disk work that live searches need.

This table gives a first response for each sign.

| Sign | What to do |
|---|---|
| OS disk at its IOPS limit | Consider ephemeral OS disks (kept on the VM itself), or a larger VM size |
| Heavy logging | Lower the log level and limit log size |
| Large or many images | Make images smaller; pull them before the busy time |
| Reloads slow live search | Load at a quiet time, limit the load speed, or build the index on separate nodes |

The VM size has its own disk limit too. A faster disk doesn't help if the VM can't use it. Watch disk latency and the used share of both limits, not only CPU and memory.

**The mistake people make:** adding pods. More pods mean more image pulls and more logs on the same kind of disk.

## Boundaries, trade-offs and anti-patterns

Running data on Kubernetes is possible. Ask first who gets up at 3 a.m. when it breaks.

**Think of it like this:** keeping a pet needs someone who feeds it every day. A database in the cluster needs the same steady care.

> [!CAUTION]
> Never delete a PVC just to unstick a pod. With a delete reclaim policy, the data goes with it.

### When to use it

Run a StatefulSet with persistent volumes on AKS only when **all** of these are true:

- **No managed Azure service fits**, or the managed service lacks something you really need (a specific search engine, an extension, a version).
- **The software copies its own data**, or the data can be rebuilt from another source in an acceptable time. A search index rebuilt from the catalog database fits well. The only copy of the orders table does not.
- **Your team has run it before**, ideally with a mature **operator** (a controller that knows how to run the software: scaling, upgrades, failover, backups). Examples are Strimzi for Kafka, the OpenSearch operator, CloudNativePG for PostgreSQL and the RabbitMQ Cluster Operator. An operator is the difference between "we run a StatefulSet" and "we run a database".
- **You have written down the recovery steps**, tested them, and know how long recovery takes.

This is CloudCart's list of what stays after month 6:

| Workload | Why it stays on AKS | How it's made safe |
|---|---|---|
| `search` (OpenSearch) | no managed service they wanted; can be rebuilt | copies spread by zone, ZRS disks, `Retain`, nightly OpenSearch snapshots to Blob Storage |
| Redis for rate limit counters | can be lost, needs low delay, cheap | `emptyDir`, no saving to disk on purpose, written down as disposable |
| batch temporary space | fast temporary files for image processing | `emptyDir` or local NVMe, never the only copy |
| an internal cache of build files | can be rebuilt, saves outbound traffic cost | Standard SSD, `Delete` is acceptable |

> 🔗 **Deep dive:** you may really need Kafka itself, not a Kafka-compatible service. The AKS method with Strimzi is in [Self-hosted on AKS with Strimzi: topics and brokers as code](#messaging-kafka/h-8-self-hosted-on-aks-with-strimzi-topics-and-brokers-as-code).

### When NOT to use it

**By default, don't run your system-of-record databases on AKS.** Use the managed services. These are Azure Database for PostgreSQL flexible server, Azure SQL Database, Azure SQL Managed Instance or Cosmos DB. Without any YAML from you, they give you:

- zone-redundant high availability (a copy in another zone) with managed failover;
- automatic backups with point-in-time restore, and options for backups in another region;
- small version updates in maintenance times that you choose;
- storage that grows, speed you can change, and monitoring that understands the database;
- Entra sign-in, private endpoints and auditing (records of who did what).

To build the same on AKS, you need:

- an operator, a backup pipeline and restore practice;
- an upgrade process, zone-aware placement and alerts;
- someone on call who understands the database at 3 a.m.

That is a product, not a pod. The Databases in Depth track explains what the database engines do inside, starting from [The ShopScale story and cross-link map](#db-story). Connection pooling (sharing connections) matters as soon as hundreds of pods connect to one database.

It is covered in [Chapter 6 · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale). Moving a database from the cluster to a managed one without downtime is covered in [Chapter 10 · Zero-downtime cross-engine and cloud migrations](#db-cloud-migrations).

**Don't run a message broker on AKS when Service Bus is enough.** CloudCart had RabbitMQ because a contractor knew it, not because anything needed it. What `order-worker` really needed was a queue that keeps messages safely. It needed retries and dead-lettering (a place for messages that keep failing). It needed sessions to keep each customer's messages in order, and delayed delivery.

Service Bus does all of this as a managed service, and CloudCart already used it for the `orders` queue.

| Need | RabbitMQ on AKS | Azure Service Bus |
|---|---|---|
| Durability | quorum queues on persistent volumes, which you set up and run | built in |
| Zone resilience | three or more copies spread across zones, plus disks | built in; check the tier's zone support in the current docs |
| Dead-lettering and retries | dead letter exchanges and time limit (TTL) tricks that you set up | built in, per queue and subscription |
| Ordering per key | single active consumer or consistent-hash exchanges | sessions |
| Upgrades and patching | your job, restarting a quorum cluster one server at a time | Microsoft's job |
| Identity | users, vhosts and permissions, or an OAuth 2.0 plugin | Entra ID and managed or workload identity |
| Flexible routing, AMQP 0-9-1 ecosystem, plugins | strong | topics and filters cover most cases |
| Cost model | nodes, disks and your time | by tier and usage |

"But RabbitMQ is free," says Vikram.

"The software is," says Ritu. "Look at the last row: nodes, disks and our time."

RabbitMQ is still a good choice in some cases. You may need its routing rules, or already have AMQP 0-9-1 systems (AMQP is a message protocol). You may need the same thing in your own datacentre, or need a plugin.

If you choose it, set it up properly: quorum queues (copied queues), saving to disk, three copies spread across zones, a PDB and the RabbitMQ Cluster Operator. CloudCart moved the "points earned" and "shipping email" flows to two new Service Bus queues in two sprints, then deleted the RabbitMQ StatefulSet.

> **Mini-challenge:** a team wants a Redis StatefulSet that saves to a Premium disk (AOF, a log of every write) to hold shopping baskets "so they survive restarts". Keep it, move it, or make it disposable?
>
> <details><summary>Answer</summary>
>
> Baskets are customer data, so they are not disposable. One Redis pod on one disk is a single point of failure that nobody on call knows how to run. Move them to the managed Azure Cache for Redis that the basket service already uses. Redis inside the cluster stays only where it is written down that losing everything is fine, such as the rate limit counters.
>
> </details>

> 🔗 **Deep dive:** the full comparison is in the Messaging track. Start with [Question zero: do you need a broker at all?](#messaging-choosing/h-question-zero-do-you-need-a-broker-at-all) and [The side-by-side table](#messaging-choosing/h-the-side-by-side-table) in [Chapter 7 · Choosing a broker](#messaging-choosing). When RabbitMQ is and isn't the right choice is in [When RabbitMQ is the right call](#messaging-rabbitmq/h-when-rabbitmq-is-the-right-call) and [When it isn't](#messaging-rabbitmq/h-when-it-isn-t). Durability settings are in [Durability is three switches, not one](#messaging-rabbitmq/h-durability-is-three-switches-not-one).

**Don't use Azure Files for databases, write-ahead logs or anything that calls `fsync` on every write.** Use it for sharing files.

**Don't use `hostPath` for data.** It belongs to a node that AKS will replace at the next upgrade, and it is a security risk.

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

*The top-left corner caused most of the month 6 surprises: data that can't be replaced, run by a team that had never run that software.*

### Hard boundaries and costs

| Boundary | What it means in practice |
|---|---|
| LRS disks are zonal | A pod that uses one can only run in that zone. Plan space in each zone or use ZRS. |
| One writer per Azure disk | ReadWriteOnce or ReadWriteOncePod. Shared disks need cluster-aware software. |
| Data disks per VM | Each VM size has a maximum number of data disks. Pools full of StatefulSet pods can reach it before CPU. Check the VM size's limits. |
| Attach and detach take time | Usually tens of seconds, sometimes minutes, and longer after a sudden node failure. This is part of every stateful pod move. |
| Premium SSD v1 performance follows size | A small disk is a slow disk. Premium SSD v2 sets them separately, with its own limits. |
| Volumes only grow | You can make a claim bigger, never smaller. To shrink, you need a new volume and a data copy. |
| `volumeClaimTemplates` is immutable | To change the class or size template, delete the StatefulSet with orphan, create it again, then move the claims. |
| `Retain` keeps billing | A kept or unused disk costs the same as an attached one until someone deletes it. |
| Snapshots are crash-consistent | Use the application's own backup for clean transaction copies and point-in-time restore. |
| Azure Files is a network filesystem | Every `fsync` is a network round trip, and Standard shares have limits per share. |
| Local NVMe is ephemeral | Lost when the VM is replaced or released. Never the only copy. |

These are the bad habits, in one list:

- **"StatefulSet means durable."** It means a fixed name. Check that every copy has a claim and that the software is set to save to disk.
- **"Delete the PVC to unstick the pod."** With `Delete`, this deletes the data. The right runbook answer: find out *why* it is Pending, then add space in the disk's zone.
- **"LRS is three copies, so it's backed up."** Three copies of a deleted disk is zero copies.
- **"Use Azure Files so it can move between zones."** Use ZRS disks for that.
- **"Zero replicas makes the reindex faster."** It also makes every shard a single point of failure. Set replicas back as part of the job.
- **"One PDB per StatefulSet, `minAvailable` equal to replicas."** That blocks every upgrade.
- **Helm chart default settings in production.** Read the storage, replica and storage class settings of every stateful chart before it reaches production.

## AKS vs Azure Container Apps lens

Azure Container Apps has a clear view on data: **it does not want your app to keep any.** It has no StatefulSets and no volume claims. It has no lasting block disks for each copy. It offers this:

**The everyday analogy:** a serviced apartment. You get a wardrobe for the week and a shared laundry, but you can't install your own water heater.

- **Ephemeral (temporary) storage** for each replica (copy), which lasts only as long as the replica, for temporary files.
- **Azure Files mounts**, set up for the whole environment and mounted into apps, for shared files. SMB has been available for a long time. Check the current docs for NFS support and what it needs.
- **Managed services for everything else**, reached with managed identity: Azure Database for PostgreSQL, Azure SQL, Cosmos DB, Service Bus, Blob Storage and Azure Cache for Redis.

| Concern | AKS | Azure Container Apps |
|---|---|---|
| Per-replica persistent block disk | yes, StatefulSet with `volumeClaimTemplates` | no |
| Shared file storage | Azure Files CSI, SMB or NFS | Azure Files mounts at environment level |
| Stable replica identity and DNS | yes, headless Service plus StatefulSet | no, replicas are anonymous |
| Zone-aware disk placement and spread | yours to design | not applicable |
| Snapshots and volume backup | VolumeSnapshots, Azure Backup for AKS | back up the managed services and file shares instead |
| Running a database or broker in the platform | possible, with operators and effort | not a supported pattern |

On ACA you lose the *option* to run a search engine, broker or database next to your apps. You gain that nobody on the team can do it by accident. For Divya's loyalty team this is good: they had already shown that they did not want to own PostgreSQL in the cluster.

Their rules engine moved to Azure Database for PostgreSQL flexible server. In month 10, the team's services were among the first chosen for ACA. Vikram's full AKS against ACA debate is in [Chapter 11 · When AKS beats Azure Container Apps, and when it doesn't](#k8s-aks-vs-aca).

The basics of each platform are in [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) and [4. Azure Kubernetes Service: owning the building](#services-compute/h-4-azure-kubernetes-service-aks-owning-the-building).

> **Interview tip:** "Can I run a StatefulSet on Container Apps?" is a good question. A strong answer is: "No, and that is on purpose. If the workload really needs its own disk per copy and a fixed identity, it belongs on AKS, or better, on a managed service. If it only needs shared files, Azure Files mounts work on both."

> **Boundary check:** ACA's temporary storage belongs to one replica and disappears with it, like an `emptyDir`. Anything written there is gone when the app scales down. If a workload needs that data to stay, it is not ready for ACA.

## Production YAML and commands

In each file, look for the one line that would have changed that Saturday night.

> [!IMPORTANT]
> A snapshot is not a backup until it is stored elsewhere and you have restored one.

Everything below comes from CloudCart's month 6 fix. Names match the rest of the track: cluster `aks-cloudcart-prod-uks`, registry `crcloudcart`, namespaces `catalog` and `platform`.

### 1. StorageClasses the platform team owns

CloudCart stops using built-in classes for anything stateful and offers three of its own. App teams choose by name, and each name says what it promises.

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
              command: ["sh", "-c", "curl -sf 'localhost:9200/_cluster/health?local=true' | grep -Eq '\"status\":\"(green|yellow)\"'"]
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

Notes on these choices:

- **ZRS plus one copy per zone** gives two layers of safety. The application survives the loss of a zone because copies are spread. A stuck copy can move zones because its disk is not tied to one.
- **The readiness probe checks that the node is in the cluster**, so the next drain step waits until the node has joined again. Liveness checks only the local process, as Chapter 3 taught.
- **`fsGroupChangePolicy: OnRootMismatch`** stops Kubernetes from changing the group of every file on a 512 GiB volume at every start, which can add minutes to a pod move.
- **OpenSearch's own vm settings** (such as `vm.max_map_count`) are set on the node by the platform team. They are not set by a privileged init container in every pod. (That is a start-up helper with high rights.) Chapter 8 explains why privileged init containers are a security problem.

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

After the incident, this was added in bold as the runbook's first line: **"A Pending stateful pod is a capacity problem. Never delete its PVC. Page the platform on-call."**

> **Mini-challenge:** a team copies `cc-files-nfs-shared`, changes the provisioner to `disk.csi.azure.com` and `skuName` to `Premium_LRS`, and keeps everything else. What goes wrong first?
>
> <details><summary>Answer</summary>
>
> `volumeBindingMode: Immediate`. This is right for file shares, which are not tied to a zone. For an LRS disk, it creates the disk before the scheduler has chosen a node, maybe in a zone where the pod can't run. The `protocol: nfs` setting and the `nconnect` mount option also make no sense for a block disk. Copy the disk class, not the file class.
>
> </details>

### 5. Bicep: the loyalty database, moved out of the cluster

The loyalty team's PostgreSQL moved to Azure Database for PostgreSQL flexible server. It has zone-redundant high availability, Entra-only sign-in and private networking. This shows the shape only. Check the current API version and property names before you use it.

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

The pods connect to it with Microsoft Entra Workload ID, which Chapter 8 sets up. So there is no password in a Secret or a Key Vault. Private networking and DNS for the server follow [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16).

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

*Three stateful workloads and three different answers. Only one stayed in the cluster.*

### Production checklist

"Seventeen points," says Vikram. "Which one can we do today?"

"The last one," says Kiran. "It's one line."

- [ ] Every stateful workload is listed with its source of truth, recovery steps, recovery time and owner.
- [ ] No system-of-record database or broker runs in the cluster without a written exception and an operator.
- [ ] The platform team owns StorageClasses with clear names. Built-in classes are not used for stateful workloads.
- [ ] Every class for important data has `reclaimPolicy: Retain`, and existing PVs have been changed to match.
- [ ] Disk classes use `WaitForFirstConsumer`.
- [ ] Stateful pods can move between zones (ZRS), or each zone has spare space (one pool per zone, or extra room).
- [ ] StatefulSets spread copies across zones with `topologySpreadConstraints`.
- [ ] Every StatefulSet has a PDB that allows exactly the disruption the software can accept, never zero.
- [ ] Readiness probes check that the copy has joined its cluster again. Liveness checks only the process.
- [ ] `terminationGracePeriodSeconds` is long enough for a clean shutdown under load.
- [ ] Volumes with one writer use access mode `ReadWriteOncePod`.
- [ ] Helm chart storage, replica and storage class settings are reviewed before production.
- [ ] Snapshots or Azure Backup for AKS are scheduled, and a restore has been tested this quarter.
- [ ] Application backups exist where point-in-time recovery matters.
- [ ] A weekly job lists unused disks and released PVs, and someone owns removing them.
- [ ] No database writes to Azure Files, and no data lives in `hostPath`.
- [ ] The runbook says "never delete a PVC to unstick a pod" in bold.

## War stories

In all three stories, a careful team does something sensible. Look for the one thing that nobody checked.

> **War story:** *The disks that outlived the project.* A retailer switched to `Retain`. Some months later, a finance review found about 140 unused Premium disks in a node resource group. They came from test environments that had been deleted with `kubectl delete namespace`. `Retain` had done its job: nothing was lost. Nobody had done the other half of the job: nothing was cleaned up. The bill was a few thousand pounds a month (illustrative). **Lesson:** `Retain` and a check for unused disks are one control, not two. Tag disks with the namespace and claim. (The CSI driver can add tags through StorageClass settings; check the docs.) Report unused disks weekly, and delete them after an agreed waiting time.

> **War story:** *The zone outage that wasn't an outage, then was.* A team ran their own database as a StatefulSet with one copy on an LRS disk in zone 1. During a problem in that zone, the node became unreachable. The pod stayed in `Terminating`, and the StatefulSet rightly refused to start a second copy. The team did a force delete. Even then, the new pod could not be placed anywhere else, because the disk was in the failed zone. The database was down as long as the zone was. **Lesson:** one copy on a zone-bound disk is only as available as that zone. This is true whatever the cluster's SLA (uptime promise) says. Use copies spread across zones, a ZRS disk, or a managed service with zone-redundant HA.

> **War story:** *The template that wouldn't change.* A team needed bigger, faster disks for a StatefulSet and edited `volumeClaimTemplates` in the Helm values. The upgrade failed: `spec: Forbidden: updates to statefulset spec for fields other than ... are forbidden`. A colleague "fixed" it by deleting the StatefulSet and installing it again. The chart was set to delete PVCs with the set, so the claims were deleted too. **Lesson:** to resize existing claims, edit each PVC (with `allowVolumeExpansion`). To change the template, use `kubectl delete statefulset --cascade=orphan` and then create it again, so pods and claims are not touched. Practise on a copy first.

## Interview corner

These questions are about pods that can't move and data that must survive. Think about zones first.

**Q1. A StatefulSet pod is stuck in Pending after a node drain with "volume node affinity conflict". What's happening and what do you do?**

The pod's PersistentVolume is an LRS Azure Disk. It lives in one zone, and the PV has a node affinity rule for that zone. The scheduler can only place the pod on a node in that zone, and no node there has enough free capacity.

I would confirm with `kubectl describe pod` and the PV's node affinity. Then I would add capacity in that zone (scale that zone's pool, or let the autoscaler or NAP add a node there). I would never delete the claim to unstick it, because the default `Delete` reclaim policy then deletes the disk.

For the longer term: use ZRS disks so the pod is not tied to a zone. Keep spare capacity or one pool per zone. Spread copies across zones, and add a PDB. There is more on this in [Interview bank · Tier 2, CNI, Gateway API, Workload ID, KEDA and GitOps](#k8s-interview-tier2).

**Q2. What does `volumeBindingMode: WaitForFirstConsumer` do, and why does it matter on Azure?**

It waits to create the volume until a pod that uses the claim is scheduled. The scheduler picks the node first, looking at resources, affinity and spread rules. Then the CSI driver creates the disk in that node's zone.

With `Immediate`, the disk is created first, maybe in a zone where the pod can't run, and the pod is stuck forever. In a cloud with zones, every zone-bound disk class should use `WaitForFirstConsumer`.

**Q3. Should we run PostgreSQL on AKS?**

Usually not for a system of record. Azure Database for PostgreSQL flexible server gives zone-redundant HA, automatic backups with point-in-time restore, patching and Entra sign-in as a service. On AKS you own the operator, backups, restore practice, upgrades, zone-aware placement and the 3 a.m. expert knowledge.

I would think about AKS when there is a firm need that the managed service can't meet. The team must also have run PostgreSQL before with an operator such as CloudNativePG. Whatever we choose, it never goes on Azure Files, because every `fsync` becomes a network round trip.

**Q4. What's the difference between a StatefulSet and a Deployment with a PVC?**

A Deployment's copies share one claim (this works only with ReadWriteMany storage), or you need one Deployment per volume. A StatefulSet gives each copy a fixed name and a fixed DNS entry through a headless Service. It gives each copy its own claim from `volumeClaimTemplates`. It also gives ordered rollout and a promise of at most one pod per identity.

Neither one copies data between pods or backs it up. That is the application's job, plus snapshots or Azure Backup for AKS. Tier 1 covers the basics in [Interview bank · Tier 1, containers, pods, services, probes and resources](#k8s-interview-tier1).

Disaster recovery across clusters for stateful workloads is in [Interview bank · Tier 3, forensics, zero-downtime upgrades, multi-cluster DR and AKS vs ACA](#k8s-interview-tier3).

## Check your understanding

1. A PV has `persistentVolumeReclaimPolicy: Retain` and its claim is deleted. What state is the PV in, and can a new claim use it straight away?

<details><summary>Answer</summary>

`Released`. It can't be used straight away, because it still remembers the old claim in `claimRef`. An administrator clears that field (or points it at the new claim) before it can link again.

</details>

2. What happens if a zonal disk class uses `volumeBindingMode: Immediate`?

<details><summary>Answer</summary>

The disk is created before the pod is scheduled, maybe in a zone where the pod can't run because of space or its own affinity rules. The pod can then stay `Pending` for ever.

</details>

3. You need shared folders for product images and a fast, single-writer volume for a search index. Which storage for each?

<details><summary>Answer</summary>

For the shared images: Azure Files (NFS on Premium for Linux, ideally ZRS), or Blob Storage if the app can use it. For the index: an Azure Disk, ZRS or Premium SSD v2, with `ReadWriteOncePod`.

</details>

4. A three-replica StatefulSet has a PDB with `minAvailable: 3`. What happens at the next node image upgrade?

<details><summary>Answer</summary>

Every eviction is refused, the drain is blocked, and the upgrade fails or times out. Use `maxUnavailable: 1`, which lets exactly one copy move at a time.

</details>

5. Snapshots or application backups: which one restores the loyalty database to 14:32 yesterday?

<details><summary>Answer</summary>

Application (database) backups with point-in-time restore. A disk snapshot only returns the disk to the moment when the snapshot was taken.

</details>

## Key takeaways

1. **A StatefulSet gives a fixed name, not safe data.** Only a claim from `volumeClaimTemplates`, and software set to save to disk, makes data last.
2. **Built-in classes delete the disk with the claim.** Use platform-owned classes with `Retain` for important data, change existing PVs, and clean up unused disks.
3. **LRS disks tie pods to a zone.** Plan space in each zone, use `WaitForFirstConsumer`, spread copies, and use ZRS where a pod must be able to move.
4. **Block storage for commits, file storage for sharing.** Azure Disks (and Premium SSD v2 for IOPS) for databases and logs. Azure Files for shared content.
5. **A snapshot is not a backup until it is stored elsewhere and you have restored one.** Use Azure Backup for AKS for namespaces and volumes. Use application backups for point-in-time recovery.
6. **The best stateful workload is often a managed service.** Move databases to Azure Database for PostgreSQL or Azure SQL, and queues to Service Bus. Use AKS only for the few things that really need to be there.
7. **Never delete a PVC to unstick a pod.**

## Next steps

- [Chapter 8 · Zero Trust AKS security and identity](#k8s-security)
- [Chapter 9 · Autoscaling pods, nodes and events](#k8s-autoscaling)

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
- AKS troubleshooting, node NotReady after being healthy. https://learn.microsoft.com/troubleshoot/azure/azure-kubernetes/availability-performance/node-not-ready-after-being-healthy
