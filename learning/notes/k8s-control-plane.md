---
title: Chapter 2 · Control plane vs worker nodes: the anatomy of AKS
track: Kubernetes and AKS
date: 2026-12-02
summary: How the kube-apiserver, etcd, the scheduler and the controller manager turn a kubectl apply into a running pod, through admission, watches, Raft and reconciliation loops. What the kubelet, containerd and kube-proxy do on each node. What Azure manages and what you still own. How to choose between the Free, Standard and Premium tiers and AKS Automatic. How CloudCart separated system, app and batch node pools with taints and affinity, and learned to upgrade without fear.
---

It's 01:45 at night. Kiran types one short command, and the answer takes eleven seconds. Which part of the cluster is in trouble, and which part decides what happens next? After this chapter you know every part by its one job. So you can say why a pod keeps waiting, why the API is slow and why an upgrade stalls.

## Learning objectives

After reading this page, you'll be able to:

- Explain the job of each control plane part.
- Describe what happens from `kubectl apply` to a running pod.
- Choose an AKS tier and lay out node pools.
- Plan upgrades that don't get stuck.
- Explain what Microsoft manages and what you manage.

## In short

A Kubernetes cluster has two kinds of machine and one rule between them. The **control plane** stores what you *want* and decides what should happen. The **worker nodes** do the work and report back. All parts talk only through the **API server**.

The control plane has four parts. Each has one job:

1. **kube-apiserver** is the only front door. It authenticates you (checks who you are) and authorises you (checks what you may do). It runs **admission** (last checks and changes: mutating, then validating) and stores the result in etcd. Everyone else can **watch** for changes. **API Priority and Fairness** (APF) stops one noisy client from taking everything.
2. **etcd** is the cluster's memory. It is a small key-value store that is strongly consistent (every read sees the latest write). It keeps its copies the same with the **Raft** consensus (agreement) protocol.
3. **kube-scheduler** watches for pods with no node. It **filters** out nodes that can't run them and **scores** the rest. It writes the winner into the pod.
4. **kube-controller-manager** runs dozens of **reconciliation loops**. Each loop compares desired state with actual state and reduces the difference towards zero.

Each worker node runs three things:

