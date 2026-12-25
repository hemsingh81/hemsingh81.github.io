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

**What is the desired state in Kubernetes?**
<details><summary>Answer</summary>

The desired state is what you want to run, written down in a manifest, for example three copies of version 1.8. Kubernetes compares it with the real state again and again, and repairs each difference.

The wish is stored in etcd, the database of the cluster. Controllers do the repair. If one of three pods dies, the controller sees two and creates a new one. So I don't start pods by hand. I change the manifest, and the cluster follows.

The limit: Kubernetes trusts the wish, also when it's wrong. If the image has a bug, it keeps three broken copies alive.

*Also asked as: "What is the desired state?"*

</details>

**What happens if a Kubernetes pod crashes?**
<details><summary>Answer</summary>

The kubelet, the agent on the node, starts the crashed container again in the same pod. If the whole pod or its node is gone, the Deployment creates a new pod, often on another node.

While the container is down, the Service sends it no traffic, and the other copies do the work. If it crashes again and again, the kubelet waits longer before each start, by default up to five minutes. This state is called CrashLoopBackOff.

The limit: a restart doesn't repair a bug or a missing setting. I read `kubectl logs --previous` to find the reason. And a pod without a Deployment isn't replaced when its node dies.

*Also asked as: "What happens if a Pod crashes?"*

</details>

**Pod, Deployment and Service: what is the difference?**

<details><summary>Answer</summary>

A pod is one running copy. It can disappear at any time and comes back with another address. A Deployment keeps the wanted number of copies and changes the version. A Service is a fixed name and address in front of these copies. It sends requests only to pods that are ready.

</details>

**What is a Kubernetes Deployment?**
<details><summary>Answer</summary>

A Deployment is the Kubernetes object that keeps a wanted number of equal pods running. It also replaces them step by step when a new version comes, and it can go back to the old one.

I write how many copies I want and which image they use. The Deployment creates a ReplicaSet, and this one watches the number of pods. If a pod or its node dies, a new pod starts. For a new image, a second ReplicaSet grows while the old one gets smaller.

The limit: all copies are the same and have no fixed name or disk. A database cluster needs a StatefulSet.

*Also asked as: "What is Kubernetes Deployment?" · "What is a Deployment in Kubernetes?" · "What is a Deployment?"*

</details>

**What is a Kubernetes Service, and why do you need it?**
<details><summary>Answer</summary>

A Kubernetes Service is a fixed name and address in front of a group of pods. You need it because pods come and go, and each new pod gets another IP address.

The Service finds its pods by their labels. It spreads the calls over the pods that are ready, and other pods just call a name such as `http://stock`. The type ClusterIP works only inside the cluster. The type LoadBalancer gives an address for calls from outside.

The limit: a Service works with addresses and ports, and knows nothing about web paths. To choose by host or path, I put an Ingress or the Gateway API in front.

*Also asked as: "What is a Kubernetes Service?" · "What is Kubernetes Service?" · "Why do we need a Kubernetes Service?"*

</details>

**Deployment, StatefulSet or DaemonSet?**

<details><summary>Answer</summary>

Deployment for copies that are all the same, such as an API. StatefulSet if each copy needs a fixed name, a fixed order and its own disk, such as a search or database cluster. DaemonSet for one pod on each node, such as a log agent. When a new node joins, it gets this pod automatically.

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

**Where do you keep application configuration in Kubernetes?**
<details><summary>Answer</summary>

Normal settings go into a ConfigMap outside the image, and passwords stay in a vault such as Key Vault or Secrets Manager. So the same image runs in test and in production, and only the settings differ.

The pod gets the values as environment variables or as a mounted file. When many services share settings, Azure App Configuration keeps them in one central place. The manifests live in Git, so each change has a review and a history.

The limit: environment variables are read only at the start. If a ConfigMap changes, I restart the Deployment, or the app reads the mounted file again.

*Also asked as: "Where would you keep application configuration?"*

</details>

**What is a Kubernetes namespace, and why use one?**
<details><summary>Answer</summary>

A namespace is a named area inside a Kubernetes cluster that groups the objects of one team or one app. I use it to give each team its own rights, limits and network rules in a shared cluster.

Names must be unique only inside a namespace, so two teams can both have a service called `api`. Roles say who may change what in it. A quota limits its CPU and memory, so one team can't take everything.

