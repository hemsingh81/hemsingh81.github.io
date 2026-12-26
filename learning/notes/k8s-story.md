---
title: The CloudCart story and cross-link map
track: Kubernetes and AKS
date: 2026-12-02
summary: The premise, cast, crisis map and platform before and after behind a story-driven Kubernetes and AKS masterclass, plus a map of where every related topic lives on this site, reading paths and the vocabulary you'll need.
---

"It works, until it doesn't." Ritu says this on your first morning at CloudCart, about a cluster that a contractor built quickly. Twenty-seven more services are waiting to move onto it. After this page you know the company, its people and its first ten months. And you can go straight to the chapter that solves your own trouble.

## Learning objectives

After reading this page, you'll be able to:

- Describe CloudCart and why it is moving to AKS.
- Explain the five steps that every chapter follows.
- Choose a reading path that fits your job.
- Find the page that teaches a topic you need.

## In short

This track teaches **Kubernetes and Azure Kubernetes Service (AKS)**. Kubernetes is a system that runs containers on many machines. AKS is Azure's managed version of it.

We start at the Linux kernel (the core of the operating system) and go up. You'll learn:

- what a container really is;
- how the control plane (the cluster's brain) and the kubelet (the agent on each machine) keep a cluster correct;
- how pods (the smallest unit Kubernetes runs) start and stop;
- how network packets move through Azure CNI (the Azure network plug-in);
- how traffic gets in through Gateway API;
- how secrets and disks are handled;
- how to lock a cluster down;
- how it scales in seconds rather than minutes;
- how GitOps (Git controls the cluster) keeps it in order;
- when you shouldn't use AKS at all, because Azure Container Apps (ACA) can do the job with less effort.

We teach it through one story. You're the new principal platform architect at **CloudCart**. CloudCart is an online grocery and retail marketplace in the UK and the EU.

It has started moving 30 services to AKS. Today they run on overloaded virtual machines (VMs) and a mix of App Service plans. The first few services are already on the cluster, and they're already causing trouble.

Every chapter follows the same five steps:

1. A cluster crisis.
2. What Linux and Kubernetes really do underneath.
3. The limits and the common mistakes.
4. How AKS compares with ACA.
5. Production YAML and commands you can use on Monday.

At the end you'll be able to read a `kubectl describe` easily. You'll explain a `502` error during a rollout (release of a new version), down to the kernel. You'll defend your platform choices to a CTO or an interview panel.

This page is the map. It shows the starting situation, the people, the eleven crises and the final platform. It also shows where each related topic already lives on this site. That way the chapters don't repeat it.

## Words you need

| Word | Simple meaning |
|---|---|
| Container | A normal Linux program that is kept separate from other programs |
| Image | The packaged files a container starts from |
| Cluster | A group of machines that Kubernetes manages as one |
| Node | One machine (VM) in the cluster |
| Node pool | A group of nodes of the same kind |
| Pod | One or more containers that run together |
| Control plane | The part that decides what should run where |
| Probe | A regular health check on a container |
| Rollout | Replacing the old version of an app with a new one |
| Autoscaler | A tool that adds or removes pods or nodes by itself |
| Ingress | The way traffic from outside gets into the cluster |
| CVE | A known security problem with an ID number |
| Secret | A password or key stored in the cluster |
| GitOps | Git holds the truth, and the cluster copies it |
| ACA | Azure Container Apps, a simpler way to run containers |

## Week 1: the image, the CVEs and the root prompt

Five days, and almost every one brings a problem that a later chapter solves. You'll need one word at once: a **CVE** is a published security flaw.

### Monday, 09:30: the pilot cluster

You've been at CloudCart for half an hour. Ritu, the platform team lead, turns her laptop round to show you the cluster.

"Meet `aks-cloudcart-prod-uks`," she says. "UK South. Three services are on it so far: `catalog-api`, `basket-api` and `order-worker`. The other twenty-seven are still on VMs or App Service. Vikram wants them all moved within the year."

A contractor built the cluster quickly before you joined. It has one node pool. It runs on the Free tier. Every developer uses the same kubeconfig (the file that gives access to the cluster). Its only upgrade got stuck and failed. Ritu admits that nobody wants to try the next one.

"It works," she says, "until it doesn't. And when it doesn't, nobody can tell me why."

### Monday afternoon: hundreds of CVEs

Ritu's first slide lists the images in the `crcloudcart` registry (the store for images). That afternoon Sanjay, the security engineer, reads the scanner's results properly for the first time.

- Across all the images there are several hundred findings.
- The basket API image alone has 37 rated critical or high.
- Almost none of them are in CloudCart's code.
- They're in the compiler, the shell, the package manager and libraries the service never loads.

All of this went to production. The reason: the image used to build the app was also the image used to run it.

"Can we patch them?" asks Vikram, the CTO.

"We can delete them," you say. "A chiselled runtime image is a very small image. It has no shell, no package manager and no compiler. Most of those CVEs just stop existing." [Chapter 1](#k8s-containers) shows how CloudCart's images go from about 1.2 GB to about 90 MB, and why.

### Tuesday, 14:00: the price-match spike

At 14:00 on Tuesday a supermarket chain runs a price-match campaign. It sends a sudden burst of traffic to the catalogue. Within two minutes, `catalog-api`'s p99 latency passes 2 seconds. (p99 means 99 out of 100 requests are faster than this.)

- The Horizontal Pod Autoscaler does its job and asks for 18 more pods.
- The cluster autoscaler does its job and adds four nodes.
- Then nothing happens for a long time.

Kiran, the SRE and on-call lead, adds you to the incident call. (SRE means the person who keeps the site running.) "New pods are stuck in `ContainerCreating`," she says. "They're downloading the image."

The catalog API's image is **1.21 GB**. It was built on the full .NET SDK image, with the compiler, the package manager and MSBuild. The reason: the first Dockerfile (build recipe) at CloudCart was copied from a blog post. Every new node must download the whole image before it can serve one request.

Here's what happened that afternoon, as the cluster saw it:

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

The autoscalers needed three minutes. The image download took the next eight. All 24 pods were Ready by 14:17. By then the spike was almost over. You'll repeat one line from Kiran's incident summary for months: *"We scaled perfectly. We just scaled too late."*

### Wednesday, 11:15: the breakout scare

On Wednesday morning Sanjay writes in the platform channel: "Possible container breakout on the pilot cluster." A breakout means code escapes the container and reaches the machine.

A developer had run `kubectl exec` (open a command line) into an `order-worker` pod to check a library version. They typed `whoami`, and the answer was `root` (the all-powerful user). Sanjay wants to disconnect the cluster from the network.

You ask for ten minutes and three answers:

- Is the pod privileged (given full power over the machine)? No.
- Does it use any files from the host machine? No.
- Does it have extra Linux capabilities (special powers)? No.

"Then it's not a breakout," you say. "It's root *inside* the container's namespaces (its private view of the system). It can't see the host's processes or files. But one bad setting could make it a real problem. Add `privileged: true`, a `hostPath` mount or a kernel bug. Then that root user can reach the node very easily."

Sanjay drops the alarm. He adds a task to the work list instead: *every container runs as non-root, with a read-only root file system and no extra capabilities*. This task later grows into the month 7 pen test (a planned attack to find weak points) in [Chapter 8](#k8s-security).

### Thursday: "it's just a small VM, right?"

On Thursday, one team asks for SSH access (remote login) into the catalog API container, "like we had on the VM". Another team has put a web server, a cron daemon (job timer) and a log shipper into one container. A process supervisor runs them all, because that is how the VM worked.

This is the most common mistake on container platforms. It isn't anyone's fault. A container *feels* like a small VM. It has its own hostname, its own process list and its own file system. But it isn't a machine at all. It's an ordinary Linux process that sees a limited view:

- namespaces change what it can see;
- cgroups limit how much it can use.

It shares the host's kernel with every other container on the node.

> **Aha!** Think of a container as "a process with a limited view and a fixed budget". Then most of Kubernetes makes sense. Why does it start in a second? It's a process. Why can one container take resources from another? They share a kernel. Why is "root in the container" risky? It's the same kind of root as on the host. There are fewer walls around it than you'd think.

### Friday: what you write on the whiteboard

On Friday morning you teach the whole engineering team for an hour what a container really is. In the afternoon you bring the key people into one room:

- Vikram, Ritu, Kiran and Sanjay;
- Manoj, who owns the network;
- Amit from the basket team;
- Divya, whose new loyalty squad starts next month.

You draw the platform as you understand it after four days. Then you write three lines under it.

> 1. **Small, simple images.** Every image is built in stages and runs as non-root. It contains only what the service needs. It is rebuilt every week.
> 2. **Defaults are decisions.** Nothing runs without requests, limits, probes and a `securityContext`. If we don't choose a value, Kubernetes chooses it for us, and it chooses badly.
> 3. **Git is the only door.** Nobody changes the cluster from a laptop. If it isn't in Git, it isn't real.

Vikram adds a fourth line in the corner. **"By month 10, tell me which teams should never touch Kubernetes."** Divya smiles. She already has an opinion.

Here's the week in one picture:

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

Before the trouble makes sense, you need to know what CloudCart sells, what runs behind it, and why the team chose AKS.

### What CloudCart is

CloudCart runs an online marketplace for groceries and household goods in the UK and the EU. Customers order on the web and in the mobile apps. Independent shops and local suppliers list their stock next to CloudCart's own.

Delivery slots, replacement items and the loyalty scheme make the basket the most complex object in the business.

| Part of the estate | What it is | Why it matters to the platform |
|---|---|---|
| **Storefront and mobile BFFs** | Node.js services behind the web and mobile apps | Traffic comes in bursts, after marketing emails and flash sales |
| **Basket, catalog and checkout** | .NET services: `basket-api`, `catalog-api`, `checkout-api` | This is where money is made. First to move to AKS, and first to break |
| **Order processing** | `order-worker`, a .NET worker reading the `orders` queue on Service Bus | Must scale on queue length, not CPU |
| **Search** | A self-hosted search index, moving to the cluster as a StatefulSet | It stores data on Kubernetes. It loses a disk in month 6 |
| **Messaging** | Service Bus for orders; a RabbitMQ that should have been Service Bus | A message broker someone ran on the cluster "just for now" |
| **Data** | Azure SQL Database for orders and customers; Azure Cosmos DB for the catalog | Pods need private endpoints, identity and DNS to reach it |
| **Loyalty** | A new squad and a new product, starting in month 1 | The team that asks if it needs Kubernetes at all |

> **Why two databases, and not Azure SQL for everything?** An order changes stock, payment and customer data together, so it stays in Azure SQL with one transaction. In Cosmos DB, a transaction ends at one partition key value. A catalog page reads one product by its key, and flash sales bring sudden peaks. That fits Cosmos DB. **I'd change when** the team is new to Cosmos DB. A separate Azure SQL database for the catalog would work too. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

CloudCart's numbers, all illustrative:

| Measure | Value |
|---|---|
| Engineers | About 40, in seven product teams and a platform team of four |
| Services | 30 .NET and Node.js services, three on AKS at the start |
| Active customers | About 1.5 million |
| Orders on a normal day | About 60,000; around five times that during a flash sale |
| Cloud spend | About £180,000 a month, mostly VMs and App Service plans that are barely used |

### Why AKS, and why a story

The decision to move to AKS was made before you joined, and it's not a bad one. CloudCart has:

- 30 services and a platform team;
- workloads that need to keep data;
- a network team with strong views about egress (outgoing traffic);
- planned flash sales that need fast, cheap scaling.

AKS gives them one platform with full control over networking, scheduling, storage and security.

> **Why AKS, and not simply better App Service plans?** App Service gives slots, certificates and scaling with little work. But apps in one plan normally scale together, and CloudCart has 30 services with different peaks. The search index also needs its own disk for each copy. AKS can do both, and costs the platform team of four real work. **I'd change when** only one or two web apps remain. [Duel in detail](#why-kubernetes/h-aks-or-app-service)

But "full control" means two things. You get to choose everything. You also have to choose everything. For example, nobody at CloudCart ever decided to put DNS and a nightly batch job on the same machines. There was one node pool, so that's where both went. Each crisis in this track is a default that nobody chose, or a choice that nobody understood. The story follows these in the order a real platform team meets them.

> **Watch out!** None of CloudCart's crises are unusual. A big image. A single node pool. A health check that tests the database. A /24 subnet (small network range). A certificate nobody renewed. A Secret in Git. A disk tied to one zone. A network with no walls inside it. A slow autoscaler. A laptop with `kubectl apply`. If you've run Kubernetes for a year, you've probably met at least five of them.

### What this track is not

- **Not an exam shortcut.** The CKA and CKAD exams reward speed with `kubectl`. This track rewards understanding why the cluster did something. The [cheat sheet](#k8s-cheatsheet) will make you fast too.
- **Not a repeat of the compute basics.** Have you never compared App Service, Functions, Container Apps and AKS? Then read the Services track's [compute chapter](#services-compute) first. This track starts where that one stops.
- **Not a network or identity course.** The Azure Infrastructure and Security tracks teach hub-and-spoke design, private DNS, workload identity federation and Zero Trust. This track shows how they connect to a pod, then links to the details.

## Meet the cast

These are the people you'll meet on every page. Read the last column first. It explains most of their arguments.

"I want one platform story for the board," says Vikram.

"And I want to release loyalty features without learning what a CNI is," says Divya.

"It's the network plug-in," says Manoj. "Shall I draw it for you?"

"That's exactly what I mean," says Divya.

| Who | Role | Where they help most | What they care about |
|---|---|---|---|
| **Vikram** | CTO | Paying for the platform; running the AKS versus ACA debate in month 10 (Ch 11) | One platform story he can explain to the board, and fewer 2 a.m. calls |
| **Ritu** | Platform team lead; owns the clusters | Node pools and upgrades (Ch 2), GitOps (Ch 10), the platform rules of thumb | A cluster that upgrades on a Tuesday night without anyone noticing |
| **Manoj** | Network engineer; owns the VNet, subnets, CNI and egress | The subnet that ran out of IPs (Ch 4), outgoing traffic through the firewall, network policy (Ch 8) | Never planning an IP range twice, and knowing exactly which pod talks to what |
| **Amit** | Backend developer on the basket service | The midnight `OOMKilled` (out of memory) in month 2 (Ch 3); later the team's best writer of probes | Services that survive a bad night without a human |
| **Divya** | Product team lead for the new loyalty squad | Arguing for ACA (Ch 11) | Releasing loyalty features without learning what a CNI is |
| **Sanjay** | Security engineer | The CVE scan (Ch 1), the month 7 pen test (Ch 8), Key Vault and secrets (Ch 6) | No privileged pods, no cluster-admin (full access) for humans, no secrets in Git |
| **Kiran** | SRE and on-call lead | The catalogue spike (week 1), the flash sale (Ch 9), every rollout with a `502` (Ch 3, Ch 5) | Alerts that mean something, and rollouts nobody notices |
| **You** | CloudCart's principal platform architect | Every chapter | Decisions that remove a whole type of incident, not one incident at a time |

These are the people outside CloudCart, all named by their role:

| Who | Role in the story |
|---|---|
| **The marketing team** | Sends the emails and plans the flash sales that test every autoscaler |
| **The pen-test firm** | Sanjay's outside testers in month 7. They reach the metadata endpoint from a pod (Ch 8) |
| **The finance controller** | Asks in month 10 why the cluster costs the same at 3 a.m. as at 3 p.m. (Ch 9, Ch 11) |
| **Microsoft support** | The engineer who answers the ticket when the cluster has no uptime SLA (promised availability) (Ch 2) |

> **Watch out!** Amit appears in Chapter 3 because his service was killed at midnight. He is not the bad person in the story. Nobody had set a standard, so his pod had no memory request or limit suited to its work. Kubernetes did exactly what it was told. A review after an incident should end with a better default, not a person's name. Otherwise the same incident happens again with a different name.

## The crisis map

Every chapter opens with a cluster crisis. Look for the trouble you have today, and jump there. For example, do your pods restart whenever the database has a short problem? That's month 2, so go to Chapter 3.

| Ch | Stage | The cluster crisis | What it forces |
|---|---|---|---|
| [1](#k8s-containers) | Week 1 | 1.2 GB .NET images with hundreds of CVEs. Image downloads slow every scale-out. People treat containers as VMs. A breakout scare turns out to be "root in the container". | Namespaces, cgroups and the OCI image format; multi-stage builds, chiselled images, non-root users and layer caching |
| [2](#k8s-control-plane) | Month 1 | One node pool for everything. A batch job takes all the resources and CoreDNS (cluster DNS) is evicted. The cluster is on the Free tier with no SLA. A CI script floods the API server with calls. Everyone is afraid of upgrades. | kube-apiserver, etcd, the scheduler, controllers and the kubelet; system and user node pools; tiers, versions, LTS and a safe upgrade schedule |
| [3](#k8s-pod-lifecycle) | Month 2 | Many pods restart again and again (`CrashLoopBackOff`). Liveness probes check the database, so a short database problem restarts every pod. Amit's basket service is `OOMKilled` at midnight. CPU limits slow down p99 latency. Every rollout drops connections for 15 seconds. | Pod phases, probes, requests and limits, QoS classes, rolling updates, PodDisruptionBudgets and clean shutdown |
| [4](#k8s-networking) | Month 3 | Flat Azure CNI uses up a /24 subnet, so pods stay Pending at 2 a.m. CoreDNS `ndots:5` adds delay to every external call. The team must plan a move to CNI Overlay with Cilium. | Services, kube-proxy, iptables and eBPF; Azure CNI flat, Overlay and Cilium; the end of kubenet; DNS inside the cluster |
| [5](#k8s-ingress-gateway) | Month 4 | Patches for managed NGINX ended on 2026-11-30, so CloudCart must move. A TLS certificate expires and breaks mobile checkout. The choice: Gateway API on app routing (Istio) or Application Gateway for Containers. | Ingress versus Gateway API, GatewayClass, Gateway and HTTPRoute, automatic TLS, and the migration plan |
| [6](#k8s-secrets-config) | Month 5 | A base64 Secret sits in Git. Settings slowly become different in each environment. | ConfigMaps, Secrets, encryption at rest, the Key Vault CSI driver with rotation (regular key change), and Workload Identity |
| [7](#k8s-stateful-storage) | Month 6 | The search index and a RabbitMQ that should have been Service Bus lose a disk when a node is emptied. An Azure Disk is tied to one zone. Azure Files is too slow for a database. | StatefulSets, PersistentVolumes, CSI drivers, zone-redundant storage, and when data doesn't belong on the cluster |
| [8](#k8s-security) | Month 7 | Sanjay's pen test: any pod can reach IMDS and every other pod. Every developer has cluster-admin. There are no network policies. Privileged containers are running. | Entra ID and Kubernetes RBAC, Pod Security Admission, network policy with Cilium, Workload Identity, image signing and admission control |
| [9](#k8s-autoscaling) | Month 8 | The flash sale: the HPA reacts too slowly and the cluster autoscaler takes minutes. | HPA, VPA, KEDA on Service Bus queue length from 0 to 500 pods, the cluster autoscaler and Node Auto Provisioning |
| [10](#k8s-gitops) | Month 9 | People run `kubectl apply` from laptops. So the cluster no longer matches what people think it is. | GitOps with Flux v2 and Kustomize, Argo Rollouts canaries (small test releases), and Fleet Manager for upgrades |
| [11](#k8s-aks-vs-aca) | Month 10 | Vikram's AKS versus ACA debate for new teams, across 12 points of comparison. | What ACA hides from you, what you lose, and CloudCart's rules for which team uses which platform |
| [I–III](#k8s-interview-tier1) | Any time | The interviews for CloudCart's next platform engineer, and for yours | Three levels of questions with model answers and follow-ups |

The same crises on a time line:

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

In week 1, Kiran and Sanjay put every known risk on one chart. The two sides of the chart are their own estimates:

- how likely each problem is to happen in the next three months;
- how much of the business it stops when it does.

Everything in the top-right box gets fixed first. For example, the single node pool sits near the corner: it's likely to fail, and it can stop everything. Huge images are just as likely, but they stop much less. The chapters follow roughly this order.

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

> **Aha!** Many of the high risks aren't Kubernetes bugs at all. Kubernetes is doing exactly what it was told. It evicts (removes) a pod with no priority. It restarts a container whose probe failed. It won't place a pod that has no IP address to use. Most cluster incidents are caused by settings.

## CloudCart's platform, before and after

This is the whiteboard from Friday of week 1, made tidy. Every weak point on it becomes a chapter.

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

"Where do I look first?" asks Vikram.

"At the arrows," says Ritu. "Slow pulls. A shared access key. A password."

"My biggest problem isn't in the drawing at all," says Sanjay. "Nobody draws a wall that isn't there."

Here's the same drawing as a list of problems:

| Finding | Where you can see it | Chapter |
|---|---|---|
| Huge images full of CVEs, root users, containers treated as VMs | The registry arrow and every pod | [Ch 1](#k8s-containers) |
| One node pool, Free tier, no upgrade plan | The pilot cluster box | [Ch 2](#k8s-control-plane) |
| No standard for probes or resources, rollouts that drop connections | Inside every deployment | [Ch 3](#k8s-pod-lifecycle) |
| Flat Azure CNI on a /24 subnet | The cluster label | [Ch 4](#k8s-networking) |
| NGINX no longer supported, certificates renewed by hand | The edge and the ingress | [Ch 5](#k8s-ingress-gateway) |
| Passwords and connection strings in Kubernetes Secrets, saved in Git | The arrows to Service Bus and SQL | [Ch 6](#k8s-secrets-config) |
| A message broker on a disk in one zone | The RabbitMQ pod | [Ch 7](#k8s-stateful-storage) |
| No network policy, cluster-admin for all, IMDS reachable from pods | Not on the diagram at all, and that is the problem | [Ch 8](#k8s-security) |
| Scaling on CPU only, slow adding of nodes | You can't see it until a flash sale | [Ch 9](#k8s-autoscaling) |
| Changes made from laptops | Nowhere, because nobody wrote them down | [Ch 10](#k8s-gitops) |

### After: month 10

By month 10, the same systems look like this:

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

The change in one table:

| Concern | Before | After | Taught in |
|---|---|---|---|
| Images | 1.2 GB, SDK base, runs as root | Multi-stage, chiselled, non-root, signed, rebuilt weekly | [Ch 1](#k8s-containers) |
| Cluster shape | One pool, Free tier, never upgraded | `system`, `apps` and `batch` pools plus NAP pools. Standard tier. Patch upgrades on a schedule | [Ch 2](#k8s-control-plane) |
| Pod health | Liveness checks the database; no standard for limits | Liveness checks only the process. Readiness checks what the pod needs to serve. Startup probes for slow starters. Requests on everything | [Ch 3](#k8s-pod-lifecycle) |
| Rollouts | 15 seconds of dropped connections | A `preStop` pause, a sensible grace period (time to finish) and PodDisruptionBudgets. No `502`s | [Ch 3](#k8s-pod-lifecycle), [Ch 5](#k8s-ingress-gateway) |
| Pod networking | Flat Azure CNI on a /24 | Azure CNI Overlay powered by Cilium. Pods no longer use up VNet IPs | [Ch 4](#k8s-networking) |
| Ingress | Managed NGINX no longer supported, certificates by hand | Gateway API on app routing (Istio), automatic certificates | [Ch 5](#k8s-ingress-gateway) |
| Secrets | base64 Secrets in Git | Key Vault through the CSI driver with rotation, reached by Workload Identity | [Ch 6](#k8s-secrets-config) |
| State | RabbitMQ and search on disks in one zone | Messaging moved to Service Bus. Search on zone-redundant storage, with a tested node drain | [Ch 7](#k8s-stateful-storage) |
| Security | cluster-admin for everyone, no walls between pods, privileged pods | Entra ID with Azure RBAC, `restricted` Pod Security, network policy that blocks by default, IMDS blocked | [Ch 8](#k8s-security) |
| Scaling | CPU HPA and a slow node autoscaler | KEDA on queue length, NAP for nodes, HPA `behavior` set for bursts | [Ch 9](#k8s-autoscaling) |
| Delivery | `kubectl apply` from laptops | Flux v2 with Kustomize overlays. Argo Rollouts canaries for the services that take money | [Ch 10](#k8s-gitops) |
| New teams | Everyone goes to AKS by default | Five rules, starting with "default to ACA". AKS only for a written hard requirement. So core commerce stays on AKS and loyalty runs on ACA | [Ch 11](#k8s-aks-vs-aca) |

### The cluster as data

Ritu's favourite drawing isn't the architecture. It shows what owns what. Most CloudCart incidents happened because someone misunderstood one of these links. For example: which pool a pod went to, which identity it used, which disk moved with it and which didn't.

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

You can see the month 6 disk loss in this picture. Amit reads it like most of us:

"The pod moves to another node, and its disk moves with it. Right?"

"The pod can move to any node," says Ritu. "But a zonal Azure Disk can't leave its zone. We emptied a node, the pod went to another zone, and the disk stayed behind."

[Chapter 7](#k8s-stateful-storage) is the fix.

### One request, end to end

Somebody taps "add" next to, for example, a loaf of bread. This is the month 10 platform. Count how many parts must answer before the bread is in the basket. Every step is taught in a chapter.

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

The platform changes how a CloudCart developer's day feels, not only how the diagram looks. Here's Amit releasing a small change to the basket API in month 1, and again in month 10:

```mermaid
journey
  title Shipping a basket change, month 1 then month 10
  section Month 1
    Build a 1.2 GB image: 2: Amit
    Ask for the shared kubeconfig: 2: Amit
    kubectl apply from a laptop: 3: Amit
    Watch for 502s during rollout: 1: Amit
  section Month 10
    Push a pull request: 5: Amit
    Pipeline builds and signs a small image: 5: Amit
    Flux applies the merged change: 4: Amit
    Canary promotes on healthy metrics: 5: Amit
```

## The 5-step loop

Every chapter has the same shape. Once you know it, you can find what you need quickly.

**Think of it like this:** a good doctor's visit has the same order each time: what hurts, what is happening inside, then what to do.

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
| **1 · The cluster crisis** | The cluster crisis | Why would anyone need this? | A CloudCart incident with times, numbers and talk |
| **2 · Under the hood** | Under the hood | What do Linux and Kubernetes really do? | Namespaces, cgroups, kube-apiserver, etcd, kubelet, kube-proxy, iptables and eBPF, with examples from daily life and sequence diagrams |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and where are the hard limits? | When to use it, when not to, hard limits and costs |
| **4 · AKS vs ACA lens** | AKS vs Azure Container Apps lens | Would Container Apps do this for me? | What ACA hides, and the control you gain or lose |
| **5 · Production** | Production YAML and commands | What can I paste on Monday? | Complete YAML with notes, with requests, limits, probes and `securityContext`. `az aks` and `kubectl` commands. Bicep or Terraform where useful. A production checklist |

Every chapter then ends with two or three war stories (real-life incident stories), an interview corner linked to the three interview banks, key takeaways and sources.

Step 3 is the most valuable part of this track. Most Kubernetes guides tell you what a feature does. But design reviews, outages and interviews depend on knowing when you *shouldn't* use it.

"And on the limit that nobody told you about," says Kiran. "On Tuesday, for example, both autoscalers were fine. The limit was a 1.21 GB download."

Vikram points at step 4. "This is a Kubernetes track. Why does every chapter talk about Container Apps?"

"To stay honest," you say. "If Container Apps would have solved the problem for us, the chapter says so."

You'll see these boxes in the pages:

> 🔗 **Deep dive:** Another track teaches this topic fully. This track explains how it connects to a pod, then links to the exact section.

> **Aha!** The moment an idea becomes clear.

> **Watch out!** A trap that even experienced teams fall into.

> **Interview tip:** How interviewers ask about the topic, and what a strong answer includes.

> **Try this yourself:** A small exercise for a test cluster.

> **Mini-challenge:** A design question, with the answer hidden under it.

> **War story:** A short incident and what it taught.

The CloudCart incidents are illustrative. They're the kinds of failure that happen on real clusters, told through one company. The Linux features, Kubernetes APIs and Azure services are real. Products change fast. At the time of writing:

- Kubernetes 1.38 is the latest release (16 December 2026), and 1.37 is the latest on AKS;
- AKS supports 1.35 to 1.37 (1.34 on LTS, long-term support, only);
- kubenet retires on 2028-03-31;
- managed NGINX in the AKS app routing add-on stopped getting patches on 2026-11-30.

Check the current docs before you build.

## Dates that shape the story

Some problems arrive on a date, not with more traffic. For example, managed NGINX got its last patches on 2026-11-30. No customer noticed anything that day, and CloudCart still had to move.

> [!IMPORTANT]
> Products change fast. Check the current docs before you build on any date or version here.

"We didn't change anything," says Vikram. "So why do we have to move?"

"Because the date came to us," says Ritu.

A platform team that doesn't track retirement dates learns about them from an outage. These are the dates this track uses most:

```mermaid
timeline
  title Kubernetes and AKS dates CloudCart plans around
  2023 : Workload Identity GA on AKS
  2025 : NAP GA in July : AKS Automatic GA in September : Ingress-NGINX retirement announced in November : AGC WAF GA in November
  2026 : Gateway API v1.5 in February : Upstream ingress-nginx maintenance ends in March : App routing Gateway API on Istio GA in AKS release v20260428 : Kubernetes 1.37 released in August, GA on AKS in October : Azure Linux 2.0 node images removed from 31 October : Managed NGINX patches end on 30 November
  2028 : kubenet retires on 31 March : Azure NPM on Linux retires on 30 September
```

> **Interview tip:** An interviewer may ask, "what would you change on an AKS cluster built two years ago?" The dates are half the answer. kubenet, managed NGINX, Azure NPM, Azure Linux 2.0 and pod-managed identity are all being removed or already gone. Name each one and its replacement. This shows you run real platforms, not only tutorials.

## The cross-link map

This track has one main rule. **Explain what Kubernetes does once, here. Link to the full lesson where it already exists.** For example, Chapter 9 shows how KEDA controls the autoscaler and what happens in the flash sale. What KEDA is, you read in the Messaging track. When a chapter touches such a topic, it does three things:

1. It explains how that topic connects to a pod, a node or the API server.
2. It gives a summary of one or two sentences, not a second lesson.
3. It adds a box that links to the exact section, like this:

> 🔗 **Deep dive:** A workload outside Azure can swap its own token for an Entra token. This is taught in [Security Ch 4 · Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else).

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

Have you already read a linked section? Then look only at the last column of the tables below. It says what is new here.

### Compute choice and delivery

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **App Service vs Functions vs ACA vs AKS** | [Services Ch 8 · 3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment); [Services Ch 8 · 4. Azure Kubernetes Service (AKS): owning the building](#services-compute/h-4-azure-kubernetes-service-aks-owning-the-building); [The giant comparison table](#services-compute/h-the-giant-comparison-table) | What ACA actually abstracts, control by control, and CloudCart's 12-dimension decision ([Ch 11](#k8s-aks-vs-aca)) |
| **The ACA vs AKS interview question** | [Services interview · Q36 Azure Container Apps vs AKS](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose); [Services interview · Q51 standardise on ACA or AKS?](#services-interview-principal/h-q51-for-the-whole-organisation-would-you-standardise-on-azure-container-apps-or-aks) | The platform engineer's version, with node pools, CNI and upgrade cost in the answer ([Ch 11](#k8s-aks-vs-aca), [Tier 3](#k8s-interview-tier3)) |
| **Rolling, blue-green and canary basics** | [Services Ch 9 · Strategy 2: Rolling update](#services-deployments/h-strategy-2-rolling-update); [Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green); [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting); [Automated rollback](#services-deployments/h-automated-rollback-let-the-robots-pull-the-brake) | `maxSurge`, `maxUnavailable`, PodDisruptionBudgets and the timing problem at shutdown ([Ch 3](#k8s-pod-lifecycle)); Argo Rollouts canaries controlled from Git ([Ch 10](#k8s-gitops)) |
| **Pipelines without secrets** | [Azure Infrastructure Ch 6 · Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation); [GitHub Actions: Terraform with OIDC](#az-iac/h-github-actions-terraform-with-oidc-plan-approval-apply) | Why GitOps pulls from inside the cluster instead of pipelines pushing in, and which identity Flux uses ([Ch 10](#k8s-gitops)) |

### Messaging and events

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **KEDA basics** | [Messaging Ch 9 · KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue); [The real ceilings](#messaging-dapr-keda/h-the-real-ceilings-partitions-sessions-brokers-and-databases) | How KEDA controls the HPA, how it works with NAP, and the flash sale from 0 to 500 pods ([Ch 9](#k8s-autoscaling)) |
| **KEDA and Dapr on each platform** | [6. Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps); [7. Dapr on AKS](#messaging-dapr-keda/h-7-dapr-on-aks); [8. KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps); [9. KEDA on AKS, with workload identity](#messaging-dapr-keda/h-9-keda-on-aks-with-workload-identity) | The AKS add-on versions, how long new nodes take, and why KEDA alone doesn't make a flash sale fast ([Ch 9](#k8s-autoscaling)) |
| **Self-hosted Kafka on AKS** | [Messaging Ch 5 · 8. Self-hosted on AKS with Strimzi](#messaging-kafka/h-8-self-hosted-on-aks-with-strimzi-topics-and-brokers-as-code); [Where to run "real" Kafka on Azure](#messaging-kafka/h-where-to-run-real-kafka-on-azure) | StatefulSets, zonal disks and why CloudCart moved its broker off the cluster ([Ch 7](#k8s-stateful-storage)) |

### Azure network and governance

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **IP planning** | [Azure Infrastructure Ch 3 · CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo); [The subnet with no addresses left](#az-hub-spoke/h-wednesday-11-30-the-subnet-with-no-addresses-left) | How flat Azure CNI, Overlay and Cilium each use addresses, and the /24 that ran out ([Ch 4](#k8s-networking)) |
| **Outgoing traffic through the hub** | [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop); [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) | AKS outbound types, the domain names (FQDNs) the cluster must reach, and FQDN policy with Cilium and ACNS ([Ch 4](#k8s-networking), [Ch 8](#k8s-security)) |
| **NSGs and segmentation** | [NSGs and ASGs: segmentation inside the spoke](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke) | Why NSGs can't see pod-to-pod traffic in Overlay, and why network policy must do it ([Ch 8](#k8s-security)) |
| **Private endpoints and DNS** | [Azure Infrastructure Ch 4 · The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain); [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16); [Diagnostics: nslookup, dig and az CLI](#az-private-endpoints-dns/h-diagnostics-nslookup-dig-and-az-cli) | How CoreDNS passes questions to Azure DNS, `ndots:5`, and fixing name lookups from inside a pod ([Ch 4](#k8s-networking)) |
| **Azure Policy** | [Azure Infrastructure Ch 2 · Anatomy of a policy definition](#az-governance-policy/h-anatomy-of-a-policy-definition); [All eleven effects](#az-governance-policy/h-all-eleven-effects); [RBAC in one page](#az-governance-policy/h-rbac-in-one-page) | Azure Policy for AKS as an admission controller (a gate that checks each new object), next to Pod Security Admission ([Ch 8](#k8s-security)) |

### Identity, Zero Trust and supply chain

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Workload identity federation** | [Security Ch 4 · Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else); [7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod) | The cluster's side of it: the projected token, the mutating webhook, the OIDC issuer and the IMDS block ([Ch 6](#k8s-secrets-config), [Ch 8](#k8s-security)) |
| **Key Vault** | [Security Ch 4 · Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist); [Services Ch 10 · Step 2: no secrets in pipelines or Kubernetes either](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either) | The CSI driver, how often it checks for new keys, and the cost and benefit of copying into Kubernetes Secrets ([Ch 6](#k8s-secrets-config)) |
| **Zero Trust and mTLS** | [Security Ch 5 · mTLS: when it beats managed identity, and when it's overkill](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill); [The service mesh that wasn't needed](#sec-zero-trust/h-the-service-mesh-that-wasn-t-needed); [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control) | Network policy that blocks by default, Istio's mTLS (both sides prove who they are) and when CloudCart turns it on ([Ch 8](#k8s-security)) |
| **Image signing and SBOMs** | [Security Ch 9 · SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label); [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images); [5. Azure Container Registry, locked down](#sec-devsecops/h-5-azure-container-registry-locked-down-bicep) | Checking signatures before a pod is accepted, and smaller images so scan results are readable ([Ch 1](#k8s-containers), [Ch 8](#k8s-security)) |

### Scaling, resilience and patterns

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Autoscaling theory** | [System Design Ch 3 · Autoscaling: a thermostat for servers](#sd-scaling/h-autoscaling-a-thermostat-for-servers); [AKS: the HPA "behavior" block](#sd-scaling/h-aks-the-hpa-behavior-block-is-where-the-golden-rule-lives) | HPA, VPA, KEDA, the cluster autoscaler and NAP as one system, with timings ([Ch 9](#k8s-autoscaling)) |
| **Clean shutdown** | [System Design Ch 3 · Graceful shutdown: leaving without slamming the door](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door); [C#: graceful shutdown with a readiness switch](#sd-scaling/h-c-graceful-shutdown-with-a-readiness-switch) | The exact order of events between the API server, kubelet, EndpointSlices and the gateway ([Ch 3](#k8s-pod-lifecycle), [cheat sheet](#k8s-cheatsheet/h-the-termination-sequence)) |
| **Health checks** | [Services Ch 4 · Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness); [System Design Ch 2 · Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down) | Startup probes, probe timings and the storm of `CrashLoopBackOff` restarts ([Ch 3](#k8s-pod-lifecycle), [cheat sheet](#k8s-cheatsheet/h-probe-rules)) |
| **Sidecars and ambassadors** | [Design Patterns Ch 8 · Pattern: Sidecar](#dp-sidecar-ambassador/h-pattern-sidecar); [Pattern boundaries cheat sheet · Sidecar vs ambassador vs library](#dp-cheatsheet/h-sidecar-vs-ambassador-vs-library) | Native sidecar (helper) containers, stable since 1.33, and the order of start-up and shutdown ([Ch 3](#k8s-pod-lifecycle)) |
| **Agent workloads** | [Agentic SDLC Ch 11 · Sandboxing and network egress control](#agentic-security/h-sandboxing-and-network-egress-control); [Agentic SDLC Ch 9 · Sandboxes for code the agent runs](#agentic-enterprise/h-sandboxes-for-code-the-agent-runs) | Why untrusted code needs stronger separation than a namespace, and where that fits on AKS ([Ch 1](#k8s-containers), [Ch 8](#k8s-security)) |

### Databases

The Databases in Depth track is being written at the same time as this one. Two of its topics connect directly to the cluster:

| Topic | Where it's taught | What this track adds |
|---|---|---|
| **Connection pooling** | [Databases · PostgreSQL index types, partitioning and connection pooling](#db-postgres-scale) | Why 500 pods with a pool of 100 each can crash a database, and how to limit it ([Ch 9](#k8s-autoscaling)) |
| **Schema changes during rollouts** | [Databases · Zero-downtime schema changes with expand and contract](#db-schema-migrations) | Why old and new pods run side by side during every rolling update ([Ch 3](#k8s-pod-lifecycle), [Ch 10](#k8s-gitops)) |

The [Observability and SRE track](#sre-story) covers observability (seeing what the system is doing): the OpenTelemetry Collector on AKS, Container Insights, Managed Prometheus and SLO-based alerting. This track shows the signals each chapter needs. The full practice is taught in that track.

## Master table of contents

Eleven chapters, one story, one cheat sheet and three interview banks. You're on the first line.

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

"Do I have to read all eleven chapters?" asks Divya.

"No," you say. "Start with Chapter 11. It may save you some of the others."

You don't have to read in order either. Start from what you need this month:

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
| **An application developer** | This page → [1](#k8s-containers) → [3](#k8s-pod-lifecycle) → [cheat sheet](#k8s-cheatsheet) → [6](#k8s-secrets-config) → [9](#k8s-autoscaling) | Your image, probes, resources and secrets decide most of what happens to your service at 2 a.m. |
| **A platform engineer** | [2](#k8s-control-plane) → [3](#k8s-pod-lifecycle) → [4](#k8s-networking) → [5](#k8s-ingress-gateway) → [8](#k8s-security) → [9](#k8s-autoscaling) → [10](#k8s-gitops) | You own the pools, the network, the edge and the upgrades. Each one costs a lot to change later. |
| **An architect or CTO** | This page → [11](#k8s-aks-vs-aca) → [4](#k8s-networking) → [8](#k8s-security) → [2](#k8s-control-plane) → [10](#k8s-gitops) | First decide if you need AKS at all. Then make the choices that are hard to undo: IP plan, identity model, upgrade plan. |
| **A security engineer** | [1](#k8s-containers) → [8](#k8s-security) → [6](#k8s-secrets-config) → [4](#k8s-networking) → [10](#k8s-gitops) | Images, permissions and identity first. Then the network and delivery paths an attacker would use. |
| **Preparing for an interview** | [Cheat sheet](#k8s-cheatsheet) → [Tier 1](#k8s-interview-tier1) → [Tier 2](#k8s-interview-tier2) → [Tier 3](#k8s-interview-tier3). Read a chapter when an answer feels weak | Interviewers test the pairs people mix up: liveness vs readiness, requests vs limits, Ingress vs Gateway API, flat CNI vs Overlay, HPA vs KEDA, AKS vs ACA. |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's pod status decoder | Explain `CrashLoopBackOff`, exit code 137 and `ImagePullBackOff` in one sentence each |
| 2 | Chapter 1 | Explain namespaces and cgroups with an example from daily life; make a .NET image smaller on a whiteboard |
| 3 | Chapter 2 | Draw the path of `kubectl apply` from your laptop to a running container |
| 4 | Chapter 3 | Liveness vs readiness vs startup; why CPU limits can harm p99 latency |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 4 and 5 | Choose a CNI for a new cluster; explain why Gateway API replaces Ingress |
| 7 | Chapters 6, 7 and 8 | Explain step by step how a pod gets a token with Workload Identity; fix the month 7 pen-test findings in order |
| 8 | Tier 2 bank | Three minutes per answer, limits first |
| 9 | Chapters 9, 10 and 11 | Scale `order-worker` from 0 to 500 pods and explain where the minutes go; argue AKS vs ACA for the loyalty squad |
| 10 | Tier 3 bank | The `502` during every rollout, from the kernel to the YAML fix, as if Kiran were asking |

## Vocabulary

Don't learn this list by heart. Come back when a word in a chapter stops you.

| Term | Plain meaning | Taught in |
|---|---|---|
| **Container** | A normal Linux process. The kernel separates it with namespaces and limits it with cgroups | [Ch 1](#k8s-containers) |
| **Namespace (Linux)** | A kernel feature that gives a process its own view of process IDs, network, mounts, hostnames or users | [Ch 1](#k8s-containers) |
| **cgroup** | A kernel feature that limits and measures CPU, memory and I/O for a group of processes | [Ch 1](#k8s-containers) |
| **Chiselled image** | A very small Ubuntu-based image with no shell or package manager, such as `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled` | [Ch 1](#k8s-containers) |
| **Control plane** | The parts that store what the cluster should look like and act on it. On AKS, Microsoft runs it | [Ch 2](#k8s-control-plane) |
| **kube-apiserver** | The front door to the cluster. Every change, from you or a controller, goes through it | [Ch 2](#k8s-control-plane) |
| **kubelet** | The agent on each node that starts containers, runs probes and reports status | [Ch 2](#k8s-control-plane), [Ch 3](#k8s-pod-lifecycle) |
| **Node pool** | A group of identical VMs in an AKS cluster. `system` pools run cluster add-ons, `user` pools run your apps | [Ch 2](#k8s-control-plane) |
| **AKS tiers** | Free (no SLA), Standard (uptime SLA) and Premium (Standard plus long-term support) | [Ch 2](#k8s-control-plane) |
| **AKS Automatic** | An AKS mode with ready-made, managed defaults: Azure Linux, CNI Overlay with Cilium, NAP | [Ch 2](#k8s-control-plane), [Ch 11](#k8s-aks-vs-aca) |
| **Pod** | The smallest thing Kubernetes runs: one or more containers sharing a network namespace and volumes | [Ch 3](#k8s-pod-lifecycle) |
| **Liveness, readiness and startup probes** | Restart me if I'm stuck. Send me traffic only when I'm ready. Give me time to start | [Ch 3](#k8s-pod-lifecycle) |
| **Requests and limits** | What the scheduler reserves for a container, and the most it may use | [Ch 3](#k8s-pod-lifecycle) |
| **QoS class** | Guaranteed, Burstable or BestEffort. It comes from requests and limits, and decides which pods are removed first | [Ch 3](#k8s-pod-lifecycle) |
| **OOMKilled** | The container used more than its memory limit, so the kernel killed it. Exit code 137 | [Ch 3](#k8s-pod-lifecycle) |
| **PodDisruptionBudget** | A limit on how many pods of an app may be stopped on purpose at the same time, for example during a drain | [Ch 3](#k8s-pod-lifecycle), [Ch 7](#k8s-stateful-storage) |
| **Native sidecar** | An init container with `restartPolicy: Always`. It starts before the main containers and stops after them. Stable since 1.33 | [Ch 3](#k8s-pod-lifecycle) |
| **Service** | A fixed virtual IP and DNS name in front of a set of pods that keeps changing | [Ch 4](#k8s-networking) |
| **EndpointSlice** | The list of pod IPs now behind a Service. It updates as pods become ready or stop | [Ch 4](#k8s-networking) |
| **CNI** | Container Network Interface: the plug-in that gives each pod an IP and connects it to the network | [Ch 4](#k8s-networking) |
| **Azure CNI Overlay** | Pods get IPs from a separate private range, not from the VNet subnet. It replaces kubenet | [Ch 4](#k8s-networking) |
| **Azure CNI powered by Cilium** | Azure CNI that uses eBPF (small programs inside the kernel) for routing, load balancing and network policy | [Ch 4](#k8s-networking) |
| **Ingress** | The first Kubernetes API for sending HTTP traffic into the cluster. CloudCart's old choice | [Ch 5](#k8s-ingress-gateway) |
| **Gateway API** | The replacement for Ingress: GatewayClass, Gateway and HTTPRoute, with separate roles for platform and app teams. v1.5 at the time of writing | [Ch 5](#k8s-ingress-gateway) |
| **Workload Identity** | Lets a pod's service account swap its Kubernetes token for an Entra token, with no secret | [Ch 6](#k8s-secrets-config), [Ch 8](#k8s-security) |
| **StatefulSet** | Runs pods with fixed names and their own lasting disks, in order | [Ch 7](#k8s-stateful-storage) |
| **Pod Security Admission** | A built-in check on new pods with three levels: privileged, baseline and restricted | [Ch 8](#k8s-security) |
| **NetworkPolicy** | Rules for which pods may talk to which. The CNI applies them | [Ch 8](#k8s-security) |
| **IMDS** | The Azure Instance Metadata Service at `169.254.169.254`. Ordinary pods must not be able to reach it | [Ch 8](#k8s-security) |
| **HPA** | Horizontal Pod Autoscaler: changes the number of pod copies based on measurements | [Ch 9](#k8s-autoscaling) |
| **KEDA** | Scaling driven by events: it uses queue length or other events, and can scale to and from zero | [Ch 9](#k8s-autoscaling) |
| **NAP** | Node Auto Provisioning, based on Karpenter. It creates nodes of the right size for waiting pods | [Ch 9](#k8s-autoscaling) |
| **GitOps** | The cluster reads what it should look like from Git, and keeps correcting any difference | [Ch 10](#k8s-gitops) |
| **Flux v2** | A set of GitOps tools, offered on AKS as the `microsoft.flux` extension | [Ch 10](#k8s-gitops) |
| **Azure Container Apps (ACA)** | A serverless (you manage no servers) container platform built on Kubernetes, KEDA and Envoy, with no access to the Kubernetes API | [Ch 11](#k8s-aks-vs-aca) |

## A promise before you begin

This track won't say that Kubernetes is simple. It also won't say it's too hard for anyone. It will show you exactly what happens under each command. Then "Kubernetes did something strange" becomes "the kubelet did exactly what the probe told it to do".

It also won't pretend that CloudCart gets everything right:

- Manoj's first IP plan is wrong in month 3.
- The first cluster upgrade gets stuck, and for weeks nobody wants to try again.
- The loyalty squad's first ACA app needs a feature ACA didn't have. The team finds another way instead of moving to AKS.

That's not failure. That's what running a real platform looks like.

The goal isn't to memorise `kubectl` options. The goal is to look at any workload and ask:

- What does this process need?
- What will the kernel do when it behaves badly?
- What will Kubernetes do next?
- Would a simpler platform have done it for us?

Back to week 1. A 1.2 GB image, hundreds of CVEs and a root prompt. Let's start with what a container really is.

**Next:** [Chapter 1 · What a container really is: Linux internals and OCI images](#k8s-containers)

## Check your knowledge

**1. What are the five steps every chapter follows?**

<details><summary>Show answer</summary>

The cluster crisis, under the hood, boundaries, the AKS versus ACA lens, and production YAML and commands.

</details>

**2. Why does this track care so much about dates?**

<details><summary>Show answer</summary>

Many of CloudCart's crises come from retirement dates, not traffic. A team that doesn't track them learns about them from an outage.

</details>

**3. What does the track do when another track already teaches a topic?**

<details><summary>Show answer</summary>

It explains how the topic connects to a pod, a node or the API server. It gives a short summary and links to the full lesson.

</details>

## Summary

- CloudCart runs an online marketplace and is moving 30 services to AKS.
- AKS gives full control, so you must also make every choice yourself.
- Every chapter follows the same five steps.
- The track says plainly when Container Apps would do the job with less effort.
- Retirement dates matter as much as traffic.

## Next steps

- [Chapter 1 · What a container really is](#k8s-containers)
- [AKS and kubectl cheat sheet](#k8s-cheatsheet)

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
- Microsoft Learn: Workload Identity, the Secrets Store CSI driver and Azure Linux support (learn.microsoft.com/azure/aks/workload-identity-overview, learn.microsoft.com/azure/aks/csi-secrets-store-driver, learn.microsoft.com/azure/azure-linux/aks-support-cycle).
- Microsoft Learn: GitOps with Flux v2 and Azure Kubernetes Fleet Manager (learn.microsoft.com/azure/azure-arc/kubernetes/tutorial-use-gitops-flux2, learn.microsoft.com/azure/kubernetes-fleet).
- Microsoft Learn: Azure Container Apps documentation (learn.microsoft.com/azure/container-apps).
- KEDA documentation (keda.sh), Flux documentation (fluxcd.io), Argo CD and Argo Rollouts documentation (argoproj.github.io), Cilium documentation (docs.cilium.io).
- .NET container images and chiselled Ubuntu images (learn.microsoft.com/dotnet/core/docker/container-images).
