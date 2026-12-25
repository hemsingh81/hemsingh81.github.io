---
title: Ch 5 · Kubernetes, AKS and EKS
track: Why This Service?
date: 2026-12-25
summary: When Kubernetes is worth its work and when it isn't. Every object with its job, scaling on two levels with the maths, probes, releases, fault finding, and AKS next to EKS, ECS and Container Apps.
---

Kubernetes is the most famous answer in container interviews. It's also the easiest one to attack, because many teams can't say why they need it. After this page, you can say when Kubernetes is right, when it's too much, and how it behaves on a bad day.

## Learning objectives

After reading this page, you'll be able to:

- Decide between AKS, Container Apps and App Service with facts
- Explain each Kubernetes object by the problem it solves
- Calculate how many pods and nodes a peak needs
- Choose the right probe for a slow start, a full queue and a frozen app
- Find the cause of `Pending`, `CrashLoopBackOff` and slow answers
- Compare AKS and EKS, and use Spot nodes safely

## In short

**The choice in one sentence:** take Kubernetes when you need something that only the Kubernetes API gives you, and when you have people who look after a cluster.

**Not when:** you have a few web apps and workers, and nobody has time for upgrades. Then Container Apps or App Service does the job with much less work.

Kubernetes runs containers on many machines. You tell it the state you want, for example "12 copies of the order API". It compares this with the real state all the time and repairs the difference. AKS and EKS take over the brain of the cluster. But versions, nodes, network rules and add-ons stay your topic. This remaining work decides most interviews.

## The story

Rohan has drawn the new order system. In the middle there's a big blue box with the word AKS.

"Nice drawing," says Kavita. "How many services do we have?"

"Nine. In two years maybe fifteen."

"And why Kubernetes?"

"Everybody uses it," says Rohan. Then Rohan hears the sentence and adds: "And it scales."

"Container Apps scales too. App Service scales too. What do we get only from Kubernetes?"

Rohan thinks. "Self-healing?"

"Container Apps restarts sick copies as well."

Ritu from the platform team comes in with a cup of tea. "Ask Rohan who does the upgrade in March."

"Which upgrade?" asks Rohan.

"The next Kubernetes version. Every few months there is one. Then the node images. Then the ingress controller that we used until this year, because its project has ended. We are two people, and we also have holidays."

"So the answer is no?" asks Rohan.

"The answer is a condition," says Kavita. "Tell me what must be true, and I'll believe your blue box. What would have to change at Mango Basket, so that Kubernetes becomes the right answer?"

Rohan looks at the drawing again. The marker is still open.

## What it is

**Kubernetes** is software that runs containers on a group of machines. The group is called a **cluster**. The machines are called **nodes**. The smallest thing that Kubernetes starts is a **pod**: one container, or a few that belong together.

**AKS** (Azure Kubernetes Service) and **EKS** (Amazon Elastic Kubernetes Service) are managed Kubernetes. The cloud provider runs the control plane, which is the brain. You run your apps and, depending on the mode, a part of the nodes.

Think of a large kitchen. The head chef says: "I always want four people at the grill." If one goes home, the head chef sends another. You only name the wish. The comparison stops here: a new cook knows the recipe, but a new pod knows only what's in its image and its settings.

```mermaid
flowchart TB
  subgraph CP["Control plane, run by the cloud"]
    API["API server<br/>all commands go here"] --> DB["etcd<br/>stores the wanted state"]
    SCH["Scheduler<br/>finds a node"] --> API
    CM["Controllers<br/>repair the difference"] --> API
  end
  subgraph N1["Node 1, zone 1"]
    K1["kubelet<br/>starts and checks pods"] --> P1["Order API pod"]
  end
  subgraph N2["Node 2, zone 2"]
    K2["kubelet"] --> P2["Order API pod"]
  end
  K1 --> API
  K2 --> API
```

- The **API server** takes every command, also yours from `kubectl`.
- The **scheduler** decides where a pod runs.
- The **controllers** see that a copy is missing and ask for a new one.
- The **kubelet** on each node starts containers and restarts them after a crash.

## Words you need

| Word | Simple meaning |
|---|---|
| Cluster | Control plane plus nodes |
| Node | One machine, mostly a VM |
| Node pool, node group | Nodes of the same kind. "Pool" on AKS, "group" on EKS |
| Pod | The smallest unit, one or a few containers |
| Request | CPU and memory that a pod reserves |
| Limit | The most that a container may use |
| HPA | Horizontal Pod Autoscaler. Changes the number of pods |
| Cluster autoscaler, Karpenter | Change the number of nodes |
| Probe | A regular question to the container: are you well? |
| Taint and toleration | A node says "not for all". A pod says "I may" |
| PDB | Pod Disruption Budget. How many pods must stay during planned work |
| Namespace | A named area inside a cluster, with its own rights and limits |
| CNI | The network plug-in that gives a pod its IP address |
| Manifest | A YAML file with the wanted state |

## The parts and settings

You choose the first four when you create the cluster. Some are hard to change later. Values are as of December 2026, and limits change.

