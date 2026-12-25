---
title: Chapter 11 · When AKS beats Azure Container Apps, and when it doesn't
track: Kubernetes and AKS
date: 2026-12-02
summary: Vikram's month-10 debate turned into rules. It covers what Azure Container Apps really is inside (managed Kubernetes with KEDA, Envoy and Dapr, workload profiles, Consumption and Dedicated plans), twelve points where AKS and ACA differ, an illustrative cost crossover, a decision playbook with real examples, and how CloudCart runs both platforms side by side on one VNet, one registry, one identity model and one Git repository.
---

Five developers have eight weeks to launch something new. Eleven days are already gone, and they're still waiting for a name in the cluster. Is the cluster too big for them, or are they too impatient for the cluster? After this page, you can say for each workload whether AKS or Azure Container Apps fits, and write the reason in one line.

## Learning objectives

After reading this page, you'll be able to:

- Explain what Container Apps hides from you.
- List the hard needs that require AKS.
- Compare the two platforms on cost, control and effort.
- Write simple rules that a team lead can follow.
- Run both platforms on one shared foundation.

## In short

Azure Container Apps (ACA) **is** Kubernetes. Microsoft runs it for you. The parts most teams never touch are removed. Three open-source projects are added:

- **KEDA** for scaling.
- **Envoy** for ingress (traffic coming in).
- **Dapr** for optional building blocks for apps made of many services.

AKS is Kubernetes where you have full control: the API, the nodes (servers), the network, the add-ons and the upgrades.

So the question is never "Kubernetes or not". It is **"how much of Kubernetes do you need to see, and who pays to look after it?"**

- **ACA wins** in these cases:
  - A team wants to ship HTTP services that keep no state, event-driven workers and jobs.
  - Traffic has sudden peaks, or is idle at night.
  - The team has no Kubernetes skills and does not want to learn them.
  - The platform team is the slow point.
- **AKS wins** when you need something ACA hides:
  - CRDs (your own Kubernetes object types) and operators.
  - DaemonSets (one pod on every node).
  - Privileged or host-level access.
  - Block storage for StatefulSets, or Windows containers.
  - Detailed network policy and eBPF tools, or a service mesh you control.
  - Very large steady fleets, where packing nodes tightly is cheaper than per-second billing.
- **Most organisations of CloudCart's size run both.** The trick is to share everything *around* the compute. This means the VNet, the registry, the identity model, Key Vault, the Git repository and the monitoring backend. Then moving a workload is only a change of deployment target. It is not a project to rebuild the platform.

Key facts to remember:

- ACA environments use a **workload profiles** model. It has a serverless **Consumption** profile and **Dedicated** profiles. Dedicated means reserved VM capacity of a size you choose, including GPU profiles. Limits per replica, per app and per environment change often: **check the current docs** before you quote any of them.
- ACA **serverless GPUs** (A100 and T4, scale to zero, per-second billing) became generally available (GA) in March 2025 on Consumption GPU profiles. You must add Dedicated GPU profiles when you create the environment.
- On AKS, CloudCart runs Kubernetes 1.37 on the **Standard** tier. It has Azure CNI Overlay powered by Cilium, NAP, the KEDA add-on (2.20.2 on 1.37), Workload Identity, Gateway API through app routing on Istio, and Flux v2.
- CloudCart's final rule is very short. **Start on ACA unless a hard requirement says AKS. Move up to AKS when a hard requirement appears. Never move for fashion.**

