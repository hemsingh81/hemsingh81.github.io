---
title: Chapter 2 · Control plane vs worker nodes: the anatomy of AKS
track: Kubernetes and AKS
date: 2026-12-02
summary: How the kube-apiserver, etcd, the scheduler and the controller manager turn a kubectl apply into a running pod through admission, watches, Raft and reconciliation loops, what the kubelet, containerd and kube-proxy do on each node, what Azure manages and what you still own, how to choose between the Free, Standard and Premium tiers and AKS Automatic, and how CloudCart separated system, app and batch node pools with taints and affinity and learned to upgrade without fear.
---

## In short

A Kubernetes cluster is two kinds of machine with one rule between them. The **control plane** stores what you *want* and works out what should happen. The **worker nodes** make it happen and report back. Nothing talks to anything except through the **API server**.

The control plane has four parts, and each has one job:

1. **kube-apiserver** is the only front door. It authenticates you, authorises you, runs **admission** (mutating, then validating), stores the result in etcd, and lets everyone else **watch** for changes. **API Priority and Fairness** (APF) stops one noisy client from starving the rest.
2. **etcd** is the cluster's memory: a small, strongly consistent key-value store that keeps its copies in agreement with the **Raft** consensus protocol.
3. **kube-scheduler** watches for pods with no node, **filters** out nodes that can't run them, **scores** the rest, and writes the winner into the pod.
4. **kube-controller-manager** runs dozens of **reconciliation loops**: each compares desired state with actual state and nudges the difference towards zero.