| Setting | What it does | What I'd choose for Mango Basket, and why |
|---|---|---|
| Mode: Automatic or Standard | Automatic manages nodes, scaling and many safe defaults | Automatic. Two platform engineers |
| Tier: Free, Standard, Premium | Free has no uptime promise with money behind it. Standard promises 99.95% for the API server with zones, 99.9% without. Premium adds 24 months of support for a version | Standard for production |
| Network | Azure CNI Overlay gives pods their own address space, up to 250 pods per node | Overlay. It saves VNet addresses. Kubenet ends on 31 March 2028 |
| API server access | Public with allowed addresses, or private | Private. Only pipeline and platform team reach it |
| Zones | Spreads nodes | 3 zones. With Standard, also at least 3 nodes in the system pool |
| Node pools | System pool for cluster parts, user pools for apps | With Automatic, Azure runs the system pool and creates app nodes when pods need them. I add one Spot pool for reports |
| Requests and limits | Decide where a pod fits | Always set requests, from measured values |
| Way in | Gateway API or an ingress | Gateway API. The Ingress NGINX project ended in March 2026 |
| Identity | Microsoft Entra Workload ID | On. No keys in the cluster |
| Upgrade channel and maintenance window | When versions and node images change | Automatic, in a window on Tuesday morning, not on festival days |

## The screens you should know

These pictures show where the cluster, its nodes and its workloads are in the portal.

<!-- shots:start -->

**AKS.** Basics tab of the Create Kubernetes cluster form.

<img src="shots/aks-create-basics.webp" width="868" height="1282" loading="lazy" alt="AKS: Basics tab of the Create Kubernetes cluster form.">

- **AKS pricing tier**: Free has no uptime SLA for the control plane.
- **Automatic upgrade**: keeps the cluster on patched versions.
- **Availability zones**: spread nodes so one zone failure is survived.
- **Authentication and Authorization**: who can use the cluster, Entra or local.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d9dfa7534296dc514ccba8bb6614272cefd71014/articles/aks/learn/media/quick-kubernetes-deploy-portal/create-cluster-basics.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**AKS.** Form that adds a node pool to a cluster.

<img src="shots/aks-node-pool.webp" width="837" height="1272" loading="lazy" alt="AKS: Form that adds a node pool to a cluster.">

- **Mode**: System pools run core pods, User pools run yours.
- **Scale method**: Autoscale adds nodes when pods cannot be placed.
- **Max pods per node**: limits pods and uses subnet addresses.
- **Enable Azure Spot instances**: cheap nodes that can be taken back.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d9dfa7534296dc514ccba8bb6614272cefd71014/articles/aks/learn/media/quick-kubernetes-deploy-portal/create-node-pool-linux.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**AKS.** Networking tab of the Create Kubernetes cluster form.

<img src="shots/aks-networking.webp" width="1142" height="1361" loading="lazy" alt="AKS: Networking tab of the Create Kubernetes cluster form.">

- **Enable private cluster**: API server gets no public address.
- **Azure CNI**: every pod gets its own network IP address.
- **kubenet**: saves IP addresses, pods use a separate range.
- **Network policy**: controls which pods may talk to each other.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d9dfa7534296dc514ccba8bb6614272cefd71014/articles/aks/media/configure-azure-cni/aks-create-networking-tab.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**AKS.** Node pools page of a running cluster with autoscaler events.

<img src="shots/aks-node-pools-view.webp" width="1400" height="369" loading="lazy" alt="AKS: Node pools page of a running cluster with autoscaler events.">

- **Scale method**: shows which pools use Autoscale.
- **Target nodes**: how many nodes the autoscaler wants.
- **Scale-up not triggered**: pods waiting that no new node could help.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/d9dfa7534296dc514ccba8bb6614272cefd71014/articles/aks/media/cluster-autoscaler/main-blade-tiles.png">source</a>, 2023, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## Every object with its job

Don't learn the definitions. Learn the question that each object answers.

| Object | Question it answers | Example at Mango Basket |
|---|---|---|
| Pod | What runs together? | Order API |
| Deployment | How many equal copies, and how do I replace them? | 12 copies of the order API |
| StatefulSet | What if each copy needs a fixed name and its own disk? | A search cluster |
| DaemonSet | What must run once on every node? | Log agent |
| Job, CronJob | What runs once, or every night? | Nightly stock report |
| Service | How do I reach pods when their addresses change? | `http://stock` for all other pods |
| Ingress, Gateway | How does HTTP come in from outside? | `/api/orders` to the order service |
| ConfigMap | Where are normal settings? | Page size |
| Secret | Where are secret settings? | Better from Key Vault |
| PersistentVolume and claim | Where does data live longer than a pod? | Disk of the search pod |
| HPA | When do I need more pods? | More than 60% CPU |
| NetworkPolicy | Which pod may talk to which? | Only the order API calls payment |
| PodDisruptionBudget | How many must stay during an upgrade? | At least 9 of 12 |
| Namespace | Who owns what? | `orders`, `riders` |
| Role, RoleBinding | Who may do what in the cluster? | Developers read logs, but can't delete |

