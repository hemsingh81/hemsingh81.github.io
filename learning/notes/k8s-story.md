---
title: The CloudCart story and cross-link map
track: Kubernetes and AKS
date: 2026-12-02
summary: The premise, cast, crisis map and platform before and after behind a story-driven Kubernetes and AKS masterclass, plus a map of where every related topic lives on this site, reading paths and the vocabulary you'll need.
---

## In short

This track teaches **Kubernetes and Azure Kubernetes Service (AKS)** from the Linux kernel up: what a container really is, how the control plane and the kubelet keep a cluster honest, how pods live and die, how packets move through Azure CNI, how traffic gets in through Gateway API, how secrets and disks are handled, how to lock a cluster down, how it scales in seconds rather than minutes, how GitOps keeps it in line, and when you shouldn't use AKS at all because Azure Container Apps (ACA) would do the job with less effort.

It's taught through one story. You're the new principal platform architect at **CloudCart**, an online grocery and retail marketplace in the UK and the EU. CloudCart has started moving 30 services off overloaded virtual machines and a patchwork of App Service plans onto AKS. The first few services are already on the cluster, and they're already causing trouble.

Every chapter follows the same five-step loop: a cluster crisis, what Linux and Kubernetes actually do underneath, the boundaries and anti-patterns, the AKS versus ACA lens, and production YAML and commands you can paste on Monday. You'll finish able to read a `kubectl describe` like a doctor reads a chart, explain a `502` during a rollout down to the kernel, and defend your platform choices to a CTO or an interview panel.

This page is the map. It sets out the premise, the people, the eleven crises and the platform they produce, then shows where every related topic already lives on this site so the chapters don't repeat it.

## Week 1: the image, the CVEs and the root prompt

### Monday, 09:30: the pilot cluster

You've been at CloudCart for half an hour when Sarita Paranjape, the platform team lead, turns her laptop round to show you the cluster.

"Meet `aks-cloudcart-prod-uks`," she says. "UK South. Three services on it so far: `catalog-api`, `basket-api` and `order-worker`. The other twenty-seven are still on VMs or App Service. Mahesh wants them all moved within the year."

A contractor built the cluster in a hurry before you arrived. It has one node pool. It runs on the Free tier. Every developer has the same kubeconfig. Nobody has upgraded it yet, and Sarita admits nobody wants to be the first.

"It works," she says, "until it doesn't. And when it doesn't, nobody can tell me why."

### Monday afternoon: hundreds of CVEs

Sarita's first slide is the list of images in the `crcloudcart` registry, and that afternoon Shekhar Phadke, the security engineer, reads the registry scanner's findings properly for the first time. Across all the images there are several hundred findings. The basket API image alone carries 37 rated critical or high. Almost none of them are in CloudCart's code. They're in the compiler, the shell, the package manager and libraries the service never loads, all shipped to production because the runtime image and the build image were the same image.

"Can we patch them?" Mahesh Ranganathan, the CTO, asks.