The limit: a namespace isn't a strong wall. Pods of different namespaces can share a node, and they can talk to each other until a network policy forbids it. So production gets its own cluster.

*Also asked as: "What is Kubernetes Namespace?" · "Why use namespaces?"*

</details>

**What is a node pool in AKS?**
<details><summary>Answer</summary>

A node pool is a group of virtual machines of the same kind in an AKS cluster. Each pool scales alone, so one cluster can have different machines for different work.

A system pool runs the parts that the cluster itself needs, such as its DNS. User pools run my apps. I add a pool for a special need, for example GPU machines, Windows or cheap Spot nodes. Taints and labels decide which pods go there. On EKS, it's called a node group.

The limit: every pool needs its own spare room and upgrades. So I start with one system pool and one user pool, not with ten.

</details>

**What is Kubernetes, and why do we need it?**
<details><summary>Answer</summary>

Kubernetes runs containers on many machines. I tell it what I want, for example three copies of the order API, and it keeps it that way.

With two containers on one server, nobody needs it. With fifty on ten servers, somebody must place them, restart the dead ones and find room for new ones. Kubernetes does that all day. It also gives services a fixed name, changes versions step by step and adds copies when the load grows.

The price is a system that a team must learn and look after. So for a few services I take Container Apps or App Service.

*Also asked as: "What is Kubernetes and why do we need it?" · "Why do we need Kubernetes?" · "Why use Kubernetes and not simply run Docker containers?"*

</details>

**Why would you choose AKS and not App Service?**
<details><summary>Answer</summary>

I choose AKS when many containers must run, scale and work together, and when we need the control of Kubernetes itself. App Service is made for single web apps, and it hides everything below them.

AKS gives me things that App Service doesn't have: operators, an agent on each node, different node types and network rules between services. It also places the containers on the machines by itself.

The price is work. Somebody must plan versions, nodes and add-ons. For one website or API, I'd stay with App Service. And before I take AKS, I ask if Container Apps is already enough.

*Also asked as: "AKS instead of Azure App Service: why choose it?"*

</details>

### Traffic and network

**How does traffic from the internet reach a pod?**

<details><summary>Answer</summary>

DNS, then Front Door or CloudFront with WAF. Then a load balancer on layer 7, for example Application Gateway for Containers or an ALB. It follows a Gateway or Ingress rule to a Service, and from there to a ready pod. Don't give each service its own public load balancer. One way in is easier to protect and cheaper.

</details>

**Service or Ingress? And why does everybody talk about the Gateway API?**

<details><summary>Answer</summary>

A Service connects to a group of pods, mostly inside the cluster. An Ingress brings HTTP from outside and chooses by host and path. The Gateway API is the newer standard. It can split traffic by weight and separates the work of platform team and app team. The Ingress API gets no new features. The Ingress NGINX project ended in March 2026, and support in the AKS add-on ran until November 2026.

*Also asked as: "What is the difference between a Kubernetes Service and an Ingress?" · "What is the difference between Service and Ingress?"*

</details>

**Blue-green or canary deployment in AKS?**
<details><summary>Answer</summary>

Blue-green has two complete versions, and all users change at one moment. Canary gives the new version a small part of the traffic first, for example 5%, and then more.

In AKS, blue-green can be two Deployments behind one Service. I test the green one, then change the label in the Service. The way back is the same change again. For canary, a gateway or a service mesh splits the traffic by weight, and a tool such as Argo Rollouts can raise it step by step.

I take blue-green for a fast and simple switch. I take canary when an error is expensive and there's enough traffic to compare. The price of blue-green is double the pods for a while. In both, the database must work with the old and the new version.

*Also asked as: "Blue-Green vs Canary deployment in AKS?" · "What is the difference between blue-green and canary deployment in Kubernetes?"*

</details>

**What is Kubernetes Ingress?**
<details><summary>Answer</summary>

Kubernetes Ingress is a set of rules that brings HTTP traffic from outside to the right Service in the cluster. It chooses by host name and path, for example `/api/orders` to the order service.

The rules alone do nothing. An ingress controller must run in the cluster, read them and do the work, for example the AWS Load Balancer Controller. One entry then serves many services, and the TLS certificates sit in one place.

The limit: Ingress is only for HTTP and HTTPS, and it gets no new features. For new clusters, I take the Gateway API. It can also split traffic by weight.

*Also asked as: "What is Ingress?"*