This manifest shows the settings that interviewers look for: requests, probes and a safe rollout.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: order-api }
spec:
  replicas: 12
  strategy:
    rollingUpdate: { maxUnavailable: 0, maxSurge: 3 }
  selector: { matchLabels: { app: order-api } }
  template:
    metadata: { labels: { app: order-api } }
    spec:
      containers:
        - name: api
          image: mangobasket.azurecr.io/order-api:1.42.0
          resources:
            requests: { cpu: 500m, memory: 512Mi }
            limits: { memory: 512Mi }
          startupProbe:
            httpGet: { path: /health/start, port: 8080 }
            periodSeconds: 5
            failureThreshold: 36
          readinessProbe:
            httpGet: { path: /health/ready, port: 8080 }
          livenessProbe:
            httpGet: { path: /health/live, port: 8080 }
```

`500m` means half a CPU core. The startup probe allows 36 × 5 = 180 seconds for a slow start.

## Scaling happens on two levels

Pods and nodes scale separately. This is the most common trap in a Kubernetes interview.

```mermaid
sequenceDiagram
  participant T as Traffic
  participant H as HPA
  participant S as Scheduler
  participant A as Node autoscaler
  participant N as New node
  T->>H: CPU rises to 90 percent
  H->>S: 30 pods in place of 20
  S->>S: 6 pods fit, 4 stay Pending
  S->>A: No room for 4 pods
  A->>N: Order a machine
  N-->>S: Node is ready after minutes
  S->>N: Start the 4 pods
