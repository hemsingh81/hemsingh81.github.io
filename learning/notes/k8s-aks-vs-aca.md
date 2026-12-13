---
title: Chapter 11 · When AKS beats Azure Container Apps, and when it doesn't
track: Kubernetes and AKS
date: 2026-12-02
summary: Mahesh's month-10 debate turned into rules, covering what Azure Container Apps really is under the hood (managed Kubernetes with KEDA, Envoy and Dapr, workload profiles, Consumption and Dedicated plans), twelve dimensions where AKS and ACA differ, an illustrative cost crossover, a decision playbook with concrete scenarios, and how CloudCart runs both platforms side by side on one VNet, one registry, one identity model and one Git repository.
---

## In short

Azure Container Apps (ACA) **is** Kubernetes. It's Kubernetes that Microsoft runs for you, with the parts most teams never touch removed and three open-source projects bolted on: **KEDA** for scaling, **Envoy** for ingress and **Dapr** for optional distributed-app building blocks. AKS is Kubernetes where you hold the keys: the API, the nodes, the network, the add-ons and the upgrades.

So the question is never "Kubernetes or not". It's **"how much of Kubernetes do you need to see, and who pays to look after it?"**

- **ACA wins** when a team wants to ship stateless HTTP services, event-driven workers and jobs; when traffic is spiky or idle at night; when the team has no Kubernetes skills and no wish to gain them; and when the platform team is the bottleneck.
- **AKS wins** when you need something ACA hides: CRDs and operators, DaemonSets, privileged or host-level access, block storage for StatefulSets, Windows containers, fine-grained network policy and eBPF tooling, a service mesh you control, or very large steady fleets where packing nodes tightly beats per-second billing.
- **Most organisations of CloudCart's size run both.** The trick is to share everything *around* the compute (the VNet, the registry, the identity model, Key Vault, the Git repository, the observability backend) so that moving a workload between platforms is a change of deployment target, not a re-platforming project.

Key facts to anchor on:

- ACA environments come in a **workload profiles** model with a serverless **Consumption** profile and **Dedicated** profiles (reserved VM-based capacity of a size you choose, including GPU profiles). Limits per replica, per app and per environment change often: **check the current docs** before you quote any of them.
- ACA **serverless GPUs** (A100 and T4, scale to zero, per-second billing) went GA in March 2025 on Consumption GPU profiles. Dedicated GPU profiles must be added when the environment is created.
- On AKS, CloudCart runs Kubernetes 1.37 on the **Standard** tier, with Azure CNI Overlay powered by Cilium, NAP, the KEDA add-on (2.20.2 on 1.37), Workload Identity, Gateway API through app routing on Istio, and Flux v2.
- The rule CloudCart ended up with fits on a sticky note: **start on ACA unless a hard requirement says AKS; graduate to AKS when a hard requirement appears; never move for fashion.**