</details>

**How does Kubernetes decide if a pod can receive traffic?**
<details><summary>Answer</summary>

The readiness probe decides: a pod receives traffic from a Service only when this probe passes. If it fails, Kubernetes takes the pod out of the Service, but doesn't restart it.

So a new pod gets no customers before it's really ready. When the probe passes again, the calls come back by themselves. The liveness probe has another job: it restarts a frozen container. I see the state in `kubectl get pods`, in the column READY.

The limit: without a readiness probe, a pod counts as ready as soon as its containers run. Then customers can reach an app that hasn't finished its start.

*Also asked as: "Can this Pod receive traffic?" · "Does readiness mean that the pod may receive traffic?"*

</details>

**How do microservices in AKS talk to each other inside the cluster?**

<details><summary>Answer</summary>

By the DNS name of a Service, for example `http://stock.orders`. Never by a pod address, because it changes. If the caller doesn't need the answer now, use Service Bus or SQS instead. Each direct call needs a timeout, a small number of retries and a circuit breaker. gRPC keeps connections open, so a normal Service doesn't spread its calls evenly.

*Also asked as: "How does Kubernetes enable reliable communication when pod IP addresses are changing?" · "Reliable communication between frontend and backend pods in Kubernetes, despite changing pod IPs: how?"*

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

*Also asked as: "What is an AKS private cluster?"*

</details>

**How do you design the network for AKS?**
<details><summary>Answer</summary>

I start with Azure CNI Overlay, a private API server, one way in and one controlled way out. Inside the cluster, network policies first close everything and then open only the needed ways.

Overlay gives pods their own address space, so the cluster uses few addresses of the VNet. I still plan the node subnet for the biggest size and for upgrades. Traffic comes in through Front Door with WAF and then a gateway. It goes out through a NAT gateway or a firewall with a known address. Databases and the registry get private endpoints.

What decides first: must other systems call pods directly by IP? Then I need Azure CNI Pod Subnet and many more addresses.

*Also asked as: "How would you design AKS networking?"*

</details>

**What is the AWS VPC CNI plugin?**
<details><summary>Answer</summary>

The AWS VPC CNI is the network plugin of EKS that gives each pod a real IP address from your VPC. It attaches network interfaces to the nodes and hands their addresses to the pods.

So a pod can talk to other systems in the VPC, such as a database, like any normal server. There's no extra network layer between them. The plugin runs on each EC2 node. With EKS Auto Mode, you don't install it yourself.

The limit is the number of addresses. 500 pods take 500 addresses, and each machine type carries only a certain number. So I plan large subnets, or give the nodes whole blocks of addresses.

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

**How does AKS handle autoscaling?**
<details><summary>Answer</summary>

AKS scales on two levels: pods and nodes. The HPA or KEDA changes the number of pods, and the cluster autoscaler or node auto-provisioning changes the number of nodes.

The HPA follows CPU, memory or another metric. KEDA follows events, such as the length of a queue, and can go down to zero. If new pods find no room, they wait as Pending, and that brings a new node. Node auto-provisioning uses Karpenter and also chooses the machine size.

The limit: new nodes need minutes, so a sudden peak needs spare room. And without CPU requests in the pod, scaling by CPU percent doesn't work.

</details>

**What happens when the cluster has no capacity for new pods?**
<details><summary>Answer</summary>

The new pods stay in the state Pending, and the running pods go on working. A node autoscaler, such as the cluster autoscaler or Karpenter, sees them and adds a node where they fit.

The scheduler counts the requests of the pods, not the real CPU use. So a cluster can count as full while its machines have little to do. Without a node autoscaler, the pods wait until somebody adds nodes or other pods leave.

The limit: a new machine needs minutes, and a quota or a full subnet can stop it. For a planned peak, I raise the minimum before. Important pods get a higher priority, so less important ones leave first.

*Also asked as: "No capacity for new Pods: what happens?"*

</details>

**A workload suddenly grows from 20 to 500 pods. How do you handle it?**
<details><summary>Answer</summary>

Two scalers must work together: HPA or KEDA adds the pods, and the cluster autoscaler or Karpenter adds the nodes. New nodes need minutes, so I keep spare room and raise the minimum before a planned peak.

Then I check what can stop the growth. The cloud account needs enough quota for machines, and the subnet needs enough addresses, above all on EKS. Small images make the start quicker. With half a CPU for each pod, 500 pods need about 36 nodes with 8 CPUs.