```

**Level 1, pods.** The HPA looks every 15 seconds by default. Its formula is simple:

wanted pods = current pods × current value ÷ target value, rounded up

Example: 20 pods run at 90% CPU, and the target is 60%. So 20 × 90 ÷ 60 = **30 pods**. The percentage is measured against the request, not against the limit. Without a CPU request, a CPU target can't work.

**Level 2, nodes.** The node autoscaler doesn't look at CPU. It looks at pods that are `Pending`, because no node has enough free requests.

Now the bigger example: from 20 to 500 pods. Each pod requests 0.5 CPU. A node has 8 CPUs, and about 7 are free for your pods.

1. 7 ÷ 0.5 = 14 pods on each node.
2. 500 ÷ 14 = 35.7, so **36 nodes**.
3. Before, 20 pods needed 2 nodes. So 34 machines must start, load images and pass their probes.

This takes minutes. A sale at eight o'clock doesn't wait. So Mango Basket raises the minimum before a planned sale. For surprises, it keeps some spare room: pods with low priority that leave when real pods need the place.

For queue workers, CPU is the wrong signal. **KEDA** (event-based scaling) reads the length of the queue and can go down to zero. More details are in [autoscaling](#k8s-autoscaling).

> **Mini-challenge:** 12 pods run at 45% CPU. The target is 60%. How many pods does the HPA want, and why don't the others disappear at once?

<details><summary>Answer</summary>

12 × 45 ÷ 60 = 9 pods. The HPA waits before it scales down, 5 minutes by default. It takes the highest wish of this time. This stops the number from jumping up and down.

</details>

## Probes and releases

Three probes ask three different questions.

| Probe | Question | If the answer is no | Typical mistake |
|---|---|---|---|
| Startup | Have you finished starting? | Wait. After the limit, restart | Missing, so a slow app is killed again and again |
| Readiness | Can I send you traffic? | Take the pod out of the Service, no restart | It never fails, so users reach a cold pod |
| Liveness | Are you frozen? | Restart the container | It checks the database. Then a slow database restarts all pods |

**The app needs 2 minutes to start.** Use a startup probe that allows 3 minutes. The other two probes wait until it has passed. A long delay on the liveness probe would also work, but then a frozen app is found too late.

**Release without a break.** A rolling update replaces pods step by step. By default, 25% more pods may start and 25% may be missing. For an API, I set "missing" to 0. Then these four things must be right:

1. A readiness probe that tells the truth.
2. Clean shutdown. The pod gets a stop signal and 30 seconds by default to finish its requests.
3. Database changes that work with the old and the new version.
4. A pod disruption budget, so a cluster upgrade at the same time doesn't take too many pods.

**Go back** with one command. The second line shows if the way back has finished.

```bash
kubectl rollout undo deployment/order-api
kubectl rollout status deployment/order-api
```

Canary and blue-green releases are compared in [Monitoring and releases](#why-monitor).

## Why this one, and not that one

First all rivals side by side. The numbers come from the pages in Sources, December 2026.

| | AKS | EKS | Container Apps | App Service | ECS on Fargate |
|---|---|---|---|---|---|
| Kubernetes API | Yes | Yes | No | No | No |
| Promise for the control plane | 99.95% with zones, Standard tier | 99.95% for the standard control plane | No control plane to see | No control plane to see | No control plane to see |
| Size | 5,000 nodes per cluster | Up to 100,000 nodes. Talk to AWS from 1,000 on | 1,000 replicas per revision | By plan | By account quota |
| Scale to zero | With KEDA. The system pool stays | With KEDA | Yes, built in | No, normally | By hand or schedule |
| Version support | 3 minor versions. LTS 24 months | 14 months, then 12 months at extra cost | Not your topic | Runtime only | Not your topic |
| GPU | Yes | Yes, not on Fargate | Yes, special profiles | No | No |
| Agent on each node | DaemonSet | DaemonSet, not on Fargate | No | No | No |
| Who patches nodes | You start it, or Automatic | You start it, or Auto Mode | Microsoft | Microsoft | AWS |
| You pay for | Nodes, plus a cluster fee from Standard | Nodes, plus a cluster fee | Requests, vCPU and memory time | Plan per hour | vCPU and memory per second |

### AKS or Container Apps?

**For Mango Basket today: Container Apps.** Nine services, HTTP and queues, two platform engineers. Container Apps has revisions, scaling by events and scale to zero. Nobody upgrades a cluster.

The facts that decide:

- Do we need custom resources, operators or a DaemonSet? No.
- Do we need our own service mesh or special node settings? No.
- Is there a team with time for versions, nodes and add-ons? No.

With AKS, you'd pay for nodes all day, also at night. And you pay with work: a Kubernetes version appears about every four months, and AKS supports three of them. In a normal upgrade, you go one minor version at a time. Only long-term support versions may skip some.

**I'd change my mind when** a product that we need comes only as a Kubernetes operator, or when we have around 30 services and a real platform team. A container image moves without changes. The settings around it don't. More in [Container Apps](#why-container-apps) and in the [comparison in twelve points](#k8s-aks-vs-aca).

### AKS or App Service?

**For the admin website: App Service.** One web app, two copies, slots for releases. There's nothing to schedule.

App Service gives you a web server, certificates, scaling and slots. Kubernetes gives you building blocks, and you put these parts together. For one app, that's work without a gain.

**I'd change my mind when** the one app becomes many services with different languages, sidecars and scaling rules. See [App Service](#why-app-service).

### Kubernetes or only Docker on a VM?

Docker builds and starts containers on one machine. It doesn't answer these questions: What if the machine dies? Where do 20 copies fit? How does one service find another? How do I replace a version without a break? That's the job of Kubernetes.

**For a test server with three containers: Docker Compose is enough.** Kubernetes for it would be more parts than the app itself.

**I'd change my mind when** one machine is no longer enough, or when a failure of this machine hurts customers.

### AKS or EKS?

If the company lives on Azure, take AKS. If it lives on AWS, take EKS. Identity, network and logs fit better, and this matters more than small differences. A second cloud only for Kubernetes is hard to defend.

**I'd change my mind when** the data moves. Pods should run near their database.

### AKS Automatic or AKS Standard?

**Automatic first.** Azure manages the nodes, chooses machine sizes and sets safe defaults. It also promises that 99.9% of pod starts that qualify finish within five minutes. Standard gives you all settings, and all the work.

**I'd change my mind when** a security rule or a special network needs a setting that Automatic doesn't allow.

### One cluster for each service, or one for all?

**One production cluster with namespaces.** Each cluster has its own fee, upgrades, monitoring and spare room. For eleven services that would be eleven times the work. Namespaces, quotas, network policies and roles separate the teams.

**I'd change my mind when** there's a hard border. Production and test are always separate. Payment data with its own audit, another region or a customer who needs a full separation are good reasons too. Containers on one node share the operating system kernel, so a namespace isn't a wall against an attacker.

> **Mini-challenge:** a manager says: "We take Kubernetes, so that we can leave Azure at any time." What do you answer?

<details><summary>Answer</summary>

Half of it is true. The manifests and images move. But the database, queues, identity, network, load balancer and monitoring are Azure services. Moving them is the real work. So Kubernetes makes one part easier to move. Ask how likely the move is, and what the team pays for this option each month.

</details>

## The same job on AWS

EKS is the twin of AKS. ECS is the simpler way that has no Kubernetes API.

| AKS | EKS | Same or different |
|---|---|---|
| Node pool | Managed node group | Same idea |
| AKS Automatic, node auto-provisioning | EKS Auto Mode | Both use Karpenter below. Auto Mode replaces nodes after at most 21 days |
| Virtual nodes | Fargate for pods | Pods without nodes. Fargate has no DaemonSets, GPU or Spot on EKS |
| Azure CNI Overlay | VPC CNI | Different. On EKS, each pod normally gets a real VPC address |
| Entra Workload ID | EKS Pod Identity, or IAM roles for service accounts | Same idea, no keys |
| Application Gateway for Containers | AWS Load Balancer Controller with an ALB | Same idea |
| ACR | ECR | The image registry |
| Azure Monitor, managed Prometheus | CloudWatch Container Insights, managed Prometheus | Same idea |

People from Azure are often surprised by the addresses. With the VPC CNI, 500 pods take 500 addresses from your subnets. A small subnet is full before the machines are. Plan large subnets, or use address prefixes.

The second surprise is Spot. On AWS, you get a warning two minutes before the machine goes. On Azure, it's up to 30 seconds, and not guaranteed.

ECS or EKS? If you don't need the Kubernetes API, take ECS. The full answer is in [AWS for people who know Azure](#why-aws).

## When it breaks

| What if... | Look first | Do first | Lasting repair |
|---|---|---|---|
| A pod stays `Pending`? | `kubectl describe pod`, section Events | Read the reason: CPU, memory, taint, zone or disk | Right requests, more nodes, correct labels |
| A pod is in `CrashLoopBackOff`? | `kubectl logs --previous` and the exit code | Roll back if it came with a release | Fix the setting, secret or memory limit |
| The image can't be pulled? | Events: name, tag or rights | Check that the cluster may read the registry | Pull right for the cluster identity, fixed tags |
| A node dies? | `kubectl get nodes` | Nothing, if you have copies on other nodes | Spread copies over nodes and zones, spare room |
| CPU is at 100%? | Traffic, the last release, throttling | Scale out or roll back | Requests from real values, faster code |
| One service hurts the others? | Which pod uses the node, waiting calls | Limit it or move it | Limits, quotas, timeouts, circuit breaker |
| The upgrade hangs? | Pod disruption budgets that allow 0 | Correct the budget | At least 2 copies, budgets that leave room |
| Secrets change, but the app uses the old one? | How the pod reads it | Restart the Deployment | Read from a mounted file, reload in the app |

What happens in time when a node dies? After about 50 seconds without a sign, Kubernetes marks the node as not ready. The Service stops using its pods. By default, the pods get another 300 seconds before they are replaced. So full replacement can take about 6 minutes. The copies on other nodes must carry the load alone in this time.

## Questions they really ask

### The basics

**What does the control plane do, and who manages it in AKS and EKS?**

<details><summary>Answer</summary>

It takes commands, stores the wanted state, finds a node for each pod and repairs differences. Its parts are the API server, etcd, the scheduler and the controllers. Azure manages it in AKS, and AWS manages it in EKS. EKS runs at least two API servers and three etcd copies over three zones. You manage your workloads and, depending on the mode, the nodes.

</details>

**What happens when you create a pod?**

<details><summary>Answer</summary>

You send a manifest to the API server. It checks your rights and stores the wish in etcd. The scheduler finds a node with enough free requests and matching rules. The kubelet on this node asks the network plug-in for an address, pulls the image from ACR or ECR and starts the container. When the readiness probe passes, the Service sends traffic.

</details>

**Pod, Deployment and Service: what is the difference?**

<details><summary>Answer</summary>

A pod is one running copy. It can disappear at any time and comes back with another address. A Deployment keeps the wanted number of copies and changes the version. A Service is a fixed name and address in front of these copies. It sends requests only to pods that are ready.

</details>

**Deployment, StatefulSet or DaemonSet?**

<details><summary>Answer</summary>

Deployment for copies that are all the same, such as an API. StatefulSet if each copy needs a fixed name, a fixed order and its own disk, such as a search or database cluster. DaemonSet for one pod on each node, such as a log agent. When a new node joins, it gets this pod automatically.

*Also asked as: "What is a Deployment in Kubernetes?" · "What is a Deployment?"*

</details>

**Would you run a production database such as PostgreSQL in Kubernetes?**

<details><summary>Answer</summary>

Normally no. A StatefulSet with persistent volumes gives a fixed name and a disk. But it doesn't give backup, failover or upgrades of the database. You need an operator and people who know it. Azure Database for PostgreSQL includes this work. I'd change my mind if the database must run on-premises, or if the team already runs an operator well.

</details>

**What happens to data when a container is deleted?**

<details><summary>Answer</summary>

Data in the container's own file system is gone. A PersistentVolume lives longer than the pod. The pod asks for it with a claim. An Azure disk is normally mounted by one node at a time. For many pods on several nodes, use Azure Files or, better, Blob Storage. The best API pod stores nothing at all.

</details>

**What are ConfigMap, Secret and Helm for?**

<details><summary>Answer</summary>

ConfigMap holds normal settings, so one image runs in all environments. Secret holds sensitive values. But by default it's only encoded, not encrypted by Kubernetes itself. Managed clouds encrypt the storage, but anyone with read rights sees the value. Helm is a package manager: one chart with templates, and a file of values for each environment.

</details>

### Traffic and network

**How does traffic from the internet reach a pod?**

<details><summary>Answer</summary>

DNS, then Front Door or CloudFront with WAF. Then a load balancer on layer 7, for example Application Gateway for Containers or an ALB. It follows a Gateway or Ingress rule to a Service, and from there to a ready pod. Don't give each service its own public load balancer. One way in is easier to protect and cheaper.

</details>

**Service or Ingress? And why does everybody talk about the Gateway API?**

<details><summary>Answer</summary>

A Service connects to a group of pods, mostly inside the cluster. An Ingress brings HTTP from outside and chooses by host and path. The Gateway API is the newer standard. It can split traffic by weight and separates the work of platform team and app team. The Ingress API gets no new features. The Ingress NGINX project ended in March 2026, and support in the AKS add-on ran until November 2026.

</details>

**How do microservices in AKS talk to each other inside the cluster?**

<details><summary>Answer</summary>

By the DNS name of a Service, for example `http://stock.orders`. Never by a pod address, because it changes. If the caller doesn't need the answer now, use Service Bus or SQS instead. Each direct call needs a timeout, a small number of retries and a circuit breaker. gRPC keeps connections open, so a normal Service doesn't spread its calls evenly.