- the **kubelet**, which turns pod specs into containers through **containerd** (see [Chapter 1](#k8s-containers));
- a networking agent: **kube-proxy**, or Cilium's eBPF datapath that replaces it;
- the CNI plugin (the part that sets up pod networking).

On **AKS**, Microsoft runs the control plane for you. You never see etcd or the API server's VMs. You own the nodes, what runs on them and when they are upgraded. Key facts:

- **Tiers:** Free (no SLA, an uptime promise; best for about 10 nodes or fewer), **Standard** (an uptime SLA backed by money), **Premium** (Standard plus **Long-Term Support**).
- **Versions:** Kubernetes **1.38** came out on 16 December 2026. On AKS it is planned for February 2027. AKS supports **1.35 to 1.37**. 1.34 left standard support in November 2026, but LTS on Premium still covers it. The portal and CLI default to **N-1** (one version behind the newest). LTS needs Premium, and you must turn it on.
- **AKS Automatic** (GA 2025-09-16) always uses the Standard tier. It defaults to Azure Linux, Azure CNI Overlay powered by Cilium and Node Auto Provisioning. From 1.36, new Automatic clusters default to Gateway API.
- **System node pools** run add-ons the cluster needs, such as CoreDNS. Use a taint (a "keep away" mark) to keep them separate from your apps.
- **Upgrades** are routine work, not special events. Use auto-upgrade channels, node image upgrades, surge settings and planned maintenance windows. **Fleet Manager update runs** (GA) move changes through dev, staging and production in order.

> 🔗 **Deep dive:** first ask "where should a service live?". The Services track compares hosting options in [Azure Kubernetes Service (AKS): owning the building](#services-compute/h-4-azure-kubernetes-service-aks-owning-the-building). The System Design track teaches the theory of consensus in [Part D: consensus in plain English](#sd-coordination/h-part-d-consensus-in-plain-english). This chapter shows how Kubernetes and AKS use it.

## Words you need

| Word | Simple meaning |
|---|---|
| Node | One machine (a VM) in the cluster |
| Pod | The smallest thing Kubernetes runs: one or more containers together |
| Control plane | The part that stores your wishes and makes decisions |
| API server | The one door that every request goes through |
| etcd | The small database that holds the cluster's records |
| Scheduler | The part that picks a node for each new pod |
| Controller | A loop that keeps fixing the gap between wanted and real |
| kubelet | The agent on each node that starts and checks containers |
| Request | The CPU or memory a pod asks to have reserved |
| Eviction | The system removes a pod from a node |
| Node pool | A group of nodes of the same kind |
| Taint | A mark on a node that keeps pods away |
| Toleration | A pod's permission to run on a tainted node |
| Affinity | A pod's rule about which nodes it wants |
| Drain | Move all pods off a node before you work on it |

## The cluster crisis

Four problems reach CloudCart in month 1. The first one comes at night, and the last one has been there all the time.

### Month 1, Thursday 01:40: the batch job that took DNS with it

At 01:45 Kiran's phone wakes her. The alert reads `checkout-api: 5xx rate 38%`. She opens her laptop and types `kubectl get pods -n kube-system`.

The answer takes eleven seconds. Two lines are important: `coredns-7d9f...  0/1  Pending`. "DNS is down," she types into the incident channel.

"Not the provider's. Ours." Somewhere in the UK, buyers are still waiting on the payment page.

It is the end of your first month. `aks-cloudcart-prod-uks` now runs nine services. It is still set up the way the contractor left it:

- **one node pool**, called `nodepool1`, with six nodes;
- on the **Free tier**;
- on Kubernetes 1.35;
- with automatic upgrades switched off.

At 01:30 every night, a CronJob (a job on a timer) called `order-reconcile` starts. It compares the day's orders with the payment provider's settlement file (the record of money paid). A careful developer on the checkout team wrote it.

He set the pods' memory requests to match what he measured in testing: 1.5 GiB each. The job runs 40 pods at the same time, to finish before morning. At 01:30 the scheduler places them on the six nodes.

Almost all the nodes' allocatable (usable) memory is now *requested*.

Then the job starts to look up the email domain of every customer whose order needs a check. That is tens of thousands of DNS lookups a minute. **CoreDNS**, the cluster's DNS server, runs as two pods on the same nodes.

Its cache and connection count grow. Its memory use goes above its own small request. At the same time, the nodes' free memory falls below the kubelet's eviction threshold (the point where it must remove pods).

The kubelet must evict (remove) something. Its ranking rule surprised everyone that night. **Pods using more memory than they requested go first; priority only orders pods within that group.** The batch pods are within their large requests.

CoreDNS has the highest priority class in the cluster, but it is over its small request. At 01:41 the kubelet evicts both CoreDNS pods.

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
    01.45 : Kiran is paged, kubectl is slow, the API server is busy
  section Recovery
    01.49 : Scheduler preemption evicts batch pods to fit CoreDNS
    01.50 : DNS answers again, failed orders retried by order-worker
```

*Nine minutes without cluster DNS. The batch job did its work correctly. The cluster's design let it break everything else.*

The new CoreDNS pods are created at once, but they stay in `Pending` (waiting). No node has enough memory left to request. In the end the scheduler **preempts** (evicts) lower-priority batch pods to make room.

Preemption and graceful termination (clean shutdown) take minutes. For nine minutes, nothing in the cluster can look up a name. **Kiran**, the person on call, gets the alert at 01:45 and finds that even `kubectl` is slow.

In the review, **Ritu** asks the main question of this chapter: "Why were CoreDNS and a batch job competing for the same nodes at all?"

> **Mini-challenge:** suppose CoreDNS had requested 512 MiB and was using 300 MiB, so it was *under* its request. Every batch pod was under its request too. The node still ran short of memory, because the OS used more than AKS kept for it. Which pods does the kubelet evict first now?
>
> <details><summary>Answer</summary>
>
> No pod is over its request, so the first rule gives a tie. The kubelet then ranks by **priority**. The batch pods have the lowest priority and go first. CoreDNS, in `system-cluster-critical`, goes last. Priority can only work when requests are accurate. The full ranking rules are in [QoS classes: who gets evicted first](#k8s-pod-lifecycle/h-qos-classes-who-gets-evicted-first).
>
> </details>

### Thursday 09:00: "what's our SLA?"

At the morning review, **Vikram** asks a simple question: "What uptime do we promise for the cluster?" The answer is: none. The cluster is on the **Free tier**. That tier has no SLA and is meant for small clusters that are not production.

Its API server has fewer resources than a Standard-tier one. Production has been running on a tier designed for experiments.

### Month 1, the next Tuesday: the CI script and the 429s

The next Tuesday, around 11:00, deployments start to fail. The error is `the server has received too many requests and has asked us to try again later` (HTTP 429).

"I can't even list the pods," Kiran writes in the incident channel.

"Neither can I," writes Ritu. "Who else is asking?"

The cause is a CI script (part of the build pipeline) that was meant to help. Someone wanted to show rollout progress live in the pipeline logs. So they wrote a loop that runs `kubectl get pods -A -o json` every two seconds until the deployment finishes.

People copied it into 30 service pipelines. On a busy morning, a dozen run at once. Each call lists *every pod in every namespace* as JSON.

A home-made dashboard also asks for events every second. The API server spends its time answering the same costly question again and again.

The API server *did* protect itself. **API Priority and Fairness** put the flood into one priority level. It filled that level's queues and rejected the extra requests with 429s. But nobody had told APF that the CI script matters less than people fixing an incident. So everyone in the same priority level suffered together.

### The upgrade nobody wanted to press

The last problem is the least visible one. The cluster runs 1.35. The nodes' OS image is three months old.

"We need the new node images," says Sanjay. "They bring the security patches."

Suddenly everybody is very busy with their laptop.

"The last upgrade hung for an hour," says Ritu.

Two months before you arrived, the contractor tried a node pool upgrade. It was stuck on one node and then failed.

A service with one replica had a `PodDisruptionBudget` (a rule that limits how many pods may be removed) with `minAvailable: 1`. So the node could never be drained. Since then, "upgrade" has meant "risk".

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

*No single person made a mistake here. Each one is a default that nobody had chosen on purpose.*

The plan for month 1 is:

- move to the **Standard tier**;
- split nodes into **system**, **apps** and **batch** pools with taints;
- give the CI identity its own **FlowSchema** (a rule that sorts requests);
- build an **upgrade practice** with maintenance windows, surge settings, sensible PDBs and Fleet Manager update runs.

To do this well, the team must first understand what is inside the cluster.

## Under the hood

Ask one question about every part that you meet: what is its one job? The names are strange at first, but the jobs are simple.

After the parts come the AKS choices: tiers, node pools, placement rules and upgrades. A **reconciliation loop** keeps comparing what you want with what exists.

### The anatomy in one picture

Think of the cluster as a restaurant.

| Restaurant | Cluster |
|---|---|
| The counter where each order is written down and announced | **API server**. Nobody walks into the kitchen directly. |
| The order book, kept in three copies so it can't be lost | **etcd** |
| The head waiter who chooses a table for each new group | **scheduler** (chooses a node) |
| The managers who compare the order book with the tables | **controllers** |
| The chefs at each station | **kubelets** |
| The chefs' stove | **containerd** |

On AKS, Microsoft runs the counter, the order book, the head waiter and the managers in its own subscription. You run the kitchen stations in yours.

**In plain English:** one part of the cluster remembers what you asked for and decides what should happen. The other part, the nodes, does the work. They only talk through one door, the API server.

In a real restaurant, the head waiter walks to the chef and says "table six". In Kubernetes nobody walks anywhere. Each one writes in the order book and the others read it. So the restaurant still works when one of them goes home sick.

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

Two AKS details matter from the first day:

- **The tunnel.** Nodes connect out to the API server over HTTPS. The API server must also reach kubelets, for `kubectl logs`, `exec` and `port-forward`. It uses a tunnel that agents in `kube-system` (konnectivity) keep open from the node side. If those agents are evicted or a firewall blocks them, `kubectl logs` stops working. Everything else still works.
- **The node resource group.** AKS puts the node VM scale sets, load balancers, public IPs and managed disks in a separate resource group. It is usually named `MC_...`. AKS keeps it in line with its own settings. Manual changes there are overwritten or, worse, break upgrades.

#### Worked example: ten minutes without a control plane

Illustrative. Imagine nobody can reach the API server from 14:00 to 14:10 on a busy weekday. What still works shows you which half does what:

| At 14:05, someone tries to... | Result | Why |
|---|---|---|
| Add an item to a basket | Works | `basket-api` pods are already running. Network traffic does not go through the control plane |
| Restart a crashed `basket-api` container | Works | The kubelet restarts containers from the spec it already has |
| Run `kubectl rollout restart` | Fails | Every change is a write to the API server |
| Scale out for a traffic spike | Doesn't happen | The HPA and the scheduler both work through the API server |
| Replace pods from a dead node | Doesn't happen | Nobody can mark the node unreachable or create new pods |

> **Boundary check:** "the control plane is down, but my app is fine" is only true while nothing changes. When something needs to *change*, you find out how much of your protection depended on the control plane.

**Edge case: `kubectl logs` broke, nothing else did.** The problem is the konnectivity tunnel, not the API server. Check its pods in `kube-system` and any firewall rule on traffic going out from the nodes.

### kube-apiserver: the only front door

The API server is a stateless REST service (it keeps no data itself) in front of etcd. It is the only part that reads or writes etcd. Everything else, including the scheduler and controllers, is just another client. They use the same API that you use with `kubectl`.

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

*Admission is the last chance to change or refuse an object. After the write to etcd, the object exists and controllers start to act on it.*

**In plain English:** before the cluster stores anything, the API server does these checks:

- who you are;
- whether you are allowed;
- whether there is room for you right now.

Then it tidies your request and checks it against the cluster's rules. Only then does it save it.

**An everyday comparison:** an airport.

| Airport | API server |
|---|---|
| Check-in looks at your passport | authentication |
| Check-in looks at your ticket | authorisation |
| A staff member sends you to the right queue | priority and fairness |
| The desk puts a tag on your case | mutating admission |
| Security scans the case and can refuse it, but never repacks it | validating admission |
| Your name goes on the flight list | etcd |

An airport checks you once per trip. The API server runs all the steps on **every write**. This includes the writes that controllers make thousands of times an hour.

- **Authentication** asks "who are you?". On CloudCart's cluster, local accounts are turned off. Every person and pipeline shows a Microsoft Entra token, which `kubelogin` gets. The API server checks it and reads the user and groups from it.
- **Authorisation** asks "may you do this action on this resource in this namespace?". AKS supports Kubernetes RBAC (role-based access control) with Entra users and groups. It also supports **Azure RBAC for Kubernetes authorisation**, where role assignments in Azure decide. [Chapter 8](#k8s-security) covers both.
- **Mutating admission** may *change* the object. It can add default values, add a sidecar (a helper container) or add labels. It runs built-in plugins, `MutatingAdmissionPolicy` (uses CEL, a small rule language; check its maturity on your version), and mutating webhooks (calls to your own service).
- **Validating admission** may only *accept or reject*. Built-in plugins run here, such as **Pod Security Admission** (levels privileged, baseline and restricted). So do CEL-based `ValidatingAdmissionPolicy` objects (GA since 1.30) and validating webhooks, such as the Azure Policy add-on's Gatekeeper. The Azure side of that policy model is in [Anatomy of a policy definition](#az-governance-policy/h-anatomy-of-a-policy-definition).

> **Watch out!** Suppose a webhook with `failurePolicy: Fail` is down. It then blocks every matching write in the cluster, including writes the platform needs to recover. Limit webhooks with `namespaceSelector` and leave out `kube-system`. Give them several replicas on the system pool, and set short timeouts. This is one of the most common ways teams break their own clusters.

#### Worked example: the Deployment that applied but never ran

Amit applies a new `basket-worker` Deployment to the `checkout` namespace. He forgot `resources` completely. Here is what each stage does:

| Stage | What happens |
|---|---|
| Deployment write | Accepted. Admission finds nothing wrong with a Deployment, so `kubectl apply` prints `configured` |
| Pod create, by the ReplicaSet controller | Mutating admission (the `LimitRanger` plugin) fills in `100m` CPU and `256Mi` memory from the namespace's `LimitRange` |
| Quota check | The `ResourceQuota` plugin finds `checkout` already at `120Gi` of memory requests and refuses the pod |
| Result | The ReplicaSet records `FailedCreate`. The Deployment shows `0/3` ready. Amit's terminal showed success |

> **Boundary check:** admission only sees **writes** that come through the API server. Reads (`get`, `list`, `watch`) skip it. It never checks stored objects again. If you make a policy stricter today, yesterday's pods keep running until something creates them again.

**Edge cases and exceptions:**

- **Dry runs and side effects.** `kubectl apply --dry-run=server` runs all the steps but stores nothing. Webhooks must declare `sideEffects: None` (or handle dry runs), or the dry run is refused.
- **Slow webhooks.** A webhook's timeout is 10 seconds by default and can't be more than 30. Ten seconds on every pod create makes a 200-pod rollout take a very long time. Keep webhook timeouts short and their logic simple.

#### Watch: how everyone learns about change

Suppose every controller asked the API server again and again (polling). The cluster would be overloaded, which is exactly what the CI script did. Instead, Kubernetes clients use **list-then-watch**:

1. **List** the resources once. Note the collection's `resourceVersion`, a counter that comes from etcd's revision.
2. **Watch** from that `resourceVersion`. The API server then sends every later change: `ADDED`, `MODIFIED`, `DELETED`.
3. If the connection drops, continue the watch from the last version you saw. If that version is too old (etcd has been **compacted**, old history removed), list again.

The code on the client side is called an **informer**. It keeps a local copy of objects and calls your code when they change. The API server keeps a **watch cache** in memory, so most lists and all watches don't touch etcd at all.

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

*One costly list, then a cheap stream of small changes. The CI loop did the costly list every two seconds, without end.*

The CI fix is simple. Replace the polling loop with `kubectl rollout status deployment/basket-api -n basket --timeout=10m`, which uses a watch. Also, don't list every namespace when you need only one.

**In plain English:** a client does not ask "what's changed?" again and again. It asks once for everything. Then it keeps a connection open and hears about each change when it happens.

**An everyday comparison:** a newspaper subscription.

- You buy today's paper once (the list).
- Then each new edition is posted to you (the watch).
- The `resourceVersion` is the issue number. After a holiday you can ask for "everything since issue 88600".
- The CI script was a reader who phoned the newsroom every two seconds and asked to hear the whole paper.

But the newsroom only keeps recent old issues. After compaction, "everything since issue 88600" is refused. You must get a fresh copy, a full list, again.

#### Worked example: the Tuesday morning, in numbers

Illustrative. Twelve pipelines each list every pod every two seconds. That is six full lists a second.

With about 1,500 pods and roughly 10 KB of JSON each, that is about 90 MB a second of data that nobody reads. After the fix, each pipeline makes one small list of one Deployment's pods.

Then it receives a few kilobytes for each pod change. It gets the same information with a few thousand times less work.

> **Boundary check:** a watch tells you about changes, but not about every step in between. After a reconnect or a new list, an object may have changed three times and you see only the latest version. That is fine for level-triggered controllers (they act on the current state). It is wrong for anything that tries to count events.

**Edge cases and exceptions:**

- **`410 Gone`: too old resource version.** The client was away longer than the compaction window. Informers list again automatically. A client you write yourself must do the same, not crash.
- **Treat `resourceVersion` as opaque** (do not read meaning into it). The diagram shows numbers, but the API rules say don't compare them or do maths on them. Only send them back to the server.

#### API Priority and Fairness

The API server can only work on a limited number of requests at once. **API Priority and Fairness** (flowcontrol `v1`, GA since 1.29) decides who gets those places.

- A **FlowSchema** sorts each request by who sent it (user, group or service account) and what it touches (verbs, resources, namespaces). If several schemas match, the one with the lowest `matchingPrecedence` wins.
- The FlowSchema sends the request to a **PriorityLevelConfiguration**. That level owns a share of the server's capacity, measured in **seats** (a big LIST can cost several seats).
- Inside a priority level, requests are split into **flows** (for example, one per user). Flows are spread over queues with **shuffle sharding** (each flow gets only a few queues). So one noisy user fills only a few queues, and other users' requests still get through.
- When a level's queues are full, new requests get **429** (too many requests).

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

*After the fix, the CI loop can only hurt itself. People and controllers are in other priority levels.*

**In plain English:** the API server can only work on so many requests at once. APF puts every request into a lane. It gives each lane a share of the server. It also stops one noisy caller from blocking everyone else in its lane.

**An everyday comparison:** a hospital's emergency department.

| Hospital | APF |
|---|---|
| Ambulances have their own entrance | the `system` levels |
| People who walk in wait in the main queue | `global-default` |
| A bus group with forty hurt ankles goes to a side room with two nurses | `ci-low` |
| Each family may use only a few of the queues, so a big family can't fill every chair | shuffle sharding |

A hospital sees everyone in the end. APF doesn't. When the queues are full, it sends people away with a 429. It expects the client to come back later.

#### Worked example: the next Tuesday, before and after

| | Before APF tuning | After the `ci-pipelines` FlowSchema |
|---|---|---|
| CI requests land in | `global-default`, alongside humans | `ci-low`, with a small share |
| A dozen pipelines polling at once | Fill `global-default`'s queues | Fill `ci-low`'s queues |
| Who gets 429s | Everyone in `global-default`, including Kiran | Only the CI pipelines, which retry |
| Kiran's `kubectl get pods` | Fails during the incident | Answers normally |

> **Boundary check:** APF shares out the API server's capacity. It doesn't make a costly request cheaper. It doesn't protect etcd's size. It doesn't stop a client that works hard *within* its share. A flood that is sorted correctly still costs the server something. The real cure is to fix the client. APF is only the safety net.

**Edge cases and exceptions:**

- **The FlowSchema never matches.** The group's object ID has a typing mistake, or a pipeline uses a different identity. Then the traffic stays in `global-default`. Check the response headers before you say it is fixed.
- **Long-running requests.** Watches and `exec` sessions use seats only for a short time while they start. After that, APF doesn't limit them. A client that opens thousands of watches must be fixed in its own code. Check the current docs for how the start of a watch is counted.

> **Mini-challenge:** someone creates the `ci-pipelines` FlowSchema with `matchingPrecedence: 10000` instead of `1000`. The YAML applies without errors. Do the CI requests now go to `ci-low`?
>
> <details><summary>Answer</summary>
>
> No. Lower numbers are checked first. The suggested `global-default` schema (precedence 9900) matches every authenticated (signed-in) user. So it takes the CI requests before `ci-pipelines` is even checked. The CI traffic stays mixed with people's traffic. The `X-Kubernetes-PF-FlowSchema-UID` response header shows this with one command.
>
> </details>

Kubernetes comes with suggested FlowSchemas and priority levels (`exempt`, `system`, `leader-election`, `node-high`, `workload-high`, `workload-low`, `global-default`, `catch-all`). You can add your own on AKS as normal API objects. Do not change the mandatory (required) ones.

Every response has headers that name the FlowSchema and priority level that handled it. This is the fastest way to debug a 429. The YAML is in step 5.

The tier matters too. On the **Free** tier the API server has fewer resources, so it reaches its limits sooner. The **Standard** tier gives the control plane more capacity and grows it with the cluster. Check the current docs for the exact limits.

### etcd: the cluster's memory, kept by Raft

**etcd** stores every Kubernetes object as a key and a value. The key looks like `/registry/deployments/basket/basket-api`. The value is the object in protobuf (a compact binary format). etcd is small on purpose.

Kubernetes limits one object to about 1.5 MiB in etcd, and ConfigMaps and Secrets to 1 MiB. The whole database should stay at a few gigabytes. It is not a place for application data.

etcd's job is to be **correct**, even when machines fail. It runs as an odd number of members (copies), usually three or five. It uses the **Raft** consensus (agreement) algorithm:

- **One leader** at a time accepts all writes. The others are **followers**.
- The leader adds each write to its **log** (an ordered list) and sends it to the followers. When a **majority** (a quorum: 2 of 3, or 3 of 5) has stored it, the entry is **committed** (final). Then it is applied to the store and confirmed to the client.
- Followers expect a **heartbeat** (a regular "I am alive" signal) from the leader. If none arrives within the election timeout, a follower becomes a **candidate**. It raises the **term** (the election round number) and asks for votes. The first to win a majority becomes the new leader. Random timeouts make tied votes rare.
- Without a quorum, etcd **refuses writes**. It will not risk two different versions of the truth. A three-member cluster survives one failure; five survive two.

Kafka's controller quorum uses the same idea. Compare [KRaft — the cluster's memory](#messaging-kafka/h-kraft-the-cluster-s-memory) in the Messaging track.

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

*The write is confirmed when a majority has it, not when everyone has it. So one slow member doesn't slow the cluster. Losing two of three stops writes.*

Look at the "if mod revision is" condition in the first message. The API server uses etcd **transactions** for **optimistic concurrency**. This means an update works only if the object did not change since the client read it.

If two controllers update the same object at once, one gets a `409 Conflict`. It must read again and retry. That is why Kubernetes objects carry `metadata.resourceVersion`, and why a controller never needs locks.

etcd also keeps old **revisions** (versions) of each key, so watchers can continue from an old revision. The API server **compacts** (removes) old revisions regularly (every five minutes by default upstream). That is why a watch that was disconnected for too long gets a "too old resource version" error and must list again.

On AKS you never run etcd. Microsoft runs the members, backups, defragmentation (tidying the disk space) and quorum. But you *can* still misuse it. These things make etcd bigger and slow the API server:

- thousands of large ConfigMaps;
- Helm release history that is never cleaned (each release is a Secret);
- a controller that writes status every second.

Keep objects small and change them rarely. For example, a controller should write its status when something has really changed, not every second.

**In plain English:** etcd is a small database. Several machines keep identical copies of it. A change only counts when more than half of them have written it down. So the cluster never has two different versions of the truth.

**An everyday comparison:** a club's record book, kept by a committee of three.

- The chair writes each decision and passes it round.
- When two of the three have copied it, it is official.
- If the chair is ill, the other two choose a new chair.
- If two members are ill, the one left can't make anything official. The club makes no new decisions until someone returns.

But the committee isn't voting on whether a decision is *good*. Raft only agrees on the *order* of entries. The API server already decided whether an update is allowed.

#### Worked example: a zone goes dark

Illustrative; on AKS this is Microsoft's job. Three etcd members are in three zones (separate data centre areas):

1. At 10:00 zone 2 loses power. The leader in zone 1 still has zone 3. That is 2 of 3, so writes are committed and nobody notices.
2. At 10:20 zone 1 fails too. The one member left can't win an election, so it refuses writes. Pods keep serving, but nothing can change.
3. When zone 1 returns, two members choose a leader and continue from the last committed entry. Nothing committed was lost.

> **Boundary check:** etcd protects the cluster's *records*, not the real world. A committed Deployment means "stored safely", not "running". And Microsoft owns etcd on AKS, so you can't restore it to last Tuesday. To recover, you use Git (the GitOps repository in [Chapter 10](#k8s-gitops)). You also use a backup tool for volumes and namespaces, such as Azure Backup for AKS (check the current docs).

**Edge cases and exceptions:**

- **Four is worse value than three.** Four members need three for a majority. So they still survive only one failure. A two-two network split also stops writes completely.
- **`etcdserver: request is too large`.** An object over the size limit simply fails. The usual causes are Helm releases with very large output files and generated ConfigMaps. Split them, or load large files from storage instead.

### The scheduler: filter, then score

The **kube-scheduler** watches for pods whose `spec.nodeName` is empty. For each one, it picks a node in a fixed order of plugin steps. The two most important steps are:

- **Filter**: remove every node that *can't* run the pod. The reasons are:
  - not enough unrequested CPU or memory (`NodeResourcesFit`);
  - a taint the pod doesn't tolerate (`TaintToleration`);
  - a required node affinity is not met (`NodeAffinity`);
  - a volume is in another zone (`VolumeZone`, `VolumeBinding`);
  - a port is already taken (`NodePorts`);
  - the node is cordoned, closed to new pods (`NodeUnschedulable`).
- **Score**: rank the nodes that are left from 0 to 100 with weighted plugins. The plugins do these things:
  - spread replicas across zones and nodes (`PodTopologySpread`);
  - give points for preferred affinity;
  - prefer nodes that already have the image (`ImageLocality`);
  - balance resource use (`NodeResourcesFit` with its scoring strategy).

The highest total wins. The scheduler then **binds** the pod: it writes the node's name into the pod through the API server. That is all scheduling is: one field on one object.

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

*Filtering is a strict yes or no. Scoring is a preference. If filtering leaves no node, the scheduler tries preemption. If that fails, the pod waits as `Pending`, with an event that says why.*

"The nodes are almost empty," says Amit. "Why is my pod still waiting?"

"Empty, but booked," says Ritu. "The scheduler reads only the bookings."

Three behaviours explain most scheduling surprises:

- **The scheduler only sees requests, never real use.** A node may really use 95 per cent of its memory but have only 40 per cent *requested*. It looks half empty. A node may use 5 per cent but be fully requested. It looks full. For example, each batch pod had booked 1.5 GiB, whether it used it or not. That is how the batch job filled every node without using much memory, and why CoreDNS couldn't come back.
- **Preemption** happens in a step called `PostFilter`. A waiting pod may have a higher priority than running pods. Then the scheduler may evict lower-priority pods to make room. It allows time for clean shutdown, so it is slow. It tries to respect PodDisruptionBudgets but may break them.
- **Pending isn't an error.** It is a waiting queue. `kubectl describe pod` shows the scheduler's reason, for example `0/6 nodes are available: 2 node(s) had untolerated taint, 4 Insufficient memory`. The **cluster autoscaler** (or NAP) watches for exactly these pods and adds nodes ([Chapter 9](#k8s-autoscaling)).

AKS runs the scheduler for you with the standard upstream profile. If you need different behaviour, you can run a second scheduler yourself and name it in `schedulerName`. Check the current AKS docs for any managed scheduler settings you can change.

**An everyday comparison:** a person who plans the seats at a wedding.

- "Family only" tables are closed unless you are family (taints).
- Then she scores the other tables: near your friends is good, away from the speakers is good.
- She seats people by what they *said* they would eat, not what they really eat (requests, not use).

The planner never moves anyone after dinner starts, and the scheduler doesn't either. Evictions and separate tools, such as the descheduler, move running pods.

> **Boundary check:** the scheduler decides once, when it places the pod, using requests. It doesn't watch real use or rebalance an uneven cluster. It doesn't move pods when you change a node's labels (that is what `IgnoredDuringExecution` means).

**Edge cases and exceptions:**

- **A pod with `spec.nodeName` already set skips the scheduler.** It skips every filter too, including `NoSchedule` taints. Only the kubelet's own admission checks remain. Don't place pods by hand.
- **Topology spread plus a zone outage.** Say you use `whenUnsatisfiable: DoNotSchedule` and one zone is down. New replicas can stay `Pending` rather than crowd the two healthy zones. Use `ScheduleAnyway` for services where staying up matters more than a perfect spread.

### The controller manager: reconciliation loops

A **controller** is a loop that never ends:

1. **Observe**: read desired state (the object's `spec`) and actual state (other objects, or the outside world) from its informer cache (local copy).
2. **Diff**: find the difference.
3. **Act**: make one change, through the API server, that reduces the difference.
4. **Report**: write what it saw into `status`.
5. Repeat whenever something changes, and periodically anyway.

A thermostat (heating control) is a good comparison. You set 20°C. The thermostat doesn't remember what it did five minutes ago.

It reads the temperature now and turns the heating on or off. Kubernetes controllers are **level-triggered** like that, not edge-triggered. They act on the current state, not on a history of events.

A controller may crash and miss ten events. When it restarts, it reads the current state and still does the right thing. This is the most important design idea in Kubernetes. GitOps builds on it in [Chapter 10](#k8s-gitops).

**kube-controller-manager** runs many controllers in one process, each with its own loop: Deployment, ReplicaSet, StatefulSet, DaemonSet, Job, CronJob, EndpointSlice, Namespace, ServiceAccount, garbage collector, node lifecycle and more. It uses a **Lease** object for **leader election** (choosing one active copy). So if several replicas run, only one acts. On AKS Microsoft manages it for you.

The **cloud-controller-manager** runs the loops for the cloud. On AKS, its service controller watches `Service` objects of type `LoadBalancer`. It creates rules and front-end IPs on the Azure **Load Balancer** in the node resource group.

"I deleted that rule in the portal," says Manoj. "Now it's back."

"The Service still asks for it," says Ritu. "Delete the wish, not the rule."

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

*Every controller in Kubernetes, and every operator (extra controller) you install, is this loop. Conflicts are normal. The loop just reads again and retries.*

But a thermostat has one owner. In a cluster, two controllers can own the same field. Then they keep changing it back and forth without end, each "fixing" the other's change.

#### Worked example: three hands on the cluster

- Someone deletes a `basket-api` pod by hand at 10:00. Within a second the ReplicaSet controller sees that it wants three and has two. It creates a new one. Deleting pods does not stop a service.
- Someone deletes a load-balancing rule in the portal. On its next check, the cloud-controller-manager sees that the `LoadBalancer` Service still exists. It creates the rule again.
- Someone runs `kubectl scale --replicas=1` on a Deployment whose HPA (autoscaler) has `minReplicas: 3`. About 15 seconds later by default, the HPA's next check sets it back to three.

> **Boundary check:** reconciliation is *eventual* (it happens after a while). There is always a gap of seconds or minutes between "desired" and "actual". A controller may be crashing, slowed by APF or blocked by a webhook. Then the gap stays open for as long as that lasts.

**Edge case: stuck finalizers.** A finalizer is a clean-up step that must run before deletion. If its controller has been uninstalled, a namespace stays `Terminating` for ever. Find the object with the finalizer. Remove it only when you know which clean-up you are skipping.

> **Mini-challenge:** at 01:42 Kiran uses `kubectl edit` to set the `order-reconcile` Job's parallelism to zero, to free memory. The CronJob starts again at 01:30 the next night. Has she fixed anything?
>
> <details><summary>Answer</summary>
>
> Only for tonight. Each night the CronJob controller creates a new Job from its template, with `parallelism: 40` again. The lasting fix is in the template (and in Git), plus the batch pool that keeps the job away from CoreDNS.
>
> </details>

The **node lifecycle controller** is the important one when a node fails. Each kubelet renews a **Lease** in the `kube-node-lease` namespace every few seconds. If the renewals stop, the controller marks the node `NotReady` or `Unknown`.

It also taints it with `node.kubernetes.io/unreachable:NoExecute`. By default, pods accept that taint for 300 seconds. Then they are evicted, and their controllers create them again elsewhere.

Five minutes is a long time for a stateless API. For important Deployments you can lower `tolerationSeconds`.

### Custom resources and operators: teaching Kubernetes new words

Kubernetes knows Deployments and Services. It doesn't know "certificate" or "database". A **CustomResourceDefinition** (CRD) adds a new object type to the API. An **operator** is a controller (a loop like those above) that acts on objects of that type. Tools you use, such as cert-manager, KEDA and Flux, work this way.

**An everyday example:** a restaurant adds "birthday table" to its order form. The new box does nothing until one waiter is told to watch for it and bring the cake.

The two halves work in these steps:

1. You install the CRD. The API server now accepts the new kind, checks its fields and stores it in etcd.
2. You install the operator, usually as a Deployment with its own service account and RBAC rights.
3. Someone creates an object of the new kind, which describes what they want.
4. The operator sees it, creates or changes real things, and writes the result to the object's `status`.
5. It keeps watching, and repairs any difference.

The YAML below is a short CRD for a made-up `SearchIndex` type.

```yaml
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: searchindexes.cloudcart.example
spec:
  group: cloudcart.example
  scope: Namespaced
  names: { kind: SearchIndex, plural: searchindexes }
  versions:
    - name: v1
      served: true
      storage: true
      schema:
        openAPIV3Schema:
          type: object
          properties:
            spec:
              type: object
              properties:
                shards: { type: integer, minimum: 1 }
```

**Worked example:** a squad asks for a `SearchIndex` with `shards: 3`. With only the CRD, `kubectl get searchindexes` shows the object and nothing else happens. With an operator, the index is created, and `status` says when it's ready.

**When to use it, and when not.** Use a proven operator for hard day-2 work, such as certificate renewal. Write your own only when a team repeats the same careful steps often. A Helm chart is enough when you only need to install files once.

**Common mistakes:**

- **Deleting a CRD to "clean up".** That also deletes every object of that type.
- **Forgetting that someone must own it.** Operators have versions, and need checking before each cluster upgrade.
- **Giving it wide RBAC rights.** An operator that can read all Secrets is a valuable target.
- **A stuck delete.** A **finalizer** (a "clean up first" mark) holds the object until the operator removes it. If the operator is gone, the delete never finishes.

### The worker node: kubelet, containerd and kube-proxy

Every AKS node is a VM in a scale set (a group of identical VMs). CloudCart's nodes run Azure Linux 3.0 (`--os-sku AzureLinux`). Ubuntu is the other Linux choice, and Ubuntu 24.04 is the Linux default on 1.37. Three agents matter:

- **kubelet** is the node's agent. It does these things:
  - watches the API server for pods bound to its node;
  - asks **containerd** over the CRI (the runtime interface) to create sandboxes and containers ([Chapter 1](#k8s-containers));
  - calls the **CNI** plugin for networking and the **CSI** drivers (storage plugins) for volumes;
  - runs **probes** (health checks);
  - evicts pods when the node is short of resources;
  - reports node and pod status, and renews the node's Lease.
- **containerd** (2.x on AKS 1.36 and later) downloads images and runs containers through the shim and runc.
- **kube-proxy** watches `Service` and `EndpointSlice` objects. It sets the node's packet rules (iptables, IPVS or nftables). These send traffic for a Service's virtual IP to a healthy pod. On clusters with **Azure CNI powered by Cilium**, the AKS Automatic default, Cilium's **eBPF** programs (small programs in the Linux kernel) replace kube-proxy completely. [Chapter 4](#k8s-networking), the networking chapter, covers both.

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

*The kubelet is the only part that turns API objects into running processes. If it is unhealthy, the node is just a VM.*

The kubelet also protects the node from the pods. AKS keeps some CPU and memory for the OS and the kubelet (**kube-reserved** and **system-reserved**) and sets an eviction threshold. So the node's **allocatable** (usable by pods) is less than its full capacity.

The exact amounts depend on the AKS version and VM size. Check the current docs, and run `kubectl describe node` to see `Capacity` and `Allocatable` next to each other.

**An everyday comparison:** a building site.

| Building site | Node |
|---|---|
| The site manager with the plans | kubelet |
| The person who lays the bricks | containerd |
| The plumber | CNI plugin |
| The electrician | CSI drivers |
| The person who puts up road signs | kube-proxy |

The site manager phones head office (the API server) for new plans. If the phone line dies, he keeps rebuilding fallen walls from the plans he has, but can't start anything new.

> **Boundary check:** a node that loses the API server keeps running and restarting its pods, but nobody else knows. After the lease expires and the 300-second toleration ends, controllers create new copies elsewhere. So for a while **two copies** may run. Stateless APIs do not mind. StatefulSets (for apps with their own data) wait on purpose for proof that the old pod is gone. So a cut-off node can keep a database replica blocked.

**Edge case: old endpoints.** If kube-proxy or Cilium can't reach the API server, the node keeps its last rules. It can send traffic to pods that have since moved. Restore its connection before you blame the Service.

### From kubectl apply to a running pod

Here is the whole journey in one diagram. Amit's team releases a new `basket-api` image by applying a changed Deployment.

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

*`kubectl apply` returns at step 7. After that, controllers react to watch events. So "applied" never means "running". Use `kubectl rollout status` to wait for the real result.*

Read the diagram again and notice what is missing. No part calls another directly. The Deployment controller doesn't tell the scheduler anything; it creates a pod, and the scheduler notices.

The scheduler doesn't tell the kubelet; it writes a node name, and the kubelet notices. Every step is passed on by a write to the API server and a watch event. That is why Kubernetes copes so well when parts restart, and why a slow API server slows everything.

> **Try this yourself:** run `kubectl get events -n basket --watch` in one terminal. Run `kubectl rollout restart deployment/basket-api -n basket` in another. You will see `ScalingReplicaSet`, `SuccessfulCreate`, `Scheduled`, `Pulling`, `Pulled`, `Created` and `Started` in the same order as the diagram. A different part sends each one.

> **Mini-challenge:** `kubectl apply` returned `200 OK`, but twenty minutes later the rollout is still not finished. Name four different places in the diagram where it could be stuck. Name the one command that tells you which.
>
> <details><summary>Answer</summary>
>
> The four places are:
> - admission refuses the pods (the ReplicaSet shows `FailedCreate`);
> - pods stay `Pending` because nothing fits (the scheduler's event);
> - pods can't download the image (`ImagePullBackOff`);
> - pods run but are never Ready (a failing readiness probe).
>
> `kubectl get events -n basket --sort-by=.lastTimestamp` shows all four, because each stage reports through events.
>
> </details>

### What Azure manages and what you manage

AKS is a **shared responsibility** service. Microsoft runs the control plane and provides node images. You decide what runs, how it is set up and when nodes are upgraded.

"So if checkout is down, we call Microsoft?" asks Vikram.

"Look for checkout in the table," says Ritu. "It's in the row where Microsoft manages nothing."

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

*If it is above the API server, it is mostly Microsoft's job. If it is on a node or in a manifest (a YAML file), it is yours.*

**An everyday comparison:** renting a flat through an agency.

- The roof, the lifts and the water heater are theirs to fix.
- The furniture, who gets keys and whether you leave windows open are yours.
- The yearly heater service is shared: they send the engineer, but you must be home to let them in.

On AKS, Microsoft provides the patched node image. But your PodDisruptionBudgets decide whether the drain can happen.

> **Boundary check:** the Standard tier's SLA covers only whether the **API server** is up. It says nothing about your pods, your zones or your database. A cluster can meet its SLA while checkout is down because every replica was on one node.

**Edge case: managed add-on versions follow the cluster.** KEDA (an event-based autoscaler), VPA and the Key Vault provider change with the AKS version. For example, KEDA is 2.17 on 1.35, 2.19 on 1.36 and 2.20.2 on 1.37. So a Kubernetes upgrade can also be a KEDA upgrade. Read the release notes for both.

### AKS tiers: Free, Standard and Premium

| Tier | What you get | When CloudCart uses it |
|---|---|---|
| **Free** | Managed control plane with no SLA. Meant for experiments, learning and small clusters that are not production (about 10 nodes or fewer). | Developer test areas only. |
| **Standard** | An **uptime SLA** backed by money for the API server. More control-plane capacity that grows with the cluster. Support for larger clusters. | Production, staging and shared dev. |
| **Premium** | Everything in Standard, plus **Long-Term Support**: a version can stay supported for a year after community support ends, if you turn it on. | Only for a workload that can't follow the normal schedule, because of a regulator or a vendor. |

On Standard and Premium you pay per cluster-hour, on top of node costs. Check the pricing page for current numbers. Don't put them in a design document without a date. You can move a cluster between Free and Standard without rebuilding it (`az aks update --tier standard`), with no downtime for workloads.

Read this about **LTS** carefully. You turn it on with Premium (`--k8s-support-plan AKSLongTermSupport`). Then every version that AKS supports can use LTS.

Each version gets one year of support, matching the community, plus one more year of LTS. For example, the version table shows 1.37 reaching AKS end of life in October 2027, and LTS ending in October 2028.

LTS gives you more time; it doesn't remove the upgrade. CloudCart chose **Standard**. The team wants to build the habit of upgrading, not pay to delay it.

> **Mini-challenge:** a company that makes payment terminals approves its agent only on Kubernetes 1.35. It promises the next approval "within eighteen months". The rest of CloudCart is on 1.37. Which tier do you use for the cluster that runs the agent? What date goes in the risk register (list of known risks)?
>
> <details><summary>Answer</summary>
>
> Use Premium with LTS, turned on, for that one cluster only. The AKS table gives 1.35 an end of life in March 2027 and an LTS end in March 2028. That LTS end is the date in the risk register. Add a reminder to ask the vendor about it well before then.
>
> </details>

### AKS Automatic

**AKS Automatic** went GA (generally available) on 2025-09-16. It is a way to create an AKS cluster where AKS makes the infrastructure choices for you. It always uses the **Standard tier**. By default it uses:

- **Azure Linux** nodes;
- **Azure CNI Overlay powered by Cilium**;
- **Node Auto Provisioning** (NAP, based on Karpenter, GA 2025-07-17). It creates nodes of the right size for waiting pods, so you don't design pools;
- from Kubernetes 1.36, **Gateway API** through the app routing add-on for ingress;
- safer default settings, such as Workload Identity, managed upgrades and deployment safeguards (check the current docs for the full list, which changes).

Automatic is still AKS. You get `kubectl`, the Kubernetes API, CRDs (your own object types) and operators. You give up some infrastructure choices, such as your own node pool layouts and some networking options.

NAP's current limits also apply (no Windows nodes, no IPv6). Moving CloudCart's current cluster to Automatic would mean a new cluster. The team uses Automatic for the new loyalty squad's test cluster. They compare it with Container Apps in [Chapter 11](#k8s-aks-vs-aca).

**An everyday comparison:** a restaurant's set menu. The chef chose good dishes that go together, and dinner arrives faster. You can still use your own fork and knife (`kubectl`, CRDs, operators). But you can't send one dish back and order from the full menu.

> **Boundary check:** Automatic removes node pool design, not Kubernetes. Your team still writes probes, requests, PDBs and network policies. Its stricter defaults may refuse manifests that your other clusters accept.

### System and user node pools

AKS has two kinds of node pool:

- **System pools** run important add-ons: CoreDNS, konnectivity agents, metrics-server, and the CSI and CNI daemons (background services). Every cluster needs at least one, and AKS won't let you delete the last one. They must run Linux.
- **User pools** run your workloads. They can scale to zero and can use Windows, GPUs or spot VMs (cheap VMs that Azure can take back).

The pool mode alone doesn't keep anything *off* a system pool. By default, any pod can still run there. To keep system nodes for system pods, add the taint **`CriticalAddonsOnly=true:NoSchedule`** to the system pool. AKS's own system add-ons tolerate it. Your pods don't, so they go elsewhere.

CloudCart's new layout:

| Pool | Mode | VM size (example) | Taint | Who runs there |
|---|---|---|---|---|
| `system` | System | 4 vCPU general purpose, 3 nodes, across three zones | `CriticalAddonsOnly=true:NoSchedule` | CoreDNS, konnectivity, metrics-server, platform agents |
| `apps` | User | 8 vCPU general purpose, autoscaled 3 to 30, across three zones | none | `basket-api`, `catalog-api`, `checkout-api` and the other services |
| `batch` | User | 8 vCPU memory optimised, spot, autoscaled 0 to 20 | `workload=batch:NoSchedule` and the spot taint | `order-reconcile` and other jobs |

"Three machines, only for the helpers of the cluster?" asks Vikram. "That's a lot of money for DNS."

"Without them, we had nine minutes with no DNS," says Kiran. "And nobody could pay."

Microsoft advises at least three nodes for production system pools, spread across [availability zones](#services-scale/h-availability-zones-vs-regions), with enough vCPUs and memory for the add-ons. Check the current docs for minimum sizes.

**An everyday comparison:** operating rooms in a hospital. A sign that says "emergencies" (the pool's *mode*) doesn't stop someone booking a normal operation there. A locked door, with keys only for the emergency team (the *taint*), does stop it. CloudCart's month-1 cluster had the sign and no lock.

#### Worked example: where CoreDNS lives, before and after

| | Month 1 | After the split |
|---|---|---|
| CoreDNS shares nodes with | 40 batch pods, every API | konnectivity, metrics-server, platform agents |
| A batch job's memory spike can evict it | Yes | No: batch pods can't land on system nodes |
| A zone outage takes out | Possibly both CoreDNS pods | One of three system nodes |

**Edge cases and exceptions:**

- **Your own DaemonSets (one pod on every node) skip the system pool.** A log collector without a `CriticalAddonsOnly` toleration won't run on system nodes. So their logs are missing. Add the toleration to DaemonSets that must run everywhere.
- **The last system pool is protected.** AKS refuses to delete it or change it to user mode. To resize it, add a new system pool, move the add-ons, then remove the old one.

### Taints, tolerations and node affinity

These three tools are easy to confuse. Use this rule: **taints repel (push away), tolerations permit, affinity attracts.**

- A **taint** on a node says "pods may not run here unless they tolerate me". There are three effects. `NoSchedule` means don't schedule new pods. `PreferNoSchedule` means try not to. `NoExecute` also evicts running pods that don't tolerate it.
- A **toleration** on a pod says "I can live with that taint". It *allows* the pod onto the tainted node but doesn't *send* it there.
- **Node affinity** on a pod says "I must (`required...`) or would like to (`preferred...`) run on nodes with these labels". It *attracts* the pod but doesn't keep other pods away.

To give a pool to one workload, you need **both**. For example, with only a toleration, `order-reconcile` could still land on the `apps` pool, next to `basket-api`. Use a taint so others stay away. Use a toleration plus required affinity so the workload goes there and nowhere else.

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

**Priority** is one more guard against the month-1 outage.

- AKS's add-ons use the built-in `system-cluster-critical` and `system-node-critical` classes.
- CloudCart adds `cloudcart-high` for APIs that customers use.
- It adds `cloudcart-batch` (low, with `preemptionPolicy: Never`) for jobs.
- Every namespace gets a `LimitRange` and `ResourceQuota`, so no pod arrives without requests.

Remember the lesson from Thursday. Priority decides the order for scheduling and preemption. But the kubelet first evicts pods that use more than they requested. Separate pools are the real fix; priority is the backup.

**An everyday comparison:** a private club.

- The "members only" sign on the door is the taint.
- A membership card is the toleration: it lets you in but doesn't make you go.
- "I will only drink at this club" is required affinity.

A `NoExecute` taint goes further. It's a door guard who also removes people already inside. If their card says they may stay a while, he removes them after `tolerationSeconds`.

**Edge case: the toleration that accepts everything.** `operator: Exists` with no `key` matches every taint, including `CriticalAddonsOnly`. One copied piece of YAML can let an app onto the system pool.

> **Mini-challenge:** find the bug. A new `invoice-export` CronJob has a toleration for `workload=batch:NoSchedule` and required affinity for the `batch` pool. Its pods stay in `Pending`. What does `kubectl describe pod` say, and what is missing?
>
> <details><summary>Answer</summary>
>
> The message is something like `0/14 nodes are available: 3 node(s) had untolerated taint {CriticalAddonsOnly: true}, 8 node(s) didn't match Pod's node affinity/selector, 3 node(s) had untolerated taint {kubernetes.azure.com/scalesetpriority: spot}`. The batch pool is a spot pool. So its pods also need the spot toleration, exactly as `order-reconcile` has.
>
> </details>

### The upgrade cadence

Kubernetes releases a new minor version about three times a year. AKS supports each minor version for about a year after it becomes generally available. If you do nothing, your cluster loses support within a year. For example, 1.37 came to AKS in October 2026, and its normal support ends in October 2027. Upgrades are not optional. They are a regular habit.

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

*Dates from the AKS supported-versions table. Plan to move one minor version about every four months. Never fall to the oldest supported version.*

There are **two kinds of upgrade**, and CloudCart handles them differently:

1. **Kubernetes version upgrades** (for example 1.36 to 1.37) upgrade the control plane, then each node pool.
   - You can't skip minor versions. Go one at a time.
   - Upstream allows the kubelet to be a few minor versions behind the API server. AKS has its own rules for node pool versions, so check the current docs.
   - Before each minor, check for **removed APIs**. AKS can detect and block upgrades when old APIs were called recently (check the current docs for how to see and override this).
2. **Node image upgrades** replace node VMs with a newer OS image, *without* changing the Kubernetes version. The image holds the kernel, containerd, runc and security patches. AKS publishes new node images regularly, usually every week. This is how runc and kernel CVEs (known security holes) from [Chapter 1](#k8s-containers) really get fixed.

Both kinds work the same way on each node, using **surge** (extra temporary nodes):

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

*The contractor's failed upgrade was stuck in the `Blocked` state. A service with one replica and `minAvailable: 1` can never be drained.*

These settings control it, for each node pool:

- **`maxSurge`**: how many extra nodes to add during the upgrade, as a number or a percentage. Higher is faster but needs more quota (Azure's limit on your VMs) and IP addresses. CloudCart uses 33 per cent on `apps`. Check the current default before you depend on it.
- **`maxUnavailable`**: another choice for pools where you can't get extra nodes. It upgrades by taking nodes out of use. Check that your version has it.
- **Drain timeout** and **node soak duration**: how long to wait for a stuck drain before failing. And how long to wait after each node.

**Auto-upgrade channels** decide *what* AKS upgrades automatically:

| Setting | Options (shape only; check the current docs) | CloudCart's choice |
|---|---|---|
| Cluster auto-upgrade channel | `none`, `patch`, `stable`, `rapid`, `node-image` | `patch` in production, `stable` in dev |
| Node OS upgrade channel | `None`, `Unmanaged`, `SecurityPatch`, `NodeImage` | `NodeImage` |

**Planned maintenance** decides *when*. There is one setting for Kubernetes auto-upgrades and a separate one for node OS upgrades. Each has a weekly or monthly schedule, a start time, a length and a time zone. CloudCart's windows are:

- Tuesday for Kubernetes and Saturday for node OS;
- both 02:00 to 06:00 UTC, which is UK time in winter. The `--utc-offset +00:00` below doesn't follow British Summer Time, so in summer the window is 03:00 to 07:00 UK time;
- never on a Friday, never just before a sales promotion.

Last, **who goes first**. CloudCart has dev, staging and production clusters, and will add a disaster-recovery cluster later. **Azure Kubernetes Fleet Manager update runs** (GA) upgrade several clusters in **stages**: dev first, then staging after a wait, then production.

An **update strategy** defines the stages and their groups. You can stop a run if a stage fails. Fleet can also apply auto-upgrade profiles, so all clusters follow one channel together.

A "maximum allowed failures" setting for update runs is in preview. Check the current Fleet docs for the exact command shapes.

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

*An upgrade becomes a release with stages and checks, not a button that somebody presses on a Friday.*

> **Aha!** People usually fear upgrades because they upgrade rarely. A cluster upgraded every week (node images) and every four months (Kubernetes) has small changes with no surprises. A cluster upgraded once a year gets every breaking change at once.

**In plain English:** an upgrade adds a few new machines. It moves the work off one old machine at a time and removes that old one. Your settings decide how many new machines, how long to wait for slow pods, and when it may happen.

**An everyday comparison:** replacing the carriages of a train while it runs. First you connect a spare carriage (surge). Then you move the passengers across (drain).

Only then you disconnect the old one. A passenger who refuses to move (a PDB that allows zero disruptions) holds up the whole train. But you can't disconnect the new engine and put the old one back.

AKS doesn't downgrade a Kubernetes minor version. So you go forward, or you rebuild the cluster.

#### Worked example: the apps pool goes to 1.37

Illustrative. The `apps` pool has nine nodes and `maxSurge: 33%`.

1. AKS rounds a percentage up, so it adds three surge nodes.
2. It cordons and drains three old nodes.
3. It waits the 5-minute soak and deletes them.
4. It repeats. After three rounds, all nine nodes are on 1.37.

Each round needs three extra `Standard_D8s_v5` VMs. That means 24 spare vCPUs of quota, and node IP addresses in the subnet.

> **Boundary check:** surge protects capacity, not correct behaviour. It can't save a workload that uses a removed API, has one replica, or has a PDB that never allows a move. And the control plane has no rollback button.

**Edge case: not enough quota.** The upgrade fails when it tries to create surge nodes. Increase the quota first, or lower `maxSurge` for that run.

> **Mini-challenge:** the subscription has 16 spare vCPUs in the `Dsv5` family. The `apps` pool (nine 8-vCPU nodes, `maxSurge: 33%`) has a node image upgrade on Saturday at 02:00. What happens, and what are your two cheapest choices?
>
> <details><summary>Answer</summary>
>
> Three surge nodes need 24 vCPUs, but only two fit. So the upgrade fails at the surge step and the pool stays on the old image. You can increase the vCPU quota before Saturday. Or you can set `maxSurge` to 2 (or 22%), so each round fits in 16 vCPUs. That is slower, but it finishes.
>
> </details>

### Patching Windows and Linux node pools on different clocks

A node image is the ready-made disk that a node starts from. AKS delivers many security fixes as a new node image. Windows and Linux pools don't get them at the same speed.

Linux node images are released weekly, Windows node images monthly. Either can take up to two weeks to reach all regions. Windows nodes don't install updates by themselves, so a fix arrives only with a node image upgrade. So one cluster has two patch ages.

Delays then add up. Your planned maintenance window may open only once a month. A drain (moving pods off a node) can fail, for example when a disruption budget allows no pod to leave. A large Windows container image also starts slowly. Each delay pushes the real fix date further out.

What you do:

- Set an auto-upgrade channel for node images and check that it is supported for each operating system.
- Give the pools a window often enough, weekly or better, so a new image waits only days.
- Run two copies of each app, with a disruption budget that lets one go.
- Set a target in days, for example how old a node image may be, for each operating system.
- Plan the Windows version early. An old Windows node version can hold its pool on an old Kubernetes version.

To see that it works, list the node image version of every pool each week and compare it with the newest one. This command shows the label:

```bash
kubectl get nodes -L kubernetes.azure.com/node-image-version,kubernetes.io/os
```

Alert when a pool passes your target age. If CloudCart had a Windows pool, its patch report should be a separate line, with its own owner.

### Replacing a whole cluster instead of upgrading

An upgrade changes a running cluster, and some changes can't be taken back. A **blue-green cluster** move builds a second cluster (green) beside the current one (blue). Then you move traffic across.

**An everyday example:** you don't rebuild the floor of a shop while customers stand on it. You prepare the new shop, move them over, and keep the old key for a while.

Consider a new cluster when the change touches its base, such as the network design or the identity model. It also helps when the versions are far behind, or a setting can only be chosen at creation. For a normal, small version step, an in-place upgrade is cheaper.

Move in this order:

1. Build green from the same code as blue, so no hand-made setting is forgotten.
2. Deploy every app from Git and test it through a private address.
3. Keep data outside both clusters, or plan how it moves. This is the hard part.
4. Make sure only one side runs each background worker and scheduled job.
5. Shift traffic in small steps at Azure Front Door, watching errors and latency.
6. Keep blue until a full business cycle has passed, then delete it.

This drawing shows the traffic moving between the two clusters.

```mermaid
flowchart LR
  U[Shoppers] --> F[Azure Front Door]
  F -->|most traffic| B[Blue cluster]
  F -->|small share first| G[Green cluster]
  B --> D[(Shared data)]
  G --> D
```

Going back means moving the weights back. That works only while green hasn't changed the data in a way blue can't read.

**The mistake people make:** moving web traffic and forgetting queue consumers. Both clusters then handle messages, often with different code.

## Boundaries, trade-offs and anti-patterns

Not every feature here is worth its work.

**Think of it like this:** every extra node pool is like an extra car. It may be useful, but you must look after it.

> [!IMPORTANT]
> Use the Standard tier for production. The Free tier has no SLA, which means no uptime promise.

### When to use it

- **Standard tier** for anything customers depend on, and for any cluster with more than a few nodes. The SLA and the extra control-plane capacity are the cheapest reliability you can buy.
- **Separate system and user pools**, with the `CriticalAddonsOnly` taint on system, in every production cluster.
- **Separate pools with taints** for workloads with different needs. Examples: batch jobs, GPU inference (running AI models), memory-heavy search indexes, and work that accepts spot VMs.
- **Your own FlowSchemas** as soon as automated tools (CI, dashboards, operators) share a cluster with people.
- **AKS Automatic** for new clusters where the team wants the Kubernetes API but not node pool design. Examples: new squads, test clusters, and brand new platforms that can accept its defaults.
- **Fleet Manager update runs** when you have more than one or two clusters that must upgrade in a safe order.

### When NOT to use it

- **Don't create too many pools.** Every pool has its own surge capacity, its own upgrade, its own minimum size and its own unused space. Three to five pools is usual. One pool per team is an anti-pattern (a bad habit). For example, CloudCart's seven product teams would get seven pools, and seven upgrades each time. Use namespaces, quotas and policy to separate teams.
- **Don't use node affinity when a topology spread or a request would do the job.** When you fix a service to named nodes, the scheduler cannot help. It also breaks during upgrades.
- **Don't treat Premium and LTS as your upgrade plan.** LTS is for workloads that really can't move (an approved vendor part, a freeze ordered by a regulator). It is not for teams that have not practised upgrading.
- **Don't choose AKS Automatic if you need something it doesn't do yet**: Windows nodes or IPv6 under NAP, or networking and pool layouts it doesn't allow. Check the current limits before you decide.
- **Don't write controllers that poll.** If you build an operator, use informers and watches, set sensible resync periods (full re-check times), and write status rarely.

### Hard boundaries and costs

| Boundary | What it means |
|---|---|
| Free tier has no SLA | Not for production. You can move to Standard without rebuilding. |
| Version support window | About a year per AKS minor. Clusters out of support still run but get no fixes or support. |
| One minor version at a time | If you fall behind, one upgrade becomes several in a row. |
| Removed APIs | Manifests using removed API versions fail after an upgrade. Scan before each minor. |
| PodDisruptionBudgets | A PDB that allows zero disruptions blocks drains. So it blocks upgrades until the drain timeout makes them fail. |
| Surge capacity | Surge nodes need VM quota and IP addresses. Flat Azure CNI subnets run out during upgrades first ([Chapter 4](#k8s-networking); address planning in [CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo)). |
| Scheduler sees requests only | Missing or wrong requests make placing and eviction hard to predict. |
| Kubelet eviction order | Pods over their requests are evicted first, whatever their priority. |
| etcd object size | About 1.5 MiB per object; 1 MiB for ConfigMaps and Secrets. Big Helm releases and generated ConfigMaps hit it. |
| Admission webhooks | A failing webhook with `failurePolicy: Fail` can block every write, including writes needed to recover. |
| Node resource group | AKS manages it. Manual changes are undone or break upgrades. |
| Azure Linux 2.0 | Images are removed from 2026-10-31. Pools still on it can't scale or upgrade normally. Move to Azure Linux 3.0. |

> **Mini-challenge:** a service runs 2 replicas with a PDB of `minAvailable: 2`. The node pool upgrade starts with `maxSurge: 33%`. What happens, and what is the smallest fix?
>
> <details><summary>Answer</summary>
>
> The upgrade adds surge nodes and cordons the first old node. Then it tries to evict one of the service's pods. The PDB allows zero disruptions (2 available, 2 required). So the eviction is refused again and again until the drain timeout. Then the upgrade fails on that node. The smallest fix is `maxUnavailable: 1` on the PDB (or 3 replicas with `minAvailable: 2`). Then one pod can move at a time while the other keeps serving.
>
> </details>

## AKS vs Azure Container Apps lens

Container Apps runs on Kubernetes-based systems that Microsoft operates, but it hides the control plane completely. There is no `kubectl`, no API server you can reach, no etcd, no node pools and no upgrades for you to plan.

| Control-plane concern | On AKS | On ACA | What you gain or lose with ACA |
|---|---|---|---|
| Kubernetes API | Full API, CRDs, operators, admission webhooks | None. You use the ACA resource model through ARM (Azure's management API) | Lose: operators, your own admission rules, the Kubernetes tools. Gain: nothing to secure or limit. |
| Tier and SLA | Choose Free, Standard or Premium | Service-level SLA defined by ACA | Gain: no tier decision. |
| Upgrades | Your schedule, windows, surge, PDBs, Fleet update runs | The platform does them. You don't see them | Gain: no upgrade practice needed. Lose: no control of timing or version. |
| Node pools, taints, affinity | Design pools, taints, affinity, priority classes | **Workload profiles** (Consumption or Dedicated sizes) per app | Gain: simpler. Lose: fine placement control. |
| API server protection (APF) | Tune FlowSchemas | Not applicable | Gain: no problem with one noisy client at the API level. |
| Batch work | Jobs and CronJobs on a tainted pool | **ACA jobs** (manual, scheduled or event-driven) | Similar result, less control. |
| Versions | Pick from 1.35 to 1.37, or LTS on Premium (which still covers 1.34) | Not exposed | Lose: no way to pin a Kubernetes behaviour. |

"So on Container Apps, that Thursday can't happen?" asks Vikram.

"Not in that way," says Ritu. "But look at what else is gone."

Take the month-1 problems one by one:

- The outage where batch pods pushed out CoreDNS can't happen on ACA in that way, because you don't share nodes with system add-ons.
- The CI script flood can't happen either, because there is no Kubernetes API to flood.
- The fear of upgrades goes away, because upgrades are not your job.

That is the main benefit of ACA: it takes the control plane out of your job. But it also takes away the Kubernetes API itself. CloudCart's platform team needs that API for operators, GitOps controllers and policy.

In month 10, Vikram leads a debate on this trade across twelve areas in [Chapter 11](#k8s-aks-vs-aca). It builds on [Q51. For the whole organisation, would you standardise on Azure Container Apps or AKS?](#services-interview-principal/h-q51-for-the-whole-organisation-would-you-standardise-on-azure-container-apps-or-aks) in the Services track.

> **Boundary check:** ACA hides the control plane. It doesn't remove capacity limits, cold starts (slow first start) or noisy neighbours inside a shared environment.

> **Mini-challenge:** Divya's loyalty squad needs three HTTP APIs, a nightly job that expires points and a Service Bus consumer (a program that reads messages). No operators, no own admission rules. Which month-1 lessons would they need to learn on AKS? Which platform would you give them?
>
> <details><summary>Answer</summary>
>
> On AKS they would have to learn node pools, taints, priority, APF and upgrade practice. On ACA they need none of these. The job becomes an ACA scheduled job, and the consumer scales on the number of waiting messages. Give them ACA. Also write down what would move them to AKS later, such as needing an operator.
>
> </details>

## Production YAML and commands

These files and commands build the cluster CloudCart wants. They cover pools, priority, quotas, disruption budgets and upgrades.

### 1. Create the cluster: Standard tier, Entra only, three pools

CloudCart defines the cluster and its pools in Terraform, in the platform repository. The pipeline signs in with OIDC (no stored password). See [Terraform: a plan, a state and a lock](#az-iac/h-terraform-a-plan-a-state-and-a-lock). The matching `az` commands below show every decision in one place. Chapter 4 explains the networking flags, and Chapter 8 explains the identity flags.

> **Why Terraform, and not Bicep, for the cluster?** A small change can replace a whole node pool. Terraform's plan shows clearly what it will delete, before anything happens. The price is a state file that the platform team must store, lock and protect. Bicep has no such file and supports new Azure functions on the first day. **I'd change when** everything stays on Azure and nobody in the team knows Terraform. [Duel in detail](#why-monitor/h-bicep-or-terraform)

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

Spot pools automatically get the `kubernetes.azure.com/scalesetpriority=spot:NoSchedule` taint, so batch pods must tolerate both taints. Check the current docs for the flag names in your CLI version. They change slowly, but they do change.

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

The DNS storm has its own fix. CloudCart saves (caches) the domain lookups in the job and adds more CoreDNS pods. CoreDNS tuning, `ndots` and NodeLocal DNSCache are in [Chapter 4](#k8s-networking).

**Edge cases and exceptions:**

- **Spot evictions count as failures.** When Azure takes back a spot node, the pod's failure counts against `backoffLimitPerIndex`. A `podFailurePolicy` rule can ignore the `DisruptionTarget` condition, so lost spot nodes don't fail an index (check the current docs for how it works with per-index limits).
- **A missed run.** The batch pool may take longer than `startingDeadlineSeconds` (10 minutes) to start from zero nodes. Then that night's run is skipped, not delayed. Watch the CronJob's `lastScheduleTime`.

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

Use it with at least three replicas and a topology spread across zones (Chapter 3 covers this). Then drains never wait on this service. The basics of rolling updates are in [Strategy 2: Rolling update](#services-deployments/h-strategy-2-rolling-update).

> **Boundary check:** a PDB only limits *voluntary* (planned) evictions: drains, upgrades, the autoscaler. A node crash or a lost spot node ignores it. With one replica, `maxUnavailable: 1` lets the drain happen by taking the service down. So the number of replicas is part of the fix. More in [PodDisruptionBudgets: how many may leave at once](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once).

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

Choose the exact patch version from `az aks get-upgrades`. AKS is sometimes a few weeks behind the upstream patches.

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

In each story, somebody thought the cluster was protected. Guess what they missed before you read the lesson.

> [!CAUTION]
> A webhook that fails closed in every namespace can block its own repair. Leave out `kube-system` and its own namespace.

> **War story:** *The webhook that blocked its own repair.* A team installed a policy tool with a validating webhook. It was set to `failurePolicy: Fail` for all namespaces. During a node pool upgrade, both webhook pods were drained at the same time. The API server could not reach the webhook, so it refused every create. That included the new webhook pods and the CoreDNS pods being moved. The cluster could not fix itself until someone deleted the webhook configuration. **Lesson:** leave out `kube-system` and the webhook's own namespace. Run three replicas with a PDB on the system pool. Choose `failurePolicy` for each rule, not for the whole tool.

> **War story:** *The Friday upgrade with no room.* An upgrade with a large surge setting started on a Friday afternoon, when the region was very busy. Azure could not create the surge nodes. The subscription's vCPU quota for that VM family was almost used up. The flat-CNI subnet also had too few free IPs for the surge nodes' pods. The upgrade stayed half done over the weekend, with old and new node images side by side. **Lesson:** check quota and free IPs before upgrades. Run them in planned windows in the middle of the week. Let Fleet stages find problems in dev first.

> **War story:** *Priority didn't save CoreDNS.* This chapter's problem happens at many companies. Teams think a high priority class protects a pod from eviction. It protects the pod during *scheduling*. When a node is short of memory, the kubelet first evicts pods that use more than they requested. **Lesson:** give critical pods accurate requests, keep them on their own pool, and treat priority as a tie-breaker, not as protection.

## Interview corner

These questions test whether you know which part does what. Answer aloud first, then check.

**Q1. Walk me through what happens between `kubectl apply` and a running pod.**

kubectl sends the object to the API server. The API server then:

1. authenticates you (on AKS, an Entra token via kubelogin);
2. authorises you;
3. applies priority and fairness;
4. runs mutating admission;
5. validates the schema (the object's shape);
6. runs validating admission;
7. writes to etcd, where Raft commits it on a majority of members.

kubectl returns here. After that:

- The Deployment controller, which watches Deployments, creates a ReplicaSet.
- The ReplicaSet controller creates pods with no node.
- The scheduler filters and scores nodes and binds the pod.
- The kubelet on that node sees this. It asks containerd to create the sandbox (CNI gives it an IP), download the image and start the containers.
- The kubelet runs probes and reports Ready.
- The EndpointSlice controller adds the pod to the Service, and kube-proxy or Cilium sets up the network rule.

Every step is a write plus a watch. More in [k8s-interview-tier1](#k8s-interview-tier1).

**Q2. Why does etcd need an odd number of members, and what happens when it loses quorum?**

Raft commits a write when a majority has stored it. Three members survive one failure. Five survive two.

Four survive only one, the same as three, and cost more to copy data. Without a majority, no leader can be chosen and etcd refuses writes. So the API server can't change anything.

Running pods keep running, because kubelets and containers don't need etcd to stay up. On AKS, Microsoft runs etcd. So your job is not quorum; it is to avoid misusing it: small objects, few changes, cleaned-up Helm history.

**Q3. What's the difference between taints and tolerations and node affinity? How do you dedicate a pool?**

A taint on a node keeps away pods that don't tolerate it. A toleration allows a pod onto a tainted node but doesn't send it there. Node affinity pulls a pod to labelled nodes but doesn't keep others away.

To give a pool to one workload you need both halves. Use a taint so other pods stay off. Use a toleration plus required node affinity so the workload goes there and only there.

For the system pool, AKS uses `CriticalAddonsOnly=true:NoSchedule`, which its add-ons tolerate.

**Q4. How do you upgrade AKS without fear?**

Upgrade often and in stages.

- Node images every week through the node OS channel, in a maintenance window.
- Kubernetes minor versions every few months, one at a time. Never stay at the oldest supported version.
- Surge for each pool, with enough quota and free IPs.
- PDBs that always allow one pod to move.
- A check for removed APIs before each minor.
- Move through dev, staging and production with a Fleet Manager update run, with waits and checks between stages.
- Standard tier for the SLA. Premium LTS only for real exceptions.

Harder cases are in [k8s-interview-tier3](#k8s-interview-tier3).

**Q5. A CI system is flooding your API server with LIST calls. What do you do?**

First, in the short term:

- Create a FlowSchema that matches the CI identity and send it to its own limited priority level. Then CI gets 429s and nobody else does.
- Confirm this with the `X-Kubernetes-PF` response headers.

Then fix the client:

- Use `kubectl rollout status` or watches instead of polling.
- Limit lists to one namespace and a label selector.
- Use pagination (get results in pages).

Move production to the Standard tier so the control plane has more capacity. The wider rule: in Kubernetes, clients watch; they don't poll.

## Check your understanding

1. **Recall:** which component is the only one that reads and writes etcd?

<details><summary>Answer</summary>

The kube-apiserver. The scheduler, controllers and kubelets are all ordinary API clients.

</details>

2. **What happens if** the API server is unreachable for ten minutes? Do running pods stop?

<details><summary>Answer</summary>

No. Running pods keep serving, and the kubelet still restarts crashed containers. But nothing can change: no rollouts, no scaling, no new copies of pods from a failed node.

</details>

3. **What happens if** a pod with the highest priority class uses more memory than it requested when its node hits memory pressure?

<details><summary>Answer</summary>

It is among the first evicted. The kubelet ranks pods over their requests before pods within them. Priority only orders pods inside each group. That was Thursday's CoreDNS outage.

</details>

4. **Recall:** which three settings decide how an AKS node pool upgrade behaves, and which two decide when it happens?

<details><summary>Answer</summary>

How: `maxSurge` (or `maxUnavailable`), the drain timeout and the node soak duration. When: the auto-upgrade channels and the planned maintenance windows.

</details>

5. **Which would you choose** for a production cluster that has to stay on 1.35 for a certified vendor component: Standard or Premium?

<details><summary>Answer</summary>

Premium with LTS, turned on, for that cluster only, with the LTS end date in the risk register. All other clusters stay on Standard and keep upgrading.

</details>

## Key takeaways

1. **Everything goes through the API server.** The parts never call each other. They write objects and watch for changes.
2. **The API server's steps** are authentication, authorisation, priority and fairness, mutating admission, validation, validating admission, then etcd. Admission is your last chance to change or refuse.
3. **etcd uses Raft**: one leader, commit by majority, odd member counts. On AKS Microsoft runs it; you keep it small.
4. **The scheduler filters, then scores, using requests only.** Pending is a waiting queue with a reason. Read the reason.
5. **Controllers are level-triggered reconciliation loops.** Everything from Deployments to GitOps is built on that idea.
6. **The kubelet turns pods into containers** via containerd, CNI and CSI, and evicts pods that exceed their requests first.
7. **Standard tier for production**, Premium only for LTS, Free for experiments. AKS Automatic when its defaults fit.
8. **System pool with `CriticalAddonsOnly`, tainted pools for different workloads.** Use tolerations plus required affinity to give a pool to one workload.
9. **Upgrade regularly**: N-1 default, one minor at a time, weekly node images, surge, sensible PDBs, maintenance windows and Fleet Manager update runs.

> 🔗 **Deep dive:** [Chapter 3](#k8s-pod-lifecycle) looks closely at the end of the `kubectl apply` journey: pod phases, container states, probes, resources and the shutdown steps. The map of the whole track is in [The CloudCart story](#k8s-story). The commands in this chapter are collected in the [AKS and kubectl cheat sheet](#k8s-cheatsheet).

## Next steps

- [Chapter 3 · Pods, deployments and pod lifecycle](#k8s-pod-lifecycle)
- [Chapter 9 · Autoscaling pods, nodes and events](#k8s-autoscaling)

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
- Microsoft Learn: [Azure Linux support cycle](https://learn.microsoft.com/en-us/azure/azure-linux/aks-support-cycle) and [Microsoft Entra integration with AKS](https://learn.microsoft.com/azure/aks/enable-authentication-microsoft-entra-id)
- Microsoft Learn: [Azure Container Apps overview](https://learn.microsoft.com/azure/container-apps/overview), [Workload profiles](https://learn.microsoft.com/azure/container-apps/workload-profiles-overview) and [Jobs in Container Apps](https://learn.microsoft.com/azure/container-apps/jobs)
- AKS engineering blog: [blog.aks.azure.com](https://blog.aks.azure.com/)
- Kubernetes docs: [Custom resources](https://kubernetes.io/docs/concepts/extend-kubernetes/api-extension/custom-resources/) and [Operator pattern](https://kubernetes.io/docs/concepts/extend-kubernetes/operator/)
