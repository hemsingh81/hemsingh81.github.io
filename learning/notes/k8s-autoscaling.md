---
title: Chapter 9 · Autoscaling pods, nodes and events
track: Kubernetes and AKS
date: 2026-12-02
summary: How CloudCart survived its month-8 flash sale by understanding the HPA algorithm and its behaviour policies, right-sizing with VPA and in-place resize, scaling order workers from 0 to 500 pods on Service Bus queue depth with KEDA and workload identity, choosing between the cluster autoscaler and Node Auto Provisioning, keeping warm capacity with pause pods, scaling down safely with PDBs, and using Spot node pools without losing orders.
---

## In short

Autoscaling on Kubernetes isn't one feature. It's **three feedback loops stacked on top of each other**, and each one is slower than the one above it:

1. **Pods get bigger or smaller.** The **Vertical Pod Autoscaler (VPA)** and **in-place pod resize** change how much CPU and memory each pod asks for.
2. **Pods get more numerous.** The **Horizontal Pod Autoscaler (HPA)** changes the replica count from a metric such as CPU. **KEDA** feeds the HPA with event metrics, such as the depth of a Service Bus queue, and adds the trick the HPA can't do alone: scaling to **zero** and back.
3. **Nodes get more numerous.** When new pods can't fit, the **cluster autoscaler** grows an existing node pool, or **Node Auto Provisioning (NAP)**, built on Karpenter, creates the right-sized VM on the fly.

A pod loop reacts in seconds. A node loop reacts in minutes. Almost every autoscaling failure is someone forgetting that gap, so the platform needs **headroom**: warm spare capacity that real pods can claim instantly while new nodes boot behind them.

The anchors for this chapter:

- The HPA formula is `desiredReplicas = ceil(currentReplicas × currentMetric ÷ targetMetric)`. It runs every 15 seconds by default, ignores changes inside a 10% tolerance, and its `behavior` block decides how fast it may grow and shrink.
- **In-place pod resize** has been **GA since Kubernetes 1.35**. The AKS **VPA add-on** is **v1.7.1 on AKS 1.37**.
- The AKS **KEDA add-on** is **2.20.2 on 1.37**. KEDA authenticates to Azure with **workload identity**. Pod identity support was removed back in KEDA 2.15.
- **NAP** is Karpenter-based and went **GA on 2025-07-17**. It does **not** support Windows node pools or IPv6.
- Scaling *down* is where outages hide. **PodDisruptionBudgets**, safe-to-evict annotations and graceful termination decide whether shrinking is boring or breaks things.