</details>

**How do you secure the traffic between workloads?**

<details><summary>Answer</summary>

By default, every pod may talk to every pod. So I start with a network policy that denies all, and then allow the needed ways. If the traffic must be encrypted and each service must prove its identity, I add a service mesh with mutual TLS. A mesh is one more system to run, so I need a real rule for it.

*Also asked as: "How do you secure communication between microservices?"*

</details>

**How does AKS reach on-premises systems?**

<details><summary>Answer</summary>

Through the VNet of the cluster, a VPN Gateway or ExpressRoute, and private DNS. With CNI Overlay, the other side sees the address of the node, not of the pod. So the firewall must allow the node subnet. For a slow or weak old system, put a queue between, so 100 pods don't call it at once.

</details>

**What is a private cluster?**

<details><summary>Answer</summary>

The API server has only a private address. Attackers on the internet can't even try to sign in. But your pipeline can't either. So you need a build agent in the network, or another allowed way. Note: a private cluster says nothing about your app. The app can still have a public address.

</details>

### Scale and cost

**We get one million requests in a sale. How many pods do we need?**

<details><summary>Answer</summary>

First ask: in what time? One million in 20 minutes are 833 a second. One million per minute are 16,667 a second. Measure one pod in a load test, for example 100 requests a second at good speed. So we need about 9 or 167 pods. Add half again, so that two of three zones can carry all. Then check the database, because 167 pods with 20 connections each are 3,340 connections.