Each worker node runs the **kubelet** (which turns pod specs into containers through **containerd**, as you saw in [Chapter 1](#k8s-containers)), a networking agent (**kube-proxy**, or Cilium's eBPF datapath that replaces it), and the CNI plugin.

On **AKS**, Microsoft runs the control plane for you. You never see etcd or the API server's VMs. You own the nodes, what runs on them and when they're upgraded. Key facts:

- **Tiers:** Free (no SLA; best for about 10 nodes or fewer), **Standard** (financially backed uptime SLA), **Premium** (Standard plus **Long-Term Support**).
- **Versions:** Kubernetes **1.37** is the latest. AKS supports **1.35 to 1.37** (1.34 left standard support in November 2026; LTS on Premium still covers it), and the portal and CLI default to **N-1**. LTS needs Premium and explicit opt-in.
- **AKS Automatic** (GA 2025-09-16) is fixed to the Standard tier and defaults to Azure Linux, Azure CNI Overlay powered by Cilium and Node Auto Provisioning. From 1.36, new Automatic clusters default to Gateway API.
- **System node pools** run cluster-critical add-ons such as CoreDNS. Keep them separate from your apps with a taint.
- **Upgrades** are routine, not events: auto-upgrade channels, node image upgrades, surge settings, planned maintenance windows, and **Fleet Manager update runs** (GA) to roll changes through dev, staging and production in order.

> 🔗 **Deep dive:** if you want the "where should a service live?" overview first, the Services track compares hosting options in [Azure Kubernetes Service (AKS): owning the building](#services-compute/h-4-azure-kubernetes-service-aks-owning-the-building). The consensus theory behind etcd is taught in [Part D: consensus in plain English](#sd-coordination/h-part-d-consensus-in-plain-english) in the System Design track. This chapter shows how Kubernetes and AKS use it.

## The cluster crisis

### Month 1, Thursday 01:40: the batch job that took DNS with it

At 01:45 Indira's phone lights up the bedroom ceiling. The alert reads `checkout-api: 5xx rate 38%`. She opens her laptop and types `kubectl get pods -n kube-system`. Eleven seconds pass before it answers, and two lines stand out: `coredns-7d9f...  0/1  Pending`. "DNS is down," she types into the incident channel. "Not the provider's. Ours." Somewhere in the UK, buyers are watching a spinner on the payment page.

It's the end of your first month. `aks-cloudcart-prod-uks` now runs nine services. It still has the shape the contractor gave it: **one node pool**, called `nodepool1`, with six nodes, on the **Free tier**, on Kubernetes 1.35, with automatic upgrades switched off.

At 01:30 every night, a CronJob called `order-reconcile` starts. It compares the day's orders with the payment provider's settlement file. A developer on the checkout team, careful and well-meaning, set its pods' memory requests to match what he'd measured in testing: 1.5 GiB each. The job runs 40 pods in parallel to finish before the morning. At 01:30 the scheduler packs them onto the six nodes until the nodes' allocatable memory is almost fully *requested*.

Then the job starts resolving the email domain of every customer whose order needs a check: tens of thousands of DNS lookups a minute. **CoreDNS**, the cluster's DNS server, runs as two pods on the same nodes. Its cache and connection count grow, and its memory use climbs past its own small request. At the same time, the nodes' free memory drops below the kubelet's eviction threshold.

The kubelet must evict something. Its ranking rule is the surprise of the night: **pods using more memory than they requested go first; priority only orders pods within that group.** The batch pods are inside their generous requests. CoreDNS, with the highest priority class in the cluster, is over its small one. At 01:41 the kubelet evicts both CoreDNS pods.

```mermaid
timeline
  title Month 1, Thursday night, the DNS outage
  section The batch job
    01.30 : order-reconcile starts 40 pods of 1.5 GiB requests
    01.36 : DNS lookups spike, CoreDNS memory grows past its request
  section Eviction
    01.41 : Node memory pressure, kubelet evicts both CoreDNS pods
    01.41 : New CoreDNS pods Pending, no node has room for their requests
  section Impact
    01.42 : Checkout cannot resolve the payment provider, orders fail
    01.45 : Indira is paged, kubectl is slow, the API server is busy
  section Recovery
    01.49 : Scheduler preemption evicts batch pods to fit CoreDNS
    01.50 : DNS answers again, failed orders retried by order-worker
```

*Nine minutes without cluster DNS. The batch job worked perfectly. The cluster's shape let it take everything else down.*

The replacement CoreDNS pods are created at once, but they sit in `Pending`: no node has enough unrequested memory. The scheduler eventually **preempts** (evicts) lower-priority batch pods to make room, but preemption and graceful termination take minutes. For nine minutes, nothing in the cluster can resolve a name. **Indira Bhagat**, on call, is paged at 01:45 and finds `kubectl` itself sluggish.

In the review, **Sarita Paranjape** asks the question that frames this chapter: "Why were CoreDNS and a batch job competing for the same nodes at all?"

> **Mini-challenge:** suppose CoreDNS had requested 512 MiB and was using 300 MiB, so it was *under* its request. Every batch pod was under its request too, yet the node still hit memory pressure because the OS used more than AKS reserved for it. Which pods does the kubelet evict first now?
>
> <details><summary>Answer</summary>
>
> With no pod over its request, the first rule ties, so the kubelet ranks by **priority**. The batch pods have the lowest priority and go first; CoreDNS, in `system-cluster-critical`, goes last. Accurate requests are what let priority do its job. The full ranking rules are in [QoS classes: who gets evicted first](#k8s-pod-lifecycle/h-qos-classes-who-gets-evicted-first).
>
> </details>

### Thursday 09:00: "what's our SLA?"

At the morning review, **Mahesh Ranganathan** asks a simple question: "What's the uptime commitment on the cluster?" The answer is: none. The cluster is on the **Free tier**, which has no SLA and is intended for small and non-production clusters. Its API server has fewer resources than a Standard-tier one. Production has been running on a tier designed for experiments.

### Month 1, the next Tuesday: the CI script and the 429s

The following Tuesday, around 11:00, deployments start failing with `the server has received too many requests and has asked us to try again later` (HTTP 429). Engineers on the incident channel can't run `kubectl get pods`.

The cause is a helpful CI script. To show live rollout progress in pipeline logs, someone wrote a loop that runs `kubectl get pods -A -o json` every two seconds until the deployment finishes. It was copied into 30 service pipelines. On a busy morning, a dozen run at once. Each call lists *every pod in every namespace*, serialised as JSON. Add a home-grown dashboard polling events every second, and the API server spends its time answering the same expensive question over and over.

The API server *did* protect itself. **API Priority and Fairness** put the flood into a priority level, filled its queues and rejected the overflow with 429s. But nobody had told APF that the CI script was less important than humans debugging an incident, so everyone in the same priority level suffered together.

### The upgrade nobody wanted to press

The last finding is the quietest one. The cluster runs 1.35. The nodes' OS image is three months old. Every time someone suggests upgrading, the room goes quiet. Two months before you arrived, the contractor tried a node pool upgrade. It hung for an hour on one node and then failed, because a `PodDisruptionBudget` on a single-replica service said `minAvailable: 1`, so the node could never be drained. Since then, "upgrade" has meant "risk".

On Friday you draw the root causes on the whiteboard:

```mermaid
flowchart LR
  subgraph causes["What the cluster allowed"]
    C1["One node pool<br/>for everything"]
    C2["No taints,<br/>no affinity"]
    C3["Free tier,<br/>no SLA"]
    C4["No FlowSchema<br/>for CI clients"]
    C5["No upgrade<br/>practice"]
  end
  subgraph effects["What happened"]
    E1["Batch job evicted<br/>CoreDNS"]
    E2["Nine minutes<br/>without DNS"]
    E3["429s for everyone<br/>during an incident"]
    E4["Stale nodes,<br/>fear of upgrades"]
  end
  C1 --> E1
  C2 --> E1
  E1 --> E2
  C3 --> E3
  C4 --> E3
  C5 --> E4
```

*None of these is one person's mistake. Each is a default that nobody had chosen deliberately.*

The month-1 plan that comes out of it: move to the **Standard tier**; split nodes into **system**, **apps** and **batch** pools with taints; give the CI identity its own **FlowSchema**; and build an **upgrade practice** with maintenance windows, surge settings, sane PDBs and Fleet Manager update runs. To do any of that well, the team first needs to understand what's actually inside the cluster.

## Under the hood

### The anatomy in one picture

Think of the cluster as a restaurant. The **API server** is the pass, the counter where every order is written down and every dish is announced; nobody walks into the kitchen directly. **etcd** is the order book, kept in triplicate so it can't be lost. The **scheduler** is the head waiter who decides which table, or here which node, each new party sits at. The **controllers** are the managers who walk the floor comparing the order book with what's actually on the tables. The **kubelets** are the chefs at each station, and **containerd** is their stove.

On AKS, Microsoft runs the pass, the order book, the head waiter and the managers in its own subscription. You run the kitchen stations in yours.

**In plain English:** one part of the cluster remembers what you asked for and decides what should happen. The other part, the nodes, does the work. They only ever talk through one door, the API server.

Where the analogy breaks: in a real restaurant the head waiter walks to the chef and says "table six". In Kubernetes nobody walks anywhere. Each person writes on the order book and everyone else reads it, so the restaurant keeps working even when one of them goes home sick.

```mermaid
flowchart LR
  subgraph msft["Microsoft-managed control plane"]
    API["kube-apiserver"]
    ETCD["etcd<br/>Raft cluster"]
    SCH["kube-scheduler"]
    KCM["kube-controller-manager"]
    CCM["cloud-controller-manager<br/>Azure provider"]
  end
  subgraph cust["Your subscription, node resource group"]
    VNET["Virtual Network"]
    SYS["system pool VMSS<br/>CoreDNS, konnectivity, metrics-server"]
    APPS["apps pool VMSS<br/>basket-api, catalog-api"]
    LB["Load Balancer"]
  end
  ENTRA["Microsoft Entra ID"] --> API
  API <--> ETCD
  SCH --> API
  KCM --> API
  CCM --> API
  CCM --> LB
  SYS -->|"kubelet, outbound tunnel"| API
  APPS -->|"kubelet, outbound tunnel"| API
  ACR["Azure Container Registry"] --> APPS
```

*Every arrow touches the API server. The scheduler, controllers and kubelets never talk to each other or to etcd directly.*

Two AKS-specific details matter from day one:

- **The tunnel.** Nodes reach the API server outbound, over HTTPS. The API server reaches back to kubelets (for `kubectl logs`, `exec` and `port-forward`) through a tunnel that agents in `kube-system` (konnectivity) keep open from the node side. If those agents are evicted or blocked by a firewall, `kubectl logs` breaks while everything else keeps working.
- **The node resource group.** AKS puts the node VM scale sets, load balancers, public IPs and managed disks in a separate resource group, usually named `MC_...`. AKS reconciles it, so manual changes in there are overwritten or, worse, break upgrades.

#### Worked example: ten minutes without a control plane

Illustrative. Imagine the API server is unreachable from 14:00 to 14:10 on a busy weekday. What still works tells you which half does what:

| At 14:05, someone tries to... | Result | Why |
|---|---|---|
| Add an item to a basket | Works | `basket-api` pods are already running; packets don't touch the control plane |
| Restart a crashed `basket-api` container | Works | The kubelet restarts containers from the spec it already holds |
| Run `kubectl rollout restart` | Fails | Every change is a write to the API server |
| Scale out for a traffic spike | Doesn't happen | The HPA and the scheduler both work through the API server |
| Replace pods from a dead node | Doesn't happen | Nobody can mark the node unreachable or create replacements |

> **Boundary check:** "the control plane is down, but my app is fine" is only true for a steady state. The moment anything needs to *change*, you discover how much of your resilience lived in the control plane.

**Edge case: `kubectl logs` broke, nothing else did.** That's the konnectivity tunnel, not the API server. Check its pods in `kube-system` and any firewall rule on outbound traffic from the nodes.

### kube-apiserver: the only front door

The API server is a stateless REST service in front of etcd. It's the only component that reads or writes etcd. Everything else, including the scheduler and controllers, is just another client using the same API you use with `kubectl`.

#### The request pipeline

Every write passes through the same stages, in this order:

```mermaid
flowchart LR
  REQ["kubectl apply<br/>HTTPS request"] --> AUTHN["Authentication<br/>Entra token via kubelogin"]
  AUTHN --> AUTHZ["Authorisation<br/>Azure RBAC or Kubernetes RBAC"]
  AUTHZ --> APF["Priority and fairness<br/>queue or reject with 429"]
  APF --> MUT["Mutating admission<br/>defaults, webhooks, policies"]
  MUT --> SCHEMA["Schema validation"]
  SCHEMA --> VAL["Validating admission<br/>PSA, CEL policies, webhooks"]
  VAL --> STORE["Write to etcd"]
  STORE --> WATCH["Notify watchers"]
```

*Admission is the last chance to change or refuse an object. After the etcd write, the object exists and controllers start acting on it.*

**In plain English:** before the cluster stores anything, the API server checks who you are, whether you're allowed, whether there's room for you right now, tidies your request up, and checks it against the house rules. Only then does it write it down.

**The everyday analogy:** an airport. Check-in looks at your passport (authentication) and your ticket (authorisation). The queue manager sends you to the right line (priority and fairness). The desk staples a baggage tag to your case (mutating admission), and security scans it and can refuse it, but never repacks it (validating admission). Only then does your name go on the flight manifest (etcd). Where the analogy breaks: an airport checks you once per trip. The API server runs the whole pipeline on **every write**, including the ones controllers make thousands of times an hour.

- **Authentication** asks "who are you?". On CloudCart's cluster, local accounts are disabled; every human and pipeline presents a Microsoft Entra token, obtained by `kubelogin`. The API server validates it and extracts a user and groups.
- **Authorisation** asks "may you do this verb on this resource in this namespace?". AKS supports Kubernetes RBAC with Entra users and groups, or **Azure RBAC for Kubernetes authorisation**, where role assignments in Azure decide. Both are covered in [Chapter 8](#k8s-security).
- **Mutating admission** may *change* the object: add default values, inject a sidecar, add labels. It runs built-in plugins, `MutatingAdmissionPolicy` (CEL-based; check its maturity on your version), and mutating webhooks.
- **Validating admission** may only *accept or reject*. Built-in plugins such as **Pod Security Admission** (levels privileged, baseline and restricted) run here, as do CEL-based `ValidatingAdmissionPolicy` objects (GA since 1.30) and validating webhooks such as the Azure Policy add-on's Gatekeeper. The Azure side of that policy model is in [Anatomy of a policy definition](#az-governance-policy/h-anatomy-of-a-policy-definition).

> **Watch out!** A webhook with `failurePolicy: Fail` that's down blocks every matching write in the cluster, including the writes the platform needs to recover. Scope webhooks with `namespaceSelector` and exclude `kube-system`, give them several replicas on the system pool, and set short timeouts. This is one of the most common ways teams break their own clusters.

#### Worked example: the Deployment that applied but never ran

Bhaskar applies a new `basket-worker` Deployment to the `checkout` namespace. He forgot `resources` altogether. Here's what each stage does:

| Stage | What happens |
|---|---|
| Deployment write | Accepted. Admission for a Deployment has nothing to object to, so `kubectl apply` prints `configured` |
| Pod create, by the ReplicaSet controller | Mutating admission (the `LimitRanger` plugin) fills in `100m` CPU and `256Mi` memory from the namespace's `LimitRange` |
| Quota check | The `ResourceQuota` plugin finds `checkout` already at `120Gi` of memory requests and refuses the pod |
| Result | The ReplicaSet records `FailedCreate`, the Deployment shows `0/3` ready, and Bhaskar's terminal showed success |

> **Boundary check:** admission only sees **writes** that come through the API server. Reads (`get`, `list`, `watch`) skip it, and it never re-checks objects already stored: tighten a policy today and yesterday's pods keep running until something recreates them.

**Edge cases and exceptions:**

- **Dry runs and side effects.** `kubectl apply --dry-run=server` runs the full pipeline without storing anything. Webhooks must declare `sideEffects: None` (or handle dry runs), or the dry run is refused.
- **Slow webhooks.** A webhook's timeout defaults to 10 seconds and can't exceed 30. Ten seconds on every pod create turns a 200-pod rollout into a long afternoon; keep webhook timeouts short and their logic simple.

#### Watch: how everyone learns about change

If every controller polled the API server, the cluster would melt, which is exactly what the CI script did by hand. Instead, Kubernetes clients use **list-then-watch**:

1. **List** the resources once and note the collection's `resourceVersion`, a counter that comes from etcd's revision.
2. **Watch** from that `resourceVersion`. The API server streams every later change: `ADDED`, `MODIFIED`, `DELETED`.
3. If the connection drops, resume the watch from the last version seen. If that version is too old (etcd has been **compacted**), list again.

The client-side machinery is called an **informer**: it keeps a local cache of objects and calls your handlers when they change. The API server keeps a **watch cache** in memory so that most lists and all watches don't touch etcd at all.

```mermaid
sequenceDiagram
  participant C as Deployment controller informer
  participant A as kube-apiserver watch cache
  participant E as etcd
  C->>A: LIST deployments, resourceVersion from cache
  A-->>C: 214 deployments at resourceVersion 88412
  C->>A: WATCH deployments from 88412
  Note over A,E: the API server holds one etcd watch per resource type, shared by all clients
  E-->>A: revision 88420, basket-api spec changed
  A-->>C: MODIFIED basket-api, resourceVersion 88420
  C->>C: update local cache, queue basket-api for reconcile
  A-->>C: BOOKMARK at 88600, nothing for you, but you are current
  Note over C,A: if the stream breaks, resume from 88600, not from scratch
```

*One expensive list, then a cheap stream of deltas. The CI loop did the expensive list every two seconds, forever.*

The CI fix follows directly: replace the polling loop with `kubectl rollout status deployment/basket-api -n basket --timeout=10m`, which uses a watch, and stop listing every namespace when you need one.

**In plain English:** instead of asking "what's changed?" over and over, a client asks once for everything, then keeps a line open and is told about each change as it happens.

**The everyday analogy:** a newspaper subscription. You buy today's paper once (the list), then each new edition is posted to you (the watch). The `resourceVersion` is the issue number, so if you go on holiday you can ask for "everything since issue 88600". The CI script was the reader who phoned the newsroom every two seconds and asked them to read out the whole paper. Where the analogy breaks: the newsroom only keeps recent back issues. After compaction, "everything since issue 88600" gets a polite refusal and you must buy a fresh copy, a full list, again.

#### Worked example: the Tuesday morning, in numbers

Illustrative. Twelve pipelines each listing every pod every two seconds make six full lists a second. At about 1,500 pods and roughly 10 KB of JSON each, that's about 90 MB a second of data nobody reads. After the fix, each pipeline makes one scoped list of a single Deployment's pods, then receives a few kilobytes per pod change. Same information, a few thousand times less work.

> **Boundary check:** a watch tells you about changes, not about every intermediate state. After a reconnect or a relist, an object may have changed three times and you see only the latest version. That's fine for level-triggered controllers and wrong for anything that tries to count events.

**Edge cases and exceptions:**

- **`410 Gone`: too old resource version.** The client was away longer than the compaction window. Informers relist automatically; a hand-written client must do the same, not crash.
- **Treat `resourceVersion` as opaque.** The diagram shows numbers, but the API contract says don't compare or do arithmetic on them. Only pass them back to the server.

#### API Priority and Fairness

The API server has a limited number of requests it can work on at once. **API Priority and Fairness** (flowcontrol `v1`, GA since 1.29) decides who gets those slots.

- A **FlowSchema** classifies each request by who sent it (user, group or service account) and what it touches (verbs, resources, namespaces). The schema with the lowest `matchingPrecedence` that matches wins.
- The FlowSchema assigns the request to a **PriorityLevelConfiguration**, which owns a share of the server's concurrency, measured in **seats** (a big LIST can cost several seats).
- Inside a priority level, requests are split into **flows** (for example, one per user) and spread over queues with **shuffle sharding**, so one noisy user fills only a few queues and other users' requests still get through.
- When a level's queues are full, new requests get **429**.

```mermaid
flowchart TB
  R["Incoming request"] --> FS{"Which FlowSchema<br/>matches first?"}
  FS -->|"system nodes, leader election"| PL1["Priority level<br/>system, leader-election"]
  FS -->|"kube-system controllers"| PL2["Priority level<br/>workload-high"]
  FS -->|"CI identity, new schema"| PL3["Priority level<br/>ci-low, small share"]
  FS -->|"everyone else"| PL4["Priority level<br/>global-default"]
  PL3 --> Q3["Queues, shuffle sharded<br/>by user"]
  Q3 -->|"queues full"| R429["429, retry later"]
  Q3 -->|"seat free"| EXEC["Handler runs"]
  PL4 --> EXEC
  PL1 --> EXEC
  PL2 --> EXEC
```

*After the fix, the CI loop can only hurt itself. Humans and controllers sit in other priority levels.*

**In plain English:** the API server can only work on so many requests at once. APF sorts every request into a lane, gives each lane a share of the server, and makes sure one noisy caller in a lane can't block everyone else in it.

**The everyday analogy:** a hospital's emergency department. Ambulances have their own entrance (the `system` levels), walk-ins wait in the main queue (`global-default`), and the coach party that arrives with forty sprained ankles is sent to a side room with two nurses (`ci-low`). Within each room, every family is assigned to a few of the queues, not all of them, so one large family can't fill every chair. That's shuffle sharding. Where the analogy breaks: a hospital eventually sees everyone. APF turns people away with a 429 when the queues fill, and relies on the client to come back later.

#### Worked example: the next Tuesday, before and after

| | Before APF tuning | After the `ci-pipelines` FlowSchema |
|---|---|---|
| CI requests land in | `global-default`, alongside humans | `ci-low`, with a small share |
| A dozen pipelines polling at once | Fill `global-default`'s queues | Fill `ci-low`'s queues |
| Who gets 429s | Everyone in `global-default`, including Indira | Only the CI pipelines, which retry |
| Indira's `kubectl get pods` | Fails during the incident | Answers normally |

> **Boundary check:** APF shares out the API server's concurrency. It doesn't shrink an expensive request, protect etcd's size, or stop a client working hard *within* its share. A flood that's correctly classified still costs the server something; fixing the client is the real cure, and APF is the seatbelt.

**Edge cases and exceptions:**

- **The FlowSchema never matches.** A typo in the group's object ID, or a pipeline using a different identity, leaves the traffic in `global-default`. Check the response headers before declaring victory.
- **Long-running requests.** Watches and `exec` sessions only occupy seats briefly while they start; after that, APF doesn't limit them. A client that opens thousands of watches needs fixing at source. Check the current docs for how watch initialisation is counted.

> **Mini-challenge:** someone creates the `ci-pipelines` FlowSchema with `matchingPrecedence: 10000` instead of `1000`. The YAML applies cleanly. Do the CI requests now land in `ci-low`?
>
> <details><summary>Answer</summary>
>
> No. Lower numbers are checked first, and the suggested `global-default` schema (precedence 9900) matches every authenticated user, so it claims the CI requests before `ci-pipelines` is ever considered. The CI traffic stays mixed in with humans. The `X-Kubernetes-PF-FlowSchema-UID` response header gives it away in one command.
>
> </details>

Kubernetes ships suggested FlowSchemas and priority levels (`exempt`, `system`, `leader-election`, `node-high`, `workload-high`, `workload-low`, `global-default`, `catch-all`). You can add your own on AKS as ordinary API objects; leave the mandatory ones alone. Every response carries headers naming the FlowSchema and priority level that handled it, which is the fastest way to debug a 429. The YAML is in step 5.

The tier matters too. On the **Free** tier the API server has fewer resources, so it reaches its limits sooner. The **Standard** tier gives the control plane more capacity and scales it with the cluster; check the current docs for the exact limits.

### etcd: the cluster's memory, kept by Raft

**etcd** stores every Kubernetes object as a key such as `/registry/deployments/basket/basket-api`, with the object's protobuf encoding as the value. It's small by design. Kubernetes caps a single object at about 1.5 MiB in etcd, and ConfigMaps and Secrets at 1 MiB, and the whole database is meant to stay in the low gigabytes. It isn't a place for application data.

etcd's job is to be **right**, even when machines fail. It runs as an odd number of members, typically three or five, and uses the **Raft** consensus algorithm:

- **One leader** at a time accepts all writes. The others are **followers**.
- The leader appends each write to its **log** and sends it to the followers. Once a **majority** (a quorum: 2 of 3, or 3 of 5) has stored it, the entry is **committed**, applied to the key-value store and acknowledged to the client.
- Followers expect a **heartbeat** from the leader. If one doesn't arrive within the election timeout, a follower becomes a **candidate**, increments the **term**, and asks for votes. The first to win a majority becomes the new leader. Randomised timeouts make split votes rare.
- Without a quorum, etcd **refuses writes** rather than risk two versions of the truth. A three-member cluster survives one failure; five survive two.

Kafka's controller quorum uses the same idea; compare [KRaft — the cluster's memory](#messaging-kafka/h-kraft-the-cluster-s-memory) in the Messaging track.

```mermaid
sequenceDiagram
  participant API as kube-apiserver
  participant L as etcd leader
  participant F1 as etcd follower 1
  participant F2 as etcd follower 2
  API->>L: Txn, put registry deployments basket basket-api if mod revision is 88412
  L->>L: append entry to log, term 7, index 50211
  par replicate
    L->>F1: AppendEntries index 50211
  and
    L->>F2: AppendEntries index 50211
  end
  F1-->>L: stored
  Note over L: 2 of 3 members have the entry, so it is committed
  L->>L: apply to the store, revision 88420
  L-->>API: success, revision 88420
  F2-->>L: stored, late but harmless
  L->>F1: heartbeat with commit index 50211
  L->>F2: heartbeat with commit index 50211
```

*The write is acknowledged when a majority has it, not when everyone does. That's why one slow member doesn't slow the cluster, and why losing two of three stops writes.*

Notice the "if mod revision is" condition in the first message. The API server uses etcd **transactions** for **optimistic concurrency**: an update succeeds only if the object hasn't changed since the client read it. If two controllers update the same object at once, one gets a `409 Conflict` and must re-read and retry. That's why Kubernetes objects carry `metadata.resourceVersion`, and why you never need locks in a controller.

etcd also keeps old **revisions** of each key, so watchers can resume from a past revision. The API server **compacts** old revisions periodically (every five minutes by default upstream), which is why a watch that's been disconnected for too long gets a "too old resource version" error and must list again.

On AKS you never operate etcd: Microsoft runs the members, backups, defragmentation and quorum. What you *can* still do is abuse it. Thousands of large ConfigMaps, Helm release history that's never pruned (each release is a Secret), or a controller writing status every second all grow etcd and slow the API server. Keep objects small and their churn low.

**In plain English:** etcd is a small database that several machines keep identical copies of. A change only counts once more than half of them have written it down, so the cluster never ends up with two different versions of the truth.

**The everyday analogy:** a club's minute book, kept by a committee of three. The chair writes each decision and passes it round; once two of the three have copied it, it's official. If the chair falls ill, the other two elect a new one. If two members are off sick, the lone survivor can't make anything official, so the club makes no new decisions until someone returns. Where the analogy breaks: the committee isn't voting on whether a decision is *wise*. Raft only agrees on the *order* of entries. Whether an update is allowed was settled earlier, by the API server.

#### Worked example: a zone goes dark

Illustrative; on AKS this is Microsoft's job. Three etcd members sit in three zones:

1. At 10:00 zone 2 loses power. The leader in zone 1 still has zone 3: 2 of 3, so writes commit and nobody notices.
2. At 10:20 zone 1 fails too. The lone member can't win an election, so it refuses writes. Pods keep serving, but nothing can change.
3. When zone 1 returns, two members elect a leader and carry on from the last committed entry. Nothing committed was lost.

> **Boundary check:** etcd's guarantee is about the cluster's *records*, not the world. A committed Deployment means "stored safely", not "running". And because Microsoft owns etcd on AKS, you can't restore it to last Tuesday: your recovery story is Git (the GitOps repository in [Chapter 10](#k8s-gitops)) plus a backup tool for volumes and namespaces, such as Azure Backup for AKS (check the current docs).

**Edge cases and exceptions:**

- **Four is worse value than three.** Four members need three for a majority, so they still tolerate only one failure, and a two-two network split stops writes entirely.
- **`etcdserver: request is too large`.** An object over the size cap fails outright. The usual culprits are Helm releases with huge rendered manifests and generated ConfigMaps; split them, or mount large files from storage instead.

### The scheduler: filter, then score

The **kube-scheduler** watches for pods whose `spec.nodeName` is empty. For each one, it picks a node in a fixed sequence of plugin phases. The two that matter most:

- **Filter**: remove every node that *can't* run the pod. Not enough unrequested CPU or memory (`NodeResourcesFit`). A taint the pod doesn't tolerate (`TaintToleration`). Required node affinity not met (`NodeAffinity`). A volume in another zone (`VolumeZone`, `VolumeBinding`). A port already taken (`NodePorts`). The node cordoned (`NodeUnschedulable`).
- **Score**: rank the survivors from 0 to 100 with weighted plugins. Spread replicas across zones and nodes (`PodTopologySpread`). Prefer preferred affinity. Prefer nodes that already have the image (`ImageLocality`). Balance resource use (`NodeResourcesFit` with its scoring strategy).

The highest total wins, and the scheduler **binds** the pod: it writes the node's name into the pod through the API server. That's all scheduling is: one field on one object.

```mermaid
flowchart LR
  POD["Pending pod<br/>batch order-reconcile"] --> F1{"Taints tolerated?"}
  F1 -->|"system nodes: no"| X1["filtered out"]
  F1 -->|"batch and apps: yes"| F2{"Required affinity<br/>pool equals batch?"}
  F2 -->|"apps nodes: no"| X2["filtered out"]
  F2 -->|"batch nodes"| F3{"Enough unrequested<br/>CPU and memory?"}
  F3 -->|"no node fits"| PRE["PostFilter: try preemption,<br/>else stay Pending"]
  F3 -->|"3 nodes fit"| SC["Score: spread, image locality,<br/>balanced allocation"]
  SC --> BIND["Bind to the highest score<br/>write spec.nodeName"]
```

*Filtering is a hard yes or no. Scoring is a preference. If filtering leaves nothing, the scheduler tries preemption, and if that fails the pod waits as `Pending` with an event saying why.*

Three behaviours explain most scheduling surprises:

- **The scheduler only sees requests, never usage.** A node at 95 per cent real memory use but 40 per cent *requested* looks half-empty. A node with 5 per cent use but fully requested looks full. That's how the batch job filled every node without using much memory, and why CoreDNS couldn't come back.
- **Preemption** happens in `PostFilter`. If a pending pod has a higher priority than pods already running, the scheduler may evict lower-priority pods to make room. It respects graceful termination, so it's slow, and it doesn't consider PodDisruptionBudgets a hard limit.
- **Pending isn't an error.** It's a queue. `kubectl describe pod` shows the scheduler's reason, for example `0/6 nodes are available: 2 node(s) had untolerated taint, 4 Insufficient memory`. The **cluster autoscaler** (or NAP) watches for exactly these pods and adds nodes ([Chapter 9](#k8s-autoscaling)).

AKS runs the scheduler for you with the upstream default profile. If you need a different behaviour, you can run a second scheduler yourself and name it in `schedulerName`; check the current AKS docs for any managed scheduler customisation options.

**The everyday analogy:** a wedding seating planner working from the RSVP cards. "Family only" tables are off limits unless you're family (taints). Then she scores the tables that are left: near your friends, away from the speakers. She seats people by what they said they'd eat, not by what they actually eat (requests, not usage). Where the analogy breaks: the planner never reseats anyone once dinner starts. Neither does the scheduler; moving running pods is the job of evictions and of separate tools such as the descheduler.

> **Boundary check:** the scheduler decides once, at placement, from requests. It doesn't watch real usage, rebalance a lopsided cluster, or move pods when you relabel a node (that's what `IgnoredDuringExecution` means).

**Edge cases and exceptions:**

- **A pod with `spec.nodeName` already set skips the scheduler**, and with it every filter, including `NoSchedule` taints. Only the kubelet's own admission checks remain. Don't hand-place pods.
- **Topology spread plus a zone outage.** With `whenUnsatisfiable: DoNotSchedule` and one zone down, new replicas can stay `Pending` rather than crowd the two healthy zones. Use `ScheduleAnyway` for services where availability beats perfect spread.

### The controller manager: reconciliation loops

A **controller** is a loop that never finishes:

1. **Observe**: read desired state (the object's `spec`) and actual state (other objects, or the outside world) from its informer cache.
2. **Diff**: what's the difference?
3. **Act**: make one change, through the API server, that reduces the difference.
4. **Report**: write what it saw into `status`.
5. Repeat whenever something changes, and periodically anyway.

The analogy is a thermostat. You set 20°C. The thermostat doesn't remember what it did five minutes ago; it just reads the temperature now and turns the heating on or off. Kubernetes controllers are **level-triggered** like that, not edge-triggered: they act on the current state, not on a history of events. If a controller crashes and misses ten events, it reads the current state when it restarts and does the right thing anyway. This is the single most important design idea in Kubernetes, and it's what GitOps builds on in [Chapter 10](#k8s-gitops).

**kube-controller-manager** runs many controllers in one process, each with its own loop: Deployment, ReplicaSet, StatefulSet, DaemonSet, Job, CronJob, EndpointSlice, Namespace, ServiceAccount, garbage collector, node lifecycle and more. It uses a **Lease** object for **leader election**, so if several replicas run, only one acts. On AKS it's managed for you.

The **cloud-controller-manager** runs the cloud-specific loops. On AKS, its service controller watches `Service` objects of type `LoadBalancer` and creates rules and front-end IPs on the Azure **Load Balancer** in the node resource group. That's why deleting a rule by hand in the portal is pointless: the controller puts it back.

```mermaid
stateDiagram-v2
  [*] --> Observe
  Observe --> Diff: informer cache updated or resync timer
  Diff --> Idle: desired equals actual
  Diff --> Act: difference found
  Act --> Report: create, update or delete through the API server
  Act --> Backoff: conflict 409 or API error
  Backoff --> Observe: requeue with rate limit
  Report --> Observe: write status
  Idle --> Observe: next change
```

*Every controller in Kubernetes, and every operator you install, is this loop. Conflicts are normal; the loop just re-reads and tries again.*

Where the thermostat analogy breaks: a thermostat has one owner. In a cluster, two controllers can own the same field, and then they fight politely for ever, each "fixing" the other's change.

#### Worked example: three hands on the cluster

- Someone deletes a `basket-api` pod by hand at 10:00. Within a second the ReplicaSet controller sees three desired and two actual, and creates a replacement. Deleting pods is not how you stop a service.
- Someone deletes a load-balancing rule in the portal. The cloud-controller-manager's next pass sees the `LoadBalancer` Service still exists, and recreates the rule.
- Someone runs `kubectl scale --replicas=1` on a Deployment whose HPA has `minReplicas: 3`. The HPA's next sync, about 15 seconds later by default, scales it back to three.

> **Boundary check:** reconciliation is *eventual*. Between "desired" and "actual" there's always a gap of seconds or minutes, and a controller that's crashing, throttled by APF or blocked by a webhook leaves the gap open indefinitely.

**Edge case: stuck finalizers.** A namespace stays `Terminating` for ever when a finalizer's controller has been uninstalled. Find the object with the finalizer; remove it only once you know what clean-up you're skipping.

> **Mini-challenge:** at 01:42 Indira scales `order-reconcile`'s Job to zero parallelism with `kubectl edit` to free memory. The CronJob fires again at 01:30 the next night. Has she fixed anything?
>
> <details><summary>Answer</summary>
>
> Only for tonight. The CronJob controller creates a fresh Job from its template each night, with `parallelism: 40` again. The durable fix lives in the template (and in Git), plus the batch pool that keeps the job away from CoreDNS.
>
> </details>

The **node lifecycle controller** is the one that matters for node failures. Each kubelet renews a **Lease** in the `kube-node-lease` namespace every few seconds. If the leases stop, the controller marks the node `NotReady` or `Unknown` and taints it with `node.kubernetes.io/unreachable:NoExecute`. Pods tolerate that taint for 300 seconds by default, then they're evicted and recreated elsewhere by their controllers. Five minutes is a long time for a stateless API; for critical Deployments you can lower `tolerationSeconds`.

### The worker node: kubelet, containerd and kube-proxy

Every AKS node is a VM in a scale set, running Azure Linux 3.0 in CloudCart's case (`--os-sku AzureLinux`; Ubuntu is the other Linux choice, with Ubuntu 24.04 the Linux default on 1.37). Three agents matter:

- **kubelet** is the node's agent. It watches the API server for pods bound to its node, asks **containerd** over the CRI to create sandboxes and containers ([Chapter 1](#k8s-containers)), calls the **CNI** plugin for networking and the **CSI** drivers for volumes, runs **probes**, enforces **eviction** under resource pressure, and reports node and pod status. It also renews the node's Lease.
- **containerd** (2.x on AKS 1.36 and later) pulls images and runs containers through the shim and runc.
- **kube-proxy** watches `Service` and `EndpointSlice` objects and programs the node's packet rules (iptables, IPVS or nftables) so that traffic to a Service's virtual IP lands on a healthy pod. On clusters using **Azure CNI powered by Cilium**, which is the AKS Automatic default, Cilium's **eBPF** programs replace kube-proxy entirely. The networking chapter, [Chapter 4](#k8s-networking), covers both.

```mermaid
flowchart TB
  subgraph node["AKS node, Azure Linux 3.0 VM"]
    KL["kubelet"]
    CRI["containerd 2.x"]
    CNI["CNI plugin<br/>Azure CNI or Cilium"]
    CSI["CSI drivers<br/>Azure Disk, Azure Files"]
    KP["kube-proxy or<br/>Cilium eBPF datapath"]
    PODS["pods<br/>sandboxes and containers"]
  end
  APIS["kube-apiserver"] -->|"watch pods for this node"| KL
  KL -->|"status, node Lease"| APIS
  KL -->|"CRI gRPC"| CRI
  CRI --> PODS
  KL --> CNI
  KL --> CSI
  APIS -->|"watch Services, EndpointSlices"| KP
  KP -->|"packet rules"| PODS
```

*The kubelet is the only component that turns API objects into running processes. If it's unhealthy, the node is just a VM.*

The kubelet also protects the node from the pods. AKS reserves some CPU and memory for the OS and the kubelet (**kube-reserved** and **system-reserved**) and sets an eviction threshold, so the node's **allocatable** is less than its capacity. The exact reservations depend on the AKS version and VM size; check the current docs, and read `kubectl describe node` to see `Capacity` and `Allocatable` side by side.

**The everyday analogy:** a building site. The kubelet is the foreman with the plans; containerd lays the bricks, the CNI plugin plumbs, CSI drivers wire, and kube-proxy puts up the road signs. The foreman phones head office (the API server) for new plans. Where the analogy breaks: if the phone line dies, he keeps rebuilding fallen walls from the plans he has, but can't start anything new.

> **Boundary check:** a node that loses the API server keeps running and restarting its pods, but nobody else knows. After the lease expires and the 300-second toleration runs out, controllers create replacements elsewhere, so for a while **two copies** may run. Stateless APIs shrug; StatefulSets deliberately wait for proof the old pod is gone, which is why a partitioned node can hold a database replica hostage.

**Edge case: ghost endpoints.** If kube-proxy or Cilium can't reach the API server, the node keeps its last rules and can route to pods that have since moved. Restore its connectivity before you blame the Service.

### From kubectl apply to a running pod

Here's the whole journey in one diagram: Bhaskar's team ships a new `basket-api` image by applying a changed Deployment.

```mermaid
sequenceDiagram
  autonumber
  participant U as Engineer with kubectl and kubelogin
  participant EN as Microsoft Entra ID
  participant A as kube-apiserver
  participant E as etcd
  participant DC as Deployment and ReplicaSet controllers
  participant S as kube-scheduler
  participant K as kubelet on an apps node
  participant C as containerd
  participant R as crcloudcart registry
  participant EP as EndpointSlice controller and kube-proxy
  U->>EN: get a token for the AKS server application
  EN-->>U: access token with user and groups
  U->>A: PATCH deployment basket-api, server-side apply
  A->>A: authenticate, authorise, APF, mutate, validate
  A->>E: write Deployment, new pod template
  E-->>A: committed at a new revision
  A-->>U: 200 OK, the command returns here
  A-->>DC: watch event, Deployment modified
  DC->>A: create new ReplicaSet, scale it up by maxSurge
  A-->>DC: watch event, ReplicaSet wants 1 pod
  DC->>A: create Pod with no nodeName
  A-->>S: watch event, unscheduled pod
  S->>S: filter and score the nodes
  S->>A: bind pod to node aks-apps-12345-vmss000003
  A-->>K: watch event, pod bound to this node
  K->>C: RunPodSandbox, CNI assigns the pod IP
  K->>C: PullImage by digest
  C->>R: pull with the kubelet identity token
  K->>C: CreateContainer and StartContainer
  K->>K: run startup probe, then readiness probe
  K->>A: pod status Ready true
  A-->>EP: watch event, pod Ready
  EP->>A: add pod IP to the EndpointSlice
  EP->>EP: kube-proxy or Cilium programs the new endpoint
  DC->>A: scale the old ReplicaSet down by one, repeat
```

*`kubectl apply` returns at step 7. Everything after that is controllers reacting to watch events, which is why "applied" never means "running". Use `kubectl rollout status` to wait for the real outcome.*

Read the diagram again and notice what's missing: no component calls another directly. The Deployment controller doesn't tell the scheduler anything; it creates a pod, and the scheduler notices. The scheduler doesn't tell the kubelet; it writes a node name, and the kubelet notices. Every hand-off is a write to the API server and a watch event. That's why Kubernetes survives component restarts so well, and why a slow API server slows everything.

> **Try this yourself:** run `kubectl get events -n basket --watch` in one terminal and `kubectl rollout restart deployment/basket-api -n basket` in another. You'll see `ScalingReplicaSet`, `SuccessfulCreate`, `Scheduled`, `Pulling`, `Pulled`, `Created` and `Started` in the same order as the diagram, each emitted by a different component.

> **Mini-challenge:** `kubectl apply` returned `200 OK`, but twenty minutes later the rollout still hasn't finished. Name four different places in the diagram where it could be stuck, and the one command that tells you which.
>
> <details><summary>Answer</summary>
>
> Pods refused by admission (the ReplicaSet shows `FailedCreate`), pods `Pending` because nothing fits (the scheduler's event), pods stuck pulling the image (`ImagePullBackOff`), and pods running but never Ready (a failing readiness probe). `kubectl get events -n basket --sort-by=.lastTimestamp` shows all four, because each stage reports through events.
>
> </details>

### What Azure manages and what you manage

AKS is a **shared responsibility** service. Microsoft runs the control plane and provides node images; you decide what runs, how it's configured and when nodes are upgraded.

| Area | Microsoft manages | You manage |
|---|---|---|
| API server, etcd, scheduler, controller managers | Running, scaling, patching, backing up, high availability | Choosing the tier, the Kubernetes version and when to upgrade the control plane |
| Node OS image | Building and publishing patched images, typically weekly | Choosing the OS SKU, applying node image upgrades, maintenance windows |
| Node VMs and scale sets | The VM platform | VM sizes, pool layout, counts, zones, autoscaler settings |
| Add-ons you enable (KEDA, VPA, app routing, Key Vault provider) | Deploying and upgrading the managed versions | Enabling them, configuring them, and keeping workloads compatible |
| Networking | The CNI plugin and Azure integration | VNet design, subnets, IP planning, egress, network policy |
| Identity | Entra integration plumbing | Who gets which role; disabling local accounts |
| Workloads | Nothing | Everything: images, manifests, resources, probes, PDBs, security context |
| Cost | Billing | Right-sizing, tier choice, node pool design |

```mermaid
mindmap
  root((AKS shared responsibility))
    Microsoft
      control plane VMs
      etcd and its backups
      API server scaling on Standard
      node image builds
      managed add-on versions
    You
      tier and version choice
      node pools, sizes, zones
      upgrades and windows
      VNet, subnets, egress
      RBAC and policies
      every workload setting
    Shared
      upgrade safety, AKS drains, your PDBs allow it
      security patches, AKS ships, you apply
      capacity, AKS provides, you request
```

*If it's above the API server, it's mostly Microsoft's. If it's on a node or in a manifest, it's yours.*

**The everyday analogy:** renting a flat through a managing agent. The roof, the lifts and the boiler are theirs to fix. The furniture, who you give keys to and whether you leave the windows open are yours. The boiler service is shared: they send the engineer, but you must be in to let them through the door. On AKS, Microsoft ships the patched node image, but your PodDisruptionBudgets decide whether the drain can get in.

> **Boundary check:** the Standard tier's SLA covers the **API server's** availability. It says nothing about your pods, your zones or your database. A cluster can meet its SLA while checkout is down because every replica sat on one node.

**Edge case: managed add-on versions follow the cluster.** KEDA, VPA and the Key Vault provider move with the AKS version (KEDA 2.17 on 1.35, 2.19 on 1.36, 2.20.2 on 1.37), so a Kubernetes upgrade can also be a KEDA upgrade. Read the release notes for both.

### AKS tiers: Free, Standard and Premium

| Tier | What you get | When CloudCart uses it |
|---|---|---|
| **Free** | Managed control plane with no SLA. Intended for experiments, learning and small non-production clusters (about 10 nodes or fewer). | Developer sandboxes only. |
| **Standard** | A financially backed **uptime SLA** for the API server, more control-plane capacity that scales with the cluster, and support for larger clusters. | Production, staging and shared dev. |
| **Premium** | Everything in Standard, plus **Long-Term Support**: a version can stay supported for a year beyond community support, if you opt in. | Only where a regulated or vendor-pinned workload can't follow the normal cadence. |

Prices are per cluster-hour on Standard and Premium, on top of node costs; check the pricing page for current numbers, and don't put them in a design document without a date. You can move a cluster between Free and Standard in place (`az aks update --tier standard`), with no downtime for workloads.

**LTS** deserves a careful sentence. With Premium and LTS enabled (`--k8s-support-plan AKSLongTermSupport`), every AKS-supported version is LTS-eligible and gets one year of community-aligned support plus one more year of LTS. For example, the version table shows 1.37 reaching AKS end of life in October 2027, and LTS end in October 2028. LTS buys time; it doesn't remove the upgrade. CloudCart chose **Standard**: the team would rather build the habit of upgrading than pay to postpone it.

> **Mini-challenge:** a payment-terminal vendor certifies its agent only on Kubernetes 1.35, and the next certification is promised "within eighteen months". The rest of CloudCart is on 1.37. Which tier for the cluster that runs the agent, and what date goes in the risk register?
>
> <details><summary>Answer</summary>
>
> Premium with LTS, opted in, for that one cluster only. The AKS table gives 1.35 an end of life in March 2027 and an LTS end in March 2028. That LTS end is the date in the risk register, with a reminder to chase the vendor well before it.
>
> </details>

### AKS Automatic

**AKS Automatic** went GA on 2025-09-16. It's an opinionated way to create an AKS cluster where AKS makes the infrastructure decisions for you. It's always on the **Standard tier**, and by default it uses:

- **Azure Linux** nodes;
- **Azure CNI Overlay powered by Cilium**;
- **Node Auto Provisioning** (NAP, Karpenter-based, GA 2025-07-17), which creates right-sized nodes for pending pods instead of you designing pools;
- from Kubernetes 1.36, **Gateway API** through the app routing add-on for ingress;
- hardened defaults such as Workload Identity, managed upgrades and deployment safeguards (check the current docs for the full list, which changes).

Automatic is still AKS: you get `kubectl`, the Kubernetes API, CRDs and operators. What you give up is some infrastructure choice, such as custom node pool layouts and some networking options, and NAP's current limits apply (no Windows nodes, no IPv6). For CloudCart's existing cluster, migrating to Automatic would mean a new cluster. The team uses it for the new loyalty squad's sandbox and compares it with Container Apps in [Chapter 11](#k8s-aks-vs-aca).

**The everyday analogy:** a restaurant's set menu. The chef has chosen good, compatible dishes, and dinner arrives faster. You can still eat with your own cutlery (`kubectl`, CRDs, operators), but you can't send the starter back and order from the full menu.

> **Boundary check:** Automatic removes node-pool design, not Kubernetes. Your team still writes probes, requests, PDBs and network policies, and its hardened defaults may refuse manifests your other clusters accept.

### System and user node pools

AKS has two kinds of node pool:

- **System pools** host critical add-ons: CoreDNS, konnectivity agents, metrics-server, the CSI and CNI daemons. Every cluster needs at least one, and AKS won't let you delete the last one. They must run Linux.
- **User pools** host your workloads. They can scale to zero, use Windows, GPUs or spot VMs.

Mode alone doesn't keep anything *off* a system pool. By default, any pod can still land there. To reserve system nodes for system pods, add the taint **`CriticalAddonsOnly=true:NoSchedule`** to the system pool. AKS's own system add-ons tolerate it; your pods don't, so they go elsewhere.

CloudCart's new layout:

| Pool | Mode | VM size (example) | Taint | Who runs there |
|---|---|---|---|---|
| `system` | System | 4 vCPU general purpose, 3 nodes, across three zones | `CriticalAddonsOnly=true:NoSchedule` | CoreDNS, konnectivity, metrics-server, platform agents |
| `apps` | User | 8 vCPU general purpose, autoscaled 3 to 30, across three zones | none | `basket-api`, `catalog-api`, `checkout-api` and the other services |
| `batch` | User | 8 vCPU memory optimised, spot, autoscaled 0 to 20 | `workload=batch:NoSchedule` and the spot taint | `order-reconcile` and other jobs |

Microsoft's guidance for production system pools is at least three nodes across [availability zones](#services-scale/h-availability-zones-vs-regions) with enough vCPUs and memory for the add-ons; check the current docs for minimum sizes.

**The everyday analogy:** a hospital's operating theatres. Labelling a theatre "emergencies" (the pool's *mode*) doesn't stop a routine list from being booked into it. Locking the door and giving keys only to the emergency team (the *taint*) does. CloudCart's month-1 cluster had the label and no lock.

#### Worked example: where CoreDNS lives, before and after

| | Month 1 | After the split |
|---|---|---|
| CoreDNS shares nodes with | 40 batch pods, every API | konnectivity, metrics-server, platform agents |
| A batch job's memory spike can evict it | Yes | No: batch pods can't land on system nodes |
| A zone outage takes out | Possibly both CoreDNS pods | One of three system nodes |

**Edge cases and exceptions:**

- **Your own DaemonSets skip the system pool.** A log shipper without a `CriticalAddonsOnly` toleration won't run on system nodes, so their logs go missing. Add the toleration to DaemonSets that must run everywhere.
- **The last system pool is protected.** AKS refuses to delete it or switch it to user mode, so to resize it you add a new system pool, move the add-ons, then remove the old one.

### Taints, tolerations and node affinity

These three tools are easy to mix up. Use this rule: **taints repel, tolerations permit, affinity attracts.**

- A **taint** on a node says "pods may not land here unless they tolerate me". Effects: `NoSchedule` (don't schedule new pods), `PreferNoSchedule` (try not to), `NoExecute` (also evict running pods that don't tolerate it).
- A **toleration** on a pod says "I can live with that taint". It *allows* the pod onto the tainted node but doesn't *send* it there.
- **Node affinity** on a pod says "I must (`required...`) or would like to (`preferred...`) run on nodes with these labels". It *attracts* but doesn't keep other pods away.

To dedicate a pool to a workload, you need **both**: a taint so others stay away, and a toleration plus required affinity so the workload goes there and nowhere else.

```mermaid
flowchart TB
  subgraph pools["CloudCart node pools"]
    SYS["system pool<br/>taint CriticalAddonsOnly"]
    APP["apps pool<br/>no taint"]
    BAT["batch pool<br/>taint workload equals batch"]
  end
  CD["CoreDNS<br/>tolerates CriticalAddonsOnly"] --> SYS
  BA["basket-api<br/>no tolerations"] --> APP
  BA -.->|"repelled by taint"| SYS
  BA -.->|"repelled by taint"| BAT
  OR["order-reconcile<br/>toleration plus required affinity"] --> BAT
  OR -.->|"affinity forbids"| APP
```

*The batch job tolerates the batch taint and requires the batch pool label, so it can only run there. Apps can't reach system or batch nodes. CoreDNS keeps its nodes to itself.*

One more guard against the month-1 outage is **priority**. AKS's add-ons use the built-in `system-cluster-critical` and `system-node-critical` classes. CloudCart adds `cloudcart-high` for customer-facing APIs and `cloudcart-batch` (low, with `preemptionPolicy: Never`) for jobs. And every namespace gets a `LimitRange` and `ResourceQuota`, so no pod arrives without requests. Remember the lesson from Thursday: priority orders scheduling and preemption, but the kubelet evicts pods that exceed their requests first. Isolation by pool is the real fix; priority is the backup.

**The everyday analogy:** a private club. The "members only" sign on the door is the taint. A membership card is the toleration: it lets you in but doesn't make you go. "I'll only drink at this club" is required affinity. Where the analogy breaks: a `NoExecute` taint is a bouncer who also throws out people already inside, after `tolerationSeconds` if their card says they may stay a while.

**Edge case: the toleration that tolerates everything.** `operator: Exists` with no `key` matches every taint, including `CriticalAddonsOnly`. One copied snippet lets an app onto the system pool.

> **Mini-challenge:** spot the bug. A new `invoice-export` CronJob has a toleration for `workload=batch:NoSchedule` and required affinity for the `batch` pool. Its pods sit in `Pending`. What does `kubectl describe pod` say, and what's missing?
>
> <details><summary>Answer</summary>
>
> Something like `0/14 nodes are available: 3 node(s) had untolerated taint {CriticalAddonsOnly: true}, 8 node(s) didn't match Pod's node affinity/selector, 3 node(s) had untolerated taint {kubernetes.azure.com/scalesetpriority: spot}`. The batch pool is a spot pool, so its pods also need the spot toleration, exactly as `order-reconcile` has.
>
> </details>

### The upgrade cadence

Kubernetes ships a new minor version roughly three times a year. Each AKS minor version is supported for about a year after AKS makes it generally available. If you do nothing, your cluster falls out of support within a year. Upgrades aren't optional; they're a rhythm.

```mermaid
timeline
  title The life of Kubernetes 1.37 on AKS
  2026-08-26 : Upstream 1.37 released
  October 2026 : AKS GA for 1.37
               : 1.36 is the N-1 default for new clusters
  November 2026 : 1.38 preview on AKS
  February 2027 : 1.38 GA on AKS, 1.37 becomes N-1
  October 2027 : 1.37 end of life on AKS
  October 2028 : 1.37 LTS ends, Premium tier only
```

*Dates from the AKS supported-versions table. Plan to move one minor version roughly every four months, and never fall to the bottom of the window.*

There are **two kinds of upgrade**, and CloudCart treats them differently:

1. **Kubernetes version upgrades** (for example 1.36 to 1.37) upgrade the control plane, then each node pool. You can't skip minor versions; go one at a time. Upstream allows the kubelet to lag the API server by a few minor versions; AKS has its own rules for node pool versions, so check the current docs. Before each minor, check for **removed APIs**: AKS can detect and block upgrades when deprecated APIs have been called recently (check the current docs for how to see and override this).
2. **Node image upgrades** replace node VMs with a newer OS image (kernel, containerd, runc and security patches) *without* changing the Kubernetes version. AKS publishes new node images regularly, typically weekly. These are how runc and kernel CVEs from [Chapter 1](#k8s-containers) actually get fixed.

Both kinds work the same way at node level, using **surge**:

```mermaid
stateDiagram-v2
  [*] --> Surge: add max-surge new nodes on the new image
  Surge --> Cordon: mark one old node unschedulable
  Cordon --> Drain: evict pods, respecting PodDisruptionBudgets
  Drain --> Blocked: a PDB allows zero disruptions
  Blocked --> Drain: PDB satisfied before the drain timeout
  Blocked --> Failed: drain timeout reached
  Drain --> Soak: pods rescheduled on new nodes
  Soak --> Delete: optional node soak time passes
  Delete --> Cordon: next old node
  Delete --> [*]: all old nodes replaced, surge nodes kept as the new pool
  Failed --> [*]: upgrade stops, investigate the PDB
```

*The contractor's failed upgrade lived in the `Blocked` state: a single-replica service with `minAvailable: 1` can never be drained.*

The settings that control this, per node pool:

- **`maxSurge`**: how many extra nodes to add during the upgrade, as a number or a percentage. Higher is faster and needs more quota and IP addresses. CloudCart uses 33 per cent on `apps`; check the current default before relying on it.
- **`maxUnavailable`**: an alternative for pools where you can't get surge capacity; it upgrades in place by taking nodes away. Check its availability for your version.
- **Drain timeout** and **node soak duration**: how long to wait for a stuck drain before failing, and how long to wait after each node before moving on.

**Auto-upgrade channels** decide *what* AKS upgrades automatically:

| Setting | Options (shape only; check the current docs) | CloudCart's choice |
|---|---|---|
| Cluster auto-upgrade channel | `none`, `patch`, `stable`, `rapid`, `node-image` | `patch` in production, `stable` in dev |
| Node OS upgrade channel | `None`, `Unmanaged`, `SecurityPatch`, `NodeImage` | `NodeImage` |

**Planned maintenance** decides *when*: a maintenance configuration for Kubernetes auto-upgrades and a separate one for node OS upgrades, each with a weekly or monthly schedule, a start time, a duration and a time zone. CloudCart's windows are Tuesday for Kubernetes and Saturday for node OS, both 02:00 to 06:00 UTC (UK time in winter; the `--utc-offset +00:00` below doesn't follow British Summer Time, so in summer the window is 03:00 to 07:00 UK time): never on a Friday, never before a promotion.

Finally, **who goes first**. CloudCart has dev, staging and production clusters, with a disaster-recovery cluster coming later. **Azure Kubernetes Fleet Manager update runs** (GA) orchestrate an upgrade across member clusters in **stages**: dev first, then staging after a wait, then production. An **update strategy** defines the stages and their groups, and each run can be stopped if a stage fails. Fleet can also apply auto-upgrade profiles so the whole fleet follows a channel together; a "maximum allowed failures" setting for update runs is in preview. Check the current Fleet docs for exact command shapes.

```mermaid
flowchart LR
  FLEET["Fleet Manager<br/>fleet-cloudcart"] --> RUN["Update run<br/>Kubernetes 1.37 plus latest node image"]
  RUN --> S1["Stage 1: dev<br/>aks-cloudcart-dev-uks"]
  S1 -->|"wait 1 day, checks green"| S2["Stage 2: staging<br/>aks-cloudcart-stg-uks"]
  S2 -->|"wait 3 days, load test passes"| S3["Stage 3: production<br/>aks-cloudcart-prod-uks"]
  S3 --> DONE["Run complete"]
  S1 -.->|"failure"| STOP["Run stops,<br/>later stages untouched"]
  S2 -.->|"failure"| STOP
```

*An upgrade becomes a release with stages and gates, not a button somebody presses on a Friday.*

> **Aha!** Fear of upgrades usually comes from upgrading rarely. A cluster upgraded every week (node images) and every four months (Kubernetes) has small, boring diffs. A cluster upgraded once a year has every breaking change at once.

**In plain English:** an upgrade adds a few new machines, moves the work off one old machine at a time, and throws the old one away. Your settings decide how many new machines, how long to wait for stragglers, and when it may happen.

**The everyday analogy:** replacing the carriages of a train while it's running. You couple a spare carriage on first (surge), walk the passengers through (drain), and only then uncouple the old one. A passenger who refuses to move (a PDB allowing zero disruptions) holds up the whole train. Where the analogy breaks: you can't uncouple the new engine and put the old one back. AKS doesn't downgrade a Kubernetes minor version, so the way back is forward, or a rebuilt cluster.

#### Worked example: the apps pool goes to 1.37

Illustrative. The `apps` pool has nine nodes and `maxSurge: 33%`. AKS rounds a percentage up, so it adds three surge nodes. It then cordons and drains three old nodes, waits the 5-minute soak, deletes them, and repeats. Three rounds later all nine nodes are on 1.37. Each round needs three extra `Standard_D8s_v5` VMs, so 24 spare vCPUs of quota, and node IP addresses in the subnet.

> **Boundary check:** surge protects capacity, not correctness. It can't save a workload that uses a removed API, a single replica, or a PDB that never allows a move. And there's no rollback button for the control plane.

**Edge case: not enough quota.** The upgrade fails as it tries to create surge nodes. Raise the quota first, or lower `maxSurge` for that run.

> **Mini-challenge:** the subscription has 16 spare vCPUs in the `Dsv5` family. The `apps` pool (nine 8-vCPU nodes, `maxSurge: 33%`) is due for a node image upgrade on Saturday at 02:00. What happens, and what are your two cheapest options?
>
> <details><summary>Answer</summary>
>
> Three surge nodes need 24 vCPUs; only two fit, so the upgrade fails at the surge step and the pool stays on the old image. Either raise the vCPU quota before Saturday, or set `maxSurge` to 2 (or 22%) so each round fits in 16 vCPUs. Slower, but it finishes.
>
> </details>

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Standard tier** for anything customers depend on, and for any cluster bigger than a handful of nodes. The SLA and the extra control-plane capacity are the cheapest reliability you'll buy.
- **Separate system and user pools**, with the `CriticalAddonsOnly` taint on system, in every production cluster.
- **Dedicated, tainted pools** for workloads with a different shape: batch jobs, GPU inference, memory-heavy search indexes, spot-tolerant work.
- **Your own FlowSchemas** as soon as automation (CI, dashboards, operators) shares a cluster with humans.
- **AKS Automatic** for new clusters where the team wants Kubernetes' API but not node-pool design: new squads, sandboxes, greenfield platforms that can accept its defaults.
- **Fleet Manager update runs** once you have more than one or two clusters that must upgrade in a safe order.

### When NOT to use it

- **Don't over-split pools.** Every pool has its own surge capacity, its own upgrade, its own minimum size and its own wasted headroom. Three to five pools is typical; one per team is an anti-pattern. Use namespaces, quotas and policy for team boundaries.
- **Don't use node affinity where a topology spread or a request would do.** Pinning a service to named nodes defeats the scheduler and breaks during upgrades.
- **Don't treat Premium and LTS as an upgrade strategy.** LTS is for workloads that genuinely can't move (a certified vendor component, a regulator's freeze), not for teams that haven't practised upgrading.
- **Don't pick AKS Automatic if you need what it doesn't do yet**: Windows nodes or IPv6 under NAP, or networking and pool layouts it doesn't allow. Check the current limits before committing.
- **Don't write controllers that poll.** If you build an operator, use informers and watches, set sensible resync periods, and keep status writes rare.

### Hard boundaries and costs

| Boundary | What it means |
|---|---|
| Free tier has no SLA | Not for production. Moving to Standard is an in-place update. |
| Version support window | About a year per AKS minor. Out-of-support clusters still run but lose fixes and support. |
| One minor version at a time | Falling behind turns one upgrade into several in a row. |
| Removed APIs | Manifests using removed API versions fail after an upgrade. Scan before each minor. |
| PodDisruptionBudgets | A PDB that allows zero disruptions blocks drains, and therefore upgrades, until the drain timeout fails them. |
| Surge capacity | Surge nodes need VM quota and IP addresses. Flat Azure CNI subnets run out during upgrades first ([Chapter 4](#k8s-networking); address planning in [CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo)). |
| Scheduler sees requests only | Missing or wrong requests make placement and eviction unpredictable. |
| Kubelet eviction order | Pods over their requests are evicted first, whatever their priority. |
| etcd object size | About 1.5 MiB per object; 1 MiB for ConfigMaps and Secrets. Big Helm releases and generated ConfigMaps hit it. |
| Admission webhooks | A failing webhook with `failurePolicy: Fail` can block every write, including recovery. |
| Node resource group | Managed by AKS. Manual edits are reverted or break upgrades. |
| Azure Linux 2.0 | Images removed on 2026-03-31; pools still on it can't scale or upgrade normally. Migrate to Azure Linux 3.0. |

> **Mini-challenge:** a service runs 2 replicas with a PDB of `minAvailable: 2`. The node pool upgrade starts with `maxSurge: 33%`. What happens, and what's the smallest fix?
>
> <details><summary>Answer</summary>
>
> The upgrade adds surge nodes and cordons the first old node, then tries to evict one of the service's pods. The PDB allows zero disruptions (2 available, 2 required), so the eviction is refused again and again until the drain timeout, and then the upgrade fails on that node. The smallest fix is `maxUnavailable: 1` on the PDB (or 3 replicas with `minAvailable: 2`), so one pod can move at a time while the other keeps serving.
>
> </details>

## AKS vs Azure Container Apps lens

Container Apps runs on Kubernetes-based infrastructure that Microsoft operates, but it hides the control plane completely. There's no `kubectl`, no API server you can reach, no etcd, no node pools and no upgrades for you to schedule.

| Control-plane concern | On AKS | On ACA | What you gain or lose with ACA |
|---|---|---|---|
| Kubernetes API | Full API, CRDs, operators, admission webhooks | None; you use the ACA resource model through ARM | Lose: operators, custom admission, the ecosystem. Gain: nothing to secure or throttle. |
| Tier and SLA | Choose Free, Standard or Premium | Service-level SLA defined by ACA | Gain: no tier decision. |
| Upgrades | Your cadence, windows, surge, PDBs, Fleet update runs | Platform-managed; you don't see them | Gain: no upgrade practice needed. Lose: no control of timing or version. |
| Node pools, taints, affinity | Design pools, taints, affinity, priority classes | **Workload profiles** (Consumption or Dedicated sizes) per app | Gain: simpler. Lose: fine placement control. |
| API server protection (APF) | Tune FlowSchemas | Not applicable | Gain: no noisy-neighbour problem at the API level. |
| Batch work | Jobs and CronJobs on a tainted pool | **ACA jobs** (manual, scheduled or event-driven) | Similar outcome, less control. |
| Versions | Pick from 1.35 to 1.37, or LTS on Premium (which still covers 1.34) | Not exposed | Lose: no way to pin a Kubernetes behaviour. |

The month-1 crises map neatly. The batch-evicts-CoreDNS outage can't happen on ACA in that form, because you don't share nodes with system add-ons. The CI-script flood can't happen either, because there's no Kubernetes API to flood. And the fear of upgrades disappears, because upgrades aren't yours. That's ACA's whole value proposition: it removes the control-plane chapter from your job. What it removes with it is the Kubernetes API itself, which CloudCart's platform team needs for operators, GitOps controllers and policy. Mahesh's month-10 debate in [Chapter 11](#k8s-aks-vs-aca) weighs that trade across twelve dimensions, building on [Q51. For the whole organisation, would you standardise on Azure Container Apps or AKS?](#services-interview-principal/h-q51-for-the-whole-organisation-would-you-standardise-on-azure-container-apps-or-aks) in the Services track.

> **Boundary check:** ACA hides the control plane; it doesn't remove capacity limits, cold starts or noisy neighbours inside a shared environment.

> **Mini-challenge:** Malini's loyalty squad needs three HTTP APIs, a nightly points-expiry job and a Service Bus consumer. No operators, no custom admission. Which month-1 lessons would they have to learn on AKS, and which platform would you give them?
>
> <details><summary>Answer</summary>
>
> On AKS they'd inherit node pools, taints, priority, APF and upgrade practice. On ACA none of those exist for them: the job becomes an ACA scheduled job and the consumer scales on queue depth. Give them ACA, and write down the trigger that would move them to AKS later, such as needing an operator.
>
> </details>

## Production YAML and commands

### 1. Create the cluster: Standard tier, Entra only, three pools

The cluster and its pools are defined in Terraform in CloudCart's platform repository, with OIDC from the pipeline (see [Terraform: a plan, a state and a lock](#az-iac/h-terraform-a-plan-a-state-and-a-lock)). The equivalent `az` commands show every decision in one place. Networking flags are explained in Chapter 4; the identity flags in Chapter 8.

```bash
RG=rg-cloudcart-prod-uks
AKS=aks-cloudcart-prod-uks

# The cluster with its system pool. Standard tier, Entra-only access, Azure RBAC,
# Azure Linux 3.0 nodes, patch auto-upgrades, weekly node images.
az aks create -g $RG -n $AKS --location uksouth \
  --tier standard \
  --kubernetes-version 1.36 \
  --os-sku AzureLinux \
  --enable-aad --enable-azure-rbac --disable-local-accounts \
  --enable-oidc-issuer --enable-workload-identity \
  --network-plugin azure --network-plugin-mode overlay --network-dataplane cilium \
  --nodepool-name system --node-count 3 --node-vm-size Standard_D4s_v5 \
  --zones 1 2 3 \
  --nodepool-taints CriticalAddonsOnly=true:NoSchedule \
  --auto-upgrade-channel patch \
  --node-os-upgrade-channel NodeImage \
  --attach-acr crcloudcart

# The apps pool: user mode, autoscaled, zonal, surge 33% for upgrades.
az aks nodepool add -g $RG --cluster-name $AKS -n apps \
  --mode User --os-sku AzureLinux \
  --node-vm-size Standard_D8s_v5 --zones 1 2 3 \
  --enable-cluster-autoscaler --min-count 3 --max-count 30 \
  --max-surge 33% \
  --labels workload=apps

# The batch pool: spot VMs, can scale to zero, tainted so only jobs land here.
az aks nodepool add -g $RG --cluster-name $AKS -n batch \
  --mode User --os-sku AzureLinux \
  --node-vm-size Standard_E8s_v5 \
  --priority Spot --eviction-policy Delete --spot-max-price -1 \
  --enable-cluster-autoscaler --min-count 0 --max-count 20 \
  --node-taints workload=batch:NoSchedule \
  --labels workload=batch

# Moving an existing Free cluster to Standard is an in-place update
az aks update -g $RG -n $AKS --tier standard
```

Spot pools automatically get the `kubernetes.azure.com/scalesetpriority=spot:NoSchedule` taint, so batch pods must tolerate both taints. Check the current docs for the flag names on your CLI version; they change slowly but they do change.

### 2. Priority classes, limits and quotas for every namespace

```yaml
# Customer-facing APIs win scheduling contests against batch work.
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata:
  name: cloudcart-high
value: 100000
globalDefault: false
description: "Customer-facing APIs such as basket-api and checkout-api"
---
# Batch work never preempts anything, and is the first to be preempted.
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata:
  name: cloudcart-batch
value: 1000
preemptionPolicy: Never
globalDefault: false
description: "Jobs and CronJobs on the batch pool"
---
# Every container in the namespace gets requests even if the author forgot.
apiVersion: v1
kind: LimitRange
metadata:
  name: defaults
  namespace: checkout
spec:
  limits:
    - type: Container
      defaultRequest: { cpu: 100m, memory: 256Mi }
      default: { memory: 256Mi }          # memory limit defaults to the request
      max: { memory: 4Gi }
---
# The namespace can't request more than its share of the cluster.
apiVersion: v1
kind: ResourceQuota
metadata:
  name: checkout-quota
  namespace: checkout
spec:
  hard:
    requests.cpu: "40"
    requests.memory: 120Gi
    limits.memory: 120Gi
    pods: "300"
```

### 3. The batch CronJob, confined to the batch pool

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: order-reconcile
  namespace: checkout
spec:
  schedule: "30 1 * * *"
  timeZone: "Europe/London"
  concurrencyPolicy: Forbid            # never two runs at once
  startingDeadlineSeconds: 600
  successfulJobsHistoryLimit: 3
  failedJobsHistoryLimit: 3
  jobTemplate:
    spec:
      parallelism: 40
      completions: 40
      completionMode: Indexed          # each pod handles one slice of the settlement file
      backoffLimitPerIndex: 2
      activeDeadlineSeconds: 10800     # three hours, then stop
      ttlSecondsAfterFinished: 86400
      template:
        metadata:
          labels:
            app.kubernetes.io/name: order-reconcile
        spec:
          priorityClassName: cloudcart-batch
          restartPolicy: Never
          automountServiceAccountToken: false
          terminationGracePeriodSeconds: 60
          # Permit: the batch pool's own taint, and the spot taint AKS adds
          tolerations:
            - key: workload
              operator: Equal
              value: batch
              effect: NoSchedule
            - key: kubernetes.azure.com/scalesetpriority
              operator: Equal
              value: spot
              effect: NoSchedule
          # Attract, and require: these pods may only run on the batch pool
          affinity:
            nodeAffinity:
              requiredDuringSchedulingIgnoredDuringExecution:
                nodeSelectorTerms:
                  - matchExpressions:
                      - key: kubernetes.azure.com/agentpool
                        operator: In
                        values: ["batch"]
          securityContext:
            runAsNonRoot: true
            runAsUser: 1654
            runAsGroup: 1654
            seccompProfile: { type: RuntimeDefault }
          containers:
            - name: reconcile
              image: crcloudcart.azurecr.io/order-reconcile@sha256:3b8e1f0c2a4d6e8f0b1c3d5e7f9a1b2c4d6e8f0a1b3c5d7e9f0a2b4c6d8e0f1a
              resources:
                requests: { cpu: 500m, memory: 1536Mi }
                limits: { memory: 1536Mi }     # equal to the request: no surprise evictions
              # A Job gets no traffic, so no readiness probe. Liveness catches a hung worker.
              livenessProbe:
                httpGet: { path: /healthz/live, port: 8080 }
                initialDelaySeconds: 30
                periodSeconds: 30
                failureThreshold: 4
              securityContext:
                allowPrivilegeEscalation: false
                readOnlyRootFilesystem: true
                capabilities: { drop: ["ALL"] }
              volumeMounts:
                - { name: tmp, mountPath: /tmp }
          volumes:
            - name: tmp
              emptyDir: { sizeLimit: 256Mi }
```

The DNS storm has a fix of its own: CloudCart caches the domain lookups in the job and scales CoreDNS horizontally. CoreDNS tuning, `ndots` and NodeLocal DNSCache are in [Chapter 4](#k8s-networking).

**Edge cases and exceptions:**

- **Spot evictions count as failures.** When Azure reclaims a spot node, the pod's failure counts against `backoffLimitPerIndex`. A `podFailurePolicy` rule that ignores the `DisruptionTarget` condition stops reclaims from failing an index (check the current docs for its interaction with per-index limits).
- **A missed schedule.** If the batch pool takes longer than `startingDeadlineSeconds` (10 minutes) to scale from zero, that night's run is skipped, not delayed. Watch the CronJob's `lastScheduleTime`.

### 4. A PodDisruptionBudget that lets upgrades through

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: basket-api
  namespace: basket
spec:
  maxUnavailable: 1                     # always allows one pod to move; never blocks a drain forever
  unhealthyPodEvictionPolicy: AlwaysAllow   # pods that are already unready can be evicted
  selector:
    matchLabels:
      app.kubernetes.io/name: basket-api
```

Pair it with at least three replicas and a topology spread across zones, which Chapter 3 covers, and drains never wait on this service. The rolling-update basics behind this are in [Strategy 2: Rolling update](#services-deployments/h-strategy-2-rolling-update).

> **Boundary check:** a PDB only limits *voluntary* evictions: drains, upgrades, the autoscaler. A node crash or a spot reclaim ignores it. And with one replica, `maxUnavailable: 1` lets the drain through by taking the service down, so the replica count is part of the fix. More in [PodDisruptionBudgets: how many may leave at once](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once).

### 5. API Priority and Fairness for CI pipelines

```yaml
# A small, isolated share of API server concurrency for CI.
apiVersion: flowcontrol.apiserver.k8s.io/v1
kind: PriorityLevelConfiguration
metadata:
  name: ci-low
spec:
  type: Limited
  limited:
    nominalConcurrencyShares: 5          # small compared with the built-in levels
    lendablePercent: 0                   # don't borrow the CI share back for others either
    limitResponse:
      type: Queue
      queuing:
        queues: 16
        handSize: 4                      # shuffle sharding: each flow uses 4 of 16 queues
        queueLengthLimit: 20
---
# Route every request from the CI pipelines' Entra group into ci-low.
apiVersion: flowcontrol.apiserver.k8s.io/v1
kind: FlowSchema
metadata:
  name: ci-pipelines
spec:
  priorityLevelConfiguration:
    name: ci-low
  matchingPrecedence: 1000               # lower number wins; above the system schemas
  distinguisherMethod:
    type: ByUser                         # one flow per pipeline identity
  rules:
    - subjects:
        - kind: Group
          group:
            name: "00000000-0000-0000-0000-000000000000"   # object ID of grp-aks-ci in Entra
      resourceRules:
        - verbs: ["*"]
          apiGroups: ["*"]
          resources: ["*"]
          clusterScope: true
          namespaces: ["*"]
```

```bash
# Which FlowSchema and priority level handled my request?
kubectl get --raw /api/v1/namespaces/basket/pods -v=8 2>&1 | grep -i 'x-kubernetes-pf'

# Live view of every priority level: seats in use, queued and rejected requests
kubectl get --raw /debug/api_priority_and_fairness/dump_priority_levels

# Replace polling with a watch in every pipeline
kubectl rollout status deployment/basket-api -n basket --timeout=10m
```

### 6. Planned maintenance, surge and upgrades

```bash
# When: Kubernetes auto-upgrades and node OS upgrades in separate windows
az aks maintenanceconfiguration add -g $RG --cluster-name $AKS \
  --name aksManagedAutoUpgradeSchedule \
  --schedule-type Weekly --day-of-week Tuesday --interval-weeks 1 \
  --start-time 02:00 --duration 4 --utc-offset +00:00

az aks maintenanceconfiguration add -g $RG --cluster-name $AKS \
  --name aksManagedNodeOSUpgradeSchedule \
  --schedule-type Weekly --day-of-week Saturday --interval-weeks 1 \
  --start-time 02:00 --duration 4 --utc-offset +00:00

# How: surge, drain timeout (minutes) and soak time (minutes) per pool
az aks nodepool update -g $RG --cluster-name $AKS -n apps \
  --max-surge 33% --drain-timeout 30 --node-soak-duration 5

# What is available, and what is the cluster running?
az aks get-upgrades -g $RG -n $AKS -o table
az aks nodepool list -g $RG --cluster-name $AKS \
  --query "[].{pool:name, k8s:currentOrchestratorVersion, image:nodeImageVersion}" -o table

# A manual minor upgrade: control plane first, then each pool
az aks upgrade -g $RG -n $AKS --kubernetes-version 1.37 --control-plane-only
az aks nodepool upgrade -g $RG --cluster-name $AKS -n system --kubernetes-version 1.37
az aks nodepool upgrade -g $RG --cluster-name $AKS -n apps   --kubernetes-version 1.37

# A node image upgrade only: patches the OS, containerd and runc, same Kubernetes version
az aks nodepool upgrade -g $RG --cluster-name $AKS -n apps --node-image-only

# Watch it happen
kubectl get nodes -L kubernetes.azure.com/node-image-version -w
kubectl get events -A --field-selector reason=FailedEviction
```

Pick the exact patch version from `az aks get-upgrades`; AKS sometimes lags upstream patches by a few weeks.

### 7. Fleet Manager update run across dev, staging and production

Shape only; check the current Fleet docs for exact flags and the strategy file format.

```bash
# One fleet with three members, each tagged with an update group
az fleet create -g rg-cloudcart-fleet -n fleet-cloudcart --location uksouth
for env in dev stg prod; do
  az fleet member create -g rg-cloudcart-fleet -f fleet-cloudcart -n aks-$env \
    --member-cluster-id "$(az aks show -g rg-cloudcart-$env-uks -n aks-cloudcart-$env-uks --query id -o tsv)" \
    --update-group $env
done

# The strategy: dev, wait a day; staging, wait three days; then production
cat > strategy.json <<'JSON'
{
  "stages": [
    { "name": "dev",     "groups": [ { "name": "dev"  } ], "afterStageWaitInSeconds": 86400 },
    { "name": "staging", "groups": [ { "name": "stg"  } ], "afterStageWaitInSeconds": 259200 },
    { "name": "prod",    "groups": [ { "name": "prod" } ] }
  ]
}
JSON
az fleet updatestrategy create -g rg-cloudcart-fleet -f fleet-cloudcart \
  -n dev-stg-prod --stages strategy.json

# A run: Kubernetes 1.37 plus the latest node image, following that strategy
az fleet updaterun create -g rg-cloudcart-fleet -f fleet-cloudcart -n to-1-37 \
  --upgrade-type Full --kubernetes-version 1.37 \
  --node-image-selection Latest --update-strategy-name dev-stg-prod
az fleet updaterun start -g rg-cloudcart-fleet -f fleet-cloudcart -n to-1-37
az fleet updaterun show  -g rg-cloudcart-fleet -f fleet-cloudcart -n to-1-37 -o table
```

### 8. Seeing the anatomy for yourself

```bash
# Control plane: what the API server says about itself (you can't see its VMs on AKS)
kubectl get --raw='/readyz?verbose'
kubectl get --raw /version
kubectl api-resources --verbs=list -o wide | head

# Leader election: which controller-manager and scheduler instances hold the Leases
kubectl get lease -n kube-system

# Node heartbeats: one Lease per node, renewed every few seconds
kubectl get lease -n kube-node-lease

# Pools, taints and what landed where
kubectl get nodes -L kubernetes.azure.com/agentpool,kubernetes.azure.com/mode,topology.kubernetes.io/zone
kubectl describe node -l kubernetes.azure.com/agentpool=system | grep -A2 Taints
kubectl get pods -n kube-system -o wide | grep -E 'coredns|konnectivity|metrics-server'

# Capacity vs allocatable: what AKS reserves for the OS and kubelet
kubectl describe node "$(kubectl get nodes -o name | head -1)" | grep -A6 -E '^Capacity|^Allocatable'

# Why is a pod Pending? The scheduler tells you.
kubectl describe pod -n checkout -l app.kubernetes.io/name=order-reconcile | grep -A5 Events

# Which pods would be evicted first under memory pressure? Those using more than they requested.
kubectl top pods -A --sort-by=memory | head -20
```

### Production checklist

- [ ] Production and staging clusters are on the **Standard** tier; Premium with LTS only by documented exception.
- [ ] Kubernetes version within the AKS support window, at most one minor behind the newest GA; the next minor is already tested in dev.
- [ ] Local accounts disabled; Entra authentication with Azure RBAC or Kubernetes RBAC on groups.
- [ ] A system pool of at least three zonal nodes with `CriticalAddonsOnly=true:NoSchedule`; workloads in separate user pools.
- [ ] Batch, spot, GPU or memory-heavy work on dedicated tainted pools, with tolerations plus required node affinity.
- [ ] Every namespace has a `LimitRange` and a `ResourceQuota`; every container has requests; memory request equals memory limit.
- [ ] Priority classes for customer-facing APIs and for batch (`preemptionPolicy: Never`).
- [ ] FlowSchemas for CI, dashboards and in-house operators; no polling loops in pipelines.
- [ ] Admission webhooks scoped away from `kube-system`, highly available on the system pool, with short timeouts.
- [ ] Auto-upgrade channel and node OS upgrade channel set deliberately; planned maintenance windows for both.
- [ ] `maxSurge`, drain timeout and soak time set per pool; IP and quota headroom for surge nodes.
- [ ] PDBs use `maxUnavailable: 1` or leave room to move; no PDB allows zero disruptions.
- [ ] Removed-API scan in CI before each minor upgrade.
- [ ] Fleet Manager update run: dev, then staging, then production, with waits and checks between stages.
- [ ] Nothing changed by hand in the node resource group; no node pools on Azure Linux 2.0.

## War stories

> **War story:** *The webhook that locked the door from inside.* A team installed a policy engine with a validating webhook set to `failurePolicy: Fail` for all namespaces. During a node pool upgrade, the webhook's two pods were drained at the same time. With the webhook unreachable, the API server refused every create, including the replacement webhook pods and the CoreDNS pods being rescheduled. The cluster could not heal itself until someone deleted the webhook configuration. **Lesson:** exclude `kube-system` and the webhook's own namespace, run three replicas with a PDB on the system pool, and decide `failurePolicy` per rule, not per tool.

> **War story:** *The Friday surge that had nowhere to go.* An upgrade with a generous surge setting started on a Friday afternoon, during a regional demand spike. The surge nodes couldn't be allocated: the subscription's vCPU quota for that VM family was nearly used, and the flat-CNI subnet had too few free IPs for the surge nodes' pods. The upgrade sat half-done over the weekend, with old and new node images side by side. **Lesson:** check quota and IP headroom before upgrades, run them in planned windows midweek, and let Fleet stages catch problems in dev first.

> **War story:** *Priority didn't save CoreDNS.* This chapter's own crisis is a common pattern across many companies: teams assume a high priority class protects a pod from eviction. It protects it during *scheduling*; under node pressure, the kubelet first evicts pods using more than they requested. **Lesson:** give critical pods accurate requests, keep them on their own pool, and treat priority as a tiebreaker, not armour.

## Interview corner

**Q1. Walk me through what happens between `kubectl apply` and a running pod.**

kubectl sends the object to the API server, which authenticates (on AKS, an Entra token via kubelogin), authorises, applies priority and fairness, runs mutating admission, validates the schema, runs validating admission and writes to etcd, where Raft commits it on a majority of members. kubectl returns there. The Deployment controller, watching Deployments, creates a ReplicaSet; the ReplicaSet controller creates pods with no node; the scheduler filters and scores nodes and binds the pod; the kubelet on that node sees the binding, asks containerd to create the sandbox (CNI gives it an IP), pull the image and start the containers, runs probes, and reports Ready; the EndpointSlice controller adds the pod to the Service and kube-proxy or Cilium programs it. Every hand-off is a write plus a watch. More in [k8s-interview-tier1](#k8s-interview-tier1).

**Q2. Why does etcd need an odd number of members, and what happens when it loses quorum?**

Raft commits a write once a majority has stored it. Three members tolerate one failure; five tolerate two; four tolerate only one, the same as three, with more replication cost. Without a majority, no leader can be elected and etcd refuses writes, so the API server can't change anything, though running pods keep running because kubelets and containers don't need etcd to stay up. On AKS, Microsoft operates etcd, so your concern is not quorum but not abusing it: small objects, little churn, pruned Helm history.

**Q3. What's the difference between taints and tolerations and node affinity? How do you dedicate a pool?**

A taint on a node repels pods that don't tolerate it. A toleration permits a pod onto a tainted node but doesn't send it there. Node affinity attracts a pod to labelled nodes but doesn't keep others away. To dedicate a pool you need both halves: a taint so other pods stay off, and a toleration plus required node affinity so the workload goes there and only there. For the system pool, AKS uses `CriticalAddonsOnly=true:NoSchedule`, which its add-ons tolerate.

**Q4. How do you upgrade AKS without fear?**

Make it frequent and staged. Node images weekly through the node OS channel in a maintenance window; Kubernetes minors every few months, one at a time, never at the bottom of the support window. Surge per pool with quota and IP headroom; PDBs that always allow one pod to move; removed-API scans before each minor. Roll through dev, staging and production with a Fleet Manager update run, with waits and checks between stages. Standard tier for the SLA; Premium LTS only for genuine exceptions. Deeper scenarios are in [k8s-interview-tier3](#k8s-interview-tier3).

**Q5. A CI system is flooding your API server with LIST calls. What do you do?**

Short term: create a FlowSchema matching the CI identity and route it to its own limited priority level, so it gets 429s and everyone else doesn't; confirm with the `X-Kubernetes-PF` response headers. Then fix the client: use `kubectl rollout status` or watches instead of polling, scope lists to one namespace and a label selector, and use pagination. Move production to the Standard tier so the control plane has more capacity. The broader principle: in Kubernetes, clients watch, they don't poll.

## Check your understanding

1. **Recall:** which component is the only one that reads and writes etcd?

<details><summary>Answer</summary>

The kube-apiserver. The scheduler, controllers and kubelets are all ordinary API clients.

</details>

2. **What happens if** the API server is unreachable for ten minutes? Do running pods stop?

<details><summary>Answer</summary>

No. Running pods keep serving and the kubelet still restarts crashed containers. Nothing can change: no rollouts, no scaling, no replacement of pods from a failed node.

</details>

3. **What happens if** a pod with the highest priority class uses more memory than it requested when its node hits memory pressure?

<details><summary>Answer</summary>

It's among the first evicted. The kubelet ranks pods over their requests ahead of those within them; priority only orders pods within each group. That's Thursday's CoreDNS outage.

</details>

4. **Recall:** what three settings decide how an AKS node pool upgrade behaves, and what two decide when it happens?

<details><summary>Answer</summary>

How: `maxSurge` (or `maxUnavailable`), the drain timeout and the node soak duration. When: the auto-upgrade channels and the planned maintenance windows.

</details>

5. **Which would you choose** for a production cluster that has to stay on 1.35 for a certified vendor component: Standard or Premium?

<details><summary>Answer</summary>

Premium with LTS, opted in, for that cluster only, with the LTS end date in the risk register. Everything else stays on Standard and keeps upgrading.

</details>

## Key takeaways

1. **Everything goes through the API server.** Components never call each other; they write objects and watch for changes.
2. **The API server pipeline** is authentication, authorisation, priority and fairness, mutating admission, validation, validating admission, then etcd. Admission is your last chance to change or refuse.
3. **etcd uses Raft**: one leader, majority commit, odd member counts. On AKS Microsoft runs it; you keep it small.
4. **The scheduler filters, then scores, using requests only.** Pending is a queue with a reason; read it.
5. **Controllers are level-triggered reconciliation loops.** That idea is the foundation of everything from Deployments to GitOps.
6. **The kubelet turns pods into containers** via containerd, CNI and CSI, and evicts pods that exceed their requests first.
7. **Standard tier for production**, Premium only for LTS, Free for experiments. AKS Automatic when its defaults fit.
8. **System pool with `CriticalAddonsOnly`, tainted pools for different workloads**, tolerations plus required affinity to dedicate them.
9. **Upgrades are a rhythm**: N-1 default, one minor at a time, weekly node images, surge, sane PDBs, maintenance windows and Fleet Manager update runs.

> 🔗 **Deep dive:** [Chapter 3](#k8s-pod-lifecycle) zooms in on the end of the `kubectl apply` journey: pod phases, container states, probes, resources and the termination sequence. The whole track's map is in [The CloudCart story](#k8s-story), and the commands in this chapter are collected in the [AKS and kubectl cheat sheet](#k8s-cheatsheet).

## Sources

- Kubernetes docs: [Cluster architecture](https://kubernetes.io/docs/concepts/architecture/), [Kubernetes components](https://kubernetes.io/docs/concepts/overview/components/), [Controlling access to the Kubernetes API](https://kubernetes.io/docs/concepts/security/controlling-access/), [Admission control](https://kubernetes.io/docs/reference/access-authn-authz/admission-controllers/), [Validating admission policy](https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/) and [Pod Security Admission](https://kubernetes.io/docs/concepts/security/pod-security-admission/)
- Kubernetes docs: [API Priority and Fairness](https://kubernetes.io/docs/concepts/cluster-administration/flow-control/), [Efficient detection of changes](https://kubernetes.io/docs/reference/using-api/api-concepts/#efficient-detection-of-changes) and [Operating etcd clusters for Kubernetes](https://kubernetes.io/docs/tasks/administer-cluster/configure-upgrade-etcd/)
- Kubernetes docs: [Kubernetes scheduler](https://kubernetes.io/docs/concepts/scheduling-eviction/kube-scheduler/), [Scheduling framework](https://kubernetes.io/docs/concepts/scheduling-eviction/scheduling-framework/), [Taints and tolerations](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/), [Assigning pods to nodes](https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/), [Pod priority and preemption](https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/) and [Node-pressure eviction](https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/)
- Kubernetes docs: [Controllers](https://kubernetes.io/docs/concepts/architecture/controller/), [Nodes and heartbeats](https://kubernetes.io/docs/concepts/architecture/nodes/), [Disruptions and PodDisruptionBudgets](https://kubernetes.io/docs/concepts/workloads/pods/disruptions/) and [Version skew policy](https://kubernetes.io/releases/version-skew-policy/)
- Kubernetes: [Releases](https://kubernetes.io/releases/) and [Kubernetes v1.37 release blog](https://kubernetes.io/blog/2026/08/26/kubernetes-v1-37-release/)
- etcd: [etcd documentation](https://etcd.io/docs/) and the Raft paper, Ongaro and Ousterhout, [In Search of an Understandable Consensus Algorithm](https://raft.github.io/raft.pdf)
- Microsoft Learn: [Core Kubernetes concepts for AKS](https://learn.microsoft.com/azure/aks/core-aks-concepts), [Supported Kubernetes versions in AKS](https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions), [Long-term support](https://learn.microsoft.com/azure/aks/long-term-support) and [Free, Standard and Premium pricing tiers](https://learn.microsoft.com/azure/aks/free-standard-pricing-tiers)
- Microsoft Learn: [AKS Automatic overview](https://learn.microsoft.com/azure/aks/intro-aks-automatic) and [Node Auto Provisioning](https://learn.microsoft.com/azure/aks/node-auto-provisioning)
- Microsoft Learn: [System node pools](https://learn.microsoft.com/azure/aks/use-system-pools), [Multiple node pools](https://learn.microsoft.com/azure/aks/create-node-pools), [Spot node pools](https://learn.microsoft.com/azure/aks/spot-node-pool) and [Advanced scheduler features in AKS](https://learn.microsoft.com/azure/aks/operator-best-practices-advanced-scheduler)
- Microsoft Learn: [Upgrade an AKS cluster](https://learn.microsoft.com/azure/aks/upgrade-aks-cluster), [Upgrade options and recommendations](https://learn.microsoft.com/azure/aks/upgrade-cluster), [Auto-upgrade channels](https://learn.microsoft.com/azure/aks/auto-upgrade-cluster), [Node OS auto-upgrade](https://learn.microsoft.com/azure/aks/auto-upgrade-node-os-image), [Node image upgrade](https://learn.microsoft.com/azure/aks/node-image-upgrade) and [Planned maintenance](https://learn.microsoft.com/azure/aks/planned-maintenance)
- Microsoft Learn: [Azure Kubernetes Fleet Manager update orchestration](https://learn.microsoft.com/azure/kubernetes-fleet/update-orchestration)
- Microsoft Learn: [Azure Linux support cycle](https://learn.microsoft.com/en-us/azure/azure-linux/support-cycle) and [Microsoft Entra integration with AKS](https://learn.microsoft.com/azure/aks/enable-authentication-microsoft-entra-id)
- Microsoft Learn: [Azure Container Apps overview](https://learn.microsoft.com/azure/container-apps/overview), [Workload profiles](https://learn.microsoft.com/azure/container-apps/workload-profiles-overview) and [Jobs in Container Apps](https://learn.microsoft.com/azure/container-apps/jobs)
- AKS engineering blog: [blog.aks.azure.com](https://blog.aks.azure.com/)