The limit is usually behind the pods. 500 pods with 20 connections each are 10,000 connections for the database. So I set a maximum and put slow work in a queue.

*Also asked as: "How to handle a workload that scales suddenly to 500 Pods from 20?"*

</details>

**What if you set no requests, or limits that are too low?**

<details><summary>Answer</summary>

Without requests, the scheduler thinks the pod needs nothing. It puts too many on one node, and they hurt each other. If memory goes above its limit, the container is killed. If CPU goes above its limit, it's slowed down, and requests get slow without an error. I always set requests and a memory limit. A CPU limit only with a good reason.

</details>

**How do you configure CPU and memory requests and limits in Kubernetes?**
<details><summary>Answer</summary>

I set them for each container in the manifest, under `resources`. The request is what the pod reserves, and the limit is the most that the container may use.

For example, an API gets a request of `500m` CPU, which is half a core, and `512Mi` of memory. The scheduler uses the requests to find a node. Above the memory limit, the container is killed. Above the CPU limit, it only gets slower.

The values come from real measurements, not from a guess. I always set both requests and a memory limit. A CPU limit can slow an app while the machine is idle, so I set it only with a good reason.

*Also asked as: "How do you set CPU/Memory requests and limits?"*

</details>

**How do you handle long work, for example a report of 40 minutes?**

<details><summary>Answer</summary>

Not in the web request. The API writes a message, answers 202 and gives a status address. A worker or a Kubernetes Job does the work. KEDA can start one Job per message. The Job saves its progress, because a node can disappear. A long worker pod also needs a longer stop time than 30 seconds.

</details>

### Staying up and safe

**How do you make AKS or EKS highly available?**

<details><summary>Answer</summary>

Nodes in three zones, and at least three copies of each important service. Topology spread rules put the copies on different zones and nodes. Readiness probes and a disruption budget protect releases and upgrades. The database and the registry must cover zones too. Then test: drain all nodes of one zone at midday and watch the error rate.

*Also asked as: "Highly available Kubernetes application on AWS: how would you design it?"*

</details>

**What happens if an AKS node goes down?**
<details><summary>Answer</summary>

The pods on this node are lost, and the copies on other nodes must do the work. Kubernetes marks the node as not ready after about 50 seconds, and replaces its pods after about five more minutes.

As soon as the node counts as not ready, the Service sends no more calls to its pods. AKS also tries to repair a sick node by itself. On EKS, a managed node group replaces a lost EC2 machine with a new one. So the danger is an app with only one copy, or with all copies on one node.

I prevent that with at least three copies and spread rules over nodes and zones. The other nodes need spare room, or the new pods stay Pending.

*Also asked as: "An EC2 node that runs Kubernetes pods fails. What happens?" · "If an EC2 node running Kubernetes Pods fails, what happens?"*

</details>

**One microservice takes down the others. How do you prevent this?**
<details><summary>Answer</summary>

Each call gets a short timeout and a circuit breaker, so a sick service can't block its callers. Each service also gets its own CPU and memory limits, so it can't take the resources of the others.

The usual cause is waiting. Callers wait for the slow service until all their connections are used, and then they fail too. A small, separate pool of connections for each target stops this. That's the bulkhead pattern. Work that needs no answer at once goes through a queue.

The limit: retries can make it worse, so I allow only a few with growing waits. A shared database is another weak point, so each service has its own.

*Also asked as: "How to prevent one microservice from taking down other microservices?"*

</details>

**And if the whole region fails?**

<details><summary>Answer</summary>