</details>

**Our load jumps from dozens to hundreds of nodes, and the cost must stay low. What do you design?**

<details><summary>Answer</summary>

A small base of normal nodes for APIs and cluster parts. Karpenter (Auto Mode on EKS, node auto-provisioning on AKS) adds nodes that fit the waiting pods. Spot nodes for workers that can start again, with many machine types, because one type can run out. KEDA scales workers by the queue. Then small images for a quick start, enough addresses, higher quotas and a maximum for the bill.

</details>

**How do you use Spot nodes safely?**

<details><summary>Answer</summary>

Put a taint on the Spot pool, so only pods with a toleration run there. Take queue workers and batch jobs, never the only copy of an API. Each worker finishes or gives back its message after the stop signal. Work must be safe to repeat. If Spot is empty, the jobs wait or go to normal nodes. On AKS, a Spot pool can't be the default pool.

</details>

**HPA, VPA and cluster autoscaler: who does what?**

<details><summary>Answer</summary>

HPA changes the number of pods. VPA suggests or sets better requests for a pod. The cluster autoscaler or Karpenter changes the number of nodes. HPA without free nodes gives `Pending` pods. Don't let HPA and VPA both react to CPU, because they work against each other.

*Also asked as: "What is the difference between HPA and auto scaling of the nodes?"*

</details>

**What if you set no requests, or limits that are too low?**

<details><summary>Answer</summary>

Without requests, the scheduler thinks the pod needs nothing. It puts too many on one node, and they hurt each other. If memory goes above its limit, the container is killed. If CPU goes above its limit, it's slowed down, and requests get slow without an error. I always set requests and a memory limit. A CPU limit only with a good reason.

</details>

**How do you handle long work, for example a report of 40 minutes?**

<details><summary>Answer</summary>

Not in the web request. The API writes a message, answers 202 and gives a status address. A worker or a Kubernetes Job does the work. KEDA can start one Job per message. The Job saves its progress, because a node can disappear. A long worker pod also needs a longer stop time than 30 seconds.

</details>

### Staying up and safe

**How do you make AKS or EKS highly available?**

<details><summary>Answer</summary>

Nodes in three zones, and at least three copies of each important service. Topology spread rules put the copies on different zones and nodes. Readiness probes and a disruption budget protect releases and upgrades. The database and the registry must cover zones too. Then test: drain all nodes of one zone at midday and watch the error rate.

</details>

**And if the whole region fails?**

<details><summary>Answer</summary>