> 🔗 **Deep dive:** the theory of horizontal versus vertical scaling, statelessness and the "scale out fast, scale in slowly" rule is in [Autoscaling: a thermostat for servers](#sd-scaling/h-autoscaling-a-thermostat-for-servers) in the System Design track. KEDA's basics (scalers, activation, the real ceilings set by partitions and databases) are in [KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) and sections 6–9 of [the Dapr and KEDA chapter](#messaging-dapr-keda). This chapter doesn't repeat them. It goes underneath: what the controllers actually compute, in what order, and how long each step takes on AKS.

## The cluster crisis

### Month 8, Friday 18:55: five minutes before the sale

It's month 8. CloudCart has moved every service onto `aks-cloudcart-prod-uks`. The pen-test fixes from [Chapter 8](#k8s-security) are in. The basket service no longer gets `OOMKilled` at midnight. For the first time in a year, the platform team feels ahead of the work.

Marketing has planned the **Big Basket Weekend**: a flash sale that opens at 19:00 with a push notification to 1.4 million app users. Last year's sale ran on VMs and fell over within ten minutes. This year everyone has been told: "It's Kubernetes now. It autoscales."

**Sarita Paranjape**, the platform team lead, isn't so sure. She asked last week what "autoscales" means in numbers, and nobody could say. At 18:55 she's standing behind Indira's desk with a cold coffee, watching a countdown on the marketing team's shared screen tick towards 19:00. "Everyone keeps saying it autoscales," she says, to nobody in particular. "Nobody's told me how fast." Nobody answers, because nobody knows. Here's what is actually configured:

| Service | Namespace | Scaling setup | Replicas at 18:55 |
|---|---|---|---|
| `catalog-api` | `catalog` | HPA on CPU at 70%, min 4, max 40 | 4 |
| `basket-api` | `basket` | HPA on CPU at 70%, min 4, max 40 | 4 |
| `checkout-api` | `checkout` | HPA on CPU at 70%, min 3, max 30 | 3 |
| `order-worker` | `checkout` | No autoscaling. Fixed at 10 replicas. | 10 |

The `apps` node pool has the cluster autoscaler on, with a minimum of 6 and a maximum of 30 nodes. It's running 6.

### 19:00: the notification lands

At 19:00:00 the push goes out. Within 90 seconds, requests to `catalog-api` climb from about 300 a second to about 4,000 a second. (All figures in this story are illustrative.)

**Indira Bhagat**, the SRE and on-call lead, is watching the dashboards with you. Here's what you see, minute by minute:

- **19:00:30.** CPU on the four `catalog-api` pods hits 100%. The HPA hasn't moved yet. It reads metrics from metrics-server, which itself scrapes the kubelets on an interval, so the HPA is looking at a picture that is already tens of seconds old.
- **19:01:00.** The HPA computes a new replica count and raises `catalog-api` from 4 to 6. With CPU pinned at 100% of the request, that's the most the formula can ask for: ceil(4 × 100 ÷ 70) = 6. Two new pods are created.
- **19:01:10.** Both new pods go `Pending`. The nodes are full. Not full of real work: full of *requests*. Every pod asks for 1 vCPU and 2 GiB, because someone copied the values from the VM sizing in month 1. Real use is about a third of that.
- **19:01:20.** The cluster autoscaler notices the `Pending` pods and asks the Virtual Machine Scale Set behind the `apps` pool for more nodes.
- **19:02:00.** The one new pod that did fit is `Running` but not `Ready`. .NET is JIT-compiling, warming its connection pools and loading the product cache. Its readiness probe won't pass for another 40 seconds.
- **19:03:30.** Checkout timeouts begin. `checkout-api` calls `basket-api`, which is also starved.
- **19:04:50.** The first new nodes join the cluster. Images start pulling. The `catalog-api` image is 410 MB even after the month-1 diet.
- **19:06:00.** New pods start passing readiness. The HPA, now seeing six-minute-old pain, keeps doubling.
- **19:09:00.** The front end stabilises. Most of the people who tapped the notification have gone.

Meanwhile, in the back office, the `orders` queue in Service Bus is filling up. Every successful checkout drops a message there for `order-worker` to process (stock reservation, payment capture, warehouse picking). Ten fixed replicas, each waiting on slow payment calls, drain about 25 messages a second. At 19:12 the queue holds 30,000 messages and growing. Customers get "order received" e-mails, then nothing for **47 minutes**.

```mermaid
timeline
  title Month 8 flash sale, Friday evening
  section The surge
    T plus 0 s : Push notification sent to 1.4 million users
    T plus 30 s : catalog-api pods at 100 percent CPU : HPA has not acted yet
    T plus 60 s : HPA raises catalog-api from 4 to 6 : Both new pods Pending
  section The wait for nodes
    T plus 80 s : Cluster autoscaler asks the scale set for nodes
    T plus 3.5 min : Checkout timeouts begin
    T plus 5 min : New nodes join and start pulling images
  section The aftermath
    T plus 6 min : New pods pass readiness
    T plus 9 min : Front end stable, most shoppers gone
    T plus 12 min : orders queue at 30,000 messages
    T plus 59 min : Last order confirmation e-mail sent
```

### Monday: the review

On Monday, **Mahesh Ranganathan**, the CTO, asks for a blameless review. The numbers aren't pretty. Conversion during the first ten minutes was a fraction of a normal evening's, and the support team handled hundreds of "where's my order?" contacts. Finance's illustrative estimate of lost gross margin is around **£120,000**.

Indira lays out the timeline. Then you ask the question that reframes the review: **"Which of these delays could any setting have removed?"**

The team splits the nine minutes into buckets:

```mermaid
pie showData
  title Where the first nine minutes went, illustrative seconds
  "Metrics pipeline lag before HPA saw the spike" : 45
  "HPA step limits and stabilisation" : 60
  "Waiting for new nodes to boot and join" : 210
  "Image pull on new nodes" : 75
  "App start-up until readiness" : 50
  "Repeat doubling rounds" : 100
```

The findings, in plain words:

1. **The HPA wasn't broken. It did exactly what it was told.** It was told to react to CPU, which is a *lagging* signal, and to grow cautiously.
2. **The pods asked for three times what they used.** Inflated requests meant fewer pods per node, so the cluster ran out of room long before it ran out of CPU. Nobody had looked at real usage since month 1.
3. **The node loop is minutes, not seconds.** No setting makes a VM boot in ten seconds. The only fix for the node gap is to have capacity *before* you need it.
4. **The order workers didn't scale at all.** And CPU would have been the wrong signal for them anyway: a worker waiting on a payment API uses almost no CPU while the queue behind it grows. The right signal was the **queue depth**.
5. **Nobody owned "how fast can we scale?" as a number.** There was no target such as "absorb a 10× surge in under 60 seconds", and no load test against it.

Nobody did anything wrong. The defaults did what defaults do, and "it autoscales" had never been turned into numbers.

Sarita takes the actions. By the next sale, in month 9, the platform will have:

- **right-sized requests** using VPA recommendations, and in-place resize for the few services that need vertical headroom;
- **tuned HPA behaviour**, with scale-up that can quadruple in one step;
- **KEDA** scaling `order-worker` from **0 to 500 pods** on the `orders` queue depth, authenticated with **workload identity**;
- **Node Auto Provisioning** creating right-sized nodes, plus **pause-pod overprovisioning** so the first wave of pods never waits for a VM;
- **PodDisruptionBudgets** and graceful termination, so scaling *down* after the sale doesn't drop orders;
- a **Spot** pool for interruptible batch work, so the extra capacity costs less;
- a **load test** that replays the 19:00 surge every month.

The rest of this chapter is how each of those works, from the inside.

## Under the hood

### Three loops, three speeds

Think of a supermarket on a busy Saturday.

- **Vertical scaling** is giving a cashier a faster till. Same person, more capacity. Quick to do, but there's a limit to how fast one till goes.
- **Horizontal pod scaling** is opening more tills that already exist. A manager watching the queues calls staff from the back room. That takes a minute.
- **Node scaling** is building more checkout lanes. You call the builders. That takes much longer, and if you wait until the queue is out of the door, you've already lost the customers.

A good manager does two things: keeps a couple of staff in the back room *before* the rush, and watches the queue at the door rather than the sweat on the cashiers' faces. Those are **overprovisioning** and **event-driven scaling**, and they're the two ideas CloudCart was missing.

```mermaid
flowchart LR
  subgraph signals["Signals"]
    MS["metrics-server<br/>CPU and memory"]
    SB["Service Bus<br/>orders queue depth"]
    AM["Azure Monitor<br/>managed Prometheus"]
  end
  subgraph podloop["Pod loop, seconds"]
    KEDA["KEDA operator<br/>and metrics adapter"]
    HPA["HPA controller<br/>in kube-controller-manager"]
    VPA["VPA recommender<br/>and updater"]
  end
  subgraph nodeloop["Node loop, minutes"]
    CA["Cluster autoscaler<br/>grows existing pools"]
    NAP["Node Auto Provisioning<br/>Karpenter picks a VM size"]
  end
  AKS["Azure Kubernetes Service<br/>scheduler and nodes"]
  MS --> HPA
  SB --> KEDA
  AM --> KEDA
  KEDA --> HPA
  HPA -->|"replica count"| AKS
  VPA -->|"requests"| AKS
  AKS -->|"Pending pods"| CA
  AKS -->|"Pending pods"| NAP
```

*Signals feed the pod loop. The pod loop creates pods. Pods that don't fit become `Pending`, and only `Pending` pods wake the node loop. Nothing in the node loop looks at CPU.*

That last point matters more than any other in this chapter. **The cluster autoscaler and NAP never look at utilisation to scale up.** They react to one thing: a pod the scheduler couldn't place. So if your HPA is slow, your nodes are slower still, because they can't even start until the HPA has created pods that don't fit.

**In plain English:** three separate robots adjust the cluster. One resizes pods, one adds pods, one adds machines. Each waits for the one before it, and the machine robot is by far the slowest.

Where the supermarket analogy breaks: a manager can see the queue and phone the builders at the same moment. Kubernetes can't. The node loop only wakes when the pod loop has already created pods with nowhere to go.

#### Worked example: the month-8 clock, loop by loop

Using the review's illustrative buckets: the pod loop spent about 105 seconds noticing and deciding (45 seconds of metrics lag, 60 of HPA step limits). The node loop then spent about 285 seconds getting capacity ready (210 booting and joining, 75 pulling images). The app needed another 50 seconds to become ready. Seconds of thinking, then minutes of waiting: the shape of almost every autoscaling incident.

> **Boundary check:** the node loop only answers one question, "is there room for this pod?". It can't help a pod that is `Pending` for any reason other than missing capacity, and it never removes the need for the pod loop to act first.

**Edge cases and exceptions:**

- **Pending for the wrong reason.** A pod that needs a label no pool has, a taint nobody tolerates, or a disk in a zone the pool can't reach doesn't trigger scale-up. The cluster autoscaler records a `NotTriggerScaleUp` event; read it before you raise a pool's maximum.
- **Quota is a silent ceiling.** If the subscription's regional vCPU quota for a VM family is used up, the scale set request fails and pods stay `Pending`, however well tuned the autoscalers are.

> **Mini-challenge:** during a test, 30 new `basket-api` pods are `Pending`, the `apps` pool is at 12 of its 30 nodes, and the cluster autoscaler does nothing. What two things do you check first?

<details><summary>Answer</summary>

The pods' `FailedScheduling` reason and the autoscaler's `NotTriggerScaleUp` events. If the reason is a node selector, toleration or zone the pool can't satisfy, adding nodes wouldn't help, so the autoscaler correctly does nothing. If it says capacity, check the regional vCPU quota for the pool's VM family, because a quota failure looks like an autoscaler that ignores you.

</details>

### The HPA: a controller with a formula

The HPA isn't a separate service. It's a control loop inside **kube-controller-manager**, on the AKS-managed control plane ([Chapter 2](#k8s-control-plane) covers what lives there). Every **15 seconds** by default, it wakes up and, for each `HorizontalPodAutoscaler` object:

1. Reads the scale target (usually a Deployment) through the `/scale` subresource to learn the current replica count and the pod selector.
2. Asks the **metrics APIs** for the current values. There are three:
   - `metrics.k8s.io` (resource metrics: CPU and memory), served by **metrics-server**, which AKS runs for you;
   - `custom.metrics.k8s.io` (per-object metrics from inside the cluster), served by an adapter such as the Prometheus adapter;
   - `external.metrics.k8s.io` (metrics from outside the cluster, such as a queue length), served by an adapter such as **KEDA's metrics server**.
3. Computes a desired replica count for each metric.
4. Takes the **largest** of those counts.
5. Applies the **behaviour** rules (stabilisation windows and rate policies).
6. Writes the new count to the Deployment's `/scale` subresource. The Deployment controller then creates or deletes pods as it always does.

```mermaid
sequenceDiagram
  participant K as kubelet and cAdvisor on each node
  participant M as metrics-server
  participant A as kube-apiserver
  participant H as HPA controller
  participant D as Deployment controller
  participant S as kube-scheduler
  loop every metric-resolution interval
    M->>K: scrape container CPU and memory
  end
  loop every 15 seconds
    H->>A: GET scale subresource of Deployment catalog-api
    H->>A: GET metrics.k8s.io pods matching the selector
    A->>M: proxy the metrics request
    M-->>H: per-pod CPU usage
    H->>H: ratio of usage to requests, then the formula, then behaviour rules
    H->>A: PATCH scale replicas 4 to 6
  end
  D->>A: create 4 new pods
  S->>A: bind pods to nodes, or leave them Pending
```

**In plain English:** the HPA is a loop that checks a number every 15 seconds and sets the replica count so that the number lands near your target.

**The everyday analogy:** a restaurant manager who counts covers per waiter. If each waiter has 14 tables and the target is 7, she calls in twice as many waiters. She never asks how big the tables are, only how many each waiter has. Where the analogy breaks: the HPA judges "busy" against what each pod *asked for*, not against how much work it can actually do.

> **Boundary check:** the HPA sets a replica count and nothing else. It can't make a pod start faster, find nodes, or tell you the target is wrong. It also works on an **average**, so one overloaded pod among twenty idle ones never triggers anything.

**Edge cases and exceptions:**

- **No request, no utilisation.** If any container in the pod has no CPU request, a CPU-utilisation HPA can't compute a percentage and reports `FailedGetResourceMetric`. It doesn't scale at all.
- **Git versus the HPA.** If the Deployment in Git sets `replicas`, every reconcile by Flux or `kubectl apply` resets the count, and the HPA has to win it back. Leave `replicas` out of manifests for autoscaled workloads.
- **`ScalingLimited` is a clue.** `kubectl describe hpa` shows conditions. `ScalingLimited: True` means the formula wanted more than `maxReplicas` or the behaviour policies allowed.

#### The formula

The core of the HPA is one line:

```text
desiredReplicas = ceil( currentReplicas
                        * currentMetricValue
                        / desiredMetricValue )
```

For CPU at a target of 70% **utilisation**, "utilisation" means *usage divided by the pod's CPU request*, averaged over the ready pods. At 19:00:30, `catalog-api` had 4 pods, each requesting 1 vCPU (1000m) and each pinned at about 1000m of use:

```text
current utilisation = 1000m / 1000m = 100%
desired = ceil( 4 * 100 / 70 ) = ceil( 5.71 ) = 6
```

Notice the formula can never ask for more than `currentReplicas × (max observable utilisation ÷ target)`. CPU can't go far above 100% of the request if there's a limit, and the **container is throttled** at its limit ([Chapter 3](#k8s-pod-lifecycle) explains CFS throttling). So a CPU-based HPA under a 10× surge only sees "a bit over target", and grows by a factor of about 1.4 per round. It can never see how big the surge really is. That's the deepest reason CPU is a poor signal for spikes: **it saturates**.

Queue depth doesn't saturate. If the `orders` queue holds 30,000 messages and the target is 50 per replica, the formula asks for 600 replicas straight away (and `maxReplicas` caps it). That's why event-driven signals react to spikes so much better.

> **Aha!** The HPA divides by the **request**, not the limit and not the node size. Halve the CPU request and the same load shows double the utilisation. Inflated requests make the HPA *lazy* and the node pool *full* at the same time. That's two of CloudCart's five findings coming from one wrong number.

#### The rules around the formula

The formula is simple. The rules around it are where the behaviour hides:

- **Tolerance.** If the ratio `current ÷ desired` is within **0.1** (10%) of 1.0, the HPA does nothing. This stops it flapping between 9 and 10 replicas forever. Newer Kubernetes versions let you set the tolerance per HPA; check the current docs for its status on your version.
- **Not-ready pods.** Pods that aren't yet ready, or that started recently, are treated cautiously. For a scale-up, the HPA assumes not-ready pods are using **0%** of their target, which damps the decision. A pod that is slow to become ready therefore *slows the HPA down*, which is one more reason start-up time matters.
- **Missing metrics.** If some pods have no metrics yet, the HPA assumes they're at **0%** when considering a scale-up and **100%** when considering a scale-down. In other words, missing data always argues for doing *less*.
- **Multiple metrics.** Each metric produces its own desired count, and the HPA takes the **maximum**. Add a requests-per-second metric next to CPU and the faster signal wins on the way up.
- **Min and max.** The result is clamped to `minReplicas` and `maxReplicas`. With KEDA, `minReplicas` can effectively be 0 (more on that below).

#### Behaviour: stabilisation windows and policies

The `behavior` field (in `autoscaling/v2`) is where you say *how fast* the HPA may change things. It has two halves, `scaleUp` and `scaleDown`, and each has two parts.

**The stabilisation window** is a memory. The HPA keeps the desired counts it computed over the window and acts on the most conservative one:

- for **scale-down**, it uses the **highest** recommendation in the window, so a brief dip in traffic doesn't remove pods you'll need again in a minute;
- for **scale-up**, it uses the **lowest** recommendation in the window, so a brief spike doesn't add pods you'll throw away.

The defaults are **300 seconds for scale-down** and **0 seconds for scale-up**. So out of the box the HPA scales up as soon as the formula says so, and waits five minutes of consistently lower demand before scaling down.

**Policies** cap the *rate* of change. Each policy says "at most this many pods, or this percentage, per period". If you list several, `selectPolicy` decides which wins: `Max` (the default, the most permissive), `Min` (the most cautious), or `Disabled` (never scale in this direction).

The defaults are, roughly:

- scale-up: the larger of **100%** or **4 pods** every **15 seconds**;
- scale-down: up to **100%** every **15 seconds**, but only after the 300-second window.

Check the Kubernetes HPA docs for your version's exact defaults. CloudCart's own HPAs were worse than the defaults: someone had added a scale-up policy of "2 pods per 60 seconds" in month 3 to calm a flapping service, and copied it into every chart.

```mermaid
stateDiagram-v2
  [*] --> Steady
  Steady --> Computing: every 15 s sync
  Computing --> Steady: ratio within 10 percent tolerance
  Computing --> UpWindow: desired above current
  Computing --> DownWindow: desired below current
  UpWindow --> RateLimitUp: lowest recommendation in scale-up window
  RateLimitUp --> Scaled: apply scaleUp policies and selectPolicy
  DownWindow --> Hold: higher recommendation still inside 300 s window
  Hold --> Steady
  DownWindow --> RateLimitDown: window agrees demand is lower
  RateLimitDown --> Scaled: apply scaleDown policies
  Scaled --> Steady: PATCH scale subresource
```

*One HPA sync. The window decides **whether** to act. The policies decide **how much**.*

For the month-9 sale, CloudCart's front-end HPAs get the opposite shape: no scale-up window, a policy that may **quadruple** the replica count every 15 seconds (or add 10 pods, whichever is more), and a 10-minute scale-down window that then shrinks by at most 10% a minute. The full production HPA, with its second metric, is in the YAML section.

#### Worked example: one minute under two policies

Illustrative. `catalog-api` starts at 6 replicas, and the formula wants 60 at every sync:

| After | Month-3 policy, 2 pods per 60 s | Month-9 policy, 300 per cent or 10 pods per 15 s |
|---|---|---|
| 15 s | 8 | 24 |
| 30 s | 8 | 60 |
| 75 s | 10 | 60 |

The old policy needs about 27 minutes to reach 60 pods. The new one gets there in 30 seconds, if the nodes have room. The policy wasn't a safety feature; it was a speed limit nobody remembered setting.

> **Boundary check:** an aggressive `scaleUp` policy only helps if the signal is honest. With a noisy metric, it multiplies the noise into pods you pay for and then remove ten minutes later.

> **Watch out!** A long scale-down window costs money every single day, not just on sale days. Ten minutes is a deliberate trade for CloudCart's spiky evening traffic. For a steady internal API, the default five minutes is fine. Don't copy behaviour blocks between services without asking what each one's traffic looks like.

> **Mini-challenge:** `basket-api` runs 10 pods, each requesting 500m CPU and using 600m on average. The HPA targets 60% utilisation. How many replicas does the formula ask for, and does tolerance stop it?

<details><summary>Answer</summary>

Utilisation is 600 ÷ 500 = 120%. The ratio to the 60% target is 2.0, far outside the 10% tolerance. Desired = ceil(10 × 120 ÷ 60) = 20 replicas. Under the default scale-up policy (the larger of 100% or 4 pods per 15 seconds) it can go straight to 20 in one step, because doubling is allowed.

</details>

### VPA: right-sizing the requests

The HPA changes *how many* pods. The **Vertical Pod Autoscaler** changes *how big* each pod's requests are. CloudCart's root problem (requests three times too large) is a VPA problem, not an HPA problem.

The VPA has three components, and it helps to know which does what:

- The **recommender** watches actual CPU and memory usage over days, builds a histogram per container, and writes a **recommendation** into the VPA object's status: a `lowerBound`, a `target`, an `upperBound` and an `uncappedTarget`. Memory recommendations also account for `OOMKilled` events, bumping the target after a kill.
- The **updater** compares running pods with the recommendation. If a pod is far enough outside the bounds, it **evicts** it (respecting PodDisruptionBudgets) so it can come back with new requests. Newer VPA versions can try an in-place resize instead (below).
- The **admission controller** is a mutating webhook. When any pod managed by a VPA is created, it rewrites the requests (and, proportionally, the limits) to the current target.

**In plain English:** the VPA watches what your containers really use, and tells you (or sets) what they should ask for.

**The everyday analogy:** a tailor who measures you every day for a fortnight before suggesting a suit size. `Off` mode hands you the measurements. `Recreate` mode makes you change suits in the middle of the day. Where the analogy breaks: the tailor only knows the days he saw. If the fortnight had no flash sale, the suit won't fit on sale night.

The VPA's **update modes** decide how far it's allowed to go:

| Mode | What it does | When CloudCart uses it |
|---|---|---|
| `Off` | Recommendations only. Nothing is changed. | Every service, as a permanent right-sizing report. |
| `Initial` | Sets requests when a pod is created. Never touches running pods. | Batch jobs and workers that restart often anyway. |
| `Recreate` | Sets requests at creation and evicts running pods that drift too far. | Rarely: evictions on a busy service are disruptive. |
| `Auto` | Today behaves like `Recreate` (check your VPA version's docs). | Not used. The name promises more than it does. |
| `InPlaceOrRecreate` | Tries an in-place resize first, evicts only if that's impossible. | Being trialled on `search-indexer`. Newer mode: check the add-on version's docs for its status. |

```mermaid
stateDiagram-v2
  [*] --> Observing
  Observing --> Recommending: enough history gathered
  Recommending --> Observing: mode Off, report only
  Recommending --> AdmitNew: new pod created
  AdmitNew --> Recommending: webhook sets requests to target
  Recommending --> CheckDrift: mode Recreate or InPlaceOrRecreate
  CheckDrift --> Recommending: running pod within bounds
  CheckDrift --> TryInPlace: InPlaceOrRecreate and resize allowed
  TryInPlace --> Recommending: resize accepted by kubelet
  TryInPlace --> Evict: resize infeasible
  CheckDrift --> Evict: Recreate mode
  Evict --> AdmitNew: PDB allows, controller recreates pod
```

On AKS, you don't install the VPA yourself. The **VPA add-on** runs the three components for you, and its version follows the cluster version: **v1.6 on AKS 1.36 and v1.7.1 on AKS 1.37**. Enable it with `az aks update --enable-vpa`. The exact date the add-on went GA isn't something to quote in an interview; check the current docs if you need it.

**Never let the HPA and VPA fight over the same resource.** If the HPA scales on CPU utilisation and the VPA raises the CPU request, utilisation drops, so the HPA removes pods, so per-pod load rises, so the VPA raises requests again. The two loops chase each other. The safe combinations are:

- HPA on CPU, VPA in `Off` mode (recommendations only), which is CloudCart's default;
- HPA on an external or custom metric (requests per second, queue depth), VPA managing CPU and memory;
- VPA controlling **memory only** (`controlledResources: ["memory"]`) while the HPA scales on CPU.

CloudCart ran every service with a VPA in `Off` mode for two weeks before the month-9 sale. `catalog-api`'s target came back at about 350m CPU and 700 MiB of memory, against requests of 1000m and 2 GiB. Lowering the requests nearly tripled the number of pods per node, and made the HPA's utilisation numbers honest.

> **Boundary check:** VPA recommendations come from history, weighted towards recent days. They describe ordinary weeks, not the next flash sale, and they can't size anything that has never run under real load.

**Edge cases and exceptions:**

- **Small Deployments may never be updated.** By default the updater won't evict pods of a workload with fewer than two replicas, so a single-replica service in `Recreate` mode can sit on old requests indefinitely. Check your add-on's settings.
- **Runtimes size heaps at start.** The .NET GC reads the memory limit when the process starts. Requests changed at admission are fine; a live change, without a container restart, isn't seen.
- **Limits move with requests.** The VPA keeps the limit-to-request ratio, so a container with a 4:1 ratio gets a much larger limit when its request grows. Set `maxAllowed`, as the `catalog-api` VPA below does.

> **Mini-challenge:** a team turns on the VPA in `Auto` mode for CPU and memory on `basket-api`, which also has an HPA on CPU at 60 per cent. Over a busy afternoon the pod count swings between 8 and 30 and the requests keep changing. What's happening, and what's the smallest fix?

<details><summary>Answer</summary>

The two loops are fighting over CPU. The VPA raises the CPU request, so utilisation drops and the HPA removes pods; per-pod load rises, so the VPA raises requests again, and round it goes. The smallest fix is `controlledResources: ["memory"]` on the VPA, so it manages memory only and leaves CPU to the HPA, or the VPA in `Off` mode for CPU recommendations only.

</details>

> **Interview tip:** when asked "HPA or VPA?", the strong answer is "both, for different jobs": VPA in recommendation mode to keep requests honest, the HPA to follow load, and never both on the same metric. Then mention that request accuracy is what makes the *node* autoscaler efficient too, because the scheduler packs by requests.

### In-place pod resize: changing a pod without killing it

Until recently, changing a pod's CPU or memory meant deleting the pod and creating a new one. The `resources` field was immutable. That made vertical scaling disruptive, which is why the VPA's `Recreate` mode was rarely used on busy services.

**In plain English:** you can now give a running container more or less CPU and memory without restarting it, as long as the node has room.

**The everyday analogy:** letting out a waistband rather than buying new trousers. Quick and painless, but only if there's spare fabric in the seam. Where the analogy breaks: for memory, many runtimes only measure themselves once, at start-up, so they don't notice the extra room until they restart.

**In-place pod resize** removes that restriction. It went **GA in Kubernetes 1.35**. (Resizing at the *pod* level, using pod-level resources, is Beta in 1.36.) You now change a running container's requests and limits through the pod's `resize` subresource, and the kubelet adjusts the container's **cgroup** directly. The process keeps running; nothing restarts unless you ask it to.

What actually happens on the node:

1. You (or the VPA) PATCH the pod's `resize` subresource with new requests and limits.
2. The API server validates the change. The pod's **QoS class can't change** by a resize: a `Guaranteed` pod must stay with requests equal to limits.
3. The kubelet checks whether the node has room for the new requests. If yes, the resize is admitted. If not, the pod gets a `PodResizePending` condition, with a reason such as `Infeasible` (it can never fit on this node) or `Deferred` (it might fit later).
4. The kubelet asks the container runtime (containerd) to update the container's cgroup: `cpu.max` and `cpu.weight` for CPU, `memory.max` for memory, under cgroup v2. While it's working, the pod shows `PodResizeInProgress`.
5. The pod's status records the **allocated** and **actual** resources, so you can see when the change has really taken effect.

Each container chooses what happens on a resize with a `resizePolicy`:

```yaml
resizePolicy:
  - resourceName: cpu
    restartPolicy: NotRequired      # CPU can change live: the cgroup quota just moves
  - resourceName: memory
    restartPolicy: RestartContainer # restart the container so the runtime re-reads its memory budget
```

Why would you ever restart on a memory change? Because many runtimes size themselves *at start-up*. The .NET garbage collector and the JVM read the container's memory limit when the process starts and set their heap limits from it. Raise the cgroup limit live and the process happily ignores the new memory. For those runtimes, `RestartContainer` on memory is the honest choice. A restart of one container in place is still far cheaper than rescheduling the pod: no new IP, no image pull, no new node. Shrinking memory below what the process currently uses is also risky, so be careful with memory decreases; check the current docs for how your version handles them.

> **Watch out!** In-place resize changes *requests*, which the scheduler uses for packing. A resize that grows a pod can make the node over-committed in the scheduler's eyes, and the kubelet will refuse it (`Deferred` or `Infeasible`) rather than evict a neighbour. In-place resize gives you *vertical* headroom only where the node already has spare room. It doesn't replace horizontal scaling.

CloudCart uses in-place resize in one place so far:

- `search-indexer` (a StatefulSet from [Chapter 7](#k8s-stateful-storage)) can't scale horizontally during a reindex, so the VPA in `InPlaceOrRecreate` mode gives it more CPU during the nightly rebuild without losing its warm cache.

#### Worked example: the 02:00 reindex

Illustrative. At 02:00 the nightly reindex starts and `search-indexer`'s CPU use jumps from 400m to 1.8 cores against a 1-core request. The VPA's target rises, and the updater asks for an in-place resize to 2 cores. The node has 1.5 spare cores, so the kubelet admits the resize: `cpu.max` and `cpu.weight` change, and the 6 GiB warm cache stays in memory. The reindex finishes in 50 minutes instead of 90. Had the node been full, the pod would have shown `PodResizePending` with reason `Deferred`, and the VPA would have fallen back to eviction.

> **Boundary check:** in-place resize can only use spare room on the pod's current node. It never moves the pod, never changes its QoS class, and isn't a substitute for horizontal scaling when one node isn't enough.

> **Mini-challenge:** someone resizes a running `catalog-api` pod's memory limit from 1 GiB to 2 GiB with `resizePolicy` memory `NotRequired`. A day later it's `OOMKilled` at about 1 GiB of managed heap. Why?

<details><summary>Answer</summary>

The cgroup limit changed, but the .NET GC sized its heap limit from the 1 GiB it saw at start-up, so the app behaves as if nothing changed and the extra room goes unused. For .NET and JVM workloads, use `RestartContainer` for memory so the runtime re-reads its budget, or set the heap limit explicitly.

</details>

```bash
# Resize a running container's CPU without a restart (kubectl 1.32 or later supports --subresource resize).
kubectl -n catalog patch pod catalog-api-7c9f8d-abcde --subresource resize --type merge \
  -p '{"spec":{"containers":[{"name":"catalog-api","resources":{"requests":{"cpu":"800m"},"limits":{"cpu":"1500m"}}}]}}'

# Watch what the kubelet did: allocated vs actual, and any PodResizePending reason.
kubectl -n catalog get pod catalog-api-7c9f8d-abcde -o jsonpath='{.status.conditions}{"\n"}{.status.containerStatuses[0].resources}{"\n"}'
```

> **Try this yourself:** on a 1.35+ test cluster, run a pod with `resizePolicy` CPU `NotRequired`, then patch its CPU limit down to `100m` while it runs a CPU-bound loop. Exec in and `cat /sys/fs/cgroup/cpu.max`. You'll see the quota change live, and `kubectl top pod` drop, with the container's restart count still at zero.

### KEDA: 0 to 500 order workers on queue depth

A one-paragraph recap, because the basics live elsewhere: **KEDA** (Kubernetes Event-Driven Autoscaling) watches an event source through a **scaler** (Service Bus, Kafka, Event Hubs, Prometheus, cron and dozens more) and turns its reading into a metric the HPA understands. It also handles the one move the HPA can't make: from **zero** replicas to one, and back. The full story, including activation thresholds and why your database is the real ceiling, is in [KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) and [The real ceilings](#messaging-dapr-keda/h-the-real-ceilings-partitions-sessions-brokers-and-databases).

What matters here is the mechanism on AKS. KEDA is two deployments in `kube-system` when you use the add-on:

- the **operator** watches `ScaledObject` and `ScaledJob` resources. For each `ScaledObject` it creates and owns an ordinary HPA, and it polls the scaler every `pollingInterval` to decide **activation**: should this workload exist at all?
- the **metrics API server** registers itself as the provider of `external.metrics.k8s.io`. When the HPA asks "what is the value of the `orders` metric?", the API server proxies the call to KEDA, which asks Service Bus.

So KEDA splits the job in two. **0 ↔ 1** is KEDA's decision: if the queue has more than `activationMessageCount` messages, the operator scales the Deployment from 0 to 1 (or to `minReplicaCount`). **1 ↔ N** is the HPA's decision, made with the same formula as before, where the metric is "messages per replica" and the target is your `messageCount`.

**In plain English:** KEDA reads a number from outside the cluster, such as a queue's length, and hands it to the HPA. It also wakes a workload up from nothing and puts it back to sleep.

**The everyday analogy:** a night porter at a hotel. When the lobby is empty, the night staff stay home. The porter rings them when the first guest arrives (activation). From then on the duty manager decides how many staff to call in, based on how long the queue is (the HPA). Where the analogy breaks: the porter only checks the lobby every few seconds (`pollingInterval`), so the first guest always waits a little.

```mermaid
flowchart LR
  subgraph azure["Azure"]
    SB["Service Bus<br/>queue orders"]
    ENTRA["Microsoft Entra ID"]
  end
  subgraph aks["Azure Kubernetes Service, kube-system"]
    OP["KEDA operator<br/>service account keda-operator"]
    MAS["KEDA metrics API server<br/>external.metrics.k8s.io"]
  end
  subgraph ns["Namespace checkout"]
    SO["ScaledObject<br/>order-worker"]
    HPA["HPA keda-hpa-order-worker"]
    DEP["Deployment order-worker<br/>0 to 500 replicas"]
  end
  OP -->|"exchange projected token"| ENTRA
  OP -->|"read active message count"| SB
  SO --> OP
  OP -->|"creates and owns"| HPA
  OP -->|"activate 0 to 1"| DEP
  HPA -->|"asks for metric"| MAS
  MAS --> OP
  HPA -->|"scale 1 to N"| DEP
```

#### Authenticating with workload identity

The operator needs to read the queue's message count. CloudCart doesn't store a connection string for that. KEDA uses **workload identity**: the `keda-operator` service account gets a projected token from the cluster's OIDC issuer, and Entra exchanges it for an Azure token through a **federated identity credential** on a user-assigned managed identity. The mechanism is explained fully in [Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) and [AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod); here's the KEDA-specific shape.

```mermaid
sequenceDiagram
  participant Q as Service Bus queue orders
  participant O as KEDA operator pod
  participant K as kubelet token projection
  participant E as Microsoft Entra ID
  participant H as HPA for order-worker
  participant D as Deployment order-worker
  K->>O: projected service account token, sub keda-operator in kube-system
  O->>E: client credentials grant with the token as client assertion
  E->>E: match issuer, subject and audience against the federated credential
  E-->>O: access token for Service Bus
  loop every pollingInterval of 5 seconds
    O->>Q: read active message count
    Q-->>O: 0 messages
  end
  Note over O,D: Deployment stays at 0 replicas, no pods, no cost
  O->>Q: read active message count
  Q-->>O: 12,000 messages
  O->>D: activate, scale 0 to 1
  H->>O: GET external metric for order-worker
  O-->>H: 12,000 messages
  H->>H: ceil of 1 times 12,000 over 50 is 240, under the max of 500
  H->>D: scale 1 to 240, within scaleUp policies
```

Three details catch people out:

1. **The subject is KEDA's service account, not your app's.** With the add-on, the federated credential's subject is `system:serviceaccount:kube-system:keda-operator`. Your `order-worker` pods have their *own* identity for receiving messages. Two identities, two jobs: KEDA's can only *read counts*; the worker's can *receive and complete*.
2. **The operator must pick up the identity.** After you create the federated credential, restart the KEDA operator so its pods are re-admitted with the workload identity environment injected.
3. **The role KEDA needs is broader than you'd like.** Reading a queue's runtime properties requires a management-level right in Service Bus, so KEDA's docs list a Data Owner-style role. Scope the role assignment to the **one queue**, not the namespace, and check the KEDA Service Bus scaler docs for the current requirement. The Service Bus security model is in [Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes).

> **Boundary check:** KEDA decides *how many* consumers run. It can't make one consumer faster, it doesn't see messages that the queue doesn't count, and scaling from zero always costs the poll interval plus a pod start. A worker fleet at zero is a choice to make the first message wait.

**Edge cases and exceptions:**

- **Activation and target are different numbers.** `activationMessageCount: "5"` decides whether the workload exists at all; `messageCount: "50"` decides how many replicas. Three messages left in the queue overnight will sit there until a fourth and fifth arrive.
- **Dead-lettered messages don't count.** The scaler reads active messages. A dead-letter queue full of failed orders won't wake anything, so alert on dead-letter depth separately.
- **Sessions cap useful replicas.** On a session-enabled queue, each session is processed by one receiver at a time. With 40 active sessions, replica 41 and above sit idle however long the queue is.
- **A broken scaler is silent by default.** If KEDA can't read the queue, the workload stays where it is, possibly at zero. KEDA's `fallback` setting can hold a safe replica count while the scaler fails (check the docs for which metric types support it), and the war story below shows why you alert on scaler errors.

> **Mini-challenge:** at 02:00 the `orders` queue holds 3 messages, nothing has been processed for an hour, and `order-worker` is at 0 replicas. KEDA's logs are clean. Is anything broken?

<details><summary>Answer</summary>

No. Three is below the `activationMessageCount` of 5, so KEDA correctly keeps the workload at zero. If three-message stragglers matter (an order waiting an hour is a real customer), lower the activation threshold to 0, so any message wakes a worker, or keep `minReplicaCount: 1` overnight.

</details>

#### Sizing "500"

The `maxReplicaCount` of 500 isn't a guess. CloudCart sized it from the slowest thing downstream:

- after tuning (a prefetch of 20 and 8 concurrent calls), each `order-worker` replica handles about 40 messages a second in a load test (illustrative);
- the payment provider's sandbox and contract allow a burst of about 20,000 calls a second;
- the orders database accepts about 3,000 concurrent connections, and each worker's pool is capped at 5.

500 × 5 = 2,500 database connections, inside the limit with headroom. (Why pool size times pod count is the number that matters is covered in [the Databases track's PostgreSQL scaling chapter](#db-postgres-scale).) 500 × 40 = 20,000 messages a second, matching the payment ceiling. A higher `maxReplicaCount` would only move the bottleneck into the database, which is exactly the meltdown described in [The 1,000-pod database meltdown](#messaging-dapr-keda/h-the-1-000-pod-database-meltdown).

500 pods also need 500 IP addresses. On flat Azure CNI that would have been another 2 a.m. subnet exhaustion; on **CNI Overlay with Cilium** ([Chapter 4](#k8s-networking)), pod IPs come from the overlay range, so the VNet doesn't notice.

> **Boundary check:** `maxReplicaCount` is a promise about the *downstream*, and it goes stale. When the payment contract, the connection pool size or the database tier changes, the number must be re-derived, or the cap quietly protects nothing.

> **Mini-challenge:** the payment provider tells CloudCart that the burst allowance drops from 20,000 to 12,000 calls a second next month. Each worker still does about 40 messages a second. What should `maxReplicaCount` become, and what else changes?

<details><summary>Answer</summary>

12,000 ÷ 40 = 300 replicas. Lower the cap to 300; above it, extra workers would only collect throttling errors from the provider and push messages towards the dead-letter queue. The database connections fall to 300 × 5 = 1,500, so there's more room there, and the queue takes longer to drain at peak, which the business has to accept or negotiate away.

</details>

### KEDA versus the HPA

KEDA doesn't replace the HPA. It **drives** it. The practical question is "do I write an HPA, or a ScaledObject that creates one?"

**In plain English:** if the signal lives inside the pods (CPU, requests per second), a plain HPA is enough. If it lives outside (a queue, a topic, a schedule), or you need zero, use KEDA.

| Question | Plain HPA | KEDA ScaledObject |
|---|---|---|
| Scale to zero? | No (`minReplicas` ≥ 1 without an alpha feature gate) | Yes: KEDA owns 0 ↔ 1 |
| Signal | CPU, memory, or a custom/external metric if *you* install an adapter | 70+ built-in scalers, including Service Bus, Kafka, Event Hubs, Prometheus, cron |
| Azure auth | Whatever your adapter does | `TriggerAuthentication` with `azure-workload` |
| Who owns the HPA object? | You | KEDA. Don't edit `keda-hpa-*` by hand; set `advanced.horizontalPodAutoscalerConfig` |
| Behaviour block | `spec.behavior` | `advanced.horizontalPodAutoscalerConfig.behavior` (same fields) |
| Run-to-completion work | Not applicable | `ScaledJob`: one Job per message batch |
| Extra moving parts | None | Operator plus metrics API server (the add-on manages them) |

CloudCart's rule: **request-driven** services (`catalog-api`, `basket-api`, `checkout-api`) use a plain HPA on CPU plus a requests-per-second metric; **event-driven** consumers (`order-worker`) use KEDA. A service never has both a plain HPA and a ScaledObject targeting it; they'd fight over the replica count.

> **Watch out!** Only one external-metrics provider can be registered in a cluster. If someone installs the Prometheus adapter as an `external.metrics.k8s.io` provider next to KEDA, one silently replaces the other and half your autoscalers stop seeing metrics. Use KEDA's Prometheus scaler instead.

### Nodes: the cluster autoscaler versus Node Auto Provisioning

When the HPA asks for 500 workers and the scheduler can place 60, the other 440 pods sit in `Pending` with a `FailedScheduling` event. Now the node loop wakes up. AKS gives you two choices for it.

**In plain English:** when pods have nowhere to run, something must buy machines. The cluster autoscaler buys more of the machines you already chose. NAP chooses the machines for you.

**The everyday analogy:** the cluster autoscaler is a bus company that can only add more of the same 50-seat bus. NAP is a minicab office that looks at the group waiting and sends a people carrier, two saloons or a coach. Where the analogy breaks: neither vehicle arrives faster. NAP's advantage is fewer empty seats, not a shorter wait.

#### The cluster autoscaler

The **cluster autoscaler** (CA) works on **node pools you define**. Each AKS node pool is a Virtual Machine Scale Set with one VM size. The CA:

1. scans every `scan-interval` (10 seconds by default on AKS) for unschedulable pods;
2. for each pool with autoscaling on, **simulates** "if I added a node of this pool's size, would these pods fit?";
3. picks a pool using the **expander** strategy (`random`, `least-waste`, `most-pods` or `priority`);
4. raises that scale set's capacity, up to the pool's `max-count`;
5. for scale-down, looks for nodes whose requested utilisation stays below `scale-down-utilization-threshold` (0.5 by default) for `scale-down-unneeded-time` (10 minutes), checks every pod on them can move, then drains and removes them.

These profile values are AKS defaults at the time of writing; check `az aks show --query autoScalerProfile` on your cluster. Its limits are structural: it can only add the VM size each pool already has. If a pod needs 64 GiB and every pool has 16 GiB nodes, the CA can't help. Teams end up creating many pools "just in case", each with its own minimum, which costs money.

#### Node Auto Provisioning

**NAP** is AKS's managed deployment of **Karpenter**. It went **GA on 2025-07-17**. Instead of growing pools you defined, it looks at the *pending pods themselves* (their requests, node selectors, affinities, tolerations and topology spreads), then chooses a VM size from a set you allow, and creates that VM directly. You describe the allowed shapes with two resources:

- a **`NodePool`** (the Karpenter API) with requirements (VM families, capacity type spot or on-demand, architecture, zones), limits on total CPU and memory, and **disruption** settings for consolidation;
- an **`AKSNodeClass`** with Azure-specific settings such as the OS image family and OS disk size.

```mermaid
sequenceDiagram
  participant S as kube-scheduler
  participant P as 440 Pending order-worker pods
  participant C as Cluster autoscaler
  participant N as NAP Karpenter controller
  participant V as Azure compute
  S->>P: FailedScheduling, insufficient cpu
  alt Cluster autoscaler on the apps pool
    C->>P: list unschedulable pods every 10 s
    C->>C: simulate one more D4s node of the apps pool
    C->>V: raise scale set capacity from 12 to 30
    V-->>C: 18 VMs of the one fixed size
  else Node Auto Provisioning
    N->>P: batch pending pods for a few seconds
    N->>N: bin-pack requests across allowed VM sizes
    N->>V: create 6 larger VMs sized for the batch
    V-->>N: VMs created, nodes register
  end
  S->>P: bind pods to new nodes
```

The trade-off in one table:

| | Cluster autoscaler | Node Auto Provisioning |
|---|---|---|
| Unit of scaling | A node in a pool you defined | A VM chosen per batch of pending pods |
| VM size choice | Fixed per pool | Picked from allowed families |
| Consolidation | Removes underused nodes | Also **replaces** nodes with cheaper or fewer ones |
| Spot | Separate Spot pools | Spot and on-demand in one `NodePool` requirement |
| Windows node pools | Yes | **No** |
| IPv6 | Yes | **No** |
| Config surface | Pool count, min, max, cluster profile | `NodePool` and `AKSNodeClass` CRDs |

Neither makes a VM boot faster. NAP's speed advantage is in *choosing well*: fewer, better-shaped nodes, and no "the right pool was at its max" failures. CloudCart's choice: keep the `system` pool (fixed size, CA off) and the Windows-free `apps` and `batch` workloads move to NAP. Don't have NAP and the CA managing the same capacity; check the current docs for which combinations of manual pools, CA pools and NAP are supported on one cluster. NAP also expects the modern network stack; CloudCart's move to CNI Overlay with Cilium in [Chapter 4](#k8s-networking) is what made it possible.

> **Boundary check:** both node autoscalers scale on *requests*, and both are bounded by quota, zones and VM availability in the region. Neither makes a VM boot faster, and neither will add a node for a pod whose constraints no allowed VM could meet.

**Edge cases and exceptions:**

- **Zonal disks pin pods.** A pod whose Azure Disk lives in zone 1 can only run in zone 1. If zone 1 is short of capacity, the autoscaler must add a zone 1 node specifically, and may not be able to. [Chapter 7](#k8s-stateful-storage) tells that story.
- **DaemonSets eat every new node first.** Each new node arrives with the log shipper, the Cilium agent and other DaemonSets already claiming part of it. Small VM sizes lose a larger share to them; NAP accounts for this when it picks a size, and so should you when you choose pool sizes.
- **Max pods per node.** A node can be "empty" by CPU and still full by pod count if its max-pods setting is low. Check it before you blame the autoscaler.

> **Mini-challenge:** the data team's new `basket-forecaster` pod requests 48 GiB of memory. The `apps` pool uses 32 GiB VMs and has the cluster autoscaler on. What happens, and what changes with NAP?

<details><summary>Answer</summary>

With the cluster autoscaler, the pod stays `Pending` forever: its simulation shows that no node of the `apps` pool's size could ever fit it, so it never scales up, and logs that it couldn't help. You'd have to create a new pool with bigger VMs. With NAP, if the `NodePool` allows a family with VMs larger than 48 GiB (CloudCart's allows D and E), it creates one sized for the pod, within the pool's CPU and memory limits.

</details>

```mermaid
quadrantChart
  title Node-level scaling options for CloudCart
  x-axis Slow to react --> Fast to react
  y-axis Wasteful --> Cost efficient
  quadrant-1 Fast and efficient
  quadrant-2 Efficient but slow
  quadrant-3 Slow and wasteful
  quadrant-4 Fast but costly
  Fixed oversized pool: [0.85, 0.15]
  Cluster autoscaler one pool: [0.3, 0.45]
  Cluster autoscaler many pools: [0.35, 0.3]
  NAP alone: [0.4, 0.8]
  NAP plus pause pods: [0.85, 0.7]
  Scheduled pre-scale: [0.75, 0.55]
```

### Overprovisioning: keeping staff in the back room

The node gap can't be closed by tuning. It can only be **hidden**: run placeholder pods that hold space on real nodes, at a priority so low that any real pod evicts them instantly.

**In plain English:** you pay for a few empty seats so the first wave of real pods can sit down at once, while more seats are built behind them.

1. Create a `PriorityClass` with a **negative** value, say `-1`.
2. Run a Deployment of **pause** containers (they do nothing but sleep) at that priority, each requesting about what one real pod needs.
3. When real pods arrive and don't fit, the scheduler **preempts** the pause pods. Real pods start in seconds on warm nodes.
4. The evicted pause pods are now `Pending` themselves, which wakes the CA or NAP to add nodes **behind** the real work.

```mermaid
flowchart TB
  A["HPA creates 20 new<br/>checkout-api pods"] --> B{"Room on<br/>existing nodes?"}
  B -->|"No"| C["Scheduler preempts<br/>pause pods, priority -1"]
  C --> D["Real pods bind in seconds<br/>on warm nodes"]
  C --> E["Pause pods become Pending"]
  E --> F["NAP or cluster autoscaler<br/>adds nodes in minutes"]
  F --> G["Pause pods land on new nodes<br/>headroom restored"]
  B -->|"Yes"| D
```

Two cautions. The CA ignores pods below its `expendable-pods-priority-cutoff` (default `-10`) when deciding to scale up, so keep the placeholder priority **above** that cutoff, or the pause pods won't trigger new nodes. And headroom costs money all day. CloudCart runs about 15% headroom on sale days (scaled up by a scheduled job at 18:00) and 5% otherwise. The arithmetic is simple: if one node costs, illustratively, £150 a month, three spare nodes are £450 a month to avoid a repeat of a £120,000 evening.

#### Worked example: sizing the sale-night headroom

Illustrative. The month-9 load test showed the front end needs about 40 extra `catalog-api`, `basket-api` and `checkout-api` pods in the first two minutes, at roughly 0.4 vCPU and 0.8 GiB each after VPA right-sizing: about 16 vCPU and 32 GiB. Each pause pod holds 1 vCPU and 2 GiB, so the 18:00 job raises `headroom` from 6 to 20 replicas, a little above 16 for margin. When the push lands, 40 real pods preempt the pause pods and start on warm nodes, and the 20 evicted pause pods ask NAP for capacity for the next wave.

> **Boundary check:** headroom absorbs the first wave only. A surge bigger than the headroom waits for nodes like before, just later. Size it from a measured surge, and pair it with a scheduled pre-scale for known events.

**Edge cases and exceptions:**

- **`preemptionPolicy: Never` on the pause pods.** Without it, a pause pod could itself preempt other low-priority work when it reschedules. The YAML below sets it.
- **The lowest priority goes first.** The scheduler preempts the lowest-priority pods it can, which is why pause pods must be the lowest priority in the cluster. A batch job at priority -5 would lose its place before the pause pods at -1 did, which is the opposite of what you want.

### Scaling down safely

Scale-up loses you sales when it's slow. Scale-down loses you **orders** when it's careless. Think of closing tills at the end of a Saturday: you close them one at a time, and never while a customer is mid-transaction. After the sale, the CA or NAP will remove nodes, and every pod on them is **evicted**. Evictions go through the Eviction API, which checks PodDisruptionBudgets; then the pod gets the normal termination sequence: `preStop`, `SIGTERM`, `terminationGracePeriodSeconds`, `SIGKILL` (covered in [Chapter 3](#k8s-pod-lifecycle)).

The controls, in order of importance:

- **PodDisruptionBudgets.** A PDB says "at most N of these pods may be voluntarily disrupted at once". The autoscalers respect it and drain slowly. Use `maxUnavailable` (for example `10%`) on scalable services; `minAvailable: 100%` blocks every drain and upgrade forever. Set `unhealthyPodEvictionPolicy: AlwaysAllow` so a crash-looping pod can't block a drain.
- **Graceful termination in the app.** `order-worker` must stop receiving, finish or abandon its in-flight messages (Service Bus redelivers abandoned ones after the lock expires), then exit. The .NET pattern is in [Graceful scale-in in .NET](#messaging-dapr-keda/h-11-graceful-scale-in-in-net). Its grace period (120 seconds) is longer than its slowest message.
- **Opt-outs, used sparingly.** `cluster-autoscaler.kubernetes.io/safe-to-evict: "false"` stops the CA removing a node while that pod runs. The NAP equivalent is `karpenter.sh/do-not-disrupt: "true"`. Use them for a 40-minute reindex, never for a whole service, or nodes will never shrink.
- **Scale-in pace.** The HPA's slow `scaleDown` policy plus KEDA's `cooldownPeriod` mean pods leave gradually, not in one wave.

```mermaid
stateDiagram-v2
  [*] --> Underused: requested utilisation below threshold
  Underused --> Underused: wait scale-down-unneeded-time
  Underused --> Blocked: pod with safe-to-evict false or do-not-disrupt
  Underused --> Blocked: PDB has no disruptions left
  Underused --> Draining: every pod can move elsewhere
  Blocked --> Underused: condition clears
  Draining --> Draining: evict pods one by one, honour grace periods
  Draining --> Removed: node empty, VM deleted
  Removed --> [*]
```

> **War story:** during a scale-down rehearsal, CloudCart found the `catalog` namespace had a PDB with `minAvailable: 4` and an HPA with `minReplicas: 4`. At the minimum, the PDB allowed **zero** disruptions, so every node hosting a catalog pod was undrainable. Node pools never shrank and an AKS upgrade hung. The fix was `maxUnavailable: 1` instead. Always check a PDB against the HPA's minimum.

#### Worked example: 300 workers going home

Illustrative. The queue drains at 20:10. KEDA's metric drops, but the HPA's 300-second window holds the count until 20:15. Then the `scaleDown` policy removes at most 20 per cent a minute: 300, 240, 192, 154 and so on. Each removed worker gets `SIGTERM`, stops receiving, finishes the message in hand within its 120-second grace period, and exits. Underused nodes then pass the autoscaler's 10-minute unneeded time, and the PDB lets it drain them a few pods at a time. By about 21:00 the fleet is small again and no order was processed twice or lost.

> **Boundary check:** PDBs only govern *voluntary* disruptions that go through the Eviction API. A node crash, a kernel panic or a Spot eviction ignores them completely. Your app's at-least-once handling is what protects orders then.

> **Mini-challenge:** `order-worker` processes some messages in up to 90 seconds. Someone lowers `terminationGracePeriodSeconds` to 30 "to make scale-down faster". What happens to a 90-second message when its pod is removed?

<details><summary>Answer</summary>

The worker gets `SIGTERM`, then `SIGKILL` 30 seconds later, mid-message. The message isn't completed, so its lock expires and Service Bus redelivers it to another worker, with its delivery count increased. Nothing is lost, but the work is done twice, so any side effect (a payment capture, a warehouse pick) must be idempotent, and repeated kills can push a message towards the dead-letter queue. Keep the grace period longer than the slowest message.

</details>

### Spot node pools

**Spot VMs** use Azure's spare capacity at a deep discount, with one catch: Azure can **evict** them with about **30 seconds'** notice when it needs the capacity back (delivered as a Scheduled Event). On AKS:

**In plain English:** Spot is cheap capacity you're allowed to use until Azure wants it back, at short notice.

**The everyday analogy:** a standby airline ticket. Much cheaper, and you usually fly, but on the busiest days you're the one left at the gate. Where the analogy breaks: on a standby ticket you're bumped before you board. On Spot you can be bumped mid-flight.

- a Spot pool is a user pool created with `--priority Spot`. It can't be the system pool;
- AKS adds the taint `kubernetes.azure.com/scalesetpriority=spot:NoSchedule` and a matching label, so only pods that **tolerate** it land there;
- `--eviction-policy Delete` removes evicted VMs, and `--spot-max-price -1` means "pay up to the on-demand price, never evict me for price";
- with NAP, you instead allow `karpenter.sh/capacity-type: spot` in a `NodePool`'s requirements. NAP Spot nodes don't necessarily carry the `scalesetpriority` taint above, so if you want only tolerant pods there, add the taint to the `NodePool` yourself and select on `karpenter.sh/capacity-type` (check the current docs).

What belongs on Spot at CloudCart: the nightly `batch` jobs (recommendations, report exports), and **part** of `order-worker`, because a worker killed mid-message just lets the lock expire and another worker retries it. What doesn't: `checkout-api`, anything with a PDB that must hold, and stateful sets. The worker splits across both: a `preferredDuringScheduling` affinity favours Spot, the toleration permits it, and a topology spread keeps on-demand replicas alive if Spot capacity vanishes in a whole region at once (which happens precisely on busy evenings).

> **Aha!** Spot evictions and busy evenings are correlated. When everyone in UK South needs capacity at 19:00 on a Friday, that's when Spot capacity is reclaimed. Never put the capacity you need **for** the spike on Spot alone. Use Spot to make the *baseline* cheaper.

#### Worked example: a Spot node leaves mid-sale

Illustrative. At 19:20, Azure reclaims two Spot nodes running 30 `order-worker` pods. The notice is about 30 seconds, shorter than the workers' 120-second grace period, so some workers are cut off mid-message. Their locks expire and the messages go back on the queue. KEDA sees the backlog rise, the HPA asks for replacements, and the topology spread plus on-demand capacity absorbs them. Customers see a confirmation e-mail a minute later than usual; nobody sees a lost order.

**Edge cases and exceptions:**

- **Grace periods don't survive eviction.** Plan for the notice, not for `terminationGracePeriodSeconds`. Anything that can't be cut off and retried doesn't belong on Spot.
- **"Preferred" isn't "required".** The worker's affinity *prefers* Spot. When no Spot capacity exists, it lands on on-demand nodes, which is the point. A `required` Spot affinity would leave pods `Pending` exactly when Spot vanishes.

> **Mini-challenge:** finance asks to move `checkout-api` to Spot "since order-worker copes fine". What do you say?

<details><summary>Answer</summary>

No. `checkout-api` serves a customer waiting on a request: an eviction cuts live HTTP requests, and the evictions cluster at the busiest moments, which is exactly when checkout matters most. `order-worker` copes because a cut-off message is simply retried later. Offer finance savings from Spot on batch jobs and the worker baseline instead.

</details>

### A full spike, from metric to pod to node

Here's the month-9 sale with everything in place, as a timeline of the first two minutes.

```mermaid
gantt
  title Month 9 sale, first two minutes, illustrative
  dateFormat ss
  axisFormat %S s
  section Front end
  Push sent and traffic climbs           :a1, 00, 10s
  HPA sees RPS metric and quadruples      :a2, 10, 5s
  Pods preempt pause pods and start       :a3, 15, 10s
  Pods pass readiness                     :a4, 25, 20s
  section Orders
  Queue depth rises                       :b1, 05, 15s
  KEDA activates order-worker 0 to 1      :b2, 20, 5s
  HPA scales workers towards 500          :b3, 25, 20s
  section Nodes
  Pause pods Pending                      :c1, 20, 5s
  NAP batches and creates VMs             :c2, 25, 30s
  Nodes join and pull images              :c3, 55, 40s
```

In words:

1. **T+0–10 s.** Traffic rises. metrics-server and the Prometheus adapter pick it up within one scrape.
2. **T+10 s.** The HPA's next sync sees requests per second at 3× target. The RPS metric wins over CPU (the HPA takes the max), and the 300% policy lets it quadruple.
3. **T+15 s.** The scheduler places most new pods by preempting pause pods. No VM is needed yet.
4. **T+20 s.** KEDA's 5-second poll sees the `orders` queue above the activation threshold and scales `order-worker` from 0 to 1. On the next HPA sync, the queue metric asks for hundreds of replicas.
5. **T+25 s.** Preempted pause pods and the overflow of workers are `Pending`. NAP batches them and creates right-sized VMs.
6. **T+25–45 s.** Front-end pods finish start-up (smaller requests, a pre-pulled image, start-up probes tuned in [Chapter 3](#k8s-pod-lifecycle)) and pass readiness.
7. **T+55–95 s.** New nodes join. Remaining workers and the displaced pause pods land on them. Headroom is back for the next wave.

The front end never waited for a VM. The queue peaked at 9,000 messages and drained in under four minutes. Nothing about this was faster hardware. It was ordering: the pod loop acted on a leading signal, warm space absorbed the first wave, and the node loop worked behind it.

> **Boundary check:** this timeline holds for a surge the size the headroom and load test were built for. Double the surge and the front end waits for nodes again; that's why the monthly load test replays the worst known surge, not an average one.

> **Interview tip:** when asked to "walk through what happens when traffic spikes on AKS", narrate it in this order: signal, metric pipeline, HPA sync and behaviour, scheduler, preemption or `Pending`, node autoscaler, VM boot, image pull, readiness. Put a rough number on each step. Most candidates skip the scheduler and the readiness steps; those are where the minutes hide.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **HPA** for any stateless, request-driven service with honest requests. Add a leading metric (requests per second, in-flight requests) beside CPU.
- **KEDA** for consumers of queues, topics and streams, for scale-to-zero workers, and for cron-shaped load ("scale up at 18:00 on sale days").
- **VPA in `Off` mode** on everything, as a standing right-sizing report. `Initial` for batch and workers.
- **In-place resize** for workloads that can't scale out quickly (stateful, cache-heavy, single-leader) and need vertical headroom without losing state.
- **NAP** for Linux workloads with varied shapes, Spot mixes, or teams who keep asking for "one more pool".
- **Overprovisioning** wherever a minute of latency costs more than a few idle VMs.

### When NOT to use it

- Don't autoscale what the **downstream can't absorb**. Scaling workers past the database's connection limit turns a slow queue into an outage.
- Don't put the HPA and VPA on the **same** resource metric.
- Don't scale to zero a service that must answer **synchronous** requests with a tight latency target; the cold start is the user's wait.
- Don't use NAP for **Windows** pools or **IPv6** clusters. It doesn't support them.
- Don't rely on autoscaling for a **known** event. If marketing has the date, pre-scale on a schedule and let autoscaling handle the error bars.

### Hard boundaries and costs

- **The node gap is physics.** VM creation, boot, node registration and image pull take minutes. Only headroom hides it.
- **CPU saturates.** A CPU-based HPA can't see how big a surge is; growth per round is capped by throttling.
- **Scheduler packing uses requests.** Wrong requests waste nodes, however clever the node autoscaler.
- **Max replicas are a capacity promise.** 500 pods need IPs, quota (regional vCPU quota per VM family), image pulls from `crcloudcart`, and downstream connections. Check your subscription's vCPU quota before a sale; NAP can't create VMs your quota forbids.
- **One external-metrics provider per cluster.**
- **Spot capacity can vanish exactly when you're busiest.**
- **Cost is real both ways.** Headroom, long scale-down windows and high minimums all cost money every day. Put a £ figure on each and agree it with finance.

```mermaid
mindmap
  root((Autoscaling on AKS))
    Pod size
      VPA recommender
      VPA modes Off Initial Recreate
      In-place resize GA in 1.35
    Pod count
      HPA formula and tolerance
      Behaviour windows and policies
      KEDA scalers and scale to zero
    Node count
      Cluster autoscaler pools
      NAP and Karpenter NodePools
      Spot capacity
    Safety
      Pause pod headroom
      PodDisruptionBudgets
      Graceful termination
      Downstream ceilings
```

## AKS vs Azure Container Apps lens

**Azure Container Apps** runs KEDA for you as a built-in feature. A scale rule on a container app *is* a KEDA scaler, with `minReplicas` and `maxReplicas` on the app, scale to zero by default for consumption workloads, and managed identity for Azure scalers. There are no nodes to think about in the Consumption profile, and dedicated workload profiles scale their own capacity. The ACA side is covered in [KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps) and [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum).

| Concern | AKS | Azure Container Apps |
|---|---|---|
| Pod-level scaling | HPA, KEDA, VPA, in-place resize, all tunable | KEDA-based scale rules; replica-level only; no VPA |
| Behaviour tuning | Full `behavior` block | Fewer knobs; check the docs for what's exposed |
| Node scaling | CA or NAP, your headroom strategy | The platform's job |
| Overprovisioning | Pause pods, your design | A warm `minReplicas` is the main lever |
| Spot | Spot pools or NAP Spot | Not a concept you manage |
| Failure modes you own | All of them | Fewer, and less control when they happen |

The honest summary: ACA removes the node loop from your worries and gives you KEDA without installing anything. In plain English: on ACA you still choose the scale signal and the replica range; Microsoft owns the machines underneath. You lose fine control over behaviour, vertical sizing, headroom and Spot. For CloudCart's flash-sale front end, that control was worth having. For the loyalty squad's small event consumers, it isn't, which is part of [Chapter 11](#k8s-aks-vs-aca)'s argument.

> **Mini-challenge:** the loyalty squad's `rewards-worker` on ACA scales from 0 on a Service Bus subscription. They ask whether they need pause pods for the next flash sale. What's the ACA equivalent?

<details><summary>Answer</summary>

There are no nodes to keep warm, so pause pods don't apply. The equivalent lever is a minimum replica count above zero during the sale window (raised by the pipeline before the event and lowered after), so the first messages don't wait for a cold start. Capacity behind the replicas is the platform's job.

</details>

## Production YAML and commands

### 1. Enable the add-ons and NAP

```bash
RG=rg-cloudcart-prod-uks
AKS=aks-cloudcart-prod-uks

# KEDA, VPA, OIDC issuer and workload identity on the existing cluster.
az aks update -g $RG -n $AKS --enable-keda --enable-vpa \
  --enable-oidc-issuer --enable-workload-identity

# Node Auto Provisioning (cluster must use Azure CNI Overlay with Cilium; check current prerequisites).
az aks update -g $RG -n $AKS --node-provisioning-mode Auto

# Check what's running.
kubectl get pods -n kube-system -l app.kubernetes.io/name=keda-operator
kubectl get nodepools.karpenter.sh,aksnodeclasses.karpenter.azure.com
```

### 2. KEDA's identity, federated to the operator

```bash
SB_NS=sb-cloudcart-prod-uks
ISSUER=$(az aks show -g $RG -n $AKS --query oidcIssuerProfile.issuerUrl -o tsv)

az identity create -g $RG -n id-keda-cloudcart-prod
KEDA_CLIENT_ID=$(az identity show -g $RG -n id-keda-cloudcart-prod --query clientId -o tsv)
KEDA_PRINCIPAL=$(az identity show -g $RG -n id-keda-cloudcart-prod --query principalId -o tsv)

az identity federated-credential create -g $RG --identity-name id-keda-cloudcart-prod \
  --name keda-operator --issuer "$ISSUER" \
  --subject system:serviceaccount:kube-system:keda-operator \
  --audiences api://AzureADTokenExchange

# Scope to the one queue. Check the KEDA Service Bus scaler docs for the role it currently needs.
QUEUE_ID=$(az servicebus queue show -g $RG --namespace-name $SB_NS -n orders --query id -o tsv)
az role assignment create --assignee-object-id $KEDA_PRINCIPAL --assignee-principal-type ServicePrincipal \
  --role "Azure Service Bus Data Owner" --scope $QUEUE_ID

# Re-admit the operator pods so they pick up the identity.
kubectl rollout restart deployment keda-operator -n kube-system
```

### 3. `order-worker`: Deployment, ScaledObject and PDB

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: order-worker
  namespace: checkout
spec:
  # No replicas field: KEDA's HPA owns the count. A value here would be re-applied
  # by Flux on every reconcile, resetting the worker fleet mid-sale.
  selector:
    matchLabels: { app: order-worker }
  template:
    metadata:
      labels:
        app: order-worker
        azure.workload.identity/use: "true" # the worker's own identity receives messages
    spec:
      serviceAccountName: order-worker      # federated to id-order-worker-prod (receive and complete only)
      priorityClassName: workload-standard
      terminationGracePeriodSeconds: 120    # longer than the slowest message
      tolerations:
        - key: kubernetes.azure.com/scalesetpriority
          operator: Equal
          value: spot
          effect: NoSchedule                # may run on Spot
      affinity:
        nodeAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
            - weight: 50
              preference:
                matchExpressions:
                  - key: karpenter.sh/capacity-type
                    operator: In
                    values: ["spot"]
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels: { app: order-worker }
      securityContext:
        runAsNonRoot: true
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: order-worker
          image: crcloudcart.azurecr.io/checkout/order-worker:2026.12.1   # pinned tag, signed in CI
          env:
            - name: ServiceBus__Namespace
              value: sb-cloudcart-prod-uks.servicebus.windows.net
            - name: ServiceBus__Queue
              value: orders
          resources:
            requests: { cpu: 250m, memory: 384Mi }   # from VPA recommendations
            limits: { memory: 512Mi }                # memory limit, no CPU limit (see Chapter 3)
          startupProbe:
            httpGet: { path: /healthz/startup, port: 8080 }
            periodSeconds: 2
            failureThreshold: 30
          readinessProbe:
            httpGet: { path: /healthz/ready, port: 8080 }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /healthz/live, port: 8080 }   # process health only, never the database
            periodSeconds: 10
            failureThreshold: 3
          lifecycle:
            preStop:
              sleep: { seconds: 5 }   # native sleep action: chiseled images have no shell or sleep binary
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
---
apiVersion: keda.sh/v1alpha1
kind: TriggerAuthentication
metadata:
  name: sb-workload-identity
  namespace: checkout
spec:
  podIdentity:
    provider: azure-workload
    identityId: "<client-id-of-id-keda-cloudcart-prod>"
---
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: order-worker
  namespace: checkout
spec:
  scaleTargetRef:
    name: order-worker
  pollingInterval: 5                 # seconds between KEDA activation checks
  cooldownPeriod: 300                # 5 quiet minutes before scaling back to 0
  minReplicaCount: 0
  maxReplicaCount: 500               # sized from database connections and payment ceiling
  advanced:
    horizontalPodAutoscalerConfig:
      behavior:
        scaleUp:
          stabilizationWindowSeconds: 0
          policies:
            - { type: Percent, value: 400, periodSeconds: 15 }
            - { type: Pods, value: 50, periodSeconds: 15 }
          selectPolicy: Max
        scaleDown:
          stabilizationWindowSeconds: 300
          policies:
            - { type: Percent, value: 20, periodSeconds: 60 }
  triggers:
    - type: azure-servicebus
      metadata:
        namespace: sb-cloudcart-prod-uks
        queueName: orders
        messageCount: "50"           # target messages per replica
        activationMessageCount: "5"  # wake from 0 above this
      authenticationRef:
        name: sb-workload-identity
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: order-worker
  namespace: checkout
spec:
  maxUnavailable: 20%
  unhealthyPodEvictionPolicy: AlwaysAllow
  selector:
    matchLabels: { app: order-worker }
```

### 4. `catalog-api`: HPA with a leading metric, and a VPA report

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: catalog-api
  namespace: catalog
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: catalog-api }
  minReplicas: 6
  maxReplicas: 120
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: { type: Utilization, averageUtilization: 65 }
    - type: Pods                       # requires a custom metrics adapter; shape only, check your adapter
      pods:
        metric: { name: http_requests_per_second }
        target: { type: AverageValue, averageValue: "80" }
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 0
      selectPolicy: Max
      policies:
        - { type: Percent, value: 300, periodSeconds: 15 }
        - { type: Pods, value: 10, periodSeconds: 15 }
    scaleDown:
      stabilizationWindowSeconds: 600
      selectPolicy: Min
      policies:
        - { type: Percent, value: 10, periodSeconds: 60 }
---
apiVersion: autoscaling.k8s.io/v1
kind: VerticalPodAutoscaler
metadata:
  name: catalog-api
  namespace: catalog
spec:
  targetRef: { apiVersion: apps/v1, kind: Deployment, name: catalog-api }
  updatePolicy:
    updateMode: "Off"                  # recommendations only; the HPA owns scaling
  resourcePolicy:
    containerPolicies:
      - containerName: catalog-api
        minAllowed: { cpu: 100m, memory: 256Mi }
        maxAllowed: { cpu: "2", memory: 2Gi }
```

### 5. NAP `NodePool` and headroom

```yaml
# Shape only: check the current AKS NAP docs for API versions and requirement keys.
apiVersion: karpenter.sh/v1
kind: NodePool
metadata:
  name: apps-general
spec:
  template:
    spec:
      nodeClassRef: { group: karpenter.azure.com, kind: AKSNodeClass, name: default }
      requirements:
        - { key: kubernetes.io/arch, operator: In, values: ["amd64"] }
        - { key: karpenter.sh/capacity-type, operator: In, values: ["on-demand", "spot"] }
        - { key: karpenter.azure.com/sku-family, operator: In, values: ["D", "E"] }
  limits:
    cpu: "800"                         # hard ceiling on what this pool may create
  disruption:
    consolidationPolicy: WhenEmptyOrUnderutilized
    consolidateAfter: 10m
    budgets:
      - nodes: "10%"                   # never disrupt more than 10% of nodes at once
---
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata:
  name: overprovisioning
value: -1                              # above the CA expendable cutoff of -10
preemptionPolicy: Never
globalDefault: false
description: Placeholder pods that real workloads preempt.
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: headroom
  namespace: platform
spec:
  replicas: 6                          # raised to 20 by a scheduled job before sales
  selector:
    matchLabels: { app: headroom }
  template:
    metadata:
      labels: { app: headroom }
    spec:
      priorityClassName: overprovisioning
      terminationGracePeriodSeconds: 0
      securityContext:
        runAsNonRoot: true
        runAsUser: 65535
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: pause
          image: registry.k8s.io/pause:3.10
          resources:
            requests: { cpu: "1", memory: 2Gi }      # about two catalog-api pods each
            limits: { memory: 2Gi }
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
```

### 6. Spot pool (if you use the cluster autoscaler instead of NAP) and inspection

```bash
az aks nodepool add -g $RG --cluster-name $AKS -n spotbatch \
  --priority Spot --eviction-policy Delete --spot-max-price -1 \
  --enable-cluster-autoscaler --min-count 0 --max-count 20 \
  --node-vm-size Standard_D8s_v5 --zones 1 2 3

az aks update -g $RG -n $AKS \
  --cluster-autoscaler-profile scan-interval=10s,scale-down-unneeded-time=10m,expander=least-waste

kubectl get hpa -A
kubectl describe hpa keda-hpa-order-worker -n checkout     # conditions: AbleToScale, ScalingLimited
kubectl get scaledobject -n checkout
kubectl get events -A --field-selector reason=FailedScheduling
kubectl get vpa -A -o custom-columns=NAME:.metadata.name,TARGET:.status.recommendation.containerRecommendations[0].target
```

### Production checklist

- [ ] Every container's requests come from VPA recommendations reviewed in the last quarter.
- [ ] Every HPA has an explicit `behavior` block, chosen for that service's traffic shape.
- [ ] Request-driven services scale on a leading metric as well as CPU.
- [ ] Event consumers use KEDA with workload identity; KEDA's role is scoped to the queue.
- [ ] `maxReplicaCount` is derived from the downstream ceiling, written next to the YAML.
- [ ] No workload has both an HPA and a ScaledObject, or HPA and VPA on the same resource.
- [ ] Headroom pause pods sized and scheduled; priority above the CA cutoff.
- [ ] PDBs use `maxUnavailable` and were checked against HPA minimums.
- [ ] Graceful termination tested: no lost messages when 50% of workers are removed.
- [ ] Spot only for interruptible work, with an on-demand fallback.
- [ ] Regional vCPU quota covers `maxReplicas` worth of nodes.
- [ ] A monthly load test replays the worst known surge and records time-to-ready.

## War stories

> **War story:** *The HPA that scaled on the wrong pods.* A team added a sidecar with a huge CPU request to every pod. The HPA computed utilisation across the whole pod, so the idle sidecar diluted the app's busy container and the HPA never scaled. The fix was a `ContainerResource` metric targeting only the app container, plus an honest sidecar request.

> **War story:** *Scale to zero, scale to nothing.* An overnight KEDA worker scaled to zero as designed, but its federated credential had been deleted in a tidy-up. KEDA couldn't read the queue, logged errors nobody watched, and never activated. Messages aged out to the dead-letter queue by morning. Alert on KEDA scaler errors and on queue age, not only on pod health.

> **War story:** *Consolidation at lunchtime.* Node consolidation was enabled with no disruption budget. At 12:30 it decided three half-empty nodes could become one and moved 40 pods at once, during peak lunch orders. A `nodes: "10%"` budget and a schedule that blocks consolidation during trading hours fixed it.

## Interview corner

**Q1. Why did a CPU-based HPA react so slowly to a 10× spike?** Three compounding reasons: the metrics pipeline is tens of seconds behind; CPU saturates at the throttle limit, so the formula only sees "a bit over target" and grows about 1.4× per round; and new pods count as 0% until ready. Add a leading metric, loosen `scaleUp` policies, and fix start-up time. More in [Tier 2](#k8s-interview-tier2).

**Q2. How does KEDA scale from zero, and who scales from one to N?** The KEDA operator polls the scaler and activates the Deployment from 0 when the activation threshold is crossed. From there, an HPA that KEDA created scales 1 to N using KEDA's external metric. KEDA authenticates with workload identity through a federated credential on the `keda-operator` service account.

**Q3. Cluster autoscaler or NAP?** The CA grows node pools you predefined; NAP (Karpenter-based, GA 2025-07-17) chooses VM sizes per batch of pending pods and consolidates aggressively. NAP for Linux workloads with varied shapes; the CA where you need Windows or IPv6, which NAP doesn't support. Neither removes the node gap; headroom does.

**Q4. After a sale, scale-down drops orders. What do you check?** PDBs (`maxUnavailable`, unhealthy-pod policy), termination grace versus the slowest message, the app's `SIGTERM` handling, the HPA's `scaleDown` policy and KEDA's `cooldownPeriod`, and whether Spot evictions overlapped. See [Tier 3](#k8s-interview-tier3).

**Q5. When would you use in-place resize?** For workloads that can't scale out quickly, such as a stateful indexer or a single-leader process, to add CPU live without losing state. It's GA since 1.35, it can't change QoS class, and the kubelet refuses a resize that doesn't fit the node.

## Check your understanding

**1. `catalog-api` has 5 pods at 140 per cent CPU utilisation against a 70 per cent target. What does the formula ask for?**

<details><summary>Answer</summary>

ceil(5 × 140 ÷ 70) = 10 replicas, subject to the behaviour policies and `maxReplicas`.

</details>

**2. Why can't the cluster autoscaler react to high CPU on a node?**

<details><summary>Answer</summary>

It doesn't look at utilisation to scale up. It only reacts to pods the scheduler couldn't place. High CPU has to become new pods (through the HPA) and those pods have to be `Pending` before any node is added.

</details>

**3. Who scales `order-worker` from 0 to 1, and who scales it from 1 to 240?**

<details><summary>Answer</summary>

The KEDA operator activates it from 0 to 1 when the queue passes the activation threshold. The HPA that KEDA created scales it from 1 to N, using KEDA's external metric.

</details>

**4. A PDB says `minAvailable: 3` and the HPA's minimum is 3. What happens during an AKS upgrade at quiet time?**

<details><summary>Answer</summary>

The PDB allows zero disruptions at the minimum, so nodes hosting those pods can't be drained and the upgrade stalls. Use `maxUnavailable` instead.

</details>

**5. You need 15 minutes of vertical headroom for a single-leader process during a nightly job. In-place resize or a bigger HPA maximum?**

<details><summary>Answer</summary>

In-place resize. A single-leader process can't use more replicas, and an in-place resize adds CPU without losing its state, provided the node has room.

</details>

**6. Marketing has booked a flash sale for 19:00 next Friday. Do you rely on autoscaling?**

<details><summary>Answer</summary>

Not alone. Pre-scale replicas and headroom on a schedule before 19:00, and let autoscaling handle the error bars. Autoscaling is for surprises; a date in the calendar isn't one.

</details>

## Key takeaways

1. Autoscaling is **three loops at three speeds**: pod size, pod count, node count. Design for the gap between them.
2. The HPA divides by **requests**. Honest requests from VPA recommendations fix both the HPA and node packing.
3. **CPU saturates; queues don't.** Use a leading or event signal for spikes, and KEDA for consumers.
4. **Behaviour blocks are policy.** Scale up fast, scale down slowly, and choose per service.
5. **Nodes take minutes.** Only headroom, pre-scaling or a scheduled warm-up hides that.
6. **NAP picks better nodes; it doesn't boot them faster.** No Windows, no IPv6.
7. **Scale-down is where data loss hides.** PDBs, graceful termination and sensible opt-outs.
8. **Size `maxReplicas` from the downstream ceiling**, never from optimism.

## Sources

- Kubernetes docs: [Horizontal Pod Autoscaling](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/) and [HPA walkthrough](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale-walkthrough/)
- Kubernetes docs: [Resize CPU and memory resources assigned to containers](https://kubernetes.io/docs/tasks/configure-pod-container/resize-container-resources/) and blog: [In-place pod resize GA in v1.35](https://kubernetes.io/blog/2025/12/19/kubernetes-v1-35-in-place-pod-resize-ga)
- Kubernetes docs: [Pod priority and preemption](https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/) and [Disruptions and PodDisruptionBudgets](https://kubernetes.io/docs/concepts/workloads/pods/disruptions/)
- Kubernetes autoscaler project: [Vertical Pod Autoscaler](https://github.com/kubernetes/autoscaler/tree/master/vertical-pod-autoscaler) and [Cluster autoscaler FAQ](https://github.com/kubernetes/autoscaler/blob/master/cluster-autoscaler/FAQ.md)
- Microsoft Learn: [AKS supported Kubernetes versions and add-on versions](https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions)
- Microsoft Learn: [Use the cluster autoscaler in AKS](https://learn.microsoft.com/azure/aks/cluster-autoscaler) and [Vertical Pod Autoscaling in AKS](https://learn.microsoft.com/azure/aks/vertical-pod-autoscaler)
- Microsoft Learn: [Node Auto Provisioning](https://learn.microsoft.com/azure/aks/node-auto-provisioning) and the GA notice [AZ498247](https://mc.merill.net/message/AZ498247)
- Microsoft Learn: [KEDA add-on for AKS](https://learn.microsoft.com/azure/aks/keda-about) and [Spot node pools](https://learn.microsoft.com/azure/aks/spot-node-pool)
- KEDA: [Documentation](https://keda.sh/docs/), [Azure Service Bus scaler](https://keda.sh/docs/latest/scalers/azure-service-bus/) and [Azure Workload Identity authentication](https://keda.sh/docs/latest/authentication-providers/azure-ad-workload-identity/)
- Karpenter: [Documentation](https://karpenter.sh/docs/) and the [AKS Karpenter provider](https://github.com/Azure/karpenter-provider-azure)
- Azure Container Apps: [Set scaling rules](https://learn.microsoft.com/azure/container-apps/scale-app)
- AKS engineering blog: [blog.aks.azure.com](https://blog.aks.azure.com/)