> 🔗 **Deep dive:** the Services track covers the basics of choosing compute. It has the full comparison table across App Service, Functions, Container Apps and AKS. See [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment), [4. Azure Kubernetes Service (AKS): owning the building](#services-compute/h-4-azure-kubernetes-service-aks-owning-the-building) and [Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see). This chapter assumes you have read them. It goes one level deeper: what ACA does inside, where each platform's limits are, and how to run both without building two platforms.

## Words you need

| Word | Simple meaning |
|---|---|
| Cluster | A group of servers that run your containers together |
| Node | One server in the cluster |
| Pod / replica | One running copy of your app |
| Namespace | A named area inside a cluster for one team or app |
| Control plane | The part of Kubernetes that makes the decisions |
| CRD | A new object type that you add to Kubernetes |
| DaemonSet | A rule that runs one pod on every node |
| StatefulSet | Runs pods that need a fixed name and their own disk |
| Scale to zero | Run no copies when there is no work |
| Cold start | The wait while the first copy starts |
| Environment | The shared boundary that ACA apps live in |
| Revision | A saved version of an ACA app |
| Duty cycle | The share of time a workload is really busy |
| Guardrail | A rule that stops unsafe changes |
| GitOps | Git holds the wanted setup, and a tool applies it |

## The cluster crisis

Nobody in this story is lazy, and nobody is wrong. That's what makes it difficult.

### Month 10, Monday 09:00: the eleven-day namespace

By month 10, CloudCart is proud of its AKS platform. Nine months ago it was one node pool on the Free tier with no SLA (promised uptime). Today `aks-cloudcart-prod-uks` runs about 30 services.

They run on the `system`, `apps` and `batch` pools, plus extra capacity that NAP adds. During flash sales, pods scale from 0 to 500 on the `orders` queue. Everything is deployed through Flux.

Sanjay's security test findings are fixed. Kiran's on-call team has had three quiet weeks in a row.

Then Divya's loyalty squad arrives.

Divya leads the new loyalty squad. It has five developers. All are strong in .NET and React. None has ever written a Kubernetes manifest (a config file). The business gives them a clear and urgent task. They have eight weeks to launch CloudCart Rewards:

- a `loyalty-api` for points balances;
- a `rewards-worker` that reads order events and gives points;
- a `partner-webhooks` receiver for two airline partners;
- a nightly `points-expiry` job.

On Monday of month 10, Divya sends a short message to Vikram, the CTO. You are copied in.

It arrives at 09:04, while you are still reading the weekend's alerts with your first coffee. The subject line is "Eleven days". The platform team's corner is quiet because everyone is busy with tickets.

Divya's squad sits two rows away. A laptop on her desk shows the Container Apps portal with four green ticks. By 09:20 Vikram has replied with one line: "Can we talk about this properly?" That line starts your month.

> **Divya:** "We raised our platform request eleven days ago. We still don't have a namespace in production. I'm not blaming Ritu's team. They have far too much work. But on Friday one of my developers deployed all of Rewards to Container Apps in a test subscription in one afternoon. It scales to zero at night. Why are we waiting in a queue for Kubernetes?"

### What the eleven days were made of

You ask Ritu, the platform team lead, to explain the ticket. She does not argue. She is tired. Her team has four people. A new team needs all of this before its first pod runs in production on AKS:

1. A namespace with labels, a ResourceQuota and a LimitRange.
2. Entra groups and RoleBindings (permission links) for the squad. Developers get `edit` in their own namespace and nothing across the cluster, after Sanjay's month 7 findings.
3. A default-deny NetworkPolicy (block all), plus allow rules to the services they call.
4. A Pod Security Admission label set to `restricted`.
5. A user-assigned managed identity. A federated identity credential for each Kubernetes service account. Data access roles on Service Bus and Cosmos DB.
6. A Key Vault and the Secrets Store CSI `SecretProviderClass`, with rotation turned on.
7. An `HTTPRoute` on the shared Gateway, a DNS record and a certificate.
8. A KEDA `ScaledObject` with a `TriggerAuthentication` that uses Workload Identity.
9. A Flux `Kustomization` and a folder in the GitOps repository, plus a review by the platform team.
10. Dashboards and alert rules in the shared Azure Monitor workspace.

"Which of these can we leave out?" you ask.

Ritu reads the list again, from the top. "None. Each one is there because something went wrong without it."

So every step is correct. Together, they make a queue.

```mermaid
pie title Platform team tickets open in month 10, by type
  "New namespace and onboarding" : 9
  "Network policy changes" : 6
  "Workload Identity and role assignments" : 5
  "Gateway routes and certificates" : 4
  "KEDA scaler tuning" : 3
  "Upgrade and add-on work" : 4
  "Cost and quota questions" : 3
```

*Thirty-four tickets for four people. Most are about setting up new teams, not about running the platform.*

### Tuesday: the counter-argument

Ritu replies to Divya on Tuesday and copies Vikram. Her reply is just as reasonable:

> **Ritu:** "If loyalty goes to Container Apps, we will have two platforms. That means two ways to deploy, two ways to do identity, two sets of dashboards and two on-call runbooks. In six months a third team will want something as simple as Cloud Run, but it will need a CRD, and we will be back here. We spent nine months making AKS boring. Let's fix the setup process, not split the platform."

She also has a list of things her team runs. She does not believe ACA can do them:

- the search index StatefulSet on Premium SSD disks;
- the Cilium network policies with FQDN (domain name) egress rules from ACNS;
- the Fluent Bit DaemonSet that sends audit logs;
- the OpenTelemetry Collector DaemonSet;
- the GPU node pool the data team wants;
- the operators (cert-manager and the Flux controllers).

Manoj, the network engineer, adds one more worry: "Every new environment is a new subnet. I have already run out of subnet space once this year. I am not doing it twice."

### Wednesday: Vikram asks for rules, not a religion

Vikram books a two-hour meeting for Friday. His invitation is clear:

> **Vikram:** "I don't want an AKS team and an ACA team throwing benchmarks at each other. I want a set of rules. A new team lead should be able to use them alone in ten minutes. The rules should say where their workload goes and why. Bring evidence on twelve dimensions. Divya argues for ACA, Ritu argues for AKS. Our new principal architect will chair, and write the rules."

That is you.

```mermaid
timeline
  title Month 10, from complaint to rules
  section Week 1
    Monday : Divya's eleven-day namespace message
    Tuesday : Ritu replies with the two-platform risk
    Wednesday : Vikram asks for rules on twelve dimensions
    Friday : The debate, chaired by you
  section Week 2
    Monday : Loyalty pilot on ACA in the CloudCart VNet
    Thursday : Shared landing zone for ACA agreed with Manoj
  section Week 3
    Tuesday : Rules published as an architecture decision record
    Friday : First graduation review of a borderline workload
  section Week 4
    Wednesday : Rewards live on ACA, core commerce stays on AKS
```

### Friday: the debate

You open the meeting with one slide. It lists the twelve points to compare. It also gives one promise: every claim in the room needs a test, a doc link or an invoice. Then Divya and Ritu speak.

**Divya's case for ACA**, in her words:

- "Rewards is four things that keep no state: an API, a queue worker, a webhook receiver and a nightly job. Container Apps was built for exactly that."
- "`partner-webhooks` gets about 200 calls a day. On AKS it holds two replicas and part of a node all night. On ACA it scales to zero."
- "My developers know containers and health checks. They don't know RoleBindings, PSA labels or what a CRD is, and they should not need to. ACA's revisions, managed certificates, KEDA scaling, managed identity and Key Vault references cover our whole checklist."
- "If we reach a limit, we move. It is the same container image."

**Ritu's case for AKS**:

- "One platform means one set of guardrails. Every control we built after the security test lives in Kubernetes objects. ACA has different controls, and someone must prove they are equal."
- "Per-second billing is great at low volume. At our core volumes, a well-packed node is cheaper. We have proven it."
- "ACA hides the control plane. On the night it fails, we can't use `kubectl describe` to fix it. We raise a ticket."
- "Two platforms mean double the upgrades, security work and on-call work."

Kiran, the on-call lead, then says the thing that ends the argument: "I don't care which platform. I care about what wakes me at 3 a.m. Its logs must be in the same place. Its alerts must look the same. Its runbook must start the same way."

By 11:00 the answer is mostly on the whiteboard. Both are right, about different workloads. The real cost is not two compute platforms. The real cost is two of **everything else**. So you decide that CloudCart will share everything around the compute. Then you write rules for what goes where.

### What the debate found

The evidence from the meeting, in short:

- **The slow point was onboarding (setting up a new team), not Kubernetes.** Nine of the ten setup steps could be templates. Ritu's team made this its own project: a template in the GitOps repository that creates a ready namespace.
- **Rewards had no hard requirement for AKS.** ACA met every Rewards need by itself. It runs inside CloudCart's VNet, pulls from `crcloudcart` and uses managed identities.
- **Core commerce had several hard requirements.** The search StatefulSet, DaemonSets, Cilium FQDN policies, operators and a future GPU workload all meant AKS.
- **Cost depends on duty cycle and scale.** For small services that are mostly idle, ACA's bill was much lower. For the steady catalogue, and for the core services as they grow, well-packed AKS nodes were cheaper for each unit of compute. The `order-worker`, with its sudden peaks, came out about equal. All of these were illustrative estimates, not quotes.
- **The real danger was that the two platforms would slowly become different**, not the platforms themselves. Two identity models, two secret patterns or two deployment pipelines would make every incident harder.

> **Why Container Apps, and not App Service, for Rewards?** Rewards is four small programs with different rhythms. `partner-webhooks` gets about 200 calls a day, and `rewards-worker` follows a queue. Apps in one App Service plan normally scale together, and none follows a queue down to zero. App Service is simpler for one web app, because it takes plain code. **I'd change when** only `loyalty-api` is left and the squad doesn't want to build images. [Duel in detail](#why-container-apps/h-container-apps-or-app-service)

"So who has won?" asks a developer from the loyalty squad, at the door.

"Nobody," says Ritu. "But I have homework. It's a template."

## Under the hood

Divya's laptop shows four green ticks. What stands behind them? Look there first, and then at the things that only AKS lets you see.

### The serviced apartment and the building you own

The Services track compares ACA to a **serviced apartment** and AKS to **owning the building**. Go one step further. A serviced apartment block *has* a boiler room, lifts, wiring and a caretaker.

You just do not get the keys to the boiler room. ACA has a Kubernetes control plane, nodes, a CNI (network plugin), an ingress proxy and an autoscaler. You get a smaller, safer set of controls on top of them. Microsoft's engineers keep the keys to the boiler room.

This idea matters because it corrects two wrong beliefs:

- **Wrong belief one: "ACA isn't real Kubernetes, so it isn't good enough for production."** It runs on Kubernetes parts and well-tested open-source software. ACA removes *your access*, not the engineering below.
- **Wrong belief two: "ACA is just AKS without the hard work."** It is not AKS. You cannot reach its API server, install a CRD, schedule a DaemonSet or choose its CNI. Things you do with `kubectl` on AKS either have an ACA version, or you cannot do them.

**In plain English:** both platforms run Kubernetes. On AKS you get Kubernetes itself. On ACA you get a simpler product built on top of it, and someone else runs the Kubernetes.

A tenant cannot move furniture into the boiler room. But moving a container from ACA to AKS really is easy, because your furniture (your image) has the same shape in both buildings. What does not move is the paperwork: IaC (infrastructure as code), scale rules and ingress settings.

> **Boundary check:** "it is Kubernetes inside" tells you about reliability, not about features. No setting on ACA reaches the hidden cluster, and no support ticket will install a CRD for you.

> **Mini-challenge:** a developer in Divya's squad makes a claim. "ACA is Kubernetes, so I will just `kubectl apply` my Helm chart to it." What happens, and what does he do instead?

<details><summary>Answer</summary>

There is nothing he can reach. There is no kubeconfig and no Kubernetes API to apply to. He must write the chart's intent as ACA's own resources (apps, revisions, scale rules, secrets) in Bicep or Terraform. He deploys them through ARM (Azure's management layer). The container image and probes (health checks) stay the same.

</details>

### What an ACA environment is made of

An ACA **environment** is the boundary. It owns:

- one virtual network connection (your subnet, or one that Microsoft manages);
- one internal DNS zone;
- one place where logs go;
- one ingress layer.

Inside it you create **container apps** and **jobs**. Every change to an app's template creates a **revision** that never changes.

Below this, Microsoft runs Kubernetes clusters that host your environment. You never see them. The parts you use map to open-source components:

| What you configure in ACA | What does the work underneath | The AKS equivalent you'd run yourself |
|---|---|---|
| Ingress (external, internal, TCP), custom domains, managed certificates, traffic weights | **Envoy**, one per environment, run for you | Gateway API on app routing (Istio) or AGC, cert-manager, a Gateway and HTTPRoutes |
| Scale rules (HTTP concurrency, TCP, CPU, memory, Service Bus, Event Hubs, Kafka and more) | **KEDA**, plus an HTTP scaler that can hold requests while a replica starts | KEDA add-on with `ScaledObject` and `TriggerAuthentication`, HPA |
| Dapr enabled on an app, Dapr components on the environment | **Dapr** control plane and sidecars (helper containers), managed | Dapr extension for AKS, which you upgrade and run |
| Finding a service by app name (`http://loyalty-api`) | Internal DNS and Envoy routing | Kubernetes Services and CoreDNS |
| Revisions, labels and traffic splitting | Versioned deployments and weighted Envoy routes | Deployments plus Argo Rollouts or Flagger |
| Jobs: manual, scheduled, event-driven | Workloads that run and then stop. KEDA scales the event-driven ones. | Kubernetes `Job`, `CronJob`, KEDA `ScaledJob` |
| Managed identity on the app | A platform identity endpoint inside the replica | Workload Identity with federated credentials |
| Secrets with Key Vault references | The platform copies the secrets for you | Secrets Store CSI driver with the Key Vault provider |
| Workload profiles | Node pools of one VM family, managed for you | Node pools and NAP |

```mermaid
flowchart TB
  CLIENT["Client or partner"] --> AFD["Azure Front Door"]
  AFD --> ENVOY["Envoy ingress<br/>managed per environment"]
  subgraph ENV["Azure Container Apps environment, in a CloudCart spoke subnet"]
    ENVOY --> LAPI["loyalty-api<br/>revisions with weights"]
    ENVOY --> HOOK["partner-webhooks<br/>min replicas 0"]
    LAPI --> WORK["rewards-worker<br/>no ingress"]
    KEDA["KEDA scalers<br/>HTTP, Service Bus"] -.-> HOOK
    KEDA -.-> WORK
    JOB["points-expiry job<br/>scheduled nightly"]
  end
  WORK --> SB["Service Bus"]
  LAPI --> COSMOS["Azure Cosmos DB"]
  ENV --> LOGS["Log Analytics"]
  ACR["Azure Container Registry"] --> ENV
```

*What Divya's squad sees: apps, revisions, scale rules and a job. What they do not see: nodes, the API server, the CNI, Envoy's configuration and KEDA's operator.*

**In plain English:** an environment is a shared space for your apps: one network, one front door, one place for logs. The apps are tenants inside it.

**The everyday comparison:** a shopping centre. The landlord gives the car park, the entrances, security and the fire alarms (the environment). Each shop (an app) sets up its own unit and has its own opening hours (revisions and scale rules).

But in a shopping centre, walls stop a fire in one shop. In an environment, apps share a subnet and an ingress.

So a change to the environment affects every app at once.

#### Worked example: what Rewards shares, and what it doesn't

| Shared by all four Rewards apps | Separate for each app |
|---|---|
| The subnet `snet-aca-loyalty` and its NSG (network security group, a firewall) | Container image and digest |
| The Envoy ingress and internal DNS | Revisions and traffic weights |
| The Log Analytics destination | Scale rules and replica range |
| Dapr components, if enabled | Managed identity and secrets |

So `rewards-worker` can call `http://loyalty-api` by name, with no DNS work. Both apps appear in the same workspace. It also means that a mistake on the environment (an NSG rule, a full subnet) hits all four apps.

> **Boundary check:** in ACA, the environment is the unit of separation. By default, apps in one environment can reach each other. For example, `rewards-worker` can call `loyalty-api`, and nobody has to open a door for it. Separation inside an environment comes from ingress settings and login checks in the app, not from network policy.

**Edge cases and exceptions:**

- **The subnet size is fixed when you create it.** You cannot resize an environment's subnet later. If it fills up, you need a new environment and a move. So Manoj plans for growth on day one.
- **Internal ingress can still be reached from the VNet.** "Internal" means not public. Any client with a network route to the environment's private IP can try. Limit this with NSGs, IP restrictions or authentication.
- **Environment-level settings affect everything.** Changing the log destination, the VNet configuration or the Dapr components touches every app. Review these changes like cluster-level changes on AKS.

> **Mini-challenge:** the finance squad has an API that matches payments and handles card settlement files. They want to put it in the loyalty environment, "because it's already set up". What is your answer?

<details><summary>Answer</summary>

No. The environment is the trust boundary. The loyalty apps could reach this API on the same internal network.

Card data needs its own trust zone. Use a separate environment (and subnet) with its own NSGs and egress rules, or use AKS with a policy for each pod. Sharing an environment is cheap.

But sharing a trust zone is how one hacked app reaches another.

</details>

### A request's journey, including scale from zero

At 03:12 an airline partner sends a webhook (an HTTP message) to add points. At that time `partner-webhooks` has zero replicas. Here is what happens. Microsoft does not fully document the internal steps. So read the hidden steps as a general picture, not an exact specification.

```mermaid
sequenceDiagram
  autonumber
  participant P as Airline partner
  participant E as Envoy ingress
  participant S as HTTP scaler
  participant K as Hidden Kubernetes
  participant R as partner-webhooks replica
  P->>E: POST /accruals over TLS
  E->>S: request for an app with zero ready replicas
  S->>K: scale the current revision from 0 to 1
  K->>R: schedule, pull image, start container
  R-->>K: startup probe then readiness probe pass
  K-->>E: endpoint for the new replica becomes ready
  E->>R: forward the held request
  R-->>P: 202 Accepted
  Note over P,R: The partner waits for the cold start. Image size and app start-up time dominate it.
  Note over S,K: After the cool-down period with no traffic, the app scales back to zero
```

*Scale to zero is a trade. There is no cost when idle, but the first request after a quiet time waits for the cold start. A partner with a 5-second webhook timeout will notice.*

**The everyday comparison:** a small hotel at night with the lights off and a bell on the desk. The first guest rings, and waits while someone gets dressed and comes down. Every later guest is served at once.

After a long quiet time, the staff go back to bed. And no guest waits all night: Envoy really does hold the request, but only as long as the caller's own timeout allows.

#### Worked example: will the airline partner wait?

Illustrative numbers for the 03:12 webhook:

| Step | Time |
|---|---|
| The scaler sees the held request and asks for a replica | about 1 s |
| Schedule it and pull a 90 MB chiseled (very small) image | about 2 to 4 s |
| .NET starts up and the readiness probe passes | about 1.5 s |
| Total cold start | about 4.5 to 6.5 s |

Partner A times out after 30 seconds and retries. That is fine. Partner B times out after 5 seconds and does not retry one event type. Those events are lost. The code and the platform are the same. The partner's rules decide whether zero replicas is safe.

> **Boundary check:** scale from zero is good for callers that can wait or retry, and for background work. It is the wrong default for anything a user is waiting for.

**Edge cases and exceptions:**

- **The first replica takes all the traffic.** Requests that arrive during the cold start all go to one replica, until the scale rule adds more. So its first seconds are its worst.
- **Health checks can keep an app awake.** An outside monitor that calls `partner-webhooks` every minute means it never reaches zero. You may want that, but it is not free.

> **Mini-challenge:** partner B cannot change its 5-second timeout. What are your two options, and which costs less?

<details><summary>Answer</summary>

Option one: keep at least 1 replica of `partner-webhooks`. Option two: let something that is always on answer `202 Accepted`. For example, an API Management policy puts the data on a queue.

The worker then scales from zero behind the queue. One small replica that is always on, on Consumption, is usually cheaper and simpler. The queue in front is better if several partners have short timeouts.

</details>

Three results follow:

- **Image size now affects waiting time.** The 1.2 GB images from [Chapter 1](#k8s-containers) would hurt here. Use a chiseled `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled` base image and a trimmed app. That can decide whether the partner waits or times out.
- **Probes work as in [Chapter 3](#k8s-pod-lifecycle):** startup, liveness and readiness. A liveness probe still never checks the database.
- **"Min replicas = 1" is a business decision.** The checkout page calls `loyalty-api`. So Divya sets a minimum of 2, and the checkout never waits for a cold start. For `partner-webhooks`, the partners agreed to retry, so zero is fine.

### Workload profiles and plans

An environment built on the **workload profiles** model can hold several profiles side by side:

- The **Consumption** profile is serverless. You pay for vCPU-seconds and GiB-seconds while replicas run, plus requests. Apps can scale to zero. You do not choose or see VM sizes.
- **Dedicated** profiles are reserved VM capacity. You pick the family and size (general purpose, memory optimised and GPU families are offered; check the current docs for the names and sizes in your region). You set a minimum and maximum number of instances for each profile. You pay for each instance while it runs, full or not. Several apps can share a Dedicated profile. It behaves a lot like a node pool.
- **GPU profiles** come in two forms. **Serverless GPUs** run on Consumption GPU profiles (A100 and T4, scale to zero, per-second billing, GA since March 2025). Dedicated GPU profiles must be added when you create the environment.

In older setups you will also see the **Consumption-only** environment type. New environments should use the workload profiles model. Check the current docs for which features each type supports (user-defined routes, NAT gateway egress, private endpoints, Dedicated profiles). That list has changed several times.

**In plain English:** Consumption is pay-as-you-go for each running replica. Dedicated is renting whole machines and placing your apps on them. You can use both in one environment.

**The everyday comparison:** Consumption is a taxi. You pay for each trip, and nothing when you stay home. A Dedicated profile is a rented van.

You pay every month even if it does not move. It is cheaper per mile if you drive it all day. And a van has more than one seat: several apps can share a Dedicated profile's instances.

```mermaid
flowchart LR
  subgraph ENVP["One ACA environment, workload profiles model"]
    CONS["Consumption profile<br/>serverless, scale to zero<br/>per vCPU-second and GiB-second"]
    D4["Dedicated general purpose profile<br/>min 1, max 6 instances<br/>billed per instance"]
    E8["Dedicated memory optimised profile<br/>for a cache-heavy app"]
    GPU["Consumption GPU profile<br/>serverless T4 or A100"]
  end
  HOOK2["partner-webhooks"] --> CONS
  WORK2["rewards-worker"] --> CONS
  LAPI2["loyalty-api"] --> D4
  REC["recommendations-inference"] --> GPU
```

*This works like node pools, but Microsoft runs the nodes. You choose the plan for each app, not for the whole environment.*

> **Aha!** A Dedicated workload profile is the closest thing in ACA to an AKS node pool. Your argument for AKS may be "steady load is cheaper on reserved capacity". If so, check whether a Dedicated profile already gives you that, without running Kubernetes.

#### Worked example: placing the four Rewards apps

| App | Shape | Profile | Why |
|---|---|---|---|
| `partner-webhooks` | Idle 95 per cent of the day | Consumption, min 0 | Pay only for the busy moments |
| `rewards-worker` | Sudden peaks, follows orders | Consumption, min 0 | Scales on the number of waiting messages |
| `loyalty-api` | Steady, used by checkout | Dedicated `general-d4`, min 1 instance | Always ready, cost is easy to predict |
| `points-expiry` | 20 minutes a night | Consumption job | No servers between runs |

> **Why Container Apps, and not Functions, for the worker?** Functions could do this job too, and it brings the trigger code. In a container, the squad writes that loop but controls each detail. All four Rewards parts then share one kind of image, one release path and one way to AKS later. **I'd change when** the squad has only a few small, rare events with ten lines of code each. [Duel in detail](#why-container-apps/h-container-apps-or-functions)

> **Boundary check:** a Dedicated profile charges for its minimum number of instances all day and night. If you set `minimumCount` to 1 for a mostly idle app, you pay the always-on cost that you chose ACA to avoid. For example, `points-expiry` works 20 minutes a night. On such a profile, you'd also pay for the other 23 hours and 40 minutes.

**Edge cases and exceptions:**

- **You decide on GPU profiles when you create the environment.** Dedicated GPU profiles must be added at that time. So a team that may need GPUs later should say so before the environment exists.
- **One app, one profile.** An app runs on its assigned profile. When that profile is full, it does not spill over into Consumption. Its peak replicas must fit within the profile's maximum number of instances.

> **Mini-challenge:** `loyalty-api` runs on `general-d4` (minimum 1, maximum 4 instances). During a promotion it reaches its replica maximum and returns 503 errors. The Consumption profile in the same environment has lots of room. Why did the app not use it?

<details><summary>Answer</summary>

An app is tied to its workload profile. It does not borrow capacity from another one. To fix it, raise `maximumCount` on `general-d4`, use a larger instance size, or move the app to Consumption with a warm minimum. Check the profile's limit every time you raise an app's replica maximum.

</details>

> **Watch out!** Do not quote ACA limits from memory, blog posts or this page. These have all changed over time: maximum replicas per app, and CPU and memory per replica on each profile. So have apps per environment, and the minimum subnet size for each environment type. Write "check the current docs" next to any number you use in a design review. Test the number that matters to you.

### What AKS shows you that ACA doesn't

Earlier chapters explained AKS's main parts. Here they are again, as the list of things that ACA takes out of your hands on purpose:

```mermaid
flowchart TB
  subgraph MANAGED["Managed by Azure in both"]
    API["kube-apiserver and etcd"]
    SCHED["scheduler and controllers"]
  end
  subgraph AKSONLY["Visible and yours on AKS, hidden on ACA"]
    KAPI["API access<br/>kubectl, CRDs, admission webhooks"]
    NODES["Node pools, VM SKUs, OS image<br/>NAP, taints, DaemonSets"]
    NET["CNI choice, pod CIDR<br/>Cilium eBPF, network policy"]
    ING["Ingress or Gateway controller<br/>mesh, mTLS settings"]
    UPG["Kubernetes and add-on upgrades<br/>surge, PDBs, maintenance windows"]
  end
  API --> KAPI
  SCHED --> NODES
  NODES --> NET
  NET --> ING
  KAPI --> UPG
```

*On AKS, Azure manages the brain. On ACA, Azure manages the brain and the body, and gives you a smaller set of controls.*

Everything in the lower box is both a feature **and** a task. For example, a DaemonSet puts Ritu's audit-log agent on every node. It also gives Ritu's team one more thing to update.

**In plain English:** everything AKS lets you change is also something you must keep working. The controls that ACA lacks are also jobs you do not have.

> **Boundary check:** "hidden" does not mean "not there". ACA still has node failures, upgrades and scheduler decisions. They happen on Microsoft's side, on Microsoft's schedule. You see them as replica restarts and revision events.

### How the hidden parts behave when things go wrong

Here is one more point about the inside. Ritu raised it, and it matters at 3 a.m.

On AKS, when a pod will not start, you have many steps to investigate:

- `kubectl describe pod` and events;
- `kubectl logs --previous` and `kubectl debug`;
- checks on the node;
- the API server audit log.

On ACA you have fewer steps:

- the revision's setup and running status;
- the system log stream;
- console logs in Log Analytics;
- the replica list;
- console access to a running replica (`az containerapp exec`).

If the platform itself fails, you open a support case. Examples: an environment stuck in setup, strange Envoy routing, or a scaler that does not start.

This is a different agreement, not a worse one. Kiran's view: **a team that can't debug Kubernetes is safer on a platform where it doesn't have to.**

**The everyday comparison:** a car with a sealed engine cover and a full warranty. You cannot fix the engine yourself, but you also cannot break it. The warranty pays when it fails. You must still read the dashboard lights and describe the problem well.

#### Worked example: rewards-worker stuck at zero

Illustrative. At 03:00 the `rewards` subscription has 4,000 messages, and `rewards-worker` shows 0 replicas. Kiran's steps on ACA:

1. **System logs** for the app: a scaler error, "unauthorised". It repeats at every check.
2. **The identity:** the scale rule uses `id-rewards-worker-prod`. A clean-up the day before removed its role on the Service Bus namespace.
3. **Fix:** add the role again through IaC. Within one or two checks the app scales out and the waiting messages are processed.

No support case was needed, because the fault was on CloudCart's side. On AKS the same failure would appear in the KEDA operator's logs, one level deeper.

> **Boundary check:** on ACA you can only investigate up to the edge of your container. You cannot collect a node's kernel log, a conntrack table (the network connection list) or Envoy's internal configuration. You describe the problem and wait for support.

**Edge cases and exceptions:**

- **Chiseled images and `az containerapp exec`.** Console access needs a shell (command line) in the image. CloudCart's chiseled images have none. So the team uses logs, metrics and debug endpoints instead.
- **Support response time is part of your SLO (service level target).** An app may need a platform ticket to recover. For such an app, compare the support plan's response time with the app's error budget (allowed failure time).

> **Mini-challenge:** a platform upgrade runs on a Sunday night. Each `loyalty-api` replica restarts once, for a short time. Kiran's on-call phone does not ring. Was that luck?

<details><summary>Answer</summary>

No, it is by design. The replicas were replaced one at a time. Each new one passed its readiness probe before it took traffic. `loyalty-api` always runs at least 2 warm replicas, so one was always ready. Good probes and a minimum above 1 hide platform maintenance from users, on both ACA and AKS.

</details>

### Finding why the cluster bill suddenly jumped

A total on an invoice tells you that something grew, not what grew. Don't guess a cause and don't cut anything yet. Split the cost first.

**An everyday example:** your electricity bill doubles. You don't sell the fridge; you check which meter moved and which room used it.

Split the change in this order:

1. **By meter** (the type of charge): virtual machines, disks, public IP addresses, log ingestion (the price of storing new logs) and network transfer.
2. **By owner**: cluster, node pool, namespace and team. The AKS **cost analysis add-on** shows costs by namespace, including idle capacity. It needs the Standard or Premium tier, and some subscription types aren't supported, so check the current docs.
3. **By date**: find the day the line bent, then list what changed that day.

This table shows where to look for each pattern.

| What grew | Likely cause to check |
|---|---|
| More nodes, low use | Resource requests set far too high |
| Node count stuck high | An autoscaler at its maximum, or something that blocks scale down |
| Log charges | A debug level left on, or a noisy new service |
| Disks and IPs | Resources left behind after tests were deleted |
| Large or GPU nodes | A special pool that never scales down |
| Network transfer | Chatty services placed in different zones |

For illustration, CloudCart's bill rises by 20,000 pounds. The split shows 14,000 pounds is virtual machines in one pool. One release there raised memory requests fourfold, although real use didn't change. Now the fix is small and clear.

After the fix, give each namespace an owner who sees its cost each month, and alert on a sudden rise. **The mistake people make:** cutting node sizes across the whole cluster. That saves a little and can break the services that were never the problem.

### Designing a whole platform starts with its limits

A design question for a whole container platform is wide on purpose. If you draw boxes first, you guess the things that decide the shape.

**An everyday example:** an architect asks how many people will live in a house before drawing rooms. The answer changes the walls.

Ask about these limits first:

| Ask about | What it decides |
|---|---|
| Where data may be stored | Which regions, and what may be copied between them |
| Recovery time and data loss allowed, for each business function | One region or two, and active or standby |
| Team skills and on-call size | How much Kubernetes you can safely run |
| Budget | How much spare capacity you keep |
| Growth and new workload types | Node pools, isolation and quotas |

Then design in layers, and give a reason for each choice. Start with regions and data. Then choose where each workload runs: AKS where teams need the Kubernetes API, Container Apps where a simple service is enough. Then add how changes reach clusters (Git), who may do what, and how you see problems and costs.

Say what you would **not** build in year one. For illustration, CloudCart may need checkout in a second region on day one of an EU launch, but not every internal tool.

End with the risks and the first steps. A design without an order of work is only a picture.

**The mistake people make:** one answer for every service. A basket page and a payment record can need very different recovery targets, so they can have different designs and costs.

## Boundaries, trade-offs and anti-patterns

Two platforms can be a sensible plan or a very expensive one. It depends on what the two share.

**Think of it like this:** you may rent one home and own another. You don't need two sets of family rules.

> [!IMPORTANT]
> Don't choose a platform because of team politics. Choose by what the workload needs.

### When to use it

In this chapter, "it" means the **two-platform model**: ACA for some workloads, AKS for others, with a shared base. Use it when:

- **You already run AKS for workloads that really need it**, and new teams arrive whose workloads do not. That is CloudCart in month 10.
- **Your platform team is the slow point.** A stateless API may take weeks to set up because each one needs ten Kubernetes objects. ACA takes a whole type of work out of the queue.
- **You have many small services that are mostly idle or have sudden peaks.** Examples: webhook receivers, internal tools, back-office APIs, scheduled jobs and event handlers that run in bursts.
- **Teams know Kubernetes to different levels.** Product teams that want to own their app without learning Kubernetes suit ACA. Teams that work deeply with the platform (search, data, ML) suit AKS.
- **You want a cheap, real way out.** Start on ACA with standard containers, OpenTelemetry and managed identities. Then a move to AKS, or back, is only a change of deployment target.

"And in six months, somebody asks for a third platform," says Ritu.

"Then I'll ask for the need that the first two can't meet," says Vikram. "In writing."

### When NOT to use it

- **Do not split because of team politics.** "The loyalty squad prefers ACA" is not a rule. "Stateless services with no AKS-only requirement go to ACA by default" is a rule.
- **Do not run two of everything.** Two identity patterns, two secret stores, two log workspaces, two CI systems and two incident runbooks double what you must protect. The two-platform model only works with one shared base.
- **Do not run one service on both platforms.** A service with replicas on AKS and ACA gets the worst of both. It gets two scaling models that fight, two sets of probes and two rollout systems. One service, one platform.
- **Do not use ACA to escape your own guardrails.** AKS requires a default-deny network policy and PSA `restricted`. So the ACA landing zone (the prepared setup) needs its own equal controls: subnet NSGs, egress through Azure Firewall, no privileged containers, policy on images. If not, people go to ACA to avoid the controls.
- **Do not move a workload to AKS "to be safe".** Every workload on AKS adds setup, upgrade and on-call cost. Move only when a hard requirement appears.

### Hard boundaries and costs

These points end the debate for a workload. Each one means either "ACA cannot do this" or "ACA can, but differently, and you must check the current docs". Be careful with the second type, because ACA adds features often.

| Requirement | AKS | ACA | Verdict |
|---|---|---|---|
| Kubernetes API access, `kubectl`, admission webhooks | Yes | No | AKS |
| Custom resources and operators | Yes | No | AKS |
| DaemonSets, host networking, host paths, privileged containers | Yes, if policy allows | No | AKS |
| Windows containers | Yes, Windows node pools | No, Linux containers | AKS |
| Block storage (Azure Disk) per replica for StatefulSets | Yes, CSI with zonal or ZRS disks | No block disks. Azure Files and temporary volumes only (check the current docs) | AKS, or a managed data service |
| Your choice of CNI, eBPF dataplane, Cilium network policy, L7 policy | Yes, Cilium and ACNS | No. Subnet NSGs and environment ingress controls | AKS |
| A service mesh you configure (mTLS modes, retries, fault injection) | Istio add-on or your own | Envoy managed for you, with fewer settings | AKS if you need the settings |
| Scale the whole platform to zero cost | No: nodes and control plane tier keep charging | Yes, on Consumption | ACA |
| No cold start while still scaling on events | Yes, pods on warm nodes | Yes, with min replicas above 0 | Either |
| GPUs | GPU node pools, your drivers and operators | Serverless and Dedicated GPU profiles | ACA for simple model serving, AKS for control |
| Control of Kubernetes version and upgrade timing | Yes, with all the work that comes with it | No. Microsoft does platform upgrades | Depends on whether you want the control |

Some costs do not fit in a table:

- **The fixed cost of AKS is people.** There are upgrades every few months, add-on versions and node images. There are Gateway migrations (the NGINX retirement in Chapter 5), policy, capacity and debugging. CloudCart pays four platform engineers. That is the real price of "full control".
- **The fixed cost of ACA is its limits.** When you reach a limit, you cannot work around it. For example, if a service needs Windows containers, no setting helps. You redesign, open a support case or change platform.
- **Running both costs a little more than running one.** You need a second landing zone, a second deployment target in pipelines and two sets of platform docs. A shared base keeps this cost small.

> **Watch out!** "We might need a CRD one day" is not a hard requirement. It is a reason to keep your containers portable (easy to move). Write the requirement down when it is real, with the workload that needs it.

> **Mini-challenge:** the search team says their new `search-suggest` service must go on AKS because "it needs a StatefulSet". You ask more. The state is a 2 GB prefix index (a lookup list for search suggestions). The service rebuilds it from Cosmos DB in 90 seconds at start-up. Is that a hard requirement?

<details><summary>Answer</summary>

No. The state can be rebuilt from a safe source in 90 seconds. That is a warm-up cost, not permanent storage for each replica.

It fits ACA: a startup probe that allows time for the rebuild, a warm minimum so cold starts are rare, and no StatefulSet. It becomes a hard requirement only if the index cannot be rebuilt in time or must survive restarts.

</details>

## AKS vs Azure Container Apps lens

In most chapters, this section shows what ACA hides for one topic. In this chapter it **is** the topic: the twelve points from Vikram's meeting, with what CloudCart found for each. Most of them won't decide anything for your workload. Look for the one that does.

```mermaid
mindmap
  root((AKS vs ACA))
    Control
      Control plane access
      CRDs and operators
      DaemonSets
    Network
      Networking and eBPF
      Security and identity
    Workloads
      StatefulSets and GPUs
      Scale to zero
    Money
      Cost at small vs massive scale
      Upgrades and ops overhead
    People and future
      Observability
      Multi-cloud portability
      Team skills
```

### The twelve dimensions

**In plain English:** each dimension is one question a team lead can answer about a workload. Most answers are "either". The answers that are "only AKS" are the hard requirements. Everything else is a preference with a price.

#### 1. Control plane access

**AKS:** you get the Kubernetes API. You can list every object and install admission webhooks. These are checks before a change is saved: Kyverno, or Gatekeeper through Azure Policy. You can read audit logs, run `kubectl debug`, and write automation against the API.

You also own the risks. A CI script that sends too many requests to the API server (the month 1 crisis in [Chapter 2](#k8s-control-plane)) is your outage.

**ACA:** you get the Azure Resource Manager API for apps, revisions, jobs and environments, plus `az containerapp` and IaC. There is no Kubernetes API. You cannot watch Kubernetes events or write a controller that reacts to pod changes. You can react to Azure events and logs.

**CloudCart finding:** Rewards needed nothing from the Kubernetes API. The platform team's own tools (Flux, cert-manager, policy) need it completely.

> **Boundary check:** the ARM API is not a slower Kubernetes API. It is built for deployments, not for controllers that watch thousands of objects. It has its own request limits. Automation that asks ACA for status every few seconds should use events and logs instead.

#### 2. Networking and eBPF

**AKS:** you choose the network model. CloudCart had flat Azure CNI, and its /24 range ran out of addresses in month 3 ([Chapter 4](#k8s-networking)). It moved to **Azure CNI Overlay powered by Cilium**.

This gives an eBPF dataplane (fast networking inside the Linux kernel) and Cilium network policies. With the paid ACNS add-on, it also gives egress filtering by domain name (FQDN), L7 (HTTP level) policy and views of traffic flow. kubenet retires on 2028-03-31, and Azure NPM on Linux on 2028-09-30. So every AKS cluster is moving this way anyway.

**ACA:** the environment connects to a subnet in your VNet. Apps talk to each other inside the environment through Envoy. You control two things:

- The edge: internal or external ingress, IP restrictions, client certificates, custom domains.
- The subnet: NSGs, user-defined routes to Azure Firewall, NAT gateway for egress (on the workload profiles model; check the current docs).

You cannot write a pod-to-pod network policy inside the environment. There are no eBPF tools for you to use.

```mermaid
flowchart LR
  subgraph AKSNET["AKS: segmentation inside the cluster"]
    PA["checkout pod"] -->|"allowed by Cilium policy"| PB["basket pod"]
    PA -.->|"denied by default"| PC["catalog pod"]
    PB -->|"FQDN rule via ACNS"| EXT["payments partner API"]
  end
  subgraph ACANET["ACA: segmentation at the environment edge"]
    AA["loyalty-api"] --> AB["rewards-worker"]
    AB --> FW["Azure Firewall<br/>via user-defined route"]
  end
  FW --> EXT2["airline partner API"]
```

*On AKS you separate traffic pod by pod. On ACA the environment is the unit. So you put sensitive apps in separate environments and control outgoing traffic at the firewall.*

**CloudCart finding:** Rewards is one trust zone. So one environment with outgoing traffic controlled by the firewall is enough. Checkout talks to the payment provider and holds the riskiest data. It needs a policy for each pod, so it stays on AKS.

**Edge cases and exceptions:**

- **Traffic inside the VNet skips the firewall.** A `0.0.0.0/0` route to Azure Firewall does not catch traffic between subnets of the same VNet. This is because the VNet's own route is more exact. So ACA-to-AKS calls stay inside the spoke (your VNet) unless Manoj adds routes for those ranges. Control these calls with NSGs and authentication.
- **Each new trust zone is a new subnet.** "One environment for each trust zone" is good security. It also costs IP address space. That is why Manoj wanted to agree the number of zones first.

> **Interview tip:** someone may say "ACA has no network policies". The principal-level answer is "the environment is the policy boundary, so you design environments as trust zones". Then name the cost: more environments means more subnets. So it is also an IP planning decision.

#### 3. CRDs and operators

**AKS:** you can install any operator: cert-manager, Flux, Argo Rollouts, database operators, the Azure Service Operator. The platform team can add new object types to the cluster.

**ACA:** there are no CRDs. The object types are fixed: environment, app, revision, job, Dapr component, certificate. (Dapr and KEDA basics are in [Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda), including [6. Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps).) Some things that operators do on AKS are built in (certificates, scaling, Dapr).

Anything else lives outside, as an Azure service or your own app.

**CloudCart finding:** this was Ritu's strongest argument for the core platform work. It did not matter for Rewards.

Compare a fixed menu with your own kitchen. ACA's menu is good but fixed. AKS lets you cook anything, and you also do the washing up.

> **Boundary check:** "we need an operator" is a hard requirement only if the thing it manages must run in your cluster. Maybe the operator is for a database that you could buy as a managed service. Then buy the service.

#### 4. StatefulSets and GPUs

**StatefulSets.** On AKS you get StatefulSets with a PersistentVolumeClaim (a disk request) for each replica. Azure Disk (zonal LRS, or ZRS so another zone can take over) or Azure Files provides the storage. [Chapter 7](#k8s-stateful-storage) told the month 6 story: the search index lost its disk during a node drain, and an Azure Disk was tied to one zone.

AKS lets you fix that properly, with ZRS disks, scheduling that knows about zones, and PDBs (limits on how many pods stop at once).

ACA has no StatefulSet and no block disk for each replica. Volumes are Azure Files shares, temporary storage and secret volumes (check the current docs for NFS and other options). All replicas are the same and can replace each other. That helps stateless apps. It blocks databases and search indexes.

A principal often asks first whether the state belongs in a container at all. The RabbitMQ in Chapter 7 should have been Service Bus. Often "we need StatefulSets" really means "we have not chosen the managed service yet".

**GPUs.** AKS gives you GPU node pools. You choose the VM size, how drivers are installed, and the device plugin or operator. You run long GPU workloads with detailed scheduling (training, batch inference, multi-instance GPU).

ACA gives you **serverless GPUs** (A100 and T4, scale to zero, per-second billing, GA March 2025) and Dedicated GPU profiles. For a model serving endpoint with sudden traffic, ACA serverless GPU is often the simplest answer.

For a data team that wants its own CUDA drivers and detailed GPU scheduling, choose AKS.

**CloudCart finding:** the data team's recommendation model starts as an ACA serverless GPU app. It may later grow into nightly training jobs that need their own scheduling. Then it moves up to an AKS GPU pool.

> **Boundary check:** an Azure Files mount gives ACA replicas shared files, not one disk each. It is fine for uploads, shared config and a modest amount of data that is mostly read. It is the wrong place for a database's data files, or for a search index that needs fast block storage.

#### 5. DaemonSets

**AKS:** DaemonSets put one pod on every node: log shippers, the OpenTelemetry Collector agent, security sensors (the Defender for Containers sensor runs this way), Cilium itself, CSI drivers.

**ACA:** there are no DaemonSets, and no nodes to put them on. Logs and metrics go through the platform's built-in pipeline to Log Analytics. Or they go through the environment's managed OpenTelemetry agent (check the current docs for what it sends and where).

If each replica needs a helper container, ACA supports sidecar and init containers in the app template.

**CloudCart finding:** the audit-log DaemonSet exists because AKS nodes exist. On ACA, Azure Monitor and the environment's logs give the same evidence. So there is nothing to deploy.

**Edge cases and exceptions:**

- **A sidecar in every replica adds up.** If you replace a DaemonSet with a sidecar in every app, you get one agent per replica, not per node. 60 `rewards-worker` replicas run 60 agents. Use the platform's built-in pipeline where it is good enough.

#### 6. Scale to zero

**AKS:** pods can scale to zero with KEDA. In [Chapter 9](#k8s-autoscaling), `order-worker` goes from 0 to 500 based on the queue length. The **cluster** cannot scale to zero.

You pay for the control plane tier, the system pool runs, and NAP or the cluster autoscaler can only shrink user capacity so far. Idle cost is never zero.

**ACA:** an app on the Consumption profile with zero replicas costs nothing for compute. An environment full of idle apps costs very little. You pay with a cold start instead. For apps where speed matters, you set a minimum number of replicas.

```mermaid
stateDiagram-v2
  [*] --> Zero: deployed with min replicas 0
  Zero --> Activating: first request or queue message
  Activating --> Running: readiness probe passes
  Running --> Running: scale rule adds or removes replicas
  Running --> CoolingDown: no traffic and no messages
  CoolingDown --> Zero: cool-down period ends
  CoolingDown --> Running: traffic returns
```

*Both platforms use the same KEDA idea. The difference is what you still pay for in the Zero state. On ACA Consumption, almost nothing. On AKS, the nodes that would host the pod.*

> **Mini-challenge:** the finance controller sees that the AKS bill is the same at 3 a.m. as at 3 p.m., although `order-worker` scales to zero every night. Why? What would really change the 3 a.m. bill?

<details><summary>Answer</summary>

Pods at zero only free space on nodes. You pay for the nodes, the control plane tier and the system pool. The bill changes only if NAP or the cluster autoscaler can remove the freed nodes.

Often other pods, minimum counts or spare capacity keep them. Real savings come from packing pods onto fewer nodes, lower minimums at night, or moving mostly idle workloads to ACA Consumption.

</details>

#### 7. Cost at small vs massive scale (illustrative)

Most debates go wrong here, because people compare only one line of the bill. Vikram asked for a model with three lines: compute, platform people, and waste. All numbers below are **illustrative**.

They are chosen to show the shape of the cost curve. They are not Azure prices. Use the Azure pricing calculator and your own invoices for real numbers.

Assumptions for this example:

- One "replica unit" is 0.5 vCPU and 1 GiB.
- On **ACA Consumption**, one replica unit that runs all month costs about **£30** (illustrative). You pay only while it runs.
- On **AKS**, one general-purpose node costs about **£120 a month** (illustrative). After system reservations it fits about 6 replica units. So with perfect packing, one unit costs about **£20**.
- Small and medium clusters usually pack at about 65 per cent. So call it **£30 a unit**.
- A large, well-tuned AKS setup, where NAP picks VM sizes and you have a compute savings commitment, gets back to about **£20 a unit** in this model.
- AKS has a fixed platform cost: the Standard tier control plane, the system pool, and part of the platform team's time for upgrades and on-call. Spread over the AKS estate, call it **£6,000 a month** (illustrative) for CloudCart. In reality, people cost far more. This is only the part you would save by not running the cluster at all.
- On ACA, the fixed cost is small: platform engineers' time to run the landing zone and templates. Call it **£1,500 a month** (illustrative).

| Scenario (illustrative) | ACA Consumption | ACA Dedicated profile | AKS, extra cost on the existing cluster | AKS, new cluster just for this |
|---|---|---|---|---|
| `partner-webhooks`: 2 units, busy 5 per cent of the time | about £3 | about £60, a share of an always-on instance | about £60, two pods kept warm | over £6,000 |
| Rewards total: 12 units, busy 30 per cent of the day | about £110 | about £360 | about £360 | over £6,000 |
| `catalog-api`: 40 units, steady all day | about £1,200 | about £800 to £1,000 | about £800 to £1,200 | not sensible |
| `order-worker`: 40 units most of the time, 500 units for 3 hours in each of four flash sales a month | about £1,450 | depends on the profile's maximum instance count | about £1,450, with NAP adding nodes only for the peaks | not sensible |
| The core estate today: 600 units steady | about £18,000 | about £13,000 to £15,000 | about £12,000 plus the £6,000 fixed, so about £18,000 | the same cluster |
| The core estate in CloudCart's three-year plan: 1,500 units steady | about £45,000 | about £32,000 to £38,000 | about £30,000 plus the £6,000 fixed, so about £36,000 | the same cluster |

```mermaid
quadrantChart
  title Where each platform tends to win on cost, illustrative
  x-axis Low steady utilisation --> High steady utilisation
  y-axis Small footprint --> Large footprint
  quadrant-1 AKS usually cheaper per unit
  quadrant-2 Either, check Dedicated profiles
  quadrant-3 ACA Consumption cheapest
  quadrant-4 ACA Dedicated or shared AKS
  partner-webhooks: [0.08, 0.05]
  points-expiry job: [0.05, 0.1]
  loyalty-api: [0.45, 0.15]
  rewards-worker: [0.3, 0.2]
  catalog-api: [0.85, 0.45]
  order-worker: [0.35, 0.8]
  core estate: [0.8, 0.9]
```

*These positions come from CloudCart's illustrative model, not from measurements. The shape matters: idle and small favours ACA Consumption. Steady and large favours tightly packed nodes.*

"Three pounds a month?" asks Vikram. "For the whole webhook receiver?"

"It works 5 per cent of the time," says Divya. "The rest of the month it sleeps, and nobody sends a bill for sleep."

"My catalogue never sleeps," says Ritu. "So please don't judge it by the same line."

What the model teaches:

1. **At small scale, ACA wins by far**, because there is nothing to share AKS's fixed cost over. A new AKS cluster for one squad is almost never cheaper.
2. **On an existing, well-run AKS cluster, the extra cost of a steady workload is low.** The fixed cost is already paid. This is Ritu's point, and it is right for steady load.
3. **At large steady scale, packed nodes plus savings commitments are cheaper than per-second billing.** In the example, today's core is 600 units. It costs about the same as ACA Consumption once you count the fixed cost. The 1,500-unit plan is clearly cheaper on AKS. ACA Dedicated profiles make the gap much smaller. So compare against them too, not just against Consumption.
4. **Waste decides it.** An AKS cluster used at only 35 per cent loses to ACA Consumption at almost any scale. For example, a unit that costs £20 with perfect packing then costs about 57 pounds, almost double the £30 on ACA. A badly set ACA app with min replicas at 10 "just in case" loses to everything.

> **Aha!** The cheapest platform is the one whose way of charging fits the **shape** of the workload. Sudden peaks and idle time: pay per second. Steady and large: pay for reserved capacity and fill it. Do not argue about platforms. Draw the workload on a chart.

> **Boundary check:** this model is illustrative and simple on purpose. A real comparison must use your agreed prices, savings plans and reservations, outgoing data costs and log ingestion (often bigger than compute on busy services). It must also use the platform team's real time. Run it again with invoices before you decide to move anything.

**Edge cases and exceptions:**

- **Savings commitments change the picture.** You may already have a three-year compute commitment for AKS nodes. Then the extra AKS cost looks very low until it ends. Write the renewal date on the decision record.
- **Log volume follows the replicas, not the platform.** Moving a noisy service to ACA does not make its logs smaller. Set log levels before you compare platform bills.

#### 8. Upgrades and ops overhead

**AKS:** Kubernetes releases three minor versions a year. AKS supports 1.35 to 1.37 today (1.34 on LTS, long-term support, only). It drops the oldest version when new ones arrive. Standard support for 1.34 ended in November 2026. So only Premium clusters on LTS can stay on it.

Every upgrade means checking old APIs that will be removed, add-on compatibility, surge settings (extra nodes during the upgrade), PDBs and a long test run. There is also:

- node image upgrades;
- the move from NGINX to Gateway API in [Chapter 5](#k8s-ingress-gateway);
- the removal of the Azure Linux 2.0 image on 2026-03-31, which broke scaling for anyone who had not moved.

AKS Automatic and auto-upgrade channels remove some of this work. They do not remove the testing.

```mermaid
timeline
  title The AKS upgrade treadmill CloudCart signed up for
  section 2026
    March : Azure Linux 2.0 images removed
    April : Gateway API on app routing Istio goes GA
    June : AKS 1.36 GA
    October : AKS 1.37 GA, 1.36 becomes N minus 1
    November : 1.34 end of life and managed NGINX patches end
  section 2027
    February : 1.38 expected GA on AKS
    March : 1.35 end of life
    June : 1.36 end of life
```

**ACA:** Microsoft upgrades the hidden Kubernetes, Envoy, KEDA and the Dapr runtime on its own schedule. You patch your container images and keep your app's libraries up to date. Sometimes you move your IaC to a new API version.

Dapr versions change below you. So fix the Dapr SDK version your apps use, and test it.

**CloudCart finding:** about 40 per cent of the platform team's time goes on upgrades and add-on updates. For example, in Ritu's team of four, that's the work of more than one and a half people. None of that grows when Rewards moves onto ACA.

> **Boundary check:** ACA removes Kubernetes upgrades, not change. Your IaC's API versions get old, the Dapr runtime changes below you, and base images still need patching. There is less repeated work, but there is still some.

#### 9. Security and identity

The two platforms reach the same goal in different ways. The goal is CloudCart's month 7 standard:

- no secrets in config;
- identities with only the rights they need;
- no privileged workloads;
- outgoing traffic through one controlled point;
- signed images from one registry.

| Control | AKS at CloudCart | ACA at CloudCart |
|---|---|---|
| Workload identity | Workload Identity: service account, federated credential, user-assigned managed identity | User-assigned managed identity attached to the app |
| Secrets | Secrets Store CSI with the Key Vault provider and rotation | Key Vault references in app secrets |
| Image pulls | AKS kubelet identity with `AcrPull` on `crcloudcart` | App managed identity with `AcrPull` on `crcloudcart` |
| Workload hardening | PSA `restricted`, non-root, read-only root filesystem | No privileged mode is offered. Run as non-root in the image |
| Network | Cilium default deny, FQDN egress via ACNS | Internal environment, NSGs, UDR (user-defined route) to Azure Firewall |
| Human access | Entra ID with Kubernetes RBAC, no permanent cluster-admin | Azure RBAC on the resource group, no Kubernetes RBAC to manage |
| Threat detection | Defender for Containers (sensor, admission, registry scanning) | Registry scanning plus Azure-level detection (check the current docs for ACA runtime coverage) |
| Policy | Azure Policy for AKS, Gatekeeper constraints | Azure Policy on Container Apps resources |

Identity is where ACA is simplest. On AKS, [Chapter 8](#k8s-security) explained the token exchange: the pod's service account token, a match against Entra's federated credential, then the access token. On ACA, the app asks a local identity endpoint for a token and gets one.

It is the same managed identity with fewer parts. For more depth, see [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) and [7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod).

```mermaid
sequenceDiagram
  autonumber
  participant AP as AKS pod rewards
  participant KS as AKS OIDC issuer
  participant EN as Microsoft Entra ID
  participant AC as ACA replica rewards
  participant IE as ACA identity endpoint
  AP->>KS: projected service account token, signed by the cluster issuer
  AP->>EN: client assertion with that token for the user-assigned identity
  EN-->>AP: access token for Service Bus
  AC->>IE: GET token for Service Bus, with the identity header
  IE->>EN: platform-held credential for the same identity
  EN-->>IE: access token
  IE-->>AC: access token for Service Bus
  Note over AP,AC: Same user-assigned identity, same role assignment, two different routes to the token
```

**CloudCart finding:** Sanjay did a short review of the ACA landing zone against the month 7 findings. The important ones were: IMDS (the VM's identity service) reachable from any pod, everyone has cluster-admin, no network policy, and privileged containers.

On ACA these either cannot happen by design, or environment-level controls cover them. He found one new problem: someone had created an app with external ingress and no IP restrictions in the sandbox. That became an Azure Policy.

**Edge cases and exceptions:**

- **External ingress is one setting away.** On ACA, one ingress setting on an app makes it public. No platform team reviews a Gateway change. Policy, not good intentions, keeps production environments internal.
- **Secrets can be typed in.** ACA app secrets can hold plain values as well as Key Vault references. Sanjay's policy check reports plain secrets in production apps, because a value typed into a portal is never rotated (replaced).

> **Mini-challenge:** a developer gives `rewards-worker` a system-assigned identity "to keep it simple", and gives it rights to receive from Service Bus. Six weeks later the app is deleted and created again during a rename. What breaks, and why does CloudCart's rule say user-assigned?

<details><summary>Answer</summary>

A system-assigned identity is deleted with the app. So the new app has a new identity with no roles. The worker cannot receive, and the scale rule cannot read the subscription.

A user-assigned identity exists on its own and keeps its roles. It can also move with the service between ACA and AKS. Moving up to AKS needs exactly that.

</details>

#### 10. Observability

**AKS:** you have Container insights, Azure Monitor managed service for Prometheus and Azure Managed Grafana. You also have your OpenTelemetry Collector DaemonSet and the OpenTelemetry SDK in each service. You see everything: node pressure, kubelet events, CoreDNS latency, conntrack and Cilium traffic flows (with ACNS).

You also pay to collect this data, and you tune it.

**ACA:** console and system logs go to Log Analytics (or other places). There are built-in metrics and a managed OpenTelemetry agent for the environment. You see your app, its replicas and its revisions. You do not see nodes, because they are not yours.

**CloudCart finding:** the important part is the **backend** (where the data is stored). Both platforms send:

- traces to the same Application Insights resources;
- logs to the same Log Analytics workspace;
- metrics to the same Azure Monitor workspace.

They use the same labels on the data (`service.name`, `deployment.environment`, `cloud.platform`). Kiran's runbooks start with the same query on both platforms. The [Observability and SRE track](#sre-story) covers how to design SLO alerts.

> **Boundary check:** a shared backend gives you one place to look, not one data format. Table and column names are different between ACA and AKS logs. So shared queries need a mapping step (like the KQL `union` later in this chapter) and someone who maintains it.

#### 11. Multi-cloud portability

Be honest about what you can move:

- **Container images work everywhere.** That is most of the value.
- **Kubernetes manifests mostly work** on AKS, EKS and GKE. The parts that do not move are the useful ones: identity (Workload Identity annotations), storage classes, load balancer annotations, Gateway classes and managed add-ons.
- **ACA definitions do not move.** The app's Bicep or Terraform is only for Azure. The ideas (revisions, scale rules, Dapr components) exist on other serverless container platforms, but the files do not.

**CloudCart finding:** CloudCart has no need to run on several clouds. Vikram's rule: "portable containers and open telemetry, yes; portable control planes, no". Nobody may argue for AKS because of portability, unless the business has a multi-cloud requirement with a date.

> **Boundary check:** portable manifests do not make a portable platform. On any cloud, most of the work of a move is in identity, networking, storage and monitoring. None of that is in the Deployment YAML.

#### 12. Team skills

This point decides most real cases.

| Skill | Needed on ACA | Needed on AKS |
|---|---|---|
| Building small, secure container images | Yes | Yes |
| Health probes, clean shutdown, resource sizing | Yes | Yes |
| Managed identity and Key Vault | Yes | Yes, plus federation |
| Kubernetes objects (Deployments, Services, RBAC, PSA, NetworkPolicy) | No | Yes |
| Debugging nodes, CNI, DNS, kubelet | No | Yes, at least on the platform team |
| Upgrades, PDBs, surge, drain | No | Yes |
| Helm, Kustomize, Flux | No | Yes |

```mermaid
journey
  title A new squad's first production deploy
  section On ACA
    Build image and push to crcloudcart: 5: Squad
    Copy the ACA app template: 4: Squad
    Pipeline deploys a revision: 5: Squad
    First alert in shared workspace: 4: Squad
  section On AKS before vending
    Raise platform ticket: 2: Squad
    Wait for namespace and RBAC: 1: Squad
    Learn Kustomize and Flux layout: 2: Squad
    Debug a network policy denial: 1: Squad
```

*Ritu's template work made the AKS path much shorter. It never became as short as the ACA path for a stateless app, and it does not need to.*

**CloudCart finding:** the loyalty squad would need about six weeks of Kubernetes learning to be safe on AKS. They have eight weeks to launch. That alone decided Rewards.

> **Boundary check:** skills change, so this point can go out of date. A squad that learns Kubernetes does not move to AKS only for that reason. It moves only when rule 2 finds a hard requirement. Skills decide the default platform, not the move up.

### Scoring the twelve dimensions for Rewards and for core commerce

"Nine of twelve say ACA," says Divya, and puts her pen down.

"For Rewards," says Ritu. "Now read the next column. Eight of twelve say AKS."

"So we argued for two hours, and we were both right?"

| Dimension | Rewards (loyalty squad) | Core commerce (basket, catalog, checkout, order-worker) |
|---|---|---|
| 1. Control plane access | Not needed: ACA | Needed for platform tools: AKS |
| 2. Networking and eBPF | One trust zone: ACA | Per-pod policy, FQDN egress: AKS |
| 3. CRDs and operators | None: ACA | cert-manager, Flux, Rollouts: AKS |
| 4. StatefulSets and GPUs | None: ACA | Search StatefulSet: AKS |
| 5. DaemonSets | None: ACA | Audit and telemetry agents: AKS |
| 6. Scale to zero | Valuable: ACA | Pods only, already done with KEDA: either |
| 7. Cost | Small, with sudden peaks: ACA | Large and steady on a cluster already paid for: AKS |
| 8. Upgrades and ops | Team cannot take this on: ACA | Platform team exists: AKS |
| 9. Security and identity | Met by landing zone: either | Met today: either |
| 10. Observability | Shared backend: either | Shared backend: either |
| 11. Portability | No requirement: either | No requirement: either |
| 12. Team skills | No Kubernetes skills: ACA | Strong skills: AKS |

### The decision playbook

Vikram asked for rules that a team lead can use alone in ten minutes. Here are the rules you wrote after the Friday meeting. In week 3 they became an architecture decision record (a written decision).

**In plain English:** start simple. Move only when something forces you. Share the base. Never split one service across two platforms.

**The everyday comparison:** a nurse's checklist in an emergency department. Most patients go to the minor injuries queue by default. A short list of clear signs sends someone straight to the emergency room.

Nobody goes there just because they would feel safer. But a workload can also move back later, and rule 4 says it should.

**Rule 1. Default to ACA for new workloads.** Unless rule 2 applies, a new service, worker or job goes to ACA, in the shared CloudCart environment for its trust zone.

**Rule 2. AKS only on a hard requirement.** A workload goes to AKS only if it needs at least one of these. Write it down with the reason:

1. The Kubernetes API, a CRD or an operator.
2. A DaemonSet, host access or a privileged container.
3. Block storage for each replica (a StatefulSet that cannot become a managed service).
4. Windows containers.
5. Network policy between pods, or L7 policy, inside a trust zone.
6. GPU scheduling or drivers that ACA GPU profiles do not offer.
7. A steady load large enough that the cost model favours packed nodes. At CloudCart, the platform team's simple guide is above about 40 replica units steady. Check Dedicated profiles first.
8. A close link to something already on AKS, where splitting would cost more than keeping them together.

**Rule 3. Shared foundations are mandatory.** On either platform: the same VNet design, images only from `crcloudcart`, user-assigned managed identities, Key Vault, the shared monitoring backend, and deployment from Git.

**Rule 4. Graduate, don't migrate for fashion.** A workload moves from ACA to AKS when a rule 2 requirement appears. It moves from AKS to ACA when it no longer has one and its team wants to own it. Each move needs a one-page note and a review.

**Rule 5. One service, one platform.** Never split the replicas of one service across both.

#### Worked example: the rules applied to recommendations-inference

In week 3, the data team brings `recommendations-inference`. It is a model served over HTTP. It has sudden peaks, is mostly idle at night, and needs a T4-class GPU.

1. **Rule 2 check.** No Kubernetes API, no DaemonSet, no block storage, Linux, no pod-level policy needs. GPU: does a serverless GPU profile cover it? Yes, a T4 is offered.
2. **Rule 1.** There is no hard requirement. So it goes to ACA, in the data team's trust-zone environment.
3. **Rule 3.** Image from `crcloudcart`, a user-assigned identity, logs to the shared workspace.
4. **Written trigger for rule 4.** "If we need custom CUDA builds or scheduled training on the same GPUs, review for AKS."

Ten minutes, one page, no meeting. That was Vikram's test.

> **Boundary check:** the rules decide *where*, not *how well*. A workload on the right platform can still fail with bad probes, no warm minimum or a wrong replica maximum. Choosing the platform is the first decision, not the last.

**Edge cases and exceptions:**

- **A requirement can be temporary.** A one-time data migration may need a privileged tool. Run it as a job on a tightly secured AKS pool for a week. It is not a reason to move the service up.
- **The rule 7 limit changes over time.** The "about 40 replica units steady" guide comes from CloudCart's own illustrative model. Calculate it again when prices, commitments or Dedicated profile options change.

```mermaid
flowchart TB
  START["New workload"] --> Q1{"Needs Kubernetes API,<br/>CRDs, operators or DaemonSets?"}
  Q1 -->|"yes"| AKS1["AKS"]
  Q1 -->|"no"| Q2{"Needs Windows, privileged access<br/>or per-replica block storage?"}
  Q2 -->|"yes"| Q2B{"Can the state move to<br/>a managed data service?"}
  Q2B -->|"no"| AKS1
  Q2B -->|"yes"| Q3
  Q2 -->|"no"| Q3{"Needs pod-level network<br/>or L7 policy in its zone?"}
  Q3 -->|"yes"| AKS1
  Q3 -->|"no"| Q4{"Steady footprint large enough<br/>that packed nodes win?"}
  Q4 -->|"yes, after checking Dedicated"| AKS1
  Q4 -->|"no"| ACA1["ACA, in the shared environment<br/>for its trust zone"]
```

*Two of the questions are about features, one about state, one about network and one about money. Team skills are not in the chart, because rule 1 already assumes the team will not learn Kubernetes only for its own sake.*

#### Concrete scenarios

| Scenario | Winner | Why |
|---|---|---|
| A webhook receiver for two airline partners, 200 calls a day | **ACA** Consumption, min replicas 0 | Idle 95 per cent of the time, stateless, partners retry |
| `loyalty-api`, called by the checkout page | **ACA**, Dedicated profile or min replicas 2 | A user is waiting, so no cold start. Still no AKS-only need |
| A nightly points-expiry batch run | **ACA job**, scheduled | Runs and stops, no servers between runs |
| `order-worker`: 0 to 500 replicas on the `orders` queue | **AKS** today | Already there, closely linked to checkout, and NAP handles peaks. ACA would be fine if it were new |
| The search index with Premium SSD per replica | **AKS** StatefulSet, or a managed search service | Block storage for each replica. First ask whether Azure AI Search fits |
| Sending audit logs from every node | **AKS** DaemonSet | It exists only because nodes exist |
| Recommendation model serving, sudden peaks | **ACA** serverless GPU | Scaling a GPU to zero is the main advantage |
| Nightly model training with custom CUDA builds | **AKS** GPU pool | Control of drivers and scheduling |
| A Windows-only .NET Framework service from a bought company | **AKS** Windows node pool, or App Service | ACA runs Linux containers |
| A new squad's first three services, no Kubernetes skills | **ACA** | Skills and time to first deploy |
| An app that needs a service mesh with strict mTLS between 40 services | **AKS** with the Istio add-on | Mesh settings that ACA does not give |

> **Mini-challenge:** the marketing squad wants a service that creates product images when asked. It uses a native image library and a Redis cache. It gets about 10 requests a second all day, and 300 a second for one hour each evening. Where does it go, and what would change your mind?

<details><summary>Answer</summary>

ACA. It keeps no state (Redis is a managed service, Azure Managed Redis), runs on Linux, needs nothing that only Kubernetes has, and has sudden peaks. Put it on the Consumption profile.

Keep a minimum of 2 replicas, so there is no cold start at 10 requests a second. Add an HTTP concurrency scale rule for the evening peak.

You would change your mind if the native library needed a privileged container or a GPU driver that ACA does not offer. You would also change it if the steady load grew so much that the cost model favoured packed nodes. Then it moves up to AKS under rule 4.

</details>

#### Graduation in both directions

```mermaid
stateDiagram-v2
  [*] --> OnACA: rule 1 default
  [*] --> OnAKS: rule 2 hard requirement
  OnACA --> GraduationReview: a hard requirement appears
  GraduationReview --> OnAKS: requirement confirmed
  GraduationReview --> OnACA: solved with a managed service instead
  OnAKS --> SimplificationReview: no hard requirement left
  SimplificationReview --> OnACA: team wants to own it
  SimplificationReview --> OnAKS: move cost exceeds benefit
```

*A move in either direction is a reviewed decision with a one-page note. Because the base is shared, a move is mostly a new deployment target and a DNS change.*

### Running both side by side

Here is what "share everything around the compute" means in practice. Manoj's network design, the platform team's registry and identity model, and the GitOps repository are all shared.

**In plain English:** two engines, one car. The roads, fuel, keys, dashboard and service history are shared. Only the engine is different.

**The everyday comparison:** one company owns two restaurants next to each other. They have different kitchens and menus. But they have one supplier, one health inspector, one booking system and one set of fire exits.

Diners do not walk between restaurants during a meal, but services call across platforms all the time. So the path between them needs its own rules.

```mermaid
flowchart TB
  AFD["Azure Front Door"] --> APPGW["Application Gateway for Containers<br/>or app routing Gateway on AKS"]
  AFD --> ACAENV["Azure Container Apps<br/>internal environment"]
  subgraph SPOKE["CloudCart production spoke VNet, UK South"]
    APPGW --> AKS["Azure Kubernetes Service<br/>aks-cloudcart-prod-uks"]
    ACAENV
    PE["Private Endpoint<br/>Service Bus, Cosmos DB, Key Vault"]
  end
  AKS --> PE
  ACAENV --> PE
  AKS --> FW["Azure Firewall in the hub"]
  ACAENV --> FW
  ACR["Azure Container Registry<br/>crcloudcart"] --> AKS
  ACR --> ACAENV
  ENTRA["Microsoft Entra ID<br/>user-assigned identities"] --> AKS
  ENTRA --> ACAENV
  AKS --> LA["Log Analytics"]
  ACAENV --> LA
```

*One spoke, two compute subnets, one set of private endpoints, one way out, one registry, one identity provider, one log workspace.*

#### Shared VNet

- **Separate subnets in the same spoke.** AKS nodes have their own subnet (with Overlay, pods do not use VNet addresses). The ACA environment needs its own delegated subnet. Check the current docs for the minimum size on the workload profiles model, and plan for growth from day one. Manoj made the ACA subnet big enough for a second environment, because he still remembered the month 3 /24 lesson. The planning method is in [CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo).
- **Internal ingress only.** The ACA environment is internal. Public traffic arrives through Azure Front Door with WAF (web firewall), via Private Link or the hub, the same as for AKS.
- **One way out.** Both subnets send `0.0.0.0/0` (all traffic) to Azure Firewall in the hub through user-defined routes. So the allow-lists of the airline partners and the payment provider see the same outgoing IPs. See [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).
- **One private DNS setup.** Service Bus, Cosmos DB and Key Vault have private endpoints. Both platforms find them through the same private DNS zones linked to the spoke. The DNS trap is covered in [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16).
- **Calls between platforms go through a gateway, not around it.** `rewards-worker` on ACA may need basket data from `basket-api` on AKS. It calls the internal Gateway hostname, with a managed identity token. The AKS side treats ACA like any other client: authenticated, authorised and rate-limited.

#### Worked example: rewards-worker asks basket-api a question

1. `rewards-worker` asks the ACA identity endpoint for a token for `basket-api`'s Entra app registration.
2. It calls `https://basket.internal.cloudcart.example` (illustrative). Private DNS gives the IP of the AKS internal Gateway, inside the same spoke.
3. The NSG on the AKS subnet allows the ACA subnet on 443. The Gateway sends the call to `basket-api`. That service checks the token and the caller's app role.
4. Rate limiting at the Gateway matters here. A large backlog in `rewards-worker` could flood checkout with calls. The limit stops CloudCart from causing its own outage.

> **Boundary check:** a shared base makes moves cheap. It does not make the two platforms the same. Ingress, scaling and rollout still behave differently. Every runbook step that says "check the pods" needs an ACA version.

**Edge cases and exceptions:**

- **Cilium policy cannot name ACA apps.** AKS sees ACA traffic as coming from IPs in the environment's subnet, not from labelled pods. Write network policy for that address range (CIDR). Use token checks to know *which* app is calling.
- **Partners see your outgoing IPs.** Both subnets go out through the hub firewall. So a workload that moves up keeps the same public outgoing IPs, and partner allow-lists do not change. If you go around the firewall even once, this promise breaks.

> **Mini-challenge:** someone suggests that `rewards-worker` should call `basket-api`'s pod IPs directly "to skip the Gateway hop". It would work today. Why is it still a bad idea?

<details><summary>Answer</summary>

With CNI Overlay, pod IPs are on the overlay network and normally cannot be reached from the VNet. Even where they can, they change at every rollout and every reschedule. Direct calls also skip the Gateway's authentication, rate limits and monitoring.

So `basket-api` loses its front door for one caller. Call the Service through the Gateway, like every other client.

</details>

#### Shared registry

There is one registry, `crcloudcart`, for both platforms. One build pipeline makes one signed image with an SBOM (a list of the software inside). Each platform pulls it with its own identity that has `AcrPull`.

Image scanning and signing rules apply once. That makes a move cheap: the image does not change when the platform changes. See [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images) for the details.

#### Shared identity

- **One user-assigned managed identity for each service in each environment.** IaC creates it with its data access roles, on either platform.
- On AKS the identity gets a **federated credential** for the service account. On ACA it is attached to the app. When a service moves up, the identity and its roles do not change. Only the way it is attached changes.
- People get access through the same Entra groups. Divya's squad has `Container Apps Contributor`-style rights on the Rewards resource group (limit this with a custom role; check the current built-in roles). They have read-only access to shared dashboards. They have no Kubernetes access, and they do not need it.

#### Shared GitOps

Flux ([Chapter 10](#k8s-gitops)) keeps Kubernetes objects matching Git. By itself it does not deploy Azure resources like Container Apps. CloudCart uses one repository with two deployment paths and one review process:

```mermaid
sequenceDiagram
  autonumber
  participant DEV as Developer
  participant GIT as GitOps repository
  participant FLUX as Flux on AKS
  participant GHA as GitHub Actions
  participant ENT as Microsoft Entra ID
  participant ARM as Azure Resource Manager
  DEV->>GIT: pull request bumps image tag for basket-api and loyalty-api
  GIT-->>DEV: required review and policy checks pass, merge to main
  FLUX->>GIT: poll main, see new commit for clusters prod
  FLUX->>FLUX: kustomize build, apply to aks-cloudcart-prod-uks
  GHA->>GIT: workflow triggered by change under aca prod
  GHA->>ENT: OIDC token exchange for the deploy identity
  ENT-->>GHA: short-lived Azure token
  GHA->>ARM: what-if, then deploy Bicep for loyalty-api
  ARM-->>GHA: new revision created, traffic 10 per cent
  Note over FLUX,ARM: Same repository, same review, same image digests, two reconcilers
```

*AKS pulls changes and ACA has them pushed. Both use one source of truth.*

The ACA path pushes changes, so drift (a difference from Git) is not fixed automatically. CloudCart reduces this risk in two ways:

- A scheduled workflow runs a what-if (a preview of changes) against production every night and alerts on differences.
- Azure Policy blocks production changes from anything except the deployment identity.

Some teams manage ACA from Kubernetes with the Azure Service Operator, so Flux handles both. Check the current docs for its Container Apps support before you rely on it. The pipeline pattern with no secrets is in [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation).

> **Mini-challenge:** during an incident at 02:00, someone raises `loyalty-api`'s minimum replicas from 2 to 6 in the portal. The incident ends. What happens next on ACA? How is it different from the same change made with `kubectl` on AKS?

<details><summary>Answer</summary>

On AKS, Flux sees the difference at its next check and puts the Git value back. This can surprise the person who made the change. On ACA, nothing undoes it automatically.

The portal value stays until the next pipeline deploy replaces it, maybe days later. The nightly what-if job reports the difference in the morning. The fix is the same on both: put the change in Git, or let Git undo it on purpose.

</details>

## Production YAML and commands

The same workload, `rewards-worker`, stands here twice. While you read the AKS version, count the objects that the ACA version didn't need. The worker reads `order-placed` events from a Service Bus topic subscription. It adds points in Cosmos DB.

It scales on the number of waiting messages in the subscription. CloudCart runs it on ACA. The AKS version shows how it would look after a move up. All core services already follow that pattern.

### ACA: the shared environment and the app in Bicep

```bicep
// Shape only: check the current API versions and property names for Microsoft.App before use.
param location string = 'uksouth'
param acaSubnetId string                     // delegated subnet in the CloudCart prod spoke
param logAnalyticsCustomerId string
@secure()
param logAnalyticsSharedKey string
param serviceBusNamespace string = 'sb-cloudcart-prod-uks'
param imageDigest string                    // set by the pipeline, never a mutable tag

// One user-assigned identity per service per environment, created before the app.
resource rewardsId 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-rewards-worker-prod'
  location: location
}

resource env 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'cae-cloudcart-loyalty-prod-uks'
  location: location
  properties: {
    vnetConfiguration: {
      infrastructureSubnetId: acaSubnetId
      internal: true                         // no public ingress; Front Door reaches it privately
    }
    workloadProfiles: [
      { name: 'Consumption', workloadProfileType: 'Consumption' }
      {
        name: 'general-d4'                   // reserved capacity for the hot-path API
        workloadProfileType: 'D4'
        minimumCount: 1
        maximumCount: 4
      }
    ]
    appLogsConfiguration: {
      destination: 'log-analytics'           // the same workspace AKS uses
      logAnalyticsConfiguration: {
        customerId: logAnalyticsCustomerId
        sharedKey: logAnalyticsSharedKey
      }
    }
    zoneRedundant: true                      // check the current docs for subnet and region requirements
  }
}

resource rewards 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'rewards-worker'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${rewardsId.id}': {} }
  }
  properties: {
    environmentId: env.id
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      // No ingress block: this is a background worker.
      registries: [
        { server: 'crcloudcart.azurecr.io', identity: rewardsId.id }   // AcrPull granted to this identity
      ]
    }
    template: {
      containers: [
        {
          name: 'rewards-worker'
          image: 'crcloudcart.azurecr.io/rewards-worker@${imageDigest}'
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: [
            { name: 'AZURE_CLIENT_ID', value: rewardsId.properties.clientId }   // explicit ManagedIdentityCredential
            { name: 'SERVICEBUS_FQDN', value: '${serviceBusNamespace}.servicebus.windows.net' }
            { name: 'OTEL_SERVICE_NAME', value: 'rewards-worker' }
          ]
          probes: [
            { type: 'Startup',   httpGet: { path: '/health/startup', port: 8080 }, periodSeconds: 2, failureThreshold: 30 }
            { type: 'Liveness',  httpGet: { path: '/health/live',    port: 8080 }, periodSeconds: 10 }   // process only, never the database
            { type: 'Readiness', httpGet: { path: '/health/ready',   port: 8080 }, periodSeconds: 5 }
          ]
        }
      ]
      scale: {
        minReplicas: 0
        maxReplicas: 60
        rules: [
          {
            name: 'order-placed-backlog'
            custom: {
              type: 'azure-servicebus'
              metadata: {
                topicName: 'order-placed'
                subscriptionName: 'rewards'
                namespace: serviceBusNamespace
                messageCount: '50'           // target backlog per replica
              }
              identity: rewardsId.id         // KEDA authenticates with the managed identity, no connection string
            }
          }
        ]
      }
    }
  }
}
```

Notice these points:

- There are no secrets anywhere.
- The image is fixed by its digest (content hash).
- The liveness probe checks only the process.
- The scale rule signs in with the same managed identity as the code.
- The environment is internal and in CloudCart's own subnet.

### AKS: the same worker, if it graduates

```yaml
# rewards-worker on aks-cloudcart-prod-uks, namespace loyalty.
apiVersion: v1
kind: ServiceAccount
metadata:
  name: rewards-worker
  namespace: loyalty
  annotations:
    azure.workload.identity/client-id: "00000000-0000-0000-0000-000000000000"   # id-rewards-worker-prod, same identity as on ACA
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: rewards-worker
  namespace: loyalty
  labels: { app.kubernetes.io/name: rewards-worker, app.kubernetes.io/part-of: rewards }
spec:
  # No replicas field: KEDA's HPA owns the count. A value here would be
  # re-applied by Flux on every reconcile and fight the autoscaler.
  revisionHistoryLimit: 5
  strategy:
    type: RollingUpdate
    rollingUpdate: { maxSurge: 25%, maxUnavailable: 0 }
  selector:
    matchLabels: { app.kubernetes.io/name: rewards-worker }
  template:
    metadata:
      labels:
        app.kubernetes.io/name: rewards-worker
        azure.workload.identity/use: "true"      # webhook injects the projected token and env vars
    spec:
      serviceAccountName: rewards-worker
      automountServiceAccountToken: false        # the Workload Identity token is projected separately
      terminationGracePeriodSeconds: 60          # finish the in-flight message, then exit
      securityContext:
        runAsNonRoot: true
        runAsUser: 64198                         # the non-root user in the chiseled image (check your base image's UID)
        seccompProfile: { type: RuntimeDefault }
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: ScheduleAnyway
          labelSelector: { matchLabels: { app.kubernetes.io/name: rewards-worker } }
      containers:
        - name: rewards-worker
          image: crcloudcart.azurecr.io/rewards-worker@sha256:REPLACE_WITH_DIGEST
          ports: [{ name: health, containerPort: 8080 }]
          env:
            - { name: SERVICEBUS_FQDN, value: sb-cloudcart-prod-uks.servicebus.windows.net }
            - { name: OTEL_SERVICE_NAME, value: rewards-worker }
          resources:
            requests: { cpu: 500m, memory: 1Gi }
            limits: { memory: 1Gi }             # memory limit equals request; no CPU limit, to avoid throttling
          startupProbe:
            httpGet: { path: /health/startup, port: health }
            periodSeconds: 2
            failureThreshold: 30
          livenessProbe:
            httpGet: { path: /health/live, port: health }   # process health only
            periodSeconds: 10
          readinessProbe:
            httpGet: { path: /health/ready, port: health }
            periodSeconds: 5
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
          volumeMounts:
            - { name: tmp, mountPath: /tmp }
      volumes:
        - name: tmp
          emptyDir: { sizeLimit: 64Mi }
---
apiVersion: keda.sh/v1alpha1
kind: TriggerAuthentication
metadata:
  name: rewards-servicebus
  namespace: loyalty
spec:
  podIdentity:
    provider: azure-workload               # KEDA's operator identity must be federated too; see Chapter 9
---
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: rewards-worker
  namespace: loyalty
spec:
  scaleTargetRef: { name: rewards-worker }
  minReplicaCount: 0
  maxReplicaCount: 60
  cooldownPeriod: 300
  triggers:
    - type: azure-servicebus
      authenticationRef: { name: rewards-servicebus }
      metadata:
        namespace: sb-cloudcart-prod-uks
        topicName: order-placed
        subscriptionName: rewards
        messageCount: "50"
```

The AKS version needs more than the ACA version:

- a service account with an annotation;
- a federated credential (in IaC, not shown);
- a pod security context and topology spread (placing pods on different nodes or zones);
- a `TriggerAuthentication` and KEDA's own identity;
- the namespace's quota, network policy and RoleBindings (not shown).

Each of these is worth having on AKS. The loyalty squad did not have to do any of them on ACA.

### Commands

```bash
# ACA: create the environment on the workload profiles model, internal, in the spoke subnet.
az containerapp env create \
  --name cae-cloudcart-loyalty-prod-uks \
  --resource-group rg-cloudcart-loyalty-prod \
  --location uksouth \
  --infrastructure-subnet-resource-id "$ACA_SUBNET_ID" \
  --internal-only true \
  --enable-workload-profiles \
  --logs-workspace-id "$LAW_CUSTOMER_ID" --logs-workspace-key "$LAW_KEY"

# Add a Dedicated profile for the hot-path API (check the profile types in your region).
az containerapp env workload-profile add \
  --name cae-cloudcart-loyalty-prod-uks \
  --resource-group rg-cloudcart-loyalty-prod \
  --workload-profile-name general-d4 \
  --workload-profile-type D4 \
  --min-nodes 1 --max-nodes 4

# Canary a new loyalty-api revision at 10 per cent, then promote.
az containerapp revision list -n loyalty-api -g rg-cloudcart-loyalty-prod -o table
az containerapp ingress traffic set -n loyalty-api -g rg-cloudcart-loyalty-prod \
  --revision-weight loyalty-api--v42=90 loyalty-api--v43=10

# Forensics on ACA: system and console logs, replicas, and a shell where the image has one.
az containerapp logs show -n rewards-worker -g rg-cloudcart-loyalty-prod --type system --follow
az containerapp logs show -n rewards-worker -g rg-cloudcart-loyalty-prod --type console --tail 100
az containerapp replica list -n rewards-worker -g rg-cloudcart-loyalty-prod -o table
az containerapp exec -n loyalty-api -g rg-cloudcart-loyalty-prod   # chiseled images have no shell, so use logs and debug endpoints

# AKS: the same questions, answered with the Kubernetes API.
az aks get-credentials -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks
kubectl -n loyalty get deploy,pods,scaledobject
kubectl -n loyalty describe pod -l app.kubernetes.io/name=rewards-worker
kubectl -n loyalty logs deploy/rewards-worker --previous
kubectl -n loyalty get events --sort-by=.lastTimestamp
kubectl auth can-i --list --as=system:serviceaccount:loyalty:rewards-worker -n loyalty
```

```kql
// One query for both platforms: errors per service in the last hour, from the shared workspace.
// Table and column names differ by platform and log mode; shape only, check your workspace schema.
union
  (ContainerAppConsoleLogs_CL | project TimeGenerated, Service = ContainerAppName_s, Line = Log_s),
  (ContainerLogV2 | project TimeGenerated, Service = ContainerName, Line = tostring(LogMessage))
| where TimeGenerated > ago(1h)
| where Line has_any ("error", "exception", "fail")
| summarize Errors = count() by Service, bin(TimeGenerated, 5m)
| order by Errors desc
```

### Production checklist

"And which box is mine?" asks Kiran.

"Number ten," says Ritu. "At 3 a.m. you open one workspace, not two."

- [ ] The decision record names the platform. For AKS, it also names the exact hard requirement.
- [ ] One service, one platform. No service has replicas on both.
- [ ] The ACA environment is internal, in its own subnet in the CloudCart spoke, sized for growth.
- [ ] Outgoing traffic from both platforms goes through Azure Firewall with user-defined routes. Partner allow-lists see the same IPs.
- [ ] Images come only from `crcloudcart`, fixed by digest, signed, scanned, pulled with a managed identity.
- [ ] One user-assigned identity for each service in each environment, with data access roles only. No connection strings.
- [ ] Secrets come from Key Vault (CSI on AKS, Key Vault references on ACA).
- [ ] Liveness probes check the process only. Startup probes cover slow starts. Readiness shows the real dependencies.
- [ ] ACA apps that users wait for keep more than zero replicas. Mostly idle apps scale to zero.
- [ ] Both platforms log to the same workspace with the same `service.name` and environment labels.
- [ ] Every deployment comes from Git: Flux for AKS, an OIDC pipeline with what-if for ACA, plus a nightly drift check.
- [ ] Azure Policy blocks public ingress without IP restrictions, and images not from the registry, on ACA.
- [ ] The cost model is run again every quarter for the largest steady workloads on each platform.
- [ ] Reviews to move up or to simplify happen when a trigger is met, not when someone just feels like it.

## War stories

In both stories, everybody was happy at first, and for good reasons. Look for the question that nobody asked.

> [!WARNING]
> Scaling to zero makes the first caller wait while the app starts. Check how long your callers will wait.

> **War story:** *The cold start that broke the partner.* A team moved a webhook receiver to a platform that scales to zero, and was happy about the saving. The partner's webhook client had a four-second timeout and no retries for one event type. The first event after every quiet night arrived during a cold start of about six seconds. It timed out and was lost. Nobody noticed for three weeks. Then the partner's data check showed the missing events. **Lesson:** scale to zero moves cost from your bill to your first caller's waiting time. Read your callers' timeout and retry rules before you set min replicas to zero. Also alert on the first request after an idle time.

> **War story:** *The second platform nobody owned.* A company let one squad use a serverless container platform "as an experiment". Two years later, 40 services ran there. They had their own registry and their own way of storing secrets (connection strings in app settings). Half had public ingress, and there was no on-call runbook. A security test found more problems there in one day than in the Kubernetes setup in a year. **Lesson:** a second platform is fine. A second set of foundations is how you get hacked. Decide the landing zone, identity, registry and policy for the second platform before the first service goes live, and give it an owner.

## Interview corner

These questions test your reasons, not your favourite. Name the need that drives each choice.

**Q1. Azure Container Apps is "built on Kubernetes". Why wouldn't you just use AKS for everything?**

On AKS you pay for control, and control brings work. There are version upgrades three times a year, node images, add-ons, network design, policy, capacity and debugging. You also pay for nodes whether you use them or not.

ACA runs the same kinds of parts (Kubernetes, KEDA, Envoy, optional Dapr) and gives me fewer controls. Some teams run stateless services, workers and jobs and do not need the Kubernetes API. For them, those controls are enough. I also get scale to zero and no platform upgrades.

I would use AKS where there is a hard requirement. Examples are CRDs and operators, DaemonSets, and privileged or host access. Others are block storage per replica, Windows containers, pod-level network policy or deep GPU control. I would also use it for a large steady load where packed nodes are cheaper.

The full senior-level answer is [Q36. Azure Container Apps vs AKS: how do you choose?](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

**Q2. Your CFO says "ACA bills per second, so it must be cheaper." Is that true?**

Sometimes. Per-second billing wins when the workload is idle or has sudden peaks, because you do not pay for the gaps. Packed nodes with commitments win when the workload is large and steady. The price of each unit is lower, and the platform's fixed cost is shared over more work.

I would model three lines: compute, platform people and waste. I would compare against ACA Dedicated profiles as well as Consumption. I would chart each workload by how busy it is and how big it is. In CloudCart's illustrative model:

- the webhook receiver was about twenty times cheaper on ACA;
- the current core services cost about the same on both;
- the three-year core plan was clearly cheaper on AKS.

**Q3. How do you run AKS and ACA together without doubling your platform?**

I share everything around the compute:

- one VNet design, with separate subnets in the same spoke and one way out through the firewall;
- one registry with signed images;
- one identity model (a user-assigned managed identity per service, federated on AKS and attached on ACA);
- Key Vault for the few secrets;
- one monitoring backend with the same labels;
- one Git repository with two tools that apply it.

Then I write rules for which platform a workload goes to, and a process for moving up. Rule one: one service, one platform.

**Q4. When would you move a service from ACA to AKS, and how?**

Only when a hard requirement appears. Examples: an operator, a DaemonSet, block storage that cannot become a managed service, Windows, deep mesh control, or a cost model that now favours packed nodes.

The image, managed identity, roles, Key Vault and telemetry are shared. So the move is only a new deployment target:

1. Write the Kubernetes manifests.
2. Add a federated credential to the same identity.
3. Run both behind the gateway with a weighted route (a share of traffic to each).
4. Move the traffic over.
5. Remove the ACA app.

If the move needs a rewrite, the base was not shared properly.

For questions on this topic at platform scale (standardising a whole organisation, multi-tenancy, sudden cost growth), see [Tier 3](#k8s-interview-tier3). For the whole-organisation version in the Services track, see [Q51. For the whole organisation, would you standardise on Azure Container Apps or AKS?](#services-interview-principal/h-q51-for-the-whole-organisation-would-you-standardise-on-azure-container-apps-or-aks).

## Check your understanding

**1. ACA runs on Kubernetes. Name three things you can do on AKS that you can't on ACA.**

<details><summary>Answer</summary>

Any three of these:

- use the Kubernetes API with `kubectl`;
- install CRDs and operators;
- run DaemonSets;
- run privileged or host-level containers;
- use an Azure Disk for each replica in a StatefulSet;
- run Windows containers;
- write pod-level Cilium network policy.

</details>

**2. What's the unit of network isolation on ACA, and what does that mean for design?**

<details><summary>Answer</summary>

The environment. Apps in one environment can reach each other. So you design environments as trust zones, each in its own subnet. The price is more IP address planning.

</details>

**3. A webhook receiver on ACA Consumption scales to zero. The caller has a 4-second timeout and no retries. What do you change?**

<details><summary>Answer</summary>

Keep a minimum of 1 replica. Or put something that is always on in front of it, such as an API Management policy that writes to a queue. Scale to zero is only safe when callers can wait or retry.

</details>

**4. Which is cheaper for a 600-unit steady core estate, ACA Consumption or AKS?**

<details><summary>Answer</summary>

In CloudCart's illustrative model, they cost about the same once you include AKS's fixed cost. An ACA Dedicated profile was cheaper than both. The point is the method: model compute, people and waste, and compare against Dedicated profiles too.

</details>

**5. `rewards-worker` gains a need for an operator-managed cache. What happens under the playbook?**

<details><summary>Answer</summary>

A review to move up, under rule 4. First ask whether a managed cache service removes the need. If it does not, the service moves to AKS with the same image, identity and roles, plus a federated credential and Kubernetes manifests.

</details>

**6. Why does CloudCart forbid running one service on both platforms at once, outside a planned migration?**

<details><summary>Answer</summary>

Two scaling models, two probe setups and two rollout systems would fight over one service. During an incident you would have to look in two places. One service, one platform. A planned move runs both behind a weighted route for a short time only.

</details>

## Key takeaways

- ACA is managed Kubernetes with KEDA, Envoy and optional Dapr, and your access is removed. The question is how much Kubernetes you need to see, and who pays to look after it.
- AKS wins on hard requirements: the Kubernetes API, CRDs and operators, DaemonSets, privileged access, block storage, Windows, pod-level network policy, deep GPU control, and large steady fleets.
- ACA wins on time to first deploy, scale to zero, no platform upgrades and teams without Kubernetes skills.
- Cost depends on the shape of the workload. Idle and small favours per-second billing. Steady and large favours packed nodes with commitments. Always compare against Dedicated profiles too.
- Two compute platforms are fine. Two sets of foundations are dangerous. Share the VNet, registry, identity, Key Vault, monitoring and Git.
- Write rules a team lead can use alone. Default to ACA. Use AKS only on a written hard requirement. Keep one service on one platform. Move up on a trigger.
- Do not quote ACA limits from memory. Check the current docs and test the one that matters to you.

## Next steps

- [AKS and kubectl cheat sheet](#k8s-cheatsheet)
- [Interview bank · Tier 3, including AKS versus ACA](#k8s-interview-tier3)

## Sources

- Microsoft Learn, Azure Container Apps overview: https://learn.microsoft.com/azure/container-apps/overview
- Microsoft Learn, Azure Container Apps workload profiles: https://learn.microsoft.com/azure/container-apps/workload-profiles-overview
- Microsoft Learn, Azure Container Apps plan types and billing: https://learn.microsoft.com/azure/container-apps/plans and https://learn.microsoft.com/azure/container-apps/billing
- Microsoft Learn, Azure Container Apps networking and custom VNets: https://learn.microsoft.com/azure/container-apps/networking
- Microsoft Learn, Azure Container Apps scaling: https://learn.microsoft.com/azure/container-apps/scale-app
- Microsoft Learn, Azure Container Apps serverless GPUs: https://learn.microsoft.com/azure/container-apps/gpu-serverless-overview
- Microsoft Learn, Azure Container Apps quotas: https://learn.microsoft.com/azure/container-apps/quotas
- Microsoft Learn, compare Container Apps with other Azure container options: https://learn.microsoft.com/azure/container-apps/compare-options
- Microsoft Learn, AKS supported Kubernetes versions: https://learn.microsoft.com/azure/aks/supported-kubernetes-versions
- Microsoft Learn, AKS pricing tiers: https://learn.microsoft.com/azure/aks/free-standard-pricing-tiers
- Microsoft Learn, Azure CNI powered by Cilium: https://learn.microsoft.com/azure/aks/azure-cni-powered-by-cilium
- Microsoft Learn, AKS workload identity: https://learn.microsoft.com/azure/aks/workload-identity-overview
- Microsoft Learn, node auto-provisioning: https://learn.microsoft.com/azure/aks/node-auto-provisioning
- Microsoft Learn, GitOps with Flux v2: https://learn.microsoft.com/azure/azure-arc/kubernetes/tutorial-use-gitops-flux2
- KEDA documentation: https://keda.sh/docs/
- Dapr documentation: https://docs.dapr.io/
- Envoy proxy documentation: https://www.envoyproxy.io/docs
- Kubernetes documentation: https://kubernetes.io/docs/
- Azure pricing calculator: https://azure.microsoft.com/pricing/calculator/
- AKS engineering blog: https://blog.aks.azure.com/
- AKS cost analysis. https://learn.microsoft.com/azure/aks/cost-analysis