A cluster lives in one region. So I build a second cluster from the same code, with GitOps or a pipeline. Images are copied to the second region. Front Door or Route 53 moves the users. The cluster is the easy part. The data decides how much we lose. See [Staying up](#why-recovery).

</details>

**How do you upgrade with little downtime?**

<details><summary>Answer</summary>

Read the notes and check for removed APIs. Upgrade test first. Then the control plane, then one node pool after the other. AKS adds extra nodes (surge), empties an old node and removes it. Microsoft suggests 33% surge for production. Disruption budgets keep enough pods alive. For large jumps, build a new cluster and move the traffic. From June 2027, AKS upgrades clusters on unsupported versions by itself.

</details>

**How do you secure a cluster?**

<details><summary>Answer</summary>

Who may enter: Entra ID or IAM plus Kubernetes RBAC, and a private API server. What may run: signed images from our registry, not as root. What may talk: network policies. How pods sign in: workload identity, no keys. Secrets come from Key Vault or Secrets Manager. Then patched nodes, and Defender for Containers or GuardDuty for alarms. More in [cluster security](#k8s-security).

</details>

**Should passwords be in the Docker image? And how does a pod read from Key Vault?**

<details><summary>Answer</summary>

Never in the image. Everybody who can pull it can read all layers. The pod gets a service account that is linked to a managed identity. With it, the app asks Key Vault directly. Or a driver mounts the secret as a file. On EKS, it's Pod Identity and Secrets Manager. So there is no first password that you'd have to hide.

</details>

**A pod restarts again and again. Which kubectl commands do you use?**

<details><summary>Answer</summary>

First `kubectl get pods` for the state and the number of restarts. Then `kubectl describe pod` for events and the exit code. Code 137 often means that the memory limit was reached. `kubectl logs --previous` shows the last words of the dead container. Then `kubectl get events` and the time of the last release. The usual causes are a missing setting, a wrong secret, too little memory or a strict liveness probe.

</details>

**Is my Kubernetes healthy? What do you monitor?**

<details><summary>Answer</summary>

Four levels. The user: error rate and slow requests. The pods: restarts, ready copies against wanted copies, memory near the limit. The nodes: free requests, disk, nodes that aren't ready. The cluster: `Pending` pods, HPA at its maximum, days until the version loses support. On Azure, managed Prometheus and Container insights collect this.

</details>

**Your application on AKS is slow. Where do you look?**

<details><summary>Answer</summary>

From outside to inside. Is it all users or one path? A trace shows which call takes the time. Then the pods: CPU throttling, memory, restarts, too few copies. Then nodes: is one full? Then the usual cause: the database, a slow outside service or no free connections. Compare with the time of the last release. See [Monitoring](#why-monitor).

</details>

**Your application takes 2 minutes to start. Which probe do you use, and why?**
<details><summary>Answer</summary>

A startup probe, and it allows more time than needed, for example 180 seconds. While it hasn't passed, the liveness and readiness probes wait. So Kubernetes doesn't kill a container that is only slow.

A long delay on the liveness probe would also help at the start. But the startup probe ends as soon as the app is ready, and after that the liveness probe can be strict. A frozen app is then found quickly. I'd also ask why it needs 2 minutes. When traffic jumps, new copies come 2 minutes too late.

</details>


## Say it in an interview

**1. "Why AKS and not Container Apps?"**

> "I ask two questions. Do we need the Kubernetes API itself, for example an operator, a DaemonSet or our own mesh? And do we have people who run a cluster? I want two yeses. With eleven HTTP services and two platform engineers, I take Container Apps. It scales by events, goes to zero and has traffic split for releases. With AKS, we'd also own versions, node images and add-ons. A new Kubernetes version comes about every four months. I'd change my mind when a product needs an operator, or when we have many teams and a real platform group. The images could move, only the settings around them would be new."

Put your own example here: a system where you chose the simpler platform, or where you really needed Kubernetes.

**2. "ECS or EKS on AWS?"**

> "If the team doesn't need Kubernetes, I choose ECS with Fargate. There is no cluster version to upgrade, and IAM, load balancer and logs fit directly. EKS is right when we already have Kubernetes knowledge, Helm charts or operators, or when we run on more than one cloud. Then I'd start with Auto Mode, because AWS manages the nodes. I also plan the network early, because on EKS each pod usually takes a real address of the VPC. The price isn't only the cluster fee. It's the hours for upgrades and add-ons. If nobody can give these hours, EKS is the wrong choice."

Put your own example here: how your team shared the work between platform and developers.

**3. "Traffic jumps, and pods stay Pending. What happens?"**

> "Pods and nodes scale separately. The autoscaler for pods saw high CPU and asked for more copies. But the nodes have no free requests, so the new pods wait. Now the node autoscaler must start machines, and that takes minutes. First I read the events of a waiting pod, because it can also be a taint, a zone or a full subnet. If it's really room, I add nodes. For the next time, I keep some spare room, raise the minimum before planned sales and check if our requests are too high. Many teams reserve a full core and use a tenth of it."

Put your own example here: an incident where the first alarm wasn't the real cause.

## Check your understanding

**1. A payment API restarts every 90 seconds after a release. The log shows a normal start that needs 100 seconds. What is wrong?**

<details><summary>Answer</summary>

The liveness probe asks too early and kills the container before it's ready. Add a startup probe that allows, for example, 180 seconds. Then find out why the start got slower.

</details>

**2. The team wants a cluster for each of 11 services, "to be independent". What do you suggest?**

<details><summary>Answer</summary>

One production cluster with a namespace for each team, quotas, roles and network policies. Independence comes from separate pipelines and databases, not from eleven clusters. Separate clusters fit for test and production, or for a hard security border.

</details>

**3. A worker reads a queue. CPU is at 5%, but 80,000 messages wait. The HPA uses CPU. What happens?**

<details><summary>Answer</summary>

Nothing. The worker waits for the database or network, so CPU stays low. Scale on the queue length with KEDA. Set a maximum that the database can carry.

</details>

**4. Three copies of the stock service run, and all three are on one node. The node dies. Which setting was missing?**

<details><summary>Answer</summary>

Topology spread constraints or pod anti-affinity. They tell the scheduler to use different nodes and zones. A disruption budget wouldn't help here. It protects against planned work, not against a dead machine.

</details>

**5. A vendor sells a fraud detection product only as a Kubernetes operator. Today everything runs on Container Apps. What now?**

<details><summary>Answer</summary>

Don't move all services. First ask for a hosted version of the product. If there isn't one, run a small AKS Automatic cluster only for it, and count the yearly work. Kubernetes for one product is fine, if somebody owns it.

</details>

## Key takeaways

- Kubernetes needs **two yeses**: a need for its API, and people who run it.
- You describe a wanted state. Controllers repair the difference all the time.
- **Pods and nodes scale separately.** `Pending` usually means no free requests.
- Startup: wait. Readiness: no traffic. Liveness: restart. Never check the database in liveness.
- One dead node can cost about 6 minutes until all copies are back. So spread them.
- AKS and EKS are close. Addresses, identity and the Spot warning are the main differences.

## What next?

- [Container Apps](#why-container-apps): the simpler rival in depth
- [Docker](#why-docker): what is inside the pod
- [AKS or Container Apps in twelve points](#k8s-aks-vs-aca): a longer comparison
- [Staying up](#why-recovery): zones, regions and what a failure costs

## Sources

- Microsoft Learn, [AKS pricing tiers](https://learn.microsoft.com/en-us/azure/aks/free-standard-pricing-tiers): 99.95% and 99.9%, 5,000 nodes, long-term support
- Microsoft Learn, [AKS Automatic](https://learn.microsoft.com/en-us/azure/aks/intro-aks-automatic): managed nodes, pod readiness promise
- Microsoft Learn, [Supported Kubernetes versions](https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions) and [upgrade a cluster](https://learn.microsoft.com/en-us/azure/aks/upgrade-cluster): three versions, one step at a time, surge, June 2027
- Microsoft Learn, [Managed NGINX and its end](https://learn.microsoft.com/en-us/azure/aks/app-routing): March and November 2026, Gateway API
- Microsoft Learn, [CNI Overlay](https://learn.microsoft.com/en-us/azure/aks/concepts-network-azure-cni-overlay), [kubenet](https://learn.microsoft.com/en-us/azure/aks/configure-kubenet), [system pools](https://learn.microsoft.com/en-us/azure/aks/use-system-pools), [private clusters](https://learn.microsoft.com/en-us/azure/aks/private-clusters), [Spot pools](https://learn.microsoft.com/en-us/azure/aks/spot-node-pool)
- Microsoft Learn, [Node auto-provisioning](https://learn.microsoft.com/en-us/azure/aks/node-auto-provisioning) and [Spot VMs](https://learn.microsoft.com/en-us/azure/virtual-machines/spot-vms): Karpenter, up to 30 seconds of warning
- Microsoft Learn, [Scaling in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/scale-app) and [Choose a container service](https://learn.microsoft.com/en-us/azure/architecture/guide/choose-azure-container-service)
- Kubernetes, [HPA](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/): formula, 15 seconds, 5 minutes
- Kubernetes, [Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/), [probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/), [pod lifecycle](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/), [Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/), [Secrets](https://kubernetes.io/docs/concepts/configuration/secret/)
- Kubernetes, [taints and the 300 seconds](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/) and [controller manager](https://kubernetes.io/docs/reference/command-line-tools-reference/kube-controller-manager/): 50 seconds until a node counts as lost
- AWS, [EKS versions](https://docs.aws.amazon.com/eks/latest/userguide/kubernetes-versions.html), [EKS resilience](https://docs.aws.amazon.com/eks/latest/userguide/disaster-recovery-resiliency.html), [EKS service level](https://aws.amazon.com/eks/sla/), [EKS cluster size](https://docs.aws.amazon.com/eks/latest/best-practices/scalability.html), [Fargate for pods](https://docs.aws.amazon.com/eks/latest/userguide/fargate.html), [Auto Mode](https://docs.aws.amazon.com/eks/latest/userguide/automode.html), [Pod Identity](https://docs.aws.amazon.com/eks/latest/userguide/pod-identities.html)
- AWS, [Spot interruption notice](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html): two minutes
- The numbers of Mango Basket are numbers of the story.