A cluster lives in one region. So I build a second cluster from the same code, with GitOps or a pipeline. Images are copied to the second region. Front Door or Route 53 moves the users. The cluster is the easy part. The data decides how much we lose. See [Staying up](#why-recovery).

*Also asked as: "How would you design AKS for disaster recovery?"*

</details>

**How do you upgrade with little downtime?**

<details><summary>Answer</summary>

Read the notes and check for removed APIs. Upgrade test first. Then the control plane, then one node pool after the other. AKS adds extra nodes (surge), empties an old node and removes it. Microsoft suggests 33% surge for production. Disruption budgets keep enough pods alive. For large jumps, build a new cluster and move the traffic. From June 2027, AKS upgrades clusters on unsupported versions by itself.

</details>

**How does a rolling update work in Kubernetes?**
<details><summary>Answer</summary>

Kubernetes starts a few pods of the new version, waits until they're ready, and then removes a few old ones. It repeats this until all pods run the new version, so customers see no break.

Two settings give the speed. `maxSurge` says how many extra pods may start, and `maxUnavailable` says how many may be missing. Both are 25% by default. For an API, I set `maxUnavailable` to 0. The readiness probe is the signal for the next step.

The limit: for some minutes, both versions serve customers. So the API and the database must fit both.

</details>

**How do you deploy .NET microservices to EKS without downtime?**
<details><summary>Answer</summary>

I use a rolling update: new pods start first, and old ones stop only when the new ones are ready. The readiness probe must check the app well, and the .NET app must finish its open requests before it ends.

On EKS, two details decide. Pod readiness gates let Kubernetes wait until the load balancer also sees the new pod as healthy. A short wait before the stop gives everybody time to send no new requests to the old pod. For risky changes, I add a canary with a small share of the traffic.

The limit is the database. Each change must work with the old and the new version.

*Also asked as: "Zero downtime for .NET microservices on EKS: how would you deploy?"*

</details>

**What happens if the new Kubernetes deployment is broken?**
<details><summary>Answer</summary>

With a readiness probe, the rolling update stops. The new pods never become ready, so the old pods keep serving the customers, and `kubectl rollout undo` brings the previous version back.

Kubernetes doesn't go back by itself. After ten minutes without progress, it only marks the rollout as failed. So my pipeline waits for `kubectl rollout status` and starts the way back when it fails.

The limit: the probe sees only a version that doesn't start or answer. A wrong price looks healthy. For such bugs, I use a canary and compare the numbers of both versions.

*Also asked as: "What happens if the new deployment is broken?"*

</details>

**How do you roll back a Kubernetes deployment after a critical bug?**
<details><summary>Answer</summary>

I run `kubectl rollout undo` for the Deployment, and Kubernetes brings back the previous version with a rolling update. Then I check `kubectl rollout status`, the error rate and one real customer action.

If I need an older version, `kubectl rollout history` shows the list, and I name the number. By default, Kubernetes keeps ten old ones. If a tool copies the state from Git, I take the change back in Git. Otherwise the tool brings the bug back.

The limit is data. The rollback changes only the pods, not the database. If the new version changed a table, the old code must still understand it.

*Also asked as: "Critical bug in your new release: how would you roll back the deployment?"*

</details>

**How do you secure a cluster?**

<details><summary>Answer</summary>

Who may enter: Entra ID or IAM plus Kubernetes RBAC, and a private API server. What may run: signed images from our registry, not as root. What may talk: network policies. How pods sign in: workload identity, no keys. Secrets come from Key Vault or Secrets Manager. Then patched nodes, and Defender for Containers or GuardDuty for alarms. More in [cluster security](#k8s-security).

</details>

**How do you secure a Kubernetes application on AWS?**
<details><summary>Answer</summary>

On EKS, each pod gets its own IAM role through EKS Pod Identity, so no keys are in the cluster. Nodes sit in private subnets, network policies limit the traffic, and only the load balancer with WAF is public.

People sign in with IAM and get small Kubernetes roles. The API server is private or open only for known addresses. Passwords stay in Secrets Manager. Images come from ECR, are scanned at the push and don't run as root. GuardDuty watches for strange behaviour.

The limit: AWS looks after the control plane. With normal node groups, I start the updates of nodes and versions myself, and an old version loses its standard support.

</details>

**How does a pod in AKS access Azure resources securely?**
<details><summary>Answer</summary>

The pod signs in with Microsoft Entra Workload ID, so no password or key is stored in the cluster. The identity gets only the roles it needs, and private endpoints keep the traffic off the internet.

It works like this. The pod uses a Kubernetes service account that is linked to a managed identity. Entra ID trusts the token of this account and gives back a token for Azure. In .NET, `DefaultAzureCredential` does this for me. Each app gets its own identity, not one for the whole cluster.

The limit: some old systems accept only passwords. Those go to Key Vault, and the pod reads them with the same identity.

*Also asked as: "How do you access Azure resources securely from AKS?"*

</details>

**Should passwords be in the Docker image? And how does a pod read from Key Vault?**

<details><summary>Answer</summary>

Never in the image. Everybody who can pull it can read all layers. The pod gets a service account that is linked to a managed identity. With it, the app asks Key Vault directly. Or a driver mounts the secret as a file. On EKS, it's Pod Identity and Secrets Manager. So there is no first password that you'd have to hide.

</details>

**How do you manage Secrets securely in Kubernetes?**
<details><summary>Answer</summary>

The real secrets stay in a vault, such as Key Vault or AWS Secrets Manager, and the pod reads them with its workload identity. A Kubernetes Secret alone is only encoded, so everybody with read rights sees the value.

The app asks the vault directly, or a driver mounts the secret as a file. If Secrets stay in the cluster, I give read rights to few people and apps. I also encrypt them with a key of my own, and I never put them in Git or in an image.

What decides is the day when a password changes. With a vault, I change it in one place. But the app must read the new value, or the pod needs a restart.

</details>

**A pod restarts again and again. Which kubectl commands do you use?**

<details><summary>Answer</summary>

First `kubectl get pods` for the state and the number of restarts. Then `kubectl describe pod` for events and the exit code. Code 137 often means that the memory limit was reached. `kubectl logs --previous` shows the last words of the dead container. Then `kubectl get events` and the time of the last release. The usual causes are a missing setting, a wrong secret, too little memory or a strict liveness probe.

</details>

**A pod is stuck in Pending. What do you check?**
<details><summary>Answer</summary>

I run `kubectl describe pod` and read the events, because the scheduler writes there why no node fits. Usually, no node has enough free CPU or memory for the requests of the pod.

Then I check the other reasons in order. A taint keeps the pod away, or a node selector asks for a label that no node has. A volume waits for its disk, or the disk is in another zone. The node autoscaler is at its maximum, or the subnet has no free addresses for new nodes.

The repair follows the reason: lower requests that are too high, add nodes or correct the label. The app's logs don't help here, because the container hasn't started yet.

*Also asked as: "Pending state: what would you check when a pod is stuck?"*

</details>

**How do you troubleshoot a pod in Pending or CrashLoopBackOff?**
<details><summary>Answer</summary>

I start with `kubectl describe pod`, because its events name the reason. Pending means that no node can take the pod, and CrashLoopBackOff means that the container starts and dies again and again.

For Pending, I check requests, taints, labels and volumes, and if the cluster may add nodes. For CrashLoopBackOff, I read `kubectl logs --previous` and the exit code. Code 137 often means too little memory. Other usual causes are a missing setting, a wrong secret or a liveness probe that asks too early.

If it began with a release, I roll back first and search later. One question decides the way: did the container ever start?

*Also asked as: "Pod stuck in CrashLoopBackOff or Pending: how would you troubleshoot it?"*

</details>

**What is kubectl, and which commands help with troubleshooting?**
<details><summary>Answer</summary>

`kubectl` is the command line tool that talks to the API server of a Kubernetes cluster. For troubleshooting, I use `get` for the state, `describe` for the events and `logs` for the messages of the app.

I go from wide to narrow. `kubectl get pods` shows which pod isn't ready. `kubectl describe pod` shows why, for example a failed probe. `kubectl logs --previous` shows the last messages of a crashed container. With `kubectl exec`, I look around inside a running one.

The limit: a repair by hand is lost with the next release. So I change the manifest in Git, not the pod.

*Also asked as: "How do you use kubectl for troubleshooting?"*

</details>

**Is my Kubernetes healthy? What do you monitor?**

<details><summary>Answer</summary>

Four levels. The user: error rate and slow requests. The pods: restarts, ready copies against wanted copies, memory near the limit. The nodes: free requests, disk, nodes that aren't ready. The cluster: `Pending` pods, HPA at its maximum, days until the version loses support. On Azure, managed Prometheus and Container insights collect this.

</details>

**How do you monitor AKS?**
<details><summary>Answer</summary>

I collect metrics with managed Prometheus from Azure Monitor and logs with Container insights, and I show them in Grafana. The first alerts are on what users feel: error rate and slow answers.

Below that, I watch pods that restart or stay Pending, nodes that aren't ready, and memory near its limit. Application Insights follows one request through all services. The logs of the control plane are a separate switch, the diagnostic settings of the cluster.

The limit is cost, because logs grow quickly. So I keep errors and important events, and drop noisy lines. On AKS Automatic, metrics and container logs are on by default.

*Also asked as: "How would you monitor AKS?"*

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