> 🔗 **Deep dive:** the basics of the compute choice, with the full comparison table across App Service, Functions, Container Apps and AKS, live in the Services track at [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment), [4. Azure Kubernetes Service (AKS): owning the building](#services-compute/h-4-azure-kubernetes-service-aks-owning-the-building) and [Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see). This chapter assumes you've read them and goes a level deeper: what ACA does underneath, where each platform's ceilings are, and how to run both without building two platforms.

## The cluster crisis

### Month 10, Monday 09:00: the eleven-day namespace

By month 10, CloudCart's AKS platform is something to be proud of. Nine months ago it was a single node pool on the Free tier with no SLA. Today `aks-cloudcart-prod-uks` runs about 30 services across the `system`, `apps` and `batch` pools plus NAP-provisioned capacity. Pods scale from 0 to 500 on the `orders` queue during flash sales. Everything ships through Flux. Shekhar's pen-test findings are closed. Indira's on-call rota has had three quiet weeks in a row.

Then Malini Gadgil's loyalty squad arrives.

Malini leads the new loyalty squad: five developers, all strong in .NET and React, none of whom has ever written a Kubernetes manifest. Their brief from the business is clear and urgent. They have eight weeks to launch CloudCart Rewards: a `loyalty-api` for points balances, a `rewards-worker` that reads order events and awards points, a `partner-webhooks` receiver for two airline partners, and a nightly `points-expiry` job.

On Monday of month 10, Malini sends Mahesh Ranganathan, the CTO, a short message. You're copied in.

> **Malini:** "We raised our platform request eleven days ago. We still don't have a namespace in production. I'm not blaming Sarita's team, they're drowning. But on Friday one of my developers deployed the whole of Rewards to Container Apps in a sandbox subscription in an afternoon. It scales to zero at night. Why are we queueing for Kubernetes?"

### What the eleven days were made of

You ask Sarita Paranjape, the platform team lead, to walk you through the ticket. She isn't defensive. She's tired. Her team is four people, and here is what a new team needs before its first pod runs in production on AKS:

1. A namespace with labels, a ResourceQuota and a LimitRange.
2. Entra groups and RoleBindings for the squad (developers get `edit` in their namespace, nothing cluster-wide, after Shekhar's month 7 findings).
3. A default-deny NetworkPolicy plus allow rules to the services they call.
4. A Pod Security Admission label set to `restricted`.
5. A user-assigned managed identity, a federated identity credential for each Kubernetes service account, and data-plane role assignments on Service Bus and Cosmos DB.
6. A Key Vault, the Secrets Store CSI `SecretProviderClass`, and rotation turned on.
7. An `HTTPRoute` on the shared Gateway, a DNS record and a certificate.
8. A KEDA `ScaledObject` with a `TriggerAuthentication` that uses Workload Identity.
9. A Flux `Kustomization` and a folder in the GitOps repository, plus review by the platform team.
10. Dashboards and alert rules in the shared Azure Monitor workspace.

Each step is right. Each one is a lesson from a crisis earlier in this track. Together, they're a queue.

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

*Thirty-four tickets for four people. Most are about onboarding, not running the platform.*

### Tuesday: the counter-argument

Sarita's reply to Malini, sent on Tuesday and copied to Mahesh, is just as reasonable:

> **Sarita:** "If loyalty goes to Container Apps, we'll have two platforms, two ways to deploy, two ways to do identity, two sets of dashboards and two on-call runbooks. In six months a third team will want Cloud Run-style simplicity for something that needs a CRD, and we'll be back here. We spent nine months making AKS boring. Let's fix onboarding, not fork the platform."

She also has a list of things her team runs that she doesn't believe ACA can do: the search index StatefulSet on Premium SSD disks, the Cilium network policies with FQDN egress rules from ACNS, the Fluent Bit DaemonSet that ships audit logs, the OpenTelemetry Collector DaemonSet, the GPU node pool the data team is asking for, and the operators (cert-manager and the Flux controllers themselves).

Govind Thakkar, the network engineer, adds one more worry: "Every new environment is a new subnet. I've already had one subnet exhaustion this year. I'm not doing it twice."

### Wednesday: Mahesh asks for rules, not a religion

Mahesh calls a two-hour session for Friday. His invitation sets the tone:

> **Mahesh:** "I don't want an AKS team and an ACA team throwing benchmarks at each other. I want a set of rules a new team lead can apply on their own in ten minutes, that tells them where their workload goes and why. Bring evidence on twelve dimensions. Malini argues for ACA, Sarita argues for AKS. Our new principal architect will chair, and write the rules."

That's you.

```mermaid
timeline
  title Month 10, from complaint to rules
  section Week 1
    Monday : Malini's eleven-day namespace message
    Tuesday : Sarita replies with the two-platform risk
    Wednesday : Mahesh asks for rules on twelve dimensions
    Friday : The debate, chaired by you
  section Week 2
    Monday : Loyalty pilot on ACA in the CloudCart VNet
    Thursday : Shared landing zone for ACA agreed with Govind
  section Week 3
    Tuesday : Rules published as an architecture decision record
    Friday : First graduation review of a borderline workload
  section Week 4
    Wednesday : Rewards live on ACA, core commerce stays on AKS
```

### Friday: the debate

You open the session with one slide: the twelve dimensions, and a promise that every claim made in the room must be backed by a test, a doc link or an invoice. Then you let Malini and Sarita go.

**Malini's case for ACA**, in her words:

- "Rewards is four stateless things: an API, a queue worker, a webhook receiver and a nightly job. That's exactly what Container Apps was built for."
- "`partner-webhooks` gets maybe 200 calls a day. On AKS it holds two replicas and its share of a node all night. On ACA it scales to zero."
- "My developers know containers and health checks. They don't know RoleBindings, PSA labels or what a CRD is, and they shouldn't need to. ACA's revisions, managed certificates, KEDA scaling, managed identity and Key Vault references cover our whole checklist."
- "If we hit a wall, we move. It's the same container image."

**Sarita's case for AKS**:

- "One platform means one set of guardrails. Every control we built after the pen test lives in Kubernetes objects. ACA has different controls, and someone has to prove they're equivalent."
- "Per-second billing is lovely at low volume. At our core volumes, a well-packed node is cheaper. We've proven it."
- "ACA hides the control plane. On the night it misbehaves, we can't `kubectl describe` our way out. We raise a ticket."
- "Two platforms double the upgrade, security and on-call surface."

Indira, as on-call lead, makes the point that stops the room arguing: "I don't care which platform. I care that whatever pages me at 3 a.m. has logs in the same place, alerts that look the same and a runbook that starts the same way."

By 11:00 you have the shape of the answer on the whiteboard. Both of them are right about different workloads. The real cost isn't running two compute platforms. It's running two **everything-else**. So you decide that CloudCart will share everything around the compute, and you write rules for what goes where.

### What the debate found

The evidence from the session, condensed:

- **The bottleneck was onboarding, not Kubernetes.** Nine of the ten onboarding steps could be templated. Sarita's team took that away as its own project: a namespace "vending" template in the GitOps repository.
- **Rewards had no hard requirement for AKS.** Every Rewards need was met natively by ACA, inside CloudCart's VNet, pulling from `crcloudcart`, using managed identities.
- **Core commerce had several hard requirements.** The search StatefulSet, DaemonSets, Cilium FQDN policies, operators and a coming GPU workload all meant AKS.
- **Cost depends on duty cycle and scale.** For idle-heavy, small services ACA was far cheaper on the invoice. For the steady catalogue, and for the core estate as it grows, well-packed AKS nodes were cheaper per unit of compute. The bursty `order-worker` came out about even. All of these were illustrative estimates, not quotes.
- **The scary part was drift between platforms**, not the platforms themselves. Two identity models, two secret patterns or two deployment pipelines would make every incident harder.

The rest of this chapter is the reasoning behind those findings and the rules that came out of them.

## Under the hood

### The serviced apartment and the building you own

The Services track's analogy holds: ACA is a **serviced apartment**, AKS is **owning the building**. Push it one step further. A serviced apartment block *has* a boiler room, lifts, wiring and a caretaker. You just don't get the keys to the boiler room. ACA has a Kubernetes control plane, nodes, a CNI, an ingress proxy and an autoscaler. You get a smaller, safer set of controls on top of them, and Microsoft's engineers hold the boiler-room keys.

That framing matters because it kills two myths at once:

- **Myth one: "ACA isn't real Kubernetes, so it isn't production grade."** It runs on Kubernetes primitives and battle-tested open-source components. What it removes is *your access*, not the engineering underneath.
- **Myth two: "ACA is just AKS without the hassle."** It's not AKS. You can't reach its API server, install a CRD, schedule a DaemonSet or pick its CNI. Things you'd do with a `kubectl` command on AKS either have an ACA-native equivalent, or they can't be done.

### What an ACA environment is made of

An ACA **environment** is the boundary. It owns one virtual network integration (your subnet, or a Microsoft-managed one), one internal DNS zone, one log destination and one ingress layer. Inside it you create **container apps** and **jobs**. Every change to an app's template creates an immutable **revision**.

Underneath, on infrastructure you never see, Microsoft runs Kubernetes clusters that host your environment. The pieces you interact with map onto open-source components:

| What you configure in ACA | What does the work underneath | The AKS equivalent you'd run yourself |
|---|---|---|
| Ingress (external, internal, TCP), custom domains, managed certificates, traffic weights | **Envoy**, operated per environment | Gateway API on app routing (Istio) or AGC, cert-manager, a Gateway and HTTPRoutes |
| Scale rules (HTTP concurrency, TCP, CPU, memory, Service Bus, Event Hubs, Kafka and more) | **KEDA** plus an HTTP scaler that can hold requests while a replica starts | KEDA add-on with `ScaledObject` and `TriggerAuthentication`, HPA |
| Dapr enabled on an app, Dapr components on the environment | **Dapr** control plane and sidecars, managed | Dapr extension for AKS, which you upgrade and operate |
| App name based service discovery (`http://loyalty-api`) | Internal DNS and Envoy routing | Kubernetes Services and CoreDNS |
| Revisions, labels and traffic splitting | Versioned deployments and weighted Envoy routes | Deployments plus Argo Rollouts or Flagger |
| Jobs: manual, scheduled, event-driven | Run-to-completion workloads, event-driven ones scaled by KEDA | Kubernetes `Job`, `CronJob`, KEDA `ScaledJob` |
| Managed identity on the app | A platform identity endpoint inside the replica | Workload Identity with federated credentials |
| Secrets with Key Vault references | Platform-managed secret sync | Secrets Store CSI driver with the Key Vault provider |
| Workload profiles | Node pools of a given VM family, managed for you | Node pools and NAP |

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

*What Malini's squad sees: apps, revisions, scale rules and a job. What they don't see: nodes, the API server, the CNI, Envoy's configuration and KEDA's operator.*

### A request's journey, including scale from zero

Here's what happens when an airline partner posts a points-accrual webhook at 03:12, while `partner-webhooks` sits at zero replicas. The exact internal mechanism isn't documented in full, so treat the hidden steps as the shape of the behaviour, not a specification.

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

*Scale to zero is a trade: no idle cost, but the first request after quiet pays the cold start. A partner with a 5-second webhook timeout will notice.*

Three consequences:

- **Image size is now a latency budget.** The 1.2 GB images from [Chapter 1](#k8s-containers) would be painful here. A chiseled `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled` base and a trimmed app are the difference between a cold start the partner tolerates and one it times out on.
- **Probes work as in [Chapter 3](#k8s-pod-lifecycle):** startup, liveness and readiness, and a liveness probe still never checks the database.
- **"Min replicas = 1" is a business decision.** For `loyalty-api`, which the checkout page calls, Malini sets a minimum of 2 so there's never a cold start on the hot path. For `partner-webhooks`, the partners agreed to retry, so zero is fine.

### Workload profiles and plans

An environment built on the **workload profiles** model can contain several profiles side by side:

- The **Consumption** profile is serverless. You pay for vCPU-seconds and GiB-seconds while replicas run, plus requests, and apps can scale to zero. You don't choose or see VM sizes.
- **Dedicated** profiles are reserved, VM-based capacity of a family and size you pick (general purpose, memory optimised and GPU families are offered; check the current docs for the names and sizes in your region). You set a minimum and maximum instance count for each profile, and you pay per instance while it runs, whether your apps fill it or not. Several apps can share a Dedicated profile, which behaves a lot like a node pool.
- **GPU profiles** come in two forms: **serverless GPUs** on Consumption GPU profiles (A100 and T4, scale to zero, per-second billing, GA since March 2025), and Dedicated GPU profiles, which must be added when the environment is created.

You'll also meet the older **Consumption-only** environment type in existing estates. New environments should use the workload profiles model; check the current docs for which features (user-defined routes, NAT gateway egress, private endpoints, Dedicated profiles) each type supports, because that list has changed several times.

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

*The same mental model as node pools, with Microsoft running the nodes. The plan choice is per app, not per environment.*

> **Aha!** A Dedicated workload profile is the closest thing ACA has to an AKS node pool. If your argument for AKS is "steady load is cheaper on reserved capacity", check whether a Dedicated profile already gives you that, without the Kubernetes operations.

> **Watch out!** Don't quote ACA limits from memory, blog posts or this page. Maximum replicas per app, CPU and memory per replica on each profile, the number of apps per environment, and the minimum subnet size for each environment type have all changed over time. Put "check the current docs" next to any number you use in a design review, and test the one that matters to you.

### What AKS shows you that ACA doesn't

Earlier chapters walked through AKS's moving parts. Here they are again, as the list of things ACA's design deliberately takes out of your hands:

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

*On AKS, Azure manages the brain. On ACA, Azure manages the brain and the body, and gives you a smaller set of levers.*

Every item in the lower box is a capability **and** a chore. That's the whole debate in one picture.

### How the hidden parts behave when things go wrong

One more under-the-hood point, because it's the one Sarita raised and the one that matters at 3 a.m.

On AKS, when a pod won't start, you have a forensic ladder: `kubectl describe pod`, events, `kubectl logs --previous`, `kubectl debug`, node-level inspection, and the API server audit log. On ACA, your ladder is shorter: the revision's provisioning and running status, the system log stream, console logs in Log Analytics, the replica list, and console access to a running replica (`az containerapp exec`). If the platform itself misbehaves (an environment stuck provisioning, Envoy routing oddities, a scaler that doesn't fire), you raise a support case.

It's a different contract, not a worse one. Indira's view: **a team that can't debug Kubernetes is safer on a platform where it doesn't have to.**

## Boundaries, trade-offs and anti-patterns

### When to use it

"It" in this chapter is the **two-platform model**: ACA for some workloads, AKS for others, with shared foundations. Use it when:

- **You already run AKS for workloads that genuinely need it**, and new teams arrive whose workloads don't. That's CloudCart in month 10.
- **Your platform team is the bottleneck.** If onboarding a stateless API takes weeks because each one needs ten Kubernetes objects, ACA moves a whole class of work off the queue.
- **You have many small, spiky or idle-heavy services**: webhook receivers, internal tools, back-office APIs, scheduled jobs, event handlers that run in bursts.
- **Teams differ in Kubernetes maturity.** Product teams that want to own their runtime without learning Kubernetes are a good fit for ACA. Platform-heavy teams (search, data, ML) fit AKS.
- **You want a cheap, real exit.** Starting on ACA with standard containers, OpenTelemetry and managed identities keeps the move to AKS (or the other way) a change of deployment target.

### When NOT to use it

- **Don't split by team politics.** "The loyalty squad prefers ACA" isn't a rule. "Stateless services with no AKS-only requirement go to ACA by default" is.
- **Don't run two of everything.** Two identity patterns, two secret stores, two log workspaces, two CI systems and two incident runbooks double your security surface. The two-platform model only works with one set of foundations.
- **Don't put one service across both platforms.** A single service with replicas on AKS and ACA gets the worst of both: two scaling models fighting, two sets of probes, two rollout mechanisms. One service, one platform.
- **Don't use ACA to dodge your own guardrails.** If AKS requires a default-deny network policy and PSA `restricted`, the ACA landing zone needs its own equivalents (subnet NSGs, egress through Azure Firewall, no privileged containers, policy on images). Otherwise ACA becomes the place people go to escape controls.
- **Don't move a workload to AKS "to be safe".** Every workload you add to AKS adds onboarding, upgrade and on-call cost. Move only when a hard requirement appears.

### Hard boundaries and costs

These are the things that end the debate for a given workload. Each one is either "ACA can't do this" or "ACA can, but differently, and you must check the current docs". Treat the second column with care: ACA adds features regularly.

| Requirement | AKS | ACA | Verdict |
|---|---|---|---|
| Kubernetes API access, `kubectl`, admission webhooks | Yes | No | AKS |
| Custom resources and operators | Yes | No | AKS |
| DaemonSets, host networking, host paths, privileged containers | Yes, if policy allows | No | AKS |
| Windows containers | Yes, Windows node pools | No, Linux containers | AKS |
| Block storage (Azure Disk) per replica for StatefulSets | Yes, CSI with zonal or ZRS disks | No block disks; Azure Files and ephemeral volumes (check the current docs) | AKS, or a managed data service |
| Your choice of CNI, eBPF dataplane, Cilium network policy, L7 policy | Yes, Cilium and ACNS | No; subnet NSGs and environment ingress controls | AKS |
| A service mesh you configure (mTLS modes, retries, fault injection) | Istio add-on or your own | Envoy managed for you, smaller set of knobs | AKS if you need the knobs |
| Scale the whole platform to zero cost | No: nodes and control plane tier keep billing | Yes, on Consumption | ACA |
| Cold start avoided while still scaling on events | Yes, pods on warm nodes | Yes, with min replicas above 0 | Either |
| GPUs | GPU node pools, your drivers and operators | Serverless and Dedicated GPU profiles | ACA for simple inference, AKS for control |
| Kubernetes version and upgrade timing control | Yes, with all the work that comes with it | No; platform upgrades are Microsoft's | Depends on whether you want the control |

The costs that don't fit in a table:

- **AKS's fixed cost is people.** Upgrades every few months, add-on versions, node images, Gateway migrations (Chapter 5's NGINX retirement), policy, capacity and debugging. CloudCart funds four platform engineers. That's the real price of "full control".
- **ACA's fixed cost is the ceiling.** When you hit a limit, you can't patch around it. You redesign, raise a support case or move platforms.
- **Running both costs a little more than either alone**: a second landing zone, a second deployment target in pipelines and two sets of platform docs. Sharing foundations keeps that cost small.

> **Watch out!** "We might need a CRD one day" isn't a hard requirement. It's a reason to keep your containers portable. Write the requirement down when it's real, with the workload that needs it.

## AKS vs Azure Container Apps lens

In most chapters this section shows what ACA abstracts for one topic. In this chapter it **is** the topic. Here are the twelve dimensions from Mahesh's session, each with what CloudCart found.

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

#### 1. Control plane access

**AKS:** you get the Kubernetes API. You can list every object, install admission webhooks (Kyverno, Gatekeeper through Azure Policy), read audit logs, run `kubectl debug`, and build automation against the API. You also own the risks: a CI script that hammers the API server ([Chapter 2](#k8s-control-plane)'s month 1 crisis) is your outage.

**ACA:** you get the Azure Resource Manager API for apps, revisions, jobs and environments, plus `az containerapp` and IaC. No Kubernetes API. You can't watch Kubernetes events or write a controller that reacts to pod changes. You can react to Azure events and logs.

**CloudCart finding:** Rewards needed nothing from the Kubernetes API. The platform team's own tooling (Flux, cert-manager, policy) needs it absolutely.

#### 2. Networking and eBPF

**AKS:** you choose the network model. CloudCart moved ([Chapter 4](#k8s-networking)) from flat Azure CNI (and a /24 that ran out of addresses in month 3) to **Azure CNI Overlay powered by Cilium**. That gives an eBPF dataplane, Cilium network policies and, with the paid ACNS add-on, FQDN-based egress filtering, L7 policy and flow observability. kubenet retires on 2028-03-31, and Azure NPM on Linux on 2028-09-30, so this is also the path every AKS cluster is on anyway.

**ACA:** the environment integrates with a subnet in your VNet. Apps talk to each other inside the environment through Envoy. You control the edge (internal or external ingress, IP restrictions, client certificates, custom domains) and the subnet (NSGs, user-defined routes to Azure Firewall, NAT gateway for egress, on the workload profiles model; check the current docs). You can't write a pod-to-pod network policy inside the environment, and there's no eBPF tooling for you to use.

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

*On AKS you segment pod by pod. On ACA the environment is the segment, so you split sensitive apps into separate environments and control egress at the firewall.*

**CloudCart finding:** Rewards is one trust zone, so one environment with firewall-controlled egress is enough. Checkout, which talks to the payment provider and holds the highest-risk data, needs per-pod policy and stays on AKS.

> **Interview tip:** when someone says "ACA has no network policies", the principal answer is "the environment is the policy boundary, so you design environments as trust zones". Then name the cost: more environments means more subnets, so it's an IP-planning decision too.

#### 3. CRDs and operators

**AKS:** you can install any operator: cert-manager, Flux, Argo Rollouts, database operators, the Azure Service Operator. The platform team can teach the cluster new nouns.

**ACA:** no CRDs. The nouns are fixed: environment, app, revision, job, Dapr component, certificate. (Dapr and KEDA basics are in [Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda), including [6. Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps).) Some things operators do on AKS come built in (certificates, scaling, Dapr). Anything else lives outside, as an Azure service or your own app.

**CloudCart finding:** this was Sarita's strongest argument for core platform work and irrelevant to Rewards.

#### 4. StatefulSets and GPUs

**StatefulSets.** On AKS you get StatefulSets with a PersistentVolumeClaim per replica, backed by Azure Disk (zonal LRS, or ZRS for zone failover) or Azure Files. [Chapter 7](#k8s-stateful-storage) told the month 6 story: the search index lost its disk on a node drain and an Azure Disk was pinned to a zone. AKS lets you fix that properly, with ZRS disks, topology-aware scheduling and PDBs.

On ACA there's no StatefulSet and no per-replica block disk. Volumes are Azure Files shares, ephemeral storage and secret volumes (check the current docs for NFS and other options). Replicas are interchangeable. That's a feature for stateless apps and a wall for databases and search indexes.

The principal move is often to ask whether the state belongs in a container at all. Chapter 7's RabbitMQ should have been Service Bus. A lot of "we need StatefulSets" is really "we haven't picked the managed service yet".

**GPUs.** AKS gives you GPU node pools where you choose the VM size, the driver installation route and the device plugin or operator, and you run long-lived, finely scheduled GPU workloads (training, batch inference, multi-instance GPU). ACA gives you **serverless GPUs** (A100 and T4, scale to zero, per-second billing, GA March 2025) and Dedicated GPU profiles. For an inference endpoint with bursty traffic, ACA serverless GPU is often the simplest answer. For a data team that wants custom CUDA drivers and fine-grained GPU scheduling, AKS.

**CloudCart finding:** the data team's recommendations model starts as an ACA serverless GPU app. If it grows into nightly training jobs that need custom scheduling, it graduates to an AKS GPU pool.

#### 5. DaemonSets

**AKS:** DaemonSets put one pod on every node: log shippers, the OpenTelemetry Collector agent, security sensors (Defender for Containers' sensor runs this way), Cilium itself, CSI drivers.

**ACA:** no DaemonSets, and no nodes to put them on. Logging and metrics go through the platform's built-in pipeline to Log Analytics, or through the environment's managed OpenTelemetry agent (check the current docs for what it exports and where). If you need a sidecar per replica, ACA supports sidecar and init containers in the app template.

**CloudCart finding:** the audit-log DaemonSet exists because AKS nodes exist. On ACA, the equivalent evidence comes from Azure Monitor and the environment's logs, so there's nothing to deploy.

#### 6. Scale to zero

**AKS:** pods can scale to zero with KEDA ([Chapter 9](#k8s-autoscaling): `order-worker` goes from 0 to 500 on queue depth). The **cluster** can't. The control plane tier is billed, the system pool runs, and NAP or the cluster autoscaler can only shrink user capacity so far. Idle cost is never zero.

**ACA:** an app on the Consumption profile at zero replicas costs nothing for compute. An environment full of idle apps costs very little. You pay the cold start instead, which you manage with minimum replicas on latency-sensitive apps.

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

*Same KEDA idea on both platforms. The difference is what's still billed in the Zero state: on ACA Consumption, almost nothing; on AKS, the nodes that would have hosted the pod.*

#### 7. Cost at small vs massive scale (illustrative)

This is where most debates go wrong, because people compare one line of the bill. Mahesh insisted on a model with three lines: compute, platform people, and waste. All numbers below are **illustrative**, chosen to show the shape of the curve. They aren't Azure prices. Use the Azure pricing calculator and your own invoices for real numbers.

Assumptions for the illustration:

- One "replica unit" is 0.5 vCPU and 1 GiB.
- On **ACA Consumption**, a replica unit running all month costs about **£30** (illustrative). You pay only while it runs.
- On **AKS**, a general-purpose node that fits about 6 replica units after system reservations costs about **£120 a month** (illustrative), so about **£20 a unit at perfect packing**. Small and medium clusters realistically pack at about 65 per cent, so call it **£30 a unit**. A large, well-tuned estate with NAP picking SKUs and a compute savings commitment gets back to about **£20 a unit** in this model.
- AKS has a fixed platform cost: the Standard tier control plane, the system pool, and a share of the platform team's time for upgrades and on-call. Spread over the AKS estate, call it **£6,000 a month** (illustrative) for CloudCart. People cost far more than that in reality; this is only the share you'd save by not running the cluster at all.
- On ACA, the fixed cost is small: platform engineering time to run the landing zone and templates, call it **£1,500 a month** (illustrative).

| Scenario (illustrative) | ACA Consumption | ACA Dedicated profile | AKS, marginal on the existing cluster | AKS, new cluster just for this |
|---|---|---|---|---|
| `partner-webhooks`: 2 units, busy 5 per cent of the time | about £3 | about £60, a share of an always-on instance | about £60, two pods held warm | over £6,000 |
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

*Placements come from CloudCart's illustrative model, not from measurement. The shape is what matters: idle and small favours ACA Consumption, steady and large favours packed nodes.*

What the model teaches:

1. **At small scale, ACA wins by a mile**, because AKS's fixed cost has nothing to spread over. A new AKS cluster for one squad is almost never cheaper.
2. **On an existing, well-run AKS cluster, the marginal cost of a steady workload is low.** The fixed cost is already paid. That's Sarita's point, and it's right for steady load.
3. **At large steady scale, packed nodes plus commitments beat per-second billing.** In the illustration, today's 600-unit core estate is roughly break-even with ACA Consumption once the fixed cost is counted, and the 1,500-unit plan is clearly cheaper on AKS. ACA Dedicated profiles narrow the gap a lot, so compare against them, not just against Consumption.
4. **The waste line decides it.** An AKS cluster at 35 per cent utilisation loses to ACA Consumption at almost any scale. A badly configured ACA app with min replicas at 10 "just in case" loses to anything.

> **Aha!** The cheapest platform is the one whose cost model matches the workload's **shape**. Spiky and idle: pay per second. Steady and large: pay for reserved capacity and pack it. Don't argue platforms; plot the workload.

#### 8. Upgrades and ops overhead

**AKS:** Kubernetes ships three minor releases a year. AKS supports 1.34 to 1.37 today and drops the oldest as new ones arrive; 1.34 reaches end of life in November 2026, which is now past, unless you're on the Premium tier with LTS. Every upgrade means checking deprecated APIs, add-on compatibility, surge settings, PDBs and a soak test. On top of that: node image upgrades, the NGINX to Gateway API migration from [Chapter 5](#k8s-ingress-gateway), and the Azure Linux 2.0 image removal on 2026-03-31 that broke scaling for anyone who hadn't moved. AKS Automatic and auto-upgrade channels take some of this away. They don't take away the testing.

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

**ACA:** Microsoft upgrades the hidden Kubernetes, Envoy, KEDA and the Dapr runtime on its own schedule. You keep your container images patched and your app's own dependencies current, and occasionally adopt a new API version for your IaC. Dapr versions change underneath you, so pin and test the Dapr SDK version your apps use.

**CloudCart finding:** about 40 per cent of the platform team's time goes on upgrades and add-on lifecycle. None of that grows when Rewards lands on ACA.

#### 9. Security and identity

Both platforms reach the same destination by different roads. The destination is CloudCart's month 7 standard: no secrets in config, least-privilege identities, no privileged workloads, egress through a controlled point, signed images from one registry.

| Control | AKS at CloudCart | ACA at CloudCart |
|---|---|---|
| Workload identity | Workload Identity: service account, federated credential, user-assigned managed identity | User-assigned managed identity attached to the app |
| Secrets | Secrets Store CSI with the Key Vault provider and rotation | Key Vault references in app secrets |
| Image pulls | AKS kubelet identity with `AcrPull` on `crcloudcart` | App managed identity with `AcrPull` on `crcloudcart` |
| Workload hardening | PSA `restricted`, non-root, read-only root filesystem | No privileged mode is offered; run as non-root in the image |
| Network | Cilium default deny, FQDN egress via ACNS | Internal environment, NSGs, UDR to Azure Firewall |
| Human access | Entra ID with Kubernetes RBAC, no standing cluster-admin | Azure RBAC on the resource group, no Kubernetes RBAC to manage |
| Threat detection | Defender for Containers (sensor, admission, registry scanning) | Registry scanning plus Azure-level detections (check the current docs for ACA runtime coverage) |
| Policy | Azure Policy for AKS, Gatekeeper constraints | Azure Policy on Container Apps resources |

The identity story is where ACA is simplest. On AKS, [Chapter 8](#k8s-security) walked through the token exchange: the pod's projected service account token, Entra's federated credential match, the access token. On ACA, the app asks a local identity endpoint for a token and gets one. Same managed identity, fewer moving parts. The depth is in [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) and [7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod).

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

**CloudCart finding:** Shekhar ran a short review of the ACA landing zone against the month 7 findings. The ones that mattered (IMDS reachable from any pod, everyone has cluster-admin, no network policy, privileged containers) either can't happen on ACA by design or are covered by environment-level controls. His one new finding: an external-ingress app had been created in the sandbox without IP restrictions. That became an Azure Policy.

#### 10. Observability

**AKS:** Container insights, Azure Monitor managed service for Prometheus, Azure Managed Grafana, plus your OpenTelemetry Collector DaemonSet and the OpenTelemetry SDK in each service. You see everything: node pressure, kubelet events, CoreDNS latency, conntrack, Cilium flows (with ACNS). You also pay for ingesting it, and you tune it.

**ACA:** console and system logs to Log Analytics (or other destinations), built-in metrics, and the managed OpenTelemetry agent at the environment level. You see your app, its replicas and revisions. You don't see nodes, because they aren't yours.

**CloudCart finding:** the important bit is the **backend**. Both platforms send traces to the same Application Insights resources, logs to the same Log Analytics workspace and metrics to the same Azure Monitor workspace, with the same resource attributes (`service.name`, `deployment.environment`, `cloud.platform`). Indira's runbooks start with the same query on either platform. The detailed SLO alerting design is covered in the [Observability and SRE track](#sre-story).

#### 11. Multi-cloud portability

Be honest about what's portable:

- **Container images are portable everywhere.** That's most of the value.
- **Kubernetes manifests are mostly portable** between AKS, EKS and GKE. The non-portable parts are exactly the useful ones: identity (Workload Identity annotations), storage classes, load balancer annotations, Gateway classes, and managed add-ons.
- **ACA definitions aren't portable.** The app's Bicep or Terraform is Azure-specific. The concepts (revisions, scale rules, Dapr components) map to other serverless container platforms, but the files don't.

**CloudCart finding:** CloudCart has no multi-cloud requirement. Mahesh's rule: "portable containers and open telemetry, yes; portable control planes, no". Nobody gets to argue for AKS on portability grounds unless the business has a dated multi-cloud requirement.

#### 12. Team skills

This is the dimension that decides most real cases.

| Skill | Needed on ACA | Needed on AKS |
|---|---|---|
| Building small, secure container images | Yes | Yes |
| Health probes, graceful shutdown, resource sizing | Yes | Yes |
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

*The AKS journey improved a lot after Sarita's namespace vending work. It never became as short as ACA's for a stateless app, and it doesn't need to.*

**CloudCart finding:** the loyalty squad would need about six weeks of Kubernetes learning to be safe on AKS. They have eight weeks to launch. That alone decided Rewards.

### Scoring the twelve dimensions for Rewards and for core commerce

| Dimension | Rewards (loyalty squad) | Core commerce (basket, catalog, checkout, order-worker) |
|---|---|---|
| 1. Control plane access | Not needed: ACA | Needed for platform tooling: AKS |
| 2. Networking and eBPF | One trust zone: ACA | Per-pod policy, FQDN egress: AKS |
| 3. CRDs and operators | None: ACA | cert-manager, Flux, Rollouts: AKS |
| 4. StatefulSets and GPUs | None: ACA | Search StatefulSet: AKS |
| 5. DaemonSets | None: ACA | Audit and telemetry agents: AKS |
| 6. Scale to zero | Valuable: ACA | Pods only, already done with KEDA: either |
| 7. Cost | Small and spiky: ACA | Large and steady on a paid-for cluster: AKS |
| 8. Upgrades and ops | Team can't absorb: ACA | Platform team exists: AKS |
| 9. Security and identity | Met by landing zone: either | Met today: either |
| 10. Observability | Shared backend: either | Shared backend: either |
| 11. Portability | No requirement: either | No requirement: either |
| 12. Team skills | No Kubernetes skills: ACA | Strong skills: AKS |

### The decision playbook

Here are the rules you wrote after the Friday session, as Mahesh asked: something a team lead can apply alone in ten minutes. They became an architecture decision record in week 3.

**Rule 1. Default to ACA for new workloads.** Unless rule 2 applies, a new service, worker or job goes to ACA, in the shared CloudCart environment for its trust zone.

**Rule 2. AKS only on a hard requirement.** A workload goes to AKS if, and only if, it needs at least one of these, written down with the reason:

1. The Kubernetes API, a CRD or an operator.
2. A DaemonSet, host access or a privileged container.
3. Per-replica block storage (a StatefulSet that can't become a managed service).
4. Windows containers.
5. Pod-level network policy or L7 policy inside a trust zone.
6. GPU scheduling or drivers beyond what ACA GPU profiles offer.
7. A steady footprint large enough that the cost model favours packed nodes (at CloudCart, the platform team's rule of thumb is above about 40 replica units steady, checked against Dedicated profiles first).
8. Tight coupling to something already on AKS that would cost more to split than to co-locate.

**Rule 3. Shared foundations are mandatory.** Whichever platform: the same VNet design, images only from `crcloudcart`, user-assigned managed identities, Key Vault, the shared observability backend, and deployment from Git.

**Rule 4. Graduate, don't migrate for fashion.** A workload moves from ACA to AKS when a rule 2 requirement appears, and from AKS to ACA when it no longer has one and its team wants to own it. Either move needs a one-page note and a review.

**Rule 5. One service, one platform.** Never split replicas of one service across both.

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

*Two of the questions are about capability, one about state, one about network and one about money. Team skills don't appear because rule 1 already assumes the team won't learn Kubernetes for its own sake.*

#### Concrete scenarios

| Scenario | Winner | Why |
|---|---|---|
| A webhook receiver for two airline partners, 200 calls a day | **ACA** Consumption, min replicas 0 | Idle 95 per cent of the time, stateless, partners retry |
| `loyalty-api`, called by the checkout page | **ACA**, Dedicated profile or min replicas 2 | Hot path, so no cold start; still no AKS-only need |
| A nightly points-expiry batch run | **ACA job**, scheduled | Run to completion, no servers between runs |
| `order-worker`: 0 to 500 replicas on the `orders` queue | **AKS** today | Already there, tightly tied to checkout, and NAP handles peaks; would be fine on ACA if it were new |
| The search index with Premium SSD per replica | **AKS** StatefulSet, or a managed search service | Per-replica block storage; first ask whether Azure AI Search fits |
| Audit log shipping from every node | **AKS** DaemonSet | Only exists because nodes exist |
| Recommendations inference, bursty | **ACA** serverless GPU | Scale to zero on a GPU is the killer feature |
| Nightly model training with custom CUDA builds | **AKS** GPU pool | Driver and scheduling control |
| A Windows-only .NET Framework service from an acquisition | **AKS** Windows node pool, or App Service | ACA runs Linux containers |
| A new squad's first three services, no Kubernetes skills | **ACA** | Skills and time-to-first-deploy |
| An app that needs a service mesh with strict mTLS between 40 services | **AKS** with the Istio add-on | Mesh controls ACA doesn't expose |

> **Mini-challenge:** the marketing squad wants a service that renders product images on demand, using a native image library, with a Redis cache, about 10 requests a second all day and 300 a second for an hour each evening. Where does it go, and what would make you change your mind?

<details><summary>Answer</summary>

ACA. It's stateless (Redis is a managed service, Azure Managed Redis), Linux, has no Kubernetes-only need and has a spiky shape. Put it on the Consumption profile with a minimum of 2 replicas so there's no cold start at 10 requests a second, and an HTTP concurrency scale rule for the evening peak. You'd change your mind if the native library needed a privileged container or a GPU driver ACA doesn't offer, or if the steady load grew enough that the cost model favoured packed nodes. Then it graduates to AKS under rule 4.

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

*A move is a reviewed decision with a one-page note, in either direction. Because foundations are shared, the move is mostly a new deployment target and a DNS change.*

### Running both side by side

Here's what "share everything around the compute" means in practice. Govind's network design, the platform team's registry and identity model, and the GitOps repository are all common.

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

*One spoke, two compute subnets, one set of private endpoints, one egress path, one registry, one identity provider, one log workspace.*

#### Shared VNet

- **Separate subnets in the same spoke.** AKS nodes have their own subnet (with Overlay, pods don't use VNet addresses). The ACA environment needs a dedicated, delegated subnet; check the current docs for the minimum size on the workload profiles model and plan for growth from day one. Govind sized the ACA subnet with room for a second environment, because the month 3 /24 lesson was still fresh. The planning method is in [CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo).
- **Internal ingress only.** The ACA environment is internal. Public traffic arrives through Azure Front Door with WAF, via Private Link or the hub, exactly as for AKS.
- **One egress path.** Both subnets route `0.0.0.0/0` to Azure Firewall in the hub through user-defined routes, so airline partner allow-lists and the payment provider's allow-list see the same egress IPs. See [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).
- **One private DNS setup.** Both platforms resolve Service Bus, Cosmos DB and Key Vault private endpoints through the same private DNS zones linked to the spoke. The DNS trap is covered in [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16).
- **Cross-platform calls go through a gateway, not around it.** When `rewards-worker` on ACA needs basket data from `basket-api` on AKS, it calls the internal Gateway hostname, with a managed identity token. The AKS side treats ACA like any other client: authenticated, authorised and rate-limited.

#### Shared registry

One registry, `crcloudcart`, for both. One build pipeline produces one signed image with an SBOM. Each platform pulls with its own identity holding `AcrPull`. Image scanning and signing policies apply once. That's what makes graduation cheap: the image doesn't change when the platform does. Supply-chain detail lives in [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images).

#### Shared identity

- **One user-assigned managed identity per service per environment**, created in IaC with its data-plane role assignments, whichever platform runs the service.
- On AKS the identity gets a **federated credential** for the service account. On ACA it's attached to the app. If a service graduates, the identity and its role assignments don't change: only the attachment does.
- Human access follows the same Entra groups. Malini's squad has `Container Apps Contributor`-style rights (scope it with a custom role; check the current built-in roles) on the Rewards resource group and read-only access to shared dashboards. They have no Kubernetes access, and don't need it.

#### Shared GitOps

Flux ([Chapter 10](#k8s-gitops)) reconciles Kubernetes objects. It doesn't deploy Azure resources like Container Apps on its own. CloudCart uses one repository with two deployment routes and one review process:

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

*Pull-based for AKS, push-based for ACA, one source of truth.*

The ACA route is push-based, so drift isn't corrected automatically. Two mitigations: a scheduled workflow that runs a what-if against production every night and alerts on differences, and Azure Policy that denies changes outside the deployment identity in production. Some teams manage ACA from Kubernetes with the Azure Service Operator so that Flux reconciles both; check the current docs for its Container Apps support before you rely on that. The secretless pipeline pattern is in [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation).

## Production YAML and commands

The same workload, `rewards-worker`, on both platforms. It reads `order-placed` events from a Service Bus topic subscription, awards points in Cosmos DB, and scales on the subscription backlog. On ACA it's how CloudCart runs it. The AKS version is what it would look like if it graduated, and it's also the pattern every core service already follows.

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

What to notice: no secrets anywhere, the image is pinned by digest, the liveness probe checks only the process, the scale rule authenticates with the same managed identity the code uses, and the environment is internal and in CloudCart's own subnet.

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
  replicas: 1                       # KEDA owns the replica count from here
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

Count what the AKS version needs that the ACA version didn't: a service account with an annotation, a federated credential (in IaC, not shown), a pod security context, topology spread, a `TriggerAuthentication`, KEDA's own identity, and, not shown, the namespace's quota, network policy and RoleBindings. Each line is worth having on AKS. None of them is work the loyalty squad had to do on ACA.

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

- [ ] The decision record names the platform and, for AKS, the specific hard requirement.
- [ ] One service, one platform. No service has replicas on both.
- [ ] The ACA environment is internal, in a dedicated subnet in the CloudCart spoke, sized for growth.
- [ ] Egress from both platforms goes through Azure Firewall with user-defined routes; partner allow-lists see the same IPs.
- [ ] Images come only from `crcloudcart`, pinned by digest, signed, scanned, pulled with a managed identity.
- [ ] One user-assigned identity per service per environment, with data-plane roles only; no connection strings.
- [ ] Secrets come from Key Vault (CSI on AKS, Key Vault references on ACA).
- [ ] Liveness probes check the process only; startup probes cover slow starts; readiness reflects real dependencies.
- [ ] Hot-path ACA apps have a minimum replica count above zero; idle-heavy apps scale to zero.
- [ ] Both platforms log to the same workspace with the same `service.name` and environment attributes.
- [ ] Every deployment comes from Git: Flux for AKS, an OIDC pipeline with what-if for ACA, plus a nightly drift check.
- [ ] Azure Policy denies public ingress without IP restrictions and non-registry images on ACA.
- [ ] The cost model is rerun every quarter for the largest steady workloads on each platform.
- [ ] Graduation and simplification reviews happen on a trigger, not on a whim.

## War stories

> **War story:** *The cold start that broke the partner.* A team moved a webhook receiver to a scale-to-zero platform and celebrated the saving. The partner's webhook client had a four-second timeout and no retries for one event type. The first event after every quiet night arrived during a cold start of about six seconds, timed out, and was lost. Nobody noticed for three weeks, until the partner's reconciliation flagged the gap. **Lesson:** scale to zero moves cost from your invoice to your first caller's latency. Read your callers' timeout and retry contracts before you set min replicas to zero, and alert on the first request after idle.

> **War story:** *The second platform nobody owned.* A company let one squad adopt a serverless container platform "as an experiment". Two years later, 40 services ran there with their own registry, their own secrets pattern (connection strings in app settings), public ingress on half of them, and no on-call runbook. A pen test found more issues there in a day than in the Kubernetes estate in a year. **Lesson:** a second platform is fine. A second set of foundations is how you get breached. Decide the landing zone, identity, registry and policy for the second platform before the first service goes live, and give it an owner.

## Interview corner

**Q1. Azure Container Apps is "built on Kubernetes". Why wouldn't you just use AKS for everything?**

Because what you pay for on AKS is control, and control comes with work: version upgrades three times a year, node images, add-ons, network design, policy, capacity and debugging, plus nodes billed whether you use them or not. ACA runs the same kinds of components (Kubernetes, KEDA, Envoy, optional Dapr) and gives me a smaller set of levers. For stateless services, workers and jobs whose teams don't need the Kubernetes API, those levers are enough, and I get scale to zero and no platform upgrades. I'd use AKS where a hard requirement exists: CRDs and operators, DaemonSets, privileged or host access, per-replica block storage, Windows containers, pod-level network policy or heavy GPU control, or a large steady footprint where packed nodes are cheaper. The full senior-level version is [Q36. Azure Container Apps vs AKS: how do you choose?](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

**Q2. Your CFO says "ACA bills per second, so it must be cheaper." Is that true?**

Sometimes. Per-second billing wins when the workload is idle or spiky, because you don't pay for the gaps. Packed, committed nodes win when the workload is large and steady, because you pay a lower unit price and amortise the platform's fixed cost. I'd model three lines (compute, platform people and waste), compare against ACA Dedicated profiles as well as Consumption, and plot each workload by utilisation and size. In CloudCart's illustrative model, the webhook receiver was about twenty times cheaper on ACA, the current core estate was roughly break-even, and the three-year core plan was clearly cheaper on AKS.

**Q3. How do you run AKS and ACA together without doubling your platform?**

Share everything around the compute: one VNet design with separate subnets in the same spoke and one egress path through the firewall, one registry with signed images, one identity model (user-assigned managed identities per service, federated on AKS and attached on ACA), Key Vault for the few secrets, one observability backend with consistent attributes, and one Git repository with two reconcilers. Then write rules for which platform a workload goes to, and a graduation process. Rule one: one service, one platform.

**Q4. When would you move a service from ACA to AKS, and how?**

Only when a hard requirement appears: an operator, a DaemonSet, block storage that can't become a managed service, Windows, deep mesh control, or a cost model that now favours packed nodes. Because the image, the managed identity, the role assignments, the Key Vault and the telemetry are shared, the move is a new deployment target: write the Kubernetes manifests, add a federated credential to the same identity, run both behind the gateway with a weighted route, shift traffic, then remove the ACA app. If the move needs a rewrite, the foundations weren't shared properly.

For the platform-scale questions on this topic (standardising an organisation, multi-tenancy, cost blow-ups), see [Tier 3](#k8s-interview-tier3). For the org-wide version in the Services track, see [Q51. For the whole organisation, would you standardise on Azure Container Apps or AKS?](#services-interview-principal/h-q51-for-the-whole-organisation-would-you-standardise-on-azure-container-apps-or-aks).

## Key takeaways

- ACA is managed Kubernetes with KEDA, Envoy and optional Dapr, and with your access removed. The question is how much Kubernetes you need to see, and who pays to look after it.
- AKS wins on hard requirements: the Kubernetes API, CRDs and operators, DaemonSets, privileged access, block storage, Windows, pod-level network policy, deep GPU control, and large steady fleets.
- ACA wins on time to first deploy, scale to zero, no platform upgrades and teams without Kubernetes skills.
- Cost follows the workload's shape. Idle and small favours per-second billing; steady and large favours packed, committed nodes. Always compare against Dedicated profiles too.
- Two compute platforms are fine. Two sets of foundations are dangerous. Share the VNet, registry, identity, Key Vault, observability and Git.
- Write rules a team lead can apply alone: default to ACA, AKS on a written hard requirement, one service on one platform, graduate on a trigger.
- Don't quote ACA limits from memory. Check the current docs and test the one that matters to you.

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