"We can delete them," you say. "A chiselled runtime image has no shell, no package manager and no compiler. Most of those CVEs simply stop existing." [Chapter 1](#k8s-containers) is where CloudCart's images go from about 1.2 GB to about 90 MB, and why.

### Tuesday, 14:00: the price-match spike

At 14:00 on Tuesday a supermarket chain's price-match campaign sends a spike of traffic to the catalogue. Within two minutes, `catalog-api`'s p99 latency passes 2 seconds. The Horizontal Pod Autoscaler does its job and asks for 18 more pods. The cluster autoscaler does its job and adds four nodes. And then nothing happens for a long time.

Indira Bhagat, the SRE and on-call lead, pulls you into the incident call. "New pods are sitting in `ContainerCreating`," she says. "They're pulling the image."

The catalog API's image is **1.21 GB**. It was built on the full .NET SDK image, with the compiler, the package manager and MSBuild, because the first Dockerfile anyone wrote at CloudCart was copied from a blog post. Every brand-new node has to download all of it before a single request is served.

Here's what the afternoon looked like from the cluster's point of view:

```mermaid
sequenceDiagram
  autonumber
  participant U as Shoppers
  participant API as catalog-api pods
  participant HPA as Horizontal Pod Autoscaler
  participant CA as Cluster autoscaler
  participant N as New nodes
  participant ACR as crcloudcart registry
  U->>API: Price-match traffic arrives, p99 passes 2 seconds
  HPA->>API: Desired replicas 6 to 24
  Note over API: 18 new pods Pending, no room on existing nodes
  CA->>N: Add 4 nodes to the single pool
  N->>N: VMs boot and join the cluster
  N->>ACR: Pull catalog-api image, 1.21 GB
  ACR-->>N: Layers arrive over several minutes
  N->>API: Containers start, probes begin
  Note over U,API: Latency stays high while new capacity waits on the download
```

The autoscalers reacted in three minutes. The image pull took the other eight. By 14:17, when all 24 pods were Ready, the spike was nearly over. Indira's incident summary has one line you'll quote for months: *"We scaled perfectly. We just scaled too late."*

### Wednesday, 11:15: the breakout scare

On Wednesday morning Shekhar posts in the platform channel: "Possible container breakout on the pilot cluster." A developer had run `kubectl exec` into an `order-worker` pod to check a library version, typed `whoami`, and the answer was `root`. Shekhar wants to pull the cluster from the network.

You ask for ten minutes and three answers. Is the pod privileged? No. Does it mount anything from the host? No. Is it running with extra Linux capabilities? No.

"Then it's not a breakout," you say. "It's root *inside* the container's namespaces. It can't see the host's processes or files. But it's one bad setting away from being a real problem: add `privileged: true`, a `hostPath` mount or a kernel bug, and that root user is a very short walk from the node."

Shekhar stands down and opens a backlog item instead: *every container runs as non-root, with a read-only root file system and no extra capabilities*. It becomes the seed of the month 7 pen test in [Chapter 8](#k8s-security).

### Thursday: "it's just a small VM, right?"

On Thursday, a team asks for SSH access into the catalog API container, "like we had on the VM". Another team has packed a web server, a cron daemon and a log shipper into one container under a process supervisor, because that's what the VM did.

It's the most common misunderstanding in container platforms, and it isn't anyone's fault. A container *feels* like a small VM. It has its own hostname, its own process list and its own file system. But it isn't a machine at all. It's an ordinary Linux process that the kernel has been asked to lie to: namespaces change what it can see, and cgroups limit what it can use. It shares the host's kernel with every other container on the node.

> **Aha!** Once you see a container as "a process with blinkers and a budget", most of Kubernetes makes sense. Why does it start in a second? It's a process. Why can one container starve another? They share a kernel. Why is "root in the container" scary? Because it's the same kind of root as on the host, with fewer walls around it than you'd think.

### Friday: what you write on the whiteboard

On Friday morning you spend an hour teaching the whole engineering team what a container really is. In the afternoon you get everyone who matters into one room: Mahesh, Sarita, Indira, Shekhar, Govind Thakkar who owns the network, Bhaskar Joglekar from the basket team, and Malini Gadgil, whose new loyalty squad starts next month.

You draw the platform as you understand it after four days. Then you write three lines underneath.

> 1. **Small, boring images.** Every image is built in stages, runs as non-root, contains only what the service needs, and is rebuilt every week.
> 2. **Defaults are decisions.** Nothing runs without requests, limits, probes and a `securityContext`. If we didn't choose a value, Kubernetes chose it for us, and it chose badly.
> 3. **Git is the only door.** Nobody changes the cluster from a laptop. If it isn't in Git, it isn't real.

Mahesh adds a fourth line in the corner. **"By month 10, tell me which teams should never touch Kubernetes."** Malini smiles. She already has an opinion.

Here's the week as it'll be remembered:

```mermaid
timeline
  title Week 1 at CloudCart
  Monday : Pilot cluster tour, one node pool on the Free tier : Scanner findings read properly for the first time
  Tuesday : Price-match spike, new pods wait on a 1.21 GB image pull
  Wednesday : Root in a container triggers a breakout scare
  Thursday : Requests for SSH into containers
  Friday : A container session for everyone, then three rules on the whiteboard
```

## The premise

### What CloudCart is

CloudCart runs an online marketplace for groceries and household goods in the UK and the EU. Customers order on the web and in the mobile apps. Independent shops and regional suppliers list their stock alongside CloudCart's own. Delivery slots, substitutions and the loyalty scheme make the basket the most complicated object in the business.

| Part of the estate | What it is | Why it matters to the platform |
|---|---|---|
| **Storefront and mobile BFFs** | Node.js services behind the web and mobile apps | Bursty traffic that follows marketing emails and flash sales |
| **Basket, catalog and checkout** | .NET services: `basket-api`, `catalog-api`, `checkout-api` | The money path; the first services moved to AKS, and the first to break |
| **Order processing** | `order-worker`, a .NET worker reading the `orders` queue on Service Bus | Must scale on queue depth, not CPU |
| **Search** | A self-hosted search index, moving onto the cluster as a StatefulSet | State on Kubernetes, and the month 6 disk loss |
| **Messaging** | Service Bus for orders; a RabbitMQ that should have been Service Bus | The broker someone ran "just for now" on the cluster |
| **Data** | Azure SQL Database for orders and customers; Azure Cosmos DB for the catalog | Private endpoints, identity and DNS from inside pods |
| **Loyalty** | A new squad and a new product, starting in month 1 | The team that asks whether it needs Kubernetes at all |

CloudCart's numbers, all illustrative:

| Measure | Value |
|---|---|
| Engineers | About 40, in seven product teams and a platform team of four |
| Services | 30 .NET and Node.js services, three on AKS at the start |
| Active customers | About 1.5 million |
| Orders on a normal day | About 60,000; around five times that during a flash sale |
| Cloud spend | About £180,000 a month, mostly VMs and App Service plans running at low utilisation |

### Why AKS, and why a story

The decision to move to AKS was made before you arrived, and it's not a bad one. CloudCart has 30 services, a platform team, workloads that need state, a network team with strong opinions about egress, and a roadmap with flash sales that need fast, cheap scale-out. AKS gives them one platform with full control over networking, scheduling, storage and security.

But "full control" is a sentence with two halves. You get to choose everything, and you have to choose everything. Each crisis in this track is a default that nobody chose, or a choice that nobody understood. The story follows those choices in the order a real platform team meets them.

> **Watch out!** None of CloudCart's crises are exotic. A big image, a single node pool, a probe that checks the database, a /24 subnet, a certificate nobody renewed, a Secret in Git, a disk pinned to a zone, a flat network, a slow autoscaler, a laptop with `kubectl apply`. If you've run Kubernetes for a year, you've probably met at least five of them.

### What this track is not

- **Not a certification crib.** The CKA and CKAD exams reward speed with `kubectl`. This track rewards understanding why the cluster did what it did. The [cheat sheet](#k8s-cheatsheet) will make you fast too.
- **Not a repeat of the compute basics.** If you've never compared App Service, Functions, Container Apps and AKS, read the Services track's [compute chapter](#services-compute) first. This track picks up where that one stops.
- **Not a network or identity course.** Hub-and-spoke design, private DNS, workload identity federation and Zero Trust are taught in the Azure Infrastructure and Security tracks. This track shows how they meet a pod, then links to the depth.

## Meet the cast

Each person has one fixed role on every page of this track.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Mahesh Ranganathan** | CTO | Funding the platform; running the AKS versus ACA debate in month 10 (Ch 11) | One platform story he can explain to the board, and fewer 2 a.m. calls |
| **Sarita Paranjape** | Platform team lead; owns the clusters | Node pools and upgrades (Ch 2), GitOps (Ch 10), the platform rules of thumb | A cluster that upgrades on a Tuesday night without anyone noticing |
| **Govind Thakkar** | Network engineer; owns the VNet, subnets, CNI and egress | The subnet that ran out of IPs (Ch 4), egress through the firewall, network policy (Ch 8) | Never planning an IP range twice, and knowing exactly which pod talks to what |
| **Bhaskar Joglekar** | Backend developer on the basket service | The midnight `OOMKilled` in month 2 (Ch 3); later the team's best writer of probes | Services that survive a bad night without a human |
| **Malini Gadgil** | Product team lead for the new loyalty squad | Arguing for ACA (Ch 11) | Shipping loyalty features without learning what a CNI is |
| **Shekhar Phadke** | Security engineer | The CVE scan (Ch 1), the month 7 pen test (Ch 8), Key Vault and secrets (Ch 6) | No privileged pods, no cluster-admin for humans, no secrets in Git |
| **Indira Bhagat** | SRE and on-call lead | The catalogue spike (week 1), the flash sale (Ch 9), every rollout with a `502` (Ch 3, Ch 5) | Alerts that mean something, and rollouts nobody notices |
| **You** | CloudCart's principal platform architect | Every chapter | Decisions that remove a whole class of incident, not one incident at a time |

And the people outside CloudCart, all described by role:

| Who | Role in the story |
|---|---|
| **The marketing team** | Sends the emails and plans the flash sales that test every autoscaler |
| **The pen-test firm** | Shekhar's external testers in month 7, who reach the metadata endpoint from a pod (Ch 8) |
| **The finance controller** | Asks in month 10 why the cluster costs the same at 3 a.m. as at 3 p.m. (Ch 9, Ch 11) |
| **Microsoft support** | The engineer on the other end of the ticket when the cluster has no uptime SLA (Ch 2) |

> **Watch out!** Bhaskar appears in Chapter 3 because his service was killed at midnight. He doesn't appear as the villain. His pod had no memory request or limit tuned for the workload because nobody had set a standard, and Kubernetes did exactly what it was told. If your post-incident review produces a name instead of a default, you'll get the same incident again with a different name.

## The crisis map

Every chapter opens with a cluster crisis. Here's the whole map, in story order:

| Ch | Stage | The cluster crisis | What it forces |
|---|---|---|---|
| [1](#k8s-containers) | Week 1 | 1.2 GB .NET images with hundreds of CVEs. Image pulls slow every scale-out. People treat containers as VMs. A breakout scare turns out to be "root in the container". | Namespaces, cgroups and the OCI image format; multi-stage builds, chiselled images, non-root users and layer caching |
| [2](#k8s-control-plane) | Month 1 | One node pool for everything. A batch job starves system pods and CoreDNS is evicted. The cluster is on the Free tier with no SLA. A CI script hammers the API server. Everyone is afraid of upgrades. | kube-apiserver, etcd, the scheduler, controllers and the kubelet; system and user node pools; tiers, versions, LTS and a safe upgrade cadence |
| [3](#k8s-pod-lifecycle) | Month 2 | A `CrashLoopBackOff` storm: liveness probes check the database, so a database blip restarts every pod. Bhaskar's basket service is `OOMKilled` at midnight. CPU limits throttle p99 latency. Every rollout drops connections for 15 seconds. | Pod phases, probes, requests and limits, QoS classes, rolling updates, PodDisruptionBudgets and graceful termination |
| [4](#k8s-networking) | Month 3 | Flat Azure CNI exhausts a /24 subnet, so pods stay Pending at 2 a.m. CoreDNS `ndots:5` adds latency to every external call. The team must plan a move to CNI Overlay with Cilium. | Services, kube-proxy, iptables and eBPF; Azure CNI flat, Overlay and Cilium; kubenet's retirement; DNS inside the cluster |
| [5](#k8s-ingress-gateway) | Month 4 | Managed NGINX patches ended on 2026-11-30, so CloudCart must migrate. A TLS certificate expires and takes mobile checkout down. The choice: Gateway API on app routing (Istio) or Application Gateway for Containers. | Ingress versus Gateway API, GatewayClass, Gateway and HTTPRoute, TLS automation, and the migration plan |
| [6](#k8s-secrets-config) | Month 5 | A base64 Secret sits in Git. Configuration drifts between environments. | ConfigMaps, Secrets, encryption at rest, the Key Vault CSI driver with rotation, and Workload Identity |
| [7](#k8s-stateful-storage) | Month 6 | The search index and a RabbitMQ that should have been Service Bus lose a disk on a node drain. An Azure Disk is pinned to one zone. Azure Files is too slow for a database. | StatefulSets, PersistentVolumes, CSI drivers, zone-redundant storage, and when state doesn't belong on the cluster |
| [8](#k8s-security) | Month 7 | Shekhar's pen test: any pod can reach IMDS and every other pod, every developer has cluster-admin, there are no network policies, and privileged containers are running. | Entra ID and Kubernetes RBAC, Pod Security Admission, network policy with Cilium, Workload Identity, image signing and admission control |
| [9](#k8s-autoscaling) | Month 8 | The flash sale: the HPA reacts too slowly and the cluster autoscaler takes minutes. | HPA, VPA, KEDA on Service Bus queue depth from 0 to 500 pods, the cluster autoscaler and Node Auto Provisioning |
| [10](#k8s-gitops) | Month 9 | People run `kubectl apply` from laptops, so the cluster drifts from what anyone thinks it is. | GitOps with Flux v2 and Kustomize, Argo Rollouts canaries, and Fleet Manager for upgrades |
| [11](#k8s-aks-vs-aca) | Month 10 | Mahesh's AKS versus ACA debate for new teams, across 12 dimensions. | What ACA abstracts away, what you lose, and the rules CloudCart writes for which platform each team uses |
| [I–III](#k8s-interview-tier1) | Any time | The interview loop for CloudCart's next platform engineer, and for yours | Three tiers of questions with model answers and follow-ups |

The same crises, laid out in time:

```mermaid
timeline
  title CloudCart's first year on AKS
  Week 1 : 1.2 GB images and hundreds of CVEs : Root in a container
  Month 1 : CoreDNS evicted by a batch job : Free tier with no SLA
  Month 2 : CrashLoopBackOff storm : Basket OOMKilled at midnight
  Month 3 : A /24 subnet runs out of IPs
  Month 4 : NGINX patches end : An expired certificate
  Month 5 : A base64 Secret in Git
  Month 6 : A StatefulSet loses its disk
  Month 7 : The pen test
  Month 8 : The flash sale
  Month 9 : Drift from laptops
  Month 10 : AKS or ACA for new teams
```

In week 1, Indira and Shekhar plot every known risk on one chart. The axes are their estimates: how likely each problem is to bite in the next quarter, and how much of the business it takes down when it does. Everything in the top-right quadrant gets fixed first, which is roughly the order the chapters follow.

```mermaid
quadrantChart
  title CloudCart platform risks in week 1, illustrative
  x-axis Unlikely this quarter --> Likely this quarter
  y-axis Small blast radius --> Whole platform down
  quadrant-1 Fix first
  quadrant-2 Plan and rehearse
  quadrant-3 Watch
  quadrant-4 Quick wins
  Single node pool: [0.8, 0.85]
  Liveness probe checks database: [0.7, 0.8]
  Subnet exhaustion: [0.6, 0.75]
  NGINX out of support: [0.9, 0.6]
  Certificate expiry: [0.55, 0.7]
  Secrets in Git: [0.5, 0.65]
  Disk pinned to a zone: [0.3, 0.55]
  Privileged pods: [0.35, 0.8]
  Slow autoscaling: [0.75, 0.45]
  Huge images: [0.85, 0.35]
  Laptop kubectl apply: [0.65, 0.5]
```

> **Aha!** Notice how many of the high-risk items aren't Kubernetes bugs at all. They're Kubernetes doing precisely what it was told: evicting a pod with no priority, restarting a container whose probe failed, refusing to schedule a pod that has no IP address to use. Most cluster incidents are configuration incidents.

## CloudCart's platform, before and after

This is the whiteboard from Friday of week 1, cleaned up. Every weak spot on it becomes a chapter.

### Before: VMs, App Service plans and a pilot cluster

```mermaid
flowchart LR
  subgraph edge["Edge"]
    agw["Application Gateway<br/>one listener per service, manual certs"]
  end
  subgraph vms["Legacy compute"]
    vm["Virtual machines<br/>15 services, hand-patched"]
    asp["App Service plans<br/>12 services, mostly idle"]
  end
  subgraph pilot["Pilot cluster, Free tier"]
    aks["Azure Kubernetes Service<br/>one node pool, flat Azure CNI on a /24"]
    nginx["Managed NGINX ingress<br/>out of support after 2026-11-30"]
    rmq["RabbitMQ pod<br/>on an Azure Disk in one zone"]
  end
  acr["Azure Container Registry<br/>crcloudcart, 1.2 GB images"]
  sb["Service Bus<br/>orders queue, connection string"]
  sql["Azure SQL Database<br/>password in a Secret"]
  agw --> vm
  agw --> asp
  agw --> nginx
  nginx --> aks
  acr -->|"slow pulls"| aks
  aks -->|"shared access key"| sb
  aks -->|"password"| sql
  aks --> rmq
```

Read it as a list of findings:

| Finding | Where you can see it | Chapter |
|---|---|---|
| Huge images full of CVEs, root users, containers treated as VMs | The registry arrow and every pod | [Ch 1](#k8s-containers) |
| One node pool, Free tier, no upgrade plan | The pilot cluster box | [Ch 2](#k8s-control-plane) |
| No probes standard, no resource standard, rollouts that drop connections | Inside every deployment | [Ch 3](#k8s-pod-lifecycle) |
| Flat Azure CNI on a /24 subnet | The cluster label | [Ch 4](#k8s-networking) |
| Out-of-support NGINX, certificates renewed by hand | The edge and the ingress | [Ch 5](#k8s-ingress-gateway) |
| Passwords and connection strings in Kubernetes Secrets, committed to Git | The arrows to Service Bus and SQL | [Ch 6](#k8s-secrets-config) |
| A broker on a single-zone disk | The RabbitMQ pod | [Ch 7](#k8s-stateful-storage) |
| No network policy, cluster-admin for all, IMDS reachable from pods | Not visible on the diagram at all, which is the point | [Ch 8](#k8s-security) |
| CPU-only autoscaling, slow node scale-out | Not visible until a flash sale | [Ch 9](#k8s-autoscaling) |
| Changes made from laptops | Nowhere, because nobody recorded them | [Ch 10](#k8s-gitops) |

### After: month 10

By month 10, the same estate looks like this:

```mermaid
flowchart LR
  fd["Azure Front Door<br/>WAF, global entry"]
  subgraph spoke["Spoke VNet, UK South"]
    gw["Gateway API<br/>app routing on Istio, cert-manager TLS"]
    subgraph cluster["aks-cloudcart-prod-uks, Standard tier"]
      sys["system pool<br/>CoreDNS and add-ons only"]
      apps["apps pool<br/>basket, catalog, checkout"]
      nap["NAP pools<br/>order-worker bursts, 0 to 500 pods"]
    end
    pe["Private Endpoint<br/>SQL, Cosmos DB, Key Vault"]
  end
  aca["Azure Container Apps<br/>loyalty squad"]
  acr["Azure Container Registry<br/>small signed images"]
  kv["Key Vault<br/>CSI driver with rotation"]
  sb["Service Bus<br/>orders queue, KEDA trigger"]
  git["Git repository<br/>Flux v2 and Kustomize"]
  fw["Azure Firewall<br/>egress allow-list in the hub"]
  fd --> gw
  gw --> apps
  apps -->|"Workload Identity"| pe
  pe --> kv
  nap -->|"Workload Identity"| sb
  acr -->|"fast pulls"| apps
  git -->|"pulled by Flux"| cluster
  apps -->|"egress"| fw
  fd --> aca
```

The shape of the change, in one table:

| Concern | Before | After | Taught in |
|---|---|---|---|
| Images | 1.2 GB, SDK base, runs as root | Multi-stage, chiselled, non-root, signed, rebuilt weekly | [Ch 1](#k8s-containers) |
| Cluster shape | One pool, Free tier, never upgraded | `system`, `apps` and `batch` pools plus NAP pools; Standard tier; patch upgrades on a schedule | [Ch 2](#k8s-control-plane) |
| Pod health | Liveness checks the database; no limits standard | Liveness checks the process only; readiness checks what the pod needs to serve; startup probes for slow starters; requests on everything | [Ch 3](#k8s-pod-lifecycle) |
| Rollouts | 15 seconds of dropped connections | `preStop` pause, sensible grace period, PodDisruptionBudgets; no `502`s | [Ch 3](#k8s-pod-lifecycle), [Ch 5](#k8s-ingress-gateway) |
| Pod networking | Flat Azure CNI on a /24 | Azure CNI Overlay powered by Cilium; pods no longer consume VNet IPs | [Ch 4](#k8s-networking) |
| Ingress | Managed NGINX out of support, manual certs | Gateway API on app routing (Istio), automated certificates | [Ch 5](#k8s-ingress-gateway) |
| Secrets | base64 Secrets in Git | Key Vault through the CSI driver with rotation, reached by Workload Identity | [Ch 6](#k8s-secrets-config) |
| State | RabbitMQ and search on single-zone disks | Messaging moved to Service Bus; search on zone-redundant storage with a tested drain | [Ch 7](#k8s-stateful-storage) |
| Security | cluster-admin for everyone, flat pod network, privileged pods | Entra ID with Azure RBAC, `restricted` Pod Security, default-deny network policy, IMDS blocked | [Ch 8](#k8s-security) |
| Scaling | CPU HPA and a slow node autoscaler | KEDA on queue depth, NAP for nodes, HPA `behavior` tuned for bursts | [Ch 9](#k8s-autoscaling) |
| Delivery | `kubectl apply` from laptops | Flux v2 with Kustomize overlays; Argo Rollouts canaries for the money path | [Ch 10](#k8s-gitops) |
| New teams | Everyone onto AKS by default | Five rules, starting with "default to ACA": AKS only on a written hard requirement, so core commerce stays on AKS and loyalty runs on ACA | [Ch 11](#k8s-aks-vs-aca) |

### The cluster as data

Sarita's favourite whiteboard isn't the architecture. It's the model of what owns what, because most CloudCart incidents were a misunderstanding of one of these relationships: which pool a pod landed on, which identity it used, which disk followed it and which didn't.

```mermaid
erDiagram
  CLUSTER ||--o{ NODE_POOL : has
  NODE_POOL ||--o{ NODE : "scales"
  CLUSTER ||--o{ NAMESPACE : contains
  NAMESPACE ||--o{ DEPLOYMENT : holds
  DEPLOYMENT ||--o{ REPLICA_SET : "creates"
  REPLICA_SET ||--o{ POD : "keeps alive"
  NODE ||--o{ POD : runs
  POD }o--|| SERVICE_ACCOUNT : "runs as"
  SERVICE_ACCOUNT ||--o| MANAGED_IDENTITY : "federated to"
  POD }o--o{ PVC : mounts
  PVC ||--|| PERSISTENT_VOLUME : "bound to"
  POD {
    string name
    string phase
    string qosClass
  }
  NODE_POOL {
    string name
    string mode
    string vmSize
  }
```

The month 6 disk loss is visible in this picture once you know where to look. A pod can move to any node. A persistent volume backed by a zonal Azure Disk can't leave its zone. When the drain pushed the pod to a node in another zone, the disk couldn't follow. [Chapter 7](#k8s-stateful-storage) is the fix.

### One request, end to end

Here's what happens when a customer adds an item to their basket on the month 10 platform. Every hop on this diagram is a chapter.

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer app
  participant FD as Front Door
  participant GW as Gateway on app routing
  participant DNS as CoreDNS
  participant P as basket-api pod
  participant ID as Entra ID
  participant SQL as Azure SQL Database
  C->>FD: POST /basket/items over TLS
  FD->>GW: Forward to the cluster gateway
  GW->>P: HTTPRoute matches /basket, picks a ready endpoint
  P->>DNS: Resolve the SQL private endpoint name
  DNS-->>P: Private IP from the private DNS zone
  P->>ID: Exchange the projected service account token
  ID-->>P: Entra access token for SQL
  P->>SQL: Query over the private endpoint with the token
  SQL-->>P: Basket rows
  P-->>GW: 200 OK
  GW-->>FD: 200 OK
  FD-->>C: Basket updated
```

### A developer's day, before and after

The platform changes how a CloudCart developer's day feels, not only how the diagram looks. Here's Bhaskar shipping a small change to the basket API in month 1 and again in month 10:

```mermaid
journey
  title Shipping a basket change, month 1 then month 10
  section Month 1
    Build a 1.2 GB image: 2: Bhaskar
    Ask for the shared kubeconfig: 2: Bhaskar
    kubectl apply from a laptop: 3: Bhaskar
    Watch for 502s during rollout: 1: Bhaskar
  section Month 10
    Push a pull request: 5: Bhaskar
    Pipeline builds and signs a small image: 5: Bhaskar
    Flux applies the merged change: 4: Bhaskar
    Canary promotes on healthy metrics: 5: Bhaskar
```

## The 5-step loop

Every chapter is taught with the same five steps, in the same order:

```mermaid
flowchart LR
  s1["1 · The cluster crisis<br/>what broke, with numbers"]
  s2["2 · Under the hood<br/>Linux and Kubernetes internals"]
  s3["3 · Boundaries and anti-patterns<br/>when, when not, hard limits"]
  s4["4 · AKS vs ACA lens<br/>what ACA hides, what you lose"]
  s5["5 · Production YAML and commands<br/>az aks, kubectl, Bicep"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next crisis"| s1
```

| Step | Section in each chapter | The question it answers | What you get |
|---|---|---|---|
| **1 · The cluster crisis** | The cluster crisis | Why would anyone need this? | A CloudCart incident with times, numbers and dialogue |
| **2 · Under the hood** | Under the hood | What do Linux and Kubernetes actually do? | Namespaces, cgroups, kube-apiserver, etcd, kubelet, kube-proxy, iptables and eBPF, with analogies and sequence diagrams |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and where are the hard limits? | When to use it, when not to, hard boundaries and costs |
| **4 · AKS vs ACA lens** | AKS vs Azure Container Apps lens | Would Container Apps do this for me? | What ACA abstracts, and the control you gain or lose |
| **5 · Production** | Production YAML and commands | What can I paste on Monday? | Complete, annotated YAML with requests, limits, probes and `securityContext`; `az aks` and `kubectl` commands; Bicep or Terraform where useful; a production checklist |

Every chapter then closes with two or three war stories, an interview corner linked to the three interview banks, key takeaways and sources.

Step 3 is where this track earns its keep. Most Kubernetes guides tell you what a feature does. Design reviews, outages and interviews are won or lost on when you *shouldn't* use it, and on the limit you didn't know existed. Step 4 keeps every chapter honest: if Container Apps would have handled the problem for you, the chapter says so.

You'll meet these callouts throughout:

> 🔗 **Deep dive:** The topic is covered in depth on another track. This track explains how it meets a pod, then links to the exact section.

> **Aha!** The moment an idea clicks.

> **Watch out!** A trap that catches experienced teams.

> **Interview tip:** How the topic is probed in interviews, and what a strong answer includes.

> **Try this yourself:** A small exercise for a test cluster.

> **Mini-challenge:** A design question, with the answer folded underneath.

> **War story:** A short incident and what it taught.

The CloudCart incidents are illustrative. They're the kinds of failure that happen on real clusters, told through one company. The Linux mechanisms, Kubernetes APIs and Azure services are real. Products move fast: at the time of writing Kubernetes 1.37 is the latest release, AKS supports 1.34 to 1.37, kubenet retires on 2028-03-31, and the AKS app routing add-on's managed NGINX stopped receiving patches on 2026-11-30. Check the current docs before you build.

## Dates that shape the story

Several of CloudCart's crises are driven by the calendar, not by load. A platform team that doesn't track retirement dates finds out about them from an outage. These are the ones this track leans on:

```mermaid
timeline
  title Kubernetes and AKS dates CloudCart plans around
  2023 : Workload Identity GA on AKS
  2025 : NAP GA in July : AKS Automatic GA in September : Ingress-NGINX retirement announced in November : AGC WAF GA in November
  2026 : Gateway API v1.5 in February : Upstream ingress-nginx maintenance ends in March : Azure Linux 2.0 node images removed in March : App routing Gateway API on Istio GA in AKS release v20260428 : Kubernetes 1.37 released in August, GA on AKS in October : Managed NGINX patches end on 30 November
  2028 : kubenet retires on 31 March : Azure NPM on Linux retires on 30 September
```

> **Interview tip:** When an interviewer asks "what would you change on an AKS cluster built two years ago?", the dates are half the answer. kubenet, managed NGINX, Azure NPM, Azure Linux 2.0 and pod-managed identity are all on the way out or already gone. Naming them, with the successor for each, shows you run platforms rather than tutorials.

## The cross-link map

This track has one rule above all others: **explain what Kubernetes does once, here, and link to the depth where it already lives.** When a chapter touches something another track teaches, it does three things:

1. It explains how that topic meets a pod, a node or the API server.
2. It gives a one- or two-sentence recap, not a second lesson.
3. It adds a callout linking to the exact section, like this:

> 🔗 **Deep dive:** How a workload outside Azure swaps its own token for an Entra token is taught in [Security Ch 4 · Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else).

Here's which tracks feed which parts of this one:

```mermaid
flowchart LR
  subgraph here["Kubernetes and AKS track"]
    k13["Chapters 1 to 3<br/>containers, control plane, pods"]
    k45["Chapters 4 and 5<br/>networking and ingress"]
    k68["Chapters 6 to 8<br/>secrets, state, security"]
    k911["Chapters 9 to 11<br/>scaling, GitOps, AKS vs ACA"]
  end
  sv["Services track<br/>compute choice, deployments"]
  ms["Messaging track<br/>KEDA, Dapr, Kafka"]
  az["Azure Infrastructure track<br/>hub-spoke, DNS, policy, IaC"]
  sec["Security track<br/>workload identity, Zero Trust, supply chain"]
  sd["System Design track<br/>scaling, graceful shutdown"]
  dp["Design Patterns track<br/>sidecar, ambassador, stamps"]
  db["Databases in Depth<br/>pools and migrations"]
  sv -.->|"platform choice"| k911
  ms -.->|"event scaling"| k911
  az -.->|"network and policy"| k45
  sec -.->|"identity and signing"| k68
  sd -.->|"scaling theory"| k13
  dp -.->|"sidecars"| k13
  db -.->|"state off the cluster"| k68
```

The tables below list every topic this track links out to, the exact sections, and what this track adds instead of repeating. If you've already read the linked section, skip straight to the Kubernetes part in the chapter.

### Compute choice and delivery

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **App Service vs Functions vs ACA vs AKS** | [Services Ch 8 · 3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment); [Services Ch 8 · 4. Azure Kubernetes Service (AKS): owning the building](#services-compute/h-4-azure-kubernetes-service-aks-owning-the-building); [The giant comparison table](#services-compute/h-the-giant-comparison-table) | What ACA actually abstracts, control by control, and CloudCart's 12-dimension decision ([Ch 11](#k8s-aks-vs-aca)) |
| **The ACA vs AKS interview question** | [Services interview · Q36 Azure Container Apps vs AKS](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose); [Services interview · Q51 standardise on ACA or AKS?](#services-interview-principal/h-q51-for-the-whole-organisation-would-you-standardise-on-azure-container-apps-or-aks) | The platform engineer's version, with node pools, CNI and upgrade cost in the answer ([Ch 11](#k8s-aks-vs-aca), [Tier 3](#k8s-interview-tier3)) |
| **Rolling, blue-green and canary basics** | [Services Ch 9 · Strategy 2: Rolling update](#services-deployments/h-strategy-2-rolling-update); [Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green); [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting); [Automated rollback](#services-deployments/h-automated-rollback-let-the-robots-pull-the-brake) | `maxSurge`, `maxUnavailable`, PodDisruptionBudgets and the termination race ([Ch 3](#k8s-pod-lifecycle)); Argo Rollouts canaries driven from Git ([Ch 10](#k8s-gitops)) |
| **Secretless pipelines** | [Azure Infrastructure Ch 6 · Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation); [GitHub Actions: Terraform with OIDC](#az-iac/h-github-actions-terraform-with-oidc-plan-approval-apply) | Why GitOps pulls from inside the cluster instead of pipelines pushing in, and which identity Flux uses ([Ch 10](#k8s-gitops)) |

### Messaging and events

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **KEDA in principle** | [Messaging Ch 9 · KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue); [The real ceilings](#messaging-dapr-keda/h-the-real-ceilings-partitions-sessions-brokers-and-databases) | How KEDA drives the HPA, how it meets NAP, and the flash sale from 0 to 500 pods ([Ch 9](#k8s-autoscaling)) |
| **KEDA and Dapr on each platform** | [6. Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps); [7. Dapr on AKS](#messaging-dapr-keda/h-7-dapr-on-aks); [8. KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps); [9. KEDA on AKS, with workload identity](#messaging-dapr-keda/h-9-keda-on-aks-with-workload-identity) | The AKS add-on versions, node scale-out timing and why KEDA alone doesn't make a flash sale fast ([Ch 9](#k8s-autoscaling)) |
| **Self-hosted Kafka on AKS** | [Messaging Ch 5 · 8. Self-hosted on AKS with Strimzi](#messaging-kafka/h-8-self-hosted-on-aks-with-strimzi-topics-and-brokers-as-code); [Where to run "real" Kafka on Azure](#messaging-kafka/h-where-to-run-real-kafka-on-azure) | StatefulSets, zonal disks and why CloudCart moved its broker off the cluster ([Ch 7](#k8s-stateful-storage)) |

### Azure network and governance

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **IP planning** | [Azure Infrastructure Ch 3 · CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo); [The subnet with no addresses left](#az-hub-spoke/h-wednesday-11-30-the-subnet-with-no-addresses-left) | How flat Azure CNI, Overlay and Cilium each consume addresses, and the /24 that ran out ([Ch 4](#k8s-networking)) |
| **Egress through the hub** | [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop); [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) | AKS outbound types, the cluster's required FQDNs, and FQDN policy with Cilium and ACNS ([Ch 4](#k8s-networking), [Ch 8](#k8s-security)) |
| **NSGs and segmentation** | [NSGs and ASGs: segmentation inside the spoke](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke) | Why NSGs can't see pod-to-pod traffic in Overlay, and why network policy must ([Ch 8](#k8s-security)) |
| **Private endpoints and DNS** | [Azure Infrastructure Ch 4 · The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain); [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16); [Diagnostics: nslookup, dig and az CLI](#az-private-endpoints-dns/h-diagnostics-nslookup-dig-and-az-cli) | How CoreDNS forwards to Azure DNS, `ndots:5`, and debugging resolution from inside a pod ([Ch 4](#k8s-networking)) |
| **Azure Policy** | [Azure Infrastructure Ch 2 · Anatomy of a policy definition](#az-governance-policy/h-anatomy-of-a-policy-definition); [All eleven effects](#az-governance-policy/h-all-eleven-effects); [RBAC in one page](#az-governance-policy/h-rbac-in-one-page) | Azure Policy for AKS as an admission controller, next to Pod Security Admission ([Ch 8](#k8s-security)) |

### Identity, Zero Trust and supply chain

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Workload identity federation** | [Security Ch 4 · Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else); [7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod) | The projected token, the mutating webhook, the OIDC issuer and the IMDS block, from the cluster's side ([Ch 6](#k8s-secrets-config), [Ch 8](#k8s-security)) |
| **Key Vault** | [Security Ch 4 · Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist); [Services Ch 10 · Step 2: no secrets in pipelines or Kubernetes either](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either) | The CSI driver, rotation polling and the trade-off of syncing to Kubernetes Secrets ([Ch 6](#k8s-secrets-config)) |
| **Zero Trust and mTLS** | [Security Ch 5 · mTLS: when it beats managed identity, and when it's overkill](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill); [The service mesh that wasn't needed](#sec-zero-trust/h-the-service-mesh-that-wasn-t-needed); [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control) | Default-deny network policy, Istio's mTLS and when CloudCart turns it on ([Ch 8](#k8s-security)) |
| **Image signing and SBOMs** | [Security Ch 9 · SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label); [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images); [5. Azure Container Registry, locked down](#sec-devsecops/h-5-azure-container-registry-locked-down-bicep) | Enforcing signatures at admission, and the image diet that makes scans readable ([Ch 1](#k8s-containers), [Ch 8](#k8s-security)) |

### Scaling, resilience and patterns

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Autoscaling theory** | [System Design Ch 3 · Autoscaling: a thermostat for servers](#sd-scaling/h-autoscaling-a-thermostat-for-servers); [AKS: the HPA "behavior" block](#sd-scaling/h-aks-the-hpa-behavior-block-is-where-the-golden-rule-lives) | HPA, VPA, KEDA, the cluster autoscaler and NAP as one system, with timings ([Ch 9](#k8s-autoscaling)) |
| **Graceful shutdown** | [System Design Ch 3 · Graceful shutdown: leaving without slamming the door](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door); [C#: graceful shutdown with a readiness switch](#sd-scaling/h-c-graceful-shutdown-with-a-readiness-switch) | The exact order of events between the API server, kubelet, EndpointSlices and the gateway ([Ch 3](#k8s-pod-lifecycle), [cheat sheet](#k8s-cheatsheet/h-the-termination-sequence)) |
| **Health checks** | [Services Ch 4 · Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness); [System Design Ch 2 · Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down) | Startup probes, probe timings and the `CrashLoopBackOff` storm ([Ch 3](#k8s-pod-lifecycle), [cheat sheet](#k8s-cheatsheet/h-probe-rules)) |
| **Sidecars and ambassadors** | [Design Patterns Ch 8 · Pattern: Sidecar](#dp-sidecar-ambassador/h-pattern-sidecar); [Pattern boundaries cheat sheet · Sidecar vs ambassador vs library](#dp-cheatsheet/h-sidecar-vs-ambassador-vs-library) | Native sidecar containers (stable since 1.33) and start-up and shutdown ordering ([Ch 3](#k8s-pod-lifecycle)) |
| **Agent workloads** | [Agentic SDLC Ch 11 · Sandboxing and network egress control](#agentic-security/h-sandboxing-and-network-egress-control); [Agentic SDLC Ch 9 · Sandboxes for code the agent runs](#agentic-enterprise/h-sandboxes-for-code-the-agent-runs) | Why untrusted code needs stronger isolation than a namespace, and where that fits on AKS ([Ch 1](#k8s-containers), [Ch 8](#k8s-security)) |

### Databases

The sibling Databases in Depth track is being written alongside this one. Two of its topics meet the cluster directly:

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Connection pooling** | [Databases · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale) | Why 500 pods with a pool of 100 each can take a database down, and how to cap it ([Ch 9](#k8s-autoscaling)) |
| **Schema changes during rollouts** | [Databases · Zero-downtime schema changes with expand and contract](#db-schema-migrations) | Why old and new pods run side by side during every rolling update ([Ch 3](#k8s-pod-lifecycle), [Ch 10](#k8s-gitops)) |

Observability belongs in the [Observability and SRE track](#sre-story): the OpenTelemetry Collector on AKS, Container Insights, Managed Prometheus and SLO-based alerting. This track shows the signals each chapter needs and leaves the full practice to that track.

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The CloudCart story and cross-link map](#k8s-story) | The premise, cast, crisis map, platform before and after, and every link out of this track (you are here) |
| — | [AKS and kubectl cheat sheet](#k8s-cheatsheet) | `kubectl` by task, `az aks`, a pod status decoder, probe and resource rules, choosers and rules of thumb on one page |
| 1 | [What a container really is: Linux internals and OCI images](#k8s-containers) | Namespaces, cgroups, layers and the image diet from 1.2 GB down |
| 2 | [Control plane vs worker nodes: the anatomy of AKS](#k8s-control-plane) | API server, etcd, scheduler, kubelet; node pools, tiers, versions and upgrades |
| 3 | [Pods, deployments and pod lifecycle mastery](#k8s-pod-lifecycle) | Probes, resources, QoS, rolling updates and graceful termination |
| 4 | [Kubernetes networking and Azure CNI deep dive](#k8s-networking) | Services, kube-proxy, eBPF, CNI Overlay with Cilium and cluster DNS |
| 5 | [Ingress, Gateway API and TLS](#k8s-ingress-gateway) | Leaving NGINX, Gateway API on app routing, AGC and certificates that renew themselves |
| 6 | [ConfigMaps, Secrets and Key Vault integration](#k8s-secrets-config) | Why base64 isn't encryption, the CSI driver, rotation and Workload Identity |
| 7 | [StatefulSets and persistent storage on Azure](#k8s-stateful-storage) | Stable identity, CSI disks, zones, and when state belongs off the cluster |
| 8 | [Zero Trust AKS security and identity](#k8s-security) | RBAC, Pod Security, network policy, IMDS and admission control |
| 9 | [Autoscaling pods, nodes and events](#k8s-autoscaling) | HPA, VPA, KEDA, the cluster autoscaler and NAP |
| 10 | [GitOps continuous delivery with Flux and Argo CD](#k8s-gitops) | Flux v2, Kustomize, Argo Rollouts and Fleet Manager |
| 11 | [When AKS beats Azure Container Apps, and when it doesn't](#k8s-aks-vs-aca) | Twelve dimensions and CloudCart's two-platform rules |
| I | [Interview bank · Tier 1](#k8s-interview-tier1) | Containers, pods, services, probes and resources (Q1–Q16) |
| II | [Interview bank · Tier 2](#k8s-interview-tier2) | CNI, Gateway API, Workload ID, KEDA and GitOps (Q17–Q38) |
| III | [Interview bank · Tier 3](#k8s-interview-tier3) | Forensics, zero-downtime upgrades, multi-cluster DR and AKS vs ACA (Q39–Q56) |

The whole track on one page:

```mermaid
mindmap
  root((Kubernetes and AKS))
    Containers and cluster
      Namespaces and cgroups
      OCI images and layers
      Control plane and etcd
      Node pools and upgrades
      Pod lifecycle and probes
    Networking and ingress
      Services and kube-proxy
      Azure CNI Overlay
      Cilium and eBPF
      Gateway API
      TLS automation
    Config state and security
      Secrets and Key Vault
      StatefulSets and disks
      Workload Identity
      Pod Security Admission
      Network policy
    Scale and delivery
      HPA and VPA
      KEDA and NAP
      Flux and Argo
      AKS or ACA
```

## Choose your reading path

Start from what you need this month:

```mermaid
flowchart TB
  q{"What do you need first?"}
  p1["Application developer<br/>1, 3, cheat sheet,<br/>then 6 and 9"]
  p2["Platform engineer<br/>2, 3, 4, 5, 8,<br/>then 9 and 10"]
  p3["Architect or CTO<br/>story, 11, 4, 8,<br/>then 2 and 10"]
  p4["Security engineer<br/>1, 8, 6, 4,<br/>then 10"]
  p5["Interview soon<br/>cheat sheet, then<br/>the three banks"]
  q -->|"I ship services to the cluster"| p1
  q -->|"I run the cluster"| p2
  q -->|"I choose the platform"| p3
  q -->|"I attack and defend it"| p4
  q -->|"I have an interview"| p5
```

| You are | Read in this order | Why |
|---|---|---|
| **An application developer** | This page → [1](#k8s-containers) → [3](#k8s-pod-lifecycle) → [cheat sheet](#k8s-cheatsheet) → [6](#k8s-secrets-config) → [9](#k8s-autoscaling) | Your image, your probes, your resources and your secrets decide most of what happens to your service at 2 a.m. |
| **A platform engineer** | [2](#k8s-control-plane) → [3](#k8s-pod-lifecycle) → [4](#k8s-networking) → [5](#k8s-ingress-gateway) → [8](#k8s-security) → [9](#k8s-autoscaling) → [10](#k8s-gitops) | You own the pools, the network, the edge and the upgrades. Each of those is expensive to change later. |
| **An architect or CTO** | This page → [11](#k8s-aks-vs-aca) → [4](#k8s-networking) → [8](#k8s-security) → [2](#k8s-control-plane) → [10](#k8s-gitops) | Start with whether you need AKS at all, then the decisions you can't easily undo: IP plan, identity model, upgrade strategy. |
| **A security engineer** | [1](#k8s-containers) → [8](#k8s-security) → [6](#k8s-secrets-config) → [4](#k8s-networking) → [10](#k8s-gitops) | Images, privileges and identity first; then the network paths and the delivery path an attacker would use. |
| **Preparing for an interview** | [Cheat sheet](#k8s-cheatsheet) → [Tier 1](#k8s-interview-tier1) → [Tier 2](#k8s-interview-tier2) → [Tier 3](#k8s-interview-tier3), dipping into chapters when an answer feels thin | Interviewers probe the pairs people confuse: liveness vs readiness, requests vs limits, Ingress vs Gateway API, flat CNI vs Overlay, HPA vs KEDA, AKS vs ACA. |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's pod status decoder | Explain `CrashLoopBackOff`, exit code 137 and `ImagePullBackOff` in one sentence each |
| 2 | Chapter 1 | Explain namespaces and cgroups with an analogy; shrink a .NET image on a whiteboard |
| 3 | Chapter 2 | Draw the path of `kubectl apply` from your laptop to a running container |
| 4 | Chapter 3 | Liveness vs readiness vs startup; why CPU limits can hurt p99 latency |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 4 and 5 | Choose a CNI for a new cluster; explain why Gateway API replaces Ingress |
| 7 | Chapters 6, 7 and 8 | Walk a pod's token exchange with Workload Identity; fix the month 7 pen-test findings in order |
| 8 | Tier 2 bank | Three minutes per answer, boundaries first |
| 9 | Chapters 9, 10 and 11 | Scale `order-worker` from 0 to 500 pods and explain where the minutes go; argue AKS vs ACA for the loyalty squad |
| 10 | Tier 3 bank | The `502` during every rollout, from the kernel to the YAML fix, as if Indira were asking |

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **Container** | An ordinary Linux process that the kernel isolates with namespaces and limits with cgroups | [Ch 1](#k8s-containers) |
| **Namespace (Linux)** | A kernel feature that gives a process its own view of process IDs, network, mounts, hostnames or users | [Ch 1](#k8s-containers) |
| **cgroup** | A kernel feature that limits and accounts for CPU, memory and I/O for a group of processes | [Ch 1](#k8s-containers) |
| **Chiselled image** | A distroless Ubuntu-based image with no shell or package manager, such as `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled` | [Ch 1](#k8s-containers) |
| **Control plane** | The components that store and act on the cluster's desired state; on AKS, Microsoft runs it | [Ch 2](#k8s-control-plane) |
| **kube-apiserver** | The front door to the cluster. Every change, from you or a controller, goes through it | [Ch 2](#k8s-control-plane) |
| **kubelet** | The agent on each node that starts containers, runs probes and reports status | [Ch 2](#k8s-control-plane), [Ch 3](#k8s-pod-lifecycle) |
| **Node pool** | A group of identical VMs in an AKS cluster; `system` pools run cluster add-ons, `user` pools run your apps | [Ch 2](#k8s-control-plane) |
| **AKS tiers** | Free (no SLA), Standard (uptime SLA) and Premium (Standard plus long-term support) | [Ch 2](#k8s-control-plane) |
| **AKS Automatic** | An AKS mode with opinionated, managed defaults: Azure Linux, CNI Overlay with Cilium, NAP | [Ch 2](#k8s-control-plane), [Ch 11](#k8s-aks-vs-aca) |
| **Pod** | The smallest thing Kubernetes runs: one or more containers sharing a network namespace and volumes | [Ch 3](#k8s-pod-lifecycle) |
| **Liveness, readiness and startup probes** | Restart me if I'm stuck; send me traffic only when I'm ready; give me time to start | [Ch 3](#k8s-pod-lifecycle) |
| **Requests and limits** | What the scheduler reserves for a container, and the most it may use | [Ch 3](#k8s-pod-lifecycle) |
| **QoS class** | Guaranteed, Burstable or BestEffort, derived from requests and limits; decides eviction order | [Ch 3](#k8s-pod-lifecycle) |
| **OOMKilled** | The container exceeded its memory limit and the kernel killed it; exit code 137 | [Ch 3](#k8s-pod-lifecycle) |
| **PodDisruptionBudget** | A limit on how many pods of an app may be voluntarily disrupted at once, for example during a drain | [Ch 3](#k8s-pod-lifecycle), [Ch 7](#k8s-stateful-storage) |
| **Native sidecar** | An init container with `restartPolicy: Always`, which starts before and stops after the main containers; stable since 1.33 | [Ch 3](#k8s-pod-lifecycle) |
| **Service** | A stable virtual IP and DNS name in front of a changing set of pods | [Ch 4](#k8s-networking) |
| **EndpointSlice** | The list of pod IPs currently behind a Service, updated as pods become ready or terminate | [Ch 4](#k8s-networking) |
| **CNI** | Container Network Interface: the plug-in that gives each pod an IP and connects it to the network | [Ch 4](#k8s-networking) |
| **Azure CNI Overlay** | Pods get IPs from a private overlay range, not from the VNet subnet; kubenet's replacement | [Ch 4](#k8s-networking) |
| **Azure CNI powered by Cilium** | Azure CNI with an eBPF dataplane for routing, load balancing and network policy | [Ch 4](#k8s-networking) |
| **Ingress** | The original Kubernetes API for HTTP routing into the cluster; CloudCart's legacy | [Ch 5](#k8s-ingress-gateway) |
| **Gateway API** | The successor to Ingress: GatewayClass, Gateway and HTTPRoute, with roles split between platform and app teams; v1.5 at the time of writing | [Ch 5](#k8s-ingress-gateway) |
| **Workload Identity** | Lets a pod's service account exchange its Kubernetes token for an Entra token, with no secret | [Ch 6](#k8s-secrets-config), [Ch 8](#k8s-security) |
| **StatefulSet** | Runs pods with stable names and their own persistent volumes, in order | [Ch 7](#k8s-stateful-storage) |
| **Pod Security Admission** | Built-in admission control with three levels: privileged, baseline and restricted | [Ch 8](#k8s-security) |
| **NetworkPolicy** | Rules for which pods may talk to which, enforced by the CNI | [Ch 8](#k8s-security) |
| **IMDS** | The Azure Instance Metadata Service at `169.254.169.254`; must not be reachable from ordinary pods | [Ch 8](#k8s-security) |
| **HPA** | Horizontal Pod Autoscaler: changes the replica count based on metrics | [Ch 9](#k8s-autoscaling) |
| **KEDA** | Event-driven autoscaling: scales on queue depth or other events, including to and from zero | [Ch 9](#k8s-autoscaling) |
| **NAP** | Node Auto Provisioning: Karpenter-based; creates nodes of the right size for pending pods | [Ch 9](#k8s-autoscaling) |
| **GitOps** | The cluster pulls its desired state from Git and corrects drift continuously | [Ch 10](#k8s-gitops) |
| **Flux v2** | A GitOps toolkit, available on AKS as the `microsoft.flux` extension | [Ch 10](#k8s-gitops) |
| **Azure Container Apps (ACA)** | A serverless container platform built on Kubernetes, KEDA and Envoy, without access to the Kubernetes API | [Ch 11](#k8s-aks-vs-aca) |

## A promise before you begin

This track won't tell you that Kubernetes is simple, or that it's too complex for anyone. It'll show you exactly what happens underneath each command, so that "Kubernetes did something weird" turns into "the kubelet did exactly what the probe told it to".

It also won't pretend CloudCart gets everything right. Govind's first IP plan is wrong in month 3. Sarita's first upgrade in month 1 is postponed twice. The loyalty squad's first ACA app needs a feature ACA didn't have, and the team works around it rather than moving to AKS. That's not failure. That's what running a real platform looks like.

The goal isn't to memorise `kubectl` flags. It's to look at any workload and ask: what does this process need, what will the kernel do when it misbehaves, what will Kubernetes do next, and would a simpler platform have done it for us?

Back to week 1. A 1.2 GB image, hundreds of CVEs and a root prompt. Let's start with what a container really is.

**Next:** [Chapter 1 · What a container really is: Linux internals and OCI images](#k8s-containers)

## Sources

- Kubernetes documentation: concepts, workloads, services and networking, configuration, security and scheduling (kubernetes.io/docs).
- Kubernetes releases and the v1.37 release announcement (kubernetes.io/releases; kubernetes.io/blog/2026/08/26/kubernetes-v1-37-release).
- Kubernetes blog: "Ingress NGINX retirement", November 2025 (kubernetes.io/blog/2025/11/11/ingress-nginx-retirement).
- Kubernetes blog: Gateway API v1.5 (kubernetes.io/blog/2026/04/21/gateway-api-v1-5) and the Gateway API documentation (gateway-api.sigs.k8s.io).
- Kubernetes Pod Security Admission (kubernetes.io/docs/concepts/security/pod-security-admission).
- Microsoft Learn: AKS supported Kubernetes versions and long-term support (learn.microsoft.com/azure/aks/supported-kubernetes-versions, learn.microsoft.com/azure/aks/long-term-support).
- Microsoft Learn: AKS pricing tiers, AKS Automatic and Node Auto Provisioning (learn.microsoft.com/azure/aks/free-standard-pricing-tiers, learn.microsoft.com/azure/aks/node-auto-provisioning).
- Microsoft Learn: Azure CNI Overlay, Azure CNI powered by Cilium and legacy CNI retirement (learn.microsoft.com/azure/aks/azure-cni-powered-by-cilium, learn.microsoft.com/azure/aks/concepts-network-legacy-cni).
- Microsoft Learn: app routing with Gateway API (learn.microsoft.com/azure/aks/app-routing-gateway-api) and Application Gateway for Containers (learn.microsoft.com/azure/application-gateway/for-containers).
- AKS engineering blog: Ingress-NGINX update, November 2025 (blog.aks.azure.com/2025/11/13/ingress-nginx-update).
- Microsoft Learn: Workload Identity, the Secrets Store CSI driver and Azure Linux support (learn.microsoft.com/azure/aks/workload-identity-overview, learn.microsoft.com/azure/aks/csi-secrets-store-driver, learn.microsoft.com/azure/azure-linux/support-cycle).
- Microsoft Learn: GitOps with Flux v2 and Azure Kubernetes Fleet Manager (learn.microsoft.com/azure/azure-arc/kubernetes/tutorial-use-gitops-flux2, learn.microsoft.com/azure/kubernetes-fleet).
- Microsoft Learn: Azure Container Apps documentation (learn.microsoft.com/azure/container-apps).
- KEDA documentation (keda.sh), Flux documentation (fluxcd.io), Argo CD and Argo Rollouts documentation (argoproj.github.io), Cilium documentation (docs.cilium.io).
- .NET container images and chiselled Ubuntu images (learn.microsoft.com/dotnet/core/docker/container-images).
