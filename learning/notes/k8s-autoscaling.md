---
title: Chapter 9 · Autoscaling pods, nodes and events
track: Kubernetes and AKS
date: 2026-12-02
summary: How CloudCart survived its month-8 flash sale by understanding the HPA algorithm and its behaviour policies, right-sizing with VPA and in-place resize, scaling order workers from 0 to 500 pods on Service Bus queue depth with KEDA and workload identity, choosing between the cluster autoscaler and Node Auto Provisioning, keeping warm capacity with pause pods, scaling down safely with PDBs, and using Spot node pools without losing orders.
---

It's 18:55 on a Friday, and Ritu's coffee is cold. In five minutes, a message goes to 1.4 million phones. Everybody says that the cluster grows by itself. Nobody can tell her how fast. After this page, you can put a time on every step, from the first busy pod to the last new machine. And you know what must be ready before the clock reaches zero.

## Learning objectives

After reading this page, you'll be able to:

- Explain the three scaling loops and their speeds.
- Choose between the HPA, VPA and KEDA.
- Compare the cluster autoscaler with Node Auto Provisioning.
- Scale down without losing orders.
- Plan spare capacity for a sudden peak.

## In short

Autoscaling (adding or removing capacity automatically) on Kubernetes is not one feature. It is **three feedback loops, one on top of another**. A feedback loop measures, acts, then measures again. Each loop is slower than the one above it:

1. **Pods get bigger or smaller.** The **Vertical Pod Autoscaler (VPA)** and **in-place pod resize** change how much CPU and memory each pod asks for. (In-place resize means changing a running pod's size.)
2. **You get more pods.** The **Horizontal Pod Autoscaler (HPA)** changes the replica count (number of pod copies) using a metric such as CPU. **KEDA** gives the HPA event metrics, such as the depth of a Service Bus queue (how many messages wait). It also does something the HPA cannot do alone: scale to **zero** and back.
3. **You get more nodes (machines).** New pods may not fit. Then the **cluster autoscaler** grows an existing node pool (group of similar machines). Or **Node Auto Provisioning (NAP)**, built on Karpenter, creates a VM of the right size at once.

A pod loop reacts in seconds. A node loop reacts in minutes. Almost every autoscaling failure happens because someone forgot this gap. So the platform needs **headroom**: spare capacity that is already running. Real pods can take it at once while new nodes start up.

The key facts for this chapter:

- The HPA formula is `desiredReplicas = ceil(currentReplicas × currentMetric ÷ targetMetric)`. `ceil` means round up. It runs every 15 seconds by default. It ignores changes inside a 10% tolerance (margin). Its `behavior` block decides how fast it may grow and shrink.
- **In-place pod resize** has been **GA (generally available) since Kubernetes 1.35**. The AKS **VPA add-on** is **v1.7.1 on AKS 1.37**.
- The AKS **KEDA add-on** is **2.20.2 on 1.37**. KEDA signs in to Azure with **workload identity** (no stored password). Pod identity support was removed back in KEDA 2.15.
- **NAP** is based on Karpenter and became **GA on 2025-07-17**. It does **not** support Windows node pools or IPv6.
- Outages hide in scaling *down*. **PodDisruptionBudgets** (limits on how many pods may be removed at once), safe-to-evict annotations and graceful (clean) shutdown decide whether shrinking is uneventful or breaks things.

> 🔗 **Deep dive:** the System Design track covers the theory in [Autoscaling: a thermostat for servers](#sd-scaling/h-autoscaling-a-thermostat-for-servers). It explains horizontal versus vertical scaling, statelessness and the "scale out fast, scale in slowly" rule. KEDA's basics are in [KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) and sections 6–9 of [the Dapr and KEDA chapter](#messaging-dapr-keda). Those basics are scalers, activation, and the real limits set by partitions and databases. This chapter does not repeat them. It goes deeper. It shows what the controllers really calculate and in what order. It also shows how long each step takes on AKS.

## Words you need

| Word | Simple meaning |
|---|---|
| Replica | One running copy of a pod |
| Request | The CPU and memory a pod asks to have reserved |
| Limit | The most CPU or memory a container may use |
| Pending | A pod that has no node to run on yet |
| Ready | A pod that has passed its health check and can take traffic |
| Metric | A number that is measured, such as CPU use or queue length |
| Controller | A program that keeps checking and fixing the cluster's state |
| Utilisation | Use divided by the request, as a percentage |
| Surge | A sudden large increase in traffic |
| Evict | Remove a pod from a node on purpose |
| Scale set | A group of identical Azure VMs that can grow or shrink |
| Spot | Cheap spare Azure capacity that can be taken back at short notice |
| Cold start | The wait while something starts from zero |
| Backlog | Work that is waiting to be done |

## The cluster crisis

A sale notification goes out, and traffic jumps within seconds. The scaling that looked fine before is too slow.

### Month 8, Friday 18:55: five minutes before the sale

It is month 8. CloudCart has moved every service onto `aks-cloudcart-prod-uks`. The pen-test fixes from [Chapter 8](#k8s-security) are in place. The basket service is no longer `OOMKilled` (stopped for using too much memory) at midnight. For the first time in a year, the platform team feels ahead of the work.

Marketing has planned the **Big Basket Weekend**: a flash sale (a short, sudden sale) that opens at 19:00. A push notification goes to 1.4 million app users. Last year's sale ran on VMs and failed within ten minutes. This year everyone has heard: "It's Kubernetes now. It autoscales."

**Ritu**, the platform team lead, is not so sure. Last week she asked what "autoscales" means in numbers, and nobody could say. At 18:55 she stands behind Kiran's desk with a cold coffee. She watches a countdown to 19:00 on the marketing team's shared screen.

"Everyone keeps saying it autoscales," she says, to nobody in particular. "Nobody's told me how fast." Nobody answers, because nobody knows. Here is what is really set up:

| Service | Namespace | Scaling setup | Replicas at 18:55 |
|---|---|---|---|
| `catalog-api` | `catalog` | HPA on CPU at 70%, min 4, max 40 | 4 |
| `basket-api` | `basket` | HPA on CPU at 70%, min 4, max 40 | 4 |
| `checkout-api` | `checkout` | HPA on CPU at 70%, min 3, max 30 | 3 |
| `order-worker` | `checkout` | No autoscaling. Fixed at 10 replicas. | 10 |

The `apps` node pool has the cluster autoscaler on, with a minimum of 6 and a maximum of 30 nodes. It's running 6.

### 19:00: the notification lands

At 19:00:00 the push goes out. Within 90 seconds, requests to `catalog-api` go from about 300 a second to about 4,000 a second. (All numbers in this story are illustrative.)

**Kiran**, the SRE and on-call lead, watches the dashboards with you. This is what you see, minute by minute:

- **19:00:30.** CPU on the four `catalog-api` pods reaches 100%. The HPA has not moved yet. It reads metrics from metrics-server, which collects them from the kubelets (the agent on each node) every so often. So the HPA sees a picture that is already tens of seconds old.
- **19:01:00.** The HPA calculates a new replica count and raises `catalog-api` from 4 to 6. CPU is stuck at 100% of the request, so this is the most the formula can ask for: ceil(4 × 100 ÷ 70) = 6. Two new pods are created.
- **19:01:10.** Both new pods go `Pending`. The nodes are full. They are not full of real work. They are full of *requests*. Every pod asks for 1 vCPU and 2 GiB, because someone copied the VM sizes in month 1. Real use is about a third of that.
- **19:01:20.** The cluster autoscaler sees the `Pending` pods. It asks the Virtual Machine Scale Set behind the `apps` pool for more nodes.
- **19:02:00.** Both new pods are still `Pending`. Even a pod that gets a place isn't `Ready` at once. .NET first compiles code as it runs (JIT), opens database connections and loads the product cache. That takes about 40 seconds before the readiness probe (health check) passes.
- **19:03:30.** Checkout timeouts begin. `checkout-api` calls `basket-api`, which also has too little capacity.
- **19:04:50.** The first new nodes join the cluster. They start downloading images. The `catalog-api` image is 410 MB, even after it was made smaller in month 1.
- **19:06:00.** New pods start passing readiness. The HPA now sees pain that is six minutes old, and keeps doubling.
- **19:09:00.** The front end becomes stable. Most of the people who tapped the notification have gone.

Meanwhile, behind the scenes, the `orders` queue in Service Bus is filling up. Every successful checkout puts a message there for `order-worker` to process (stock reservation, payment capture, warehouse picking). Ten fixed replicas, each waiting on slow payment calls, clear about 25 messages a second.

At 19:12 the queue holds 30,000 messages and is still growing. Customers get "order received" e-mails, then nothing for **47 minutes**.

> **Why Service Bus, and not a direct call to the payment step?** At 19:12, 30,000 orders wait. That's bad, but they are still there. With a direct call, checkout would wait for each slow payment, and a timeout would become an error on the shopper's screen. The price of the queue is delay, so the number of workers must follow its length. **I'd change when** the shopper needs the result on the same screen. [Duel in detail](#why-messaging/h-service-bus-or-a-direct-call)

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

On Monday, **Vikram**, the CTO, asks for a blameless review (the aim is to learn, not to blame). The numbers are bad. In the first ten minutes, far fewer visitors bought something than on a normal evening.

The support team answered hundreds of "where's my order?" messages. Finance's illustrative estimate of lost gross margin (profit before other costs) is around **£120,000**.

Kiran shows the timeline. Then you ask the question that changes the review: **"Which of these delays could any setting have removed?"**

The team splits the nine minutes into parts:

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

1. **The HPA was not broken. It did exactly what it was told.** It was told to react to CPU, which is a *lagging* (late) signal, and to grow carefully.
2. **The pods asked for three times what they used.** Because requests were too big, fewer pods fitted on each node. So the cluster ran out of room long before it ran out of CPU. Nobody had looked at real use since month 1.
3. **The node loop takes minutes, not seconds.** No setting makes a VM start in ten seconds. The only fix for the node gap is to have capacity *before* you need it.
4. **The order workers did not scale at all.** And CPU would have been the wrong signal for them anyway. A worker that waits on a payment API uses almost no CPU while the queue behind it grows. The right signal was the **queue depth**.
5. **Nobody owned "how fast can we scale?" as a number.** There was no target, such as "handle a 10× surge in under 60 seconds". There was no load test to check it.

Nobody did anything wrong. The default settings did what default settings do. And nobody had ever turned "it autoscales" into numbers.

Ritu takes the actions. By the next sale, in month 9, the platform will have:

- **requests of the right size**, using VPA advice, plus in-place resize for the few services that need bigger pods;
- **tuned HPA behaviour**, where one scale-up step can multiply pods by four;
- **KEDA** scaling `order-worker` from **0 to 500 pods** on the `orders` queue depth, signed in with **workload identity**;
- **Node Auto Provisioning** creating nodes of the right size, plus **pause-pod overprovisioning**. These are placeholder pods that hold spare room, so the first new pods never wait for a VM;
- **PodDisruptionBudgets** and graceful shutdown, so scaling *down* after the sale does not lose orders;
- a **Spot** pool for batch work that can be interrupted, so the extra capacity costs less;
- a **load test** that repeats the 19:00 surge every month.

The rest of this chapter explains how each of these works inside.

## Under the hood

Ritu's question, "how fast?", has another answer for each tool. So ask the same two things every time: which signal does it read, and how long does it need?

### Three loops, three speeds

Think of a supermarket on a busy Saturday.

- **Vertical scaling** is giving a cashier a faster till. Same person, more capacity. It is quick, but one till can only go so fast.
- **Horizontal pod scaling** is opening more tills that already exist. A manager watches the queues and calls staff from the back room. That takes a minute.
- **Node scaling** is building more checkout lanes. You call the builders. That takes much longer. If you wait until the queue reaches the street, you have already lost the customers.

A good manager does two things. They keep a couple of staff in the back room *before* the rush. And they watch the queue at the door, not how tired the cashiers look. These are **overprovisioning** (keeping spare capacity) and **event-driven scaling** (scaling on waiting work). CloudCart was missing both ideas.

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

*Signals feed the pod loop. The pod loop creates pods. Pods that do not fit become `Pending`, and only `Pending` pods start the node loop. Nothing in the node loop looks at CPU.*

That last point is the most important one in this chapter. **To scale up, the cluster autoscaler and NAP never look at how busy the machines are.** They react to one thing only: a pod that the scheduler could not place. (The scheduler is the part that picks a node for each pod.)

So if your HPA is slow, your nodes are even slower. They cannot start until the HPA has created pods that do not fit. For example, at 19:00:30 all four `catalog-api` pods were at 100% CPU, and nobody had asked for a machine. The request went out at 19:01:20, ten seconds after two pods had found no place.

**In plain English:** three separate automatic systems change the cluster. One changes pod size, one adds pods, one adds machines. Each waits for the one before it, and the machine one is by far the slowest.

A shop manager can see the queue and phone the builders at the same moment. Kubernetes cannot. The node loop starts only after the pod loop has created pods that have nowhere to go.

#### Worked example: the month-8 clock, loop by loop

This uses the review's illustrative numbers.

- The pod loop spent about 105 seconds noticing and deciding (45 seconds of metrics delay, 60 of HPA step limits).
- The node loop then spent about 285 seconds getting capacity ready (210 starting and joining, 75 downloading images).
- The app needed another 50 seconds to become ready.

Seconds of thinking, then minutes of waiting. Almost every autoscaling incident looks like this.

> **Boundary check:** the node loop answers only one question: "is there room for this pod?". It cannot help a pod that is `Pending` for any reason other than missing capacity. And the pod loop must always act first.

**Special cases and exceptions:**

- **Pending for the wrong reason.** A scale-up does not happen if the pod needs a label that no pool has. It also does not happen if a node has a taint (a "keep away" mark) the pod cannot accept. Nor does it happen if the pod needs a disk in a zone the pool cannot reach. The cluster autoscaler records a `NotTriggerScaleUp` event. Read it before you raise a pool's maximum.
- **Quota is a hidden limit.** Your subscription may have used its whole regional vCPU quota (allowed amount) for a VM family. Then the scale set request fails and pods stay `Pending`, however well the autoscalers are tuned.

> **Mini-challenge:** during a test, 30 new `basket-api` pods are `Pending`. The `apps` pool is at 12 of its 30 nodes, and the cluster autoscaler does nothing. Which two things do you check first?

<details><summary>Answer</summary>

Check the pods' `FailedScheduling` reason and the autoscaler's `NotTriggerScaleUp` events.

- The reason may be a node selector, toleration or zone that the pool cannot meet. Then more nodes would not help, so the autoscaler is right to do nothing.
- The reason may be capacity. Then check the regional vCPU quota for the pool's VM family. A quota failure looks like an autoscaler that is ignoring you.

</details>

### The HPA: a controller with a formula

The HPA is not a separate service. It is a control loop inside **kube-controller-manager**, on the control plane that AKS manages ([Chapter 2](#k8s-control-plane) explains what runs there). Every **15 seconds** by default, it wakes up. For each `HorizontalPodAutoscaler` object, it does this:

1. Reads the target it scales (usually a Deployment) through the `/scale` subresource. This gives the current replica count and the pod selector (which pods belong).
2. Asks the **metrics APIs** for the current values. There are three:
   - `metrics.k8s.io` (resource metrics: CPU and memory). **metrics-server** provides it, and AKS runs that for you;
   - `custom.metrics.k8s.io` (metrics about objects inside the cluster). An adapter such as the Prometheus adapter provides it;
   - `external.metrics.k8s.io` (metrics from outside the cluster, such as a queue length). An adapter such as **KEDA's metrics server** provides it.
3. Calculates a wanted replica count for each metric.
4. Takes the **largest** of those counts.
5. Applies the **behaviour** rules (stabilisation windows and rate policies).
6. Writes the new count to the Deployment's `/scale` subresource. The Deployment controller then creates or deletes pods as usual.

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
  D->>A: create 2 new pods
  S->>A: bind pods to nodes, or leave them Pending
```

**In plain English:** the HPA is a loop that checks a number every 15 seconds. It sets the replica count so that the number ends up near your target.

**An everyday example:** a restaurant manager counts tables per waiter. If each waiter has 14 tables and the target is 7, she calls in twice as many waiters. She never asks how big the tables are, only how many each waiter has.

The HPA knows even less than she does. It judges "busy" against what each pod *asked for*, not against how much work it can really do.

> **Boundary check:** the HPA sets a replica count and nothing else. It cannot make a pod start faster, find nodes, or tell you that the target is wrong. It also works on an **average**. So one overloaded pod among many idle ones never causes anything to happen. For example, one pod at 100% and nineteen at 20% give an average of 24%, far below a target of 70%.

**Special cases and exceptions:**

- **No request, no utilisation.** If any container in the pod has no CPU request, a CPU HPA cannot calculate a percentage. It reports `FailedGetResourceMetric` and does not scale at all.
- **Git versus the HPA.** The Deployment in Git may set `replicas`. Then every sync by Flux or `kubectl apply` resets the count, and the HPA has to raise it again. Leave `replicas` out of manifests (YAML files) for autoscaled apps.
- **`ScalingLimited` is a clue.** `kubectl describe hpa` shows conditions. `ScalingLimited: True` means the formula wanted more than `maxReplicas` or the behaviour policies allowed.

#### The formula

The heart of the HPA is one line:

```text
desiredReplicas = ceil( currentReplicas
                        * currentMetricValue
                        / desiredMetricValue )
```

Take CPU with a target of 70% **utilisation**. "Utilisation" means *use divided by the pod's CPU request*, averaged over the ready pods. At 19:00:30, `catalog-api` had 4 pods. Each requested 1 vCPU (1000m), and each was stuck at about 1000m of use:

```text
current utilisation = 1000m / 1000m = 100%
desired = ceil( 4 * 100 / 70 ) = ceil( 5.71 ) = 6
```

The formula can never ask for more than `currentReplicas × (max observable utilisation ÷ target)`. That is, the highest utilisation it can see limits it.

- If there is a limit, CPU cannot go far above 100% of the request. The **container is throttled** (slowed down) at its limit ([Chapter 3](#k8s-pod-lifecycle) explains CFS throttling).
- So in a 10× surge, a CPU HPA only sees "a bit over target". It grows by a factor of about 1.4 each round.
- It can never see how big the surge really is.

This is the main reason why CPU is a poor signal for sudden surges: **it saturates** (it reaches its top and cannot show more).

Queue depth does not saturate. Say the `orders` queue holds 30,000 messages and the target is 50 per replica. The formula asks for 600 replicas at once (and `maxReplicas` limits it). That is why event signals react to surges much better.

> **Aha!** The HPA divides by the **request**, not by the limit and not by the node size. Halve the CPU request, and the same load shows double the utilisation. Requests that are too big make the HPA *lazy* and the node pool *full* at the same time. So one wrong number caused two of CloudCart's five findings.

#### The rules around the formula

The formula is simple. The surprising behaviour comes from the rules around it:

- **Tolerance.** If the ratio `current ÷ desired` is within **0.1** (10%) of 1.0, the HPA does nothing. This stops it from jumping between 9 and 10 replicas for ever. For example, with a target of 70%, an average of 75% changes nothing. Newer Kubernetes versions let you set the tolerance for each HPA. Check the current docs for its status on your version.
- **Not-ready pods.** The HPA is careful with pods that are not ready yet, or that started recently. In a scale-up, it assumes not-ready pods use **0%** of their target, which makes the step smaller. So a pod that is slow to become ready also *slows the HPA down*. This is one more reason why start-up time matters.
- **Missing metrics.** Some pods may have no metrics yet. The HPA assumes they are at **0%** when it thinks about a scale-up, and **100%** when it thinks about a scale-down. So missing data always pushes it to do *less*.
- **Multiple metrics.** Each metric gives its own wanted count, and the HPA takes the **maximum**. Add a requests-per-second metric next to CPU, and the faster signal wins on the way up.
- **Min and max.** The result is kept between `minReplicas` and `maxReplicas`. With KEDA, `minReplicas` can in effect be 0 (more on that below).

#### Behaviour: stabilisation windows and policies

The `behavior` field (in `autoscaling/v2`) is where you say *how fast* the HPA may change things. It has two parts for direction, `scaleUp` and `scaleDown`. Each has two settings.

**The stabilisation window** is a memory. The HPA keeps the wanted counts it calculated during the window, and acts on the safest one:

- for **scale-down**, it uses the **highest** count in the window. So a short drop in traffic does not remove pods you will need again in a minute;
- for **scale-up**, it uses the **lowest** count in the window. So a short spike does not add pods that you will soon throw away.

The defaults are **300 seconds for scale-down** and **0 seconds for scale-up**. So without any settings, the HPA scales up as soon as the formula says so. It waits for five minutes of steadily lower demand before it scales down.

**Policies** limit the *speed* of change. Each policy says "at most this many pods, or this percentage, in this period". If you list several, `selectPolicy` decides which one wins: `Max` (the default, allows the most), `Min` (the most careful), or `Disabled` (never scale in this direction).

The defaults are, roughly:

- scale-up: the larger of **100%** or **4 pods** every **15 seconds**;
- scale-down: up to **100%** every **15 seconds**, but only after the 300-second window.

Check the Kubernetes HPA docs for the exact defaults in your version. CloudCart's own HPAs were worse than the defaults. In month 3, someone added a scale-up policy of "2 pods per 60 seconds" to calm a service that kept jumping up and down. Then it was copied into every chart (Helm install package).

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

*One HPA check. The window decides **whether** to act. The policies decide **how much**.*

For the month 9 sale, CloudCart's front-end HPAs are set the opposite way:

- no scale-up window;
- a policy that may **quadruple** (multiply by four) the replica count every 15 seconds, or add 10 pods, whichever is more;
- a 10-minute scale-down window, and then at most 10% removed per minute.

The full production HPA, with its second metric, is in the YAML section.

#### Worked example: one minute under two policies

Say that `catalog-api` starts at 6 replicas, and the formula wants 60 at every check (illustrative numbers):

| After | Month-3 policy, 2 pods per 60 s | Month-9 policy, 300 per cent or 10 pods per 15 s |
|---|---|---|
| 15 s | 8 | 24 |
| 30 s | 8 | 60 |
| 75 s | 10 | 60 |

The old policy needs about 27 minutes to reach 60 pods. The new one gets there in 30 seconds, if the nodes have room. The old policy did not protect anything. It was a speed limit that nobody remembered setting.

> **Boundary check:** a fast `scaleUp` policy only helps if the signal is correct. With a noisy (jumpy) metric, it turns the noise into pods that you pay for and then remove ten minutes later.

> **Watch out!** A long scale-down window costs money every day, not only on sale days. CloudCart chooses ten minutes on purpose, because its evening traffic jumps up and down. For a steady internal API, the default five minutes is fine. Do not copy behaviour blocks between services without asking what each one's traffic looks like.

> **Mini-challenge:** `basket-api` runs 10 pods. Each requests 500m CPU and uses 600m on average. The HPA target is 60% utilisation. How many replicas does the formula ask for, and does tolerance stop it?

<details><summary>Answer</summary>

- Utilisation is 600 ÷ 500 = 120%.
- The ratio to the 60% target is 2.0, far outside the 10% tolerance.
- Desired = ceil(10 × 120 ÷ 60) = 20 replicas.

The default scale-up policy is the larger of 100% or 4 pods per 15 seconds. Doubling is allowed, so it can go straight to 20 in one step.

</details>

### VPA: right-sizing the requests

The HPA changes *how many* pods there are. The **Vertical Pod Autoscaler** changes *how big* each pod's requests are. CloudCart's main problem (requests three times too big) is a VPA problem, not an HPA problem.

The VPA has three parts, and it helps to know what each one does:

- The **recommender** watches real CPU and memory use over days. It builds a histogram (a chart of how often each value happens) for each container. It writes a **recommendation** into the VPA object's status: a `lowerBound`, a `target`, an `upperBound` and an `uncappedTarget`. Memory advice also counts `OOMKilled` events, and raises the target after a kill.
- The **updater** compares running pods with the recommendation. If a pod is far outside the bounds (limits), it **evicts** (removes) it, while respecting PodDisruptionBudgets. The pod then comes back with new requests. Newer VPA versions can try an in-place resize instead (below).
- The **admission controller** is a mutating webhook (it may change new objects). When a pod managed by a VPA is created, it changes the requests to the current target. It changes the limits in the same proportion.

**In plain English:** the VPA watches what your containers really use. Then it tells you, or sets, what they should ask for.

**An everyday example:** a tailor measures you every day for two weeks before suggesting a suit size.

- `Off` mode gives you the measurements.
- `Recreate` mode makes you change suits in the middle of the day.

But the tailor only knows the days he saw. If those two weeks had no flash sale, the suit will not fit on sale night.

The VPA's **update modes** decide how far it may go:

| Mode | What it does | When CloudCart uses it |
|---|---|---|
| `Off` | Advice only. Nothing is changed. | Every service, as a permanent report on the right size. |
| `Initial` | Sets requests when a pod is created. Never touches running pods. | Batch jobs and workers that restart often anyway. |
| `Recreate` | Sets requests at creation, and evicts running pods that are too far off. | Rarely: evicting pods on a busy service causes disruption. |
| `Auto` | Today it behaves like `Recreate` (check your VPA version's docs). | Not used. The name promises more than it does. |
| `InPlaceOrRecreate` | Tries an in-place resize first. Evicts only if that is not possible. | Being tried on `search-indexer`. It is a newer mode: check the add-on version's docs for its status. |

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

On AKS, you do not install the VPA yourself. The **VPA add-on** runs the three parts for you. Its version follows the cluster version: **v1.6 on AKS 1.36 and v1.7.1 on AKS 1.37**.

Turn it on with `az aks update --enable-vpa`. Do not quote the exact date the add-on became GA in an interview. Check the current docs if you need it.

**Never let the HPA and VPA fight over the same resource.** Say the HPA scales on CPU utilisation and the VPA raises the CPU request. Then this happens:

1. Utilisation drops.
2. So the HPA removes pods.
3. So the load on each pod rises.
4. So the VPA raises requests again.

The two loops chase each other. The safe combinations are:

- HPA on CPU, VPA in `Off` mode (advice only). This is CloudCart's default;
- HPA on an external or custom metric (requests per second, queue depth), and VPA managing CPU and memory;
- VPA controlling **memory only** (`controlledResources: ["memory"]`) while the HPA scales on CPU.

Before the month 9 sale, CloudCart ran every service with a VPA in `Off` mode for two weeks. For `catalog-api`, the target came back at about 350m CPU and 700 MiB of memory. The requests were 1000m and 2 GiB.

Lowering the requests nearly tripled the number of pods on each node. It also made the HPA's utilisation numbers correct.

> **Boundary check:** VPA advice comes from past data, with more weight on recent days. It describes normal weeks, not the next flash sale. It cannot size anything that has never run under real load.

**Special cases and exceptions:**

- **Small Deployments may never be updated.** By default the updater does not evict pods if there are fewer than two replicas. So a service with one replica in `Recreate` mode can keep old requests for ever. Check your add-on's settings.
- **Runtimes set their memory size at start.** The .NET garbage collector (GC, which frees unused memory) reads the memory limit when the process starts. Requests changed at admission are fine. A live change, with no container restart, is not noticed.
- **Limits move with requests.** The VPA keeps the same ratio between limit and request. For example, with a 4:1 ratio, a request that grows from 350m to 700m takes the limit from 1.4 to 2.8 cores. Set `maxAllowed`, as the `catalog-api` VPA below does.

> **Mini-challenge:** a team turns on the VPA in `Auto` mode for CPU and memory on `basket-api`. That service also has an HPA on CPU at 60 per cent. On a busy afternoon the pod count moves between 8 and 30, and the requests keep changing. What is happening, and what is the smallest fix?

<details><summary>Answer</summary>

The two loops are fighting over CPU. The VPA raises the CPU request, so utilisation drops and the HPA removes pods. Each pod then gets more load, so the VPA raises requests again, and so on.

The smallest fix is `controlledResources: ["memory"]` on the VPA. Then it manages only memory and leaves CPU to the HPA. Another fix is `Off` mode, so the VPA only gives CPU advice.

</details>

> **Interview tip:** when asked "HPA or VPA?", the strong answer is "both, for different jobs". Use VPA advice mode to keep requests correct. Use the HPA to follow load. Never use both on the same metric. Then say that correct requests also make the *node* autoscaler efficient, because the scheduler fills nodes by requests.

### In-place pod resize: changing a pod without killing it

Until recently, to change a pod's CPU or memory you had to delete the pod and create a new one. The `resources` field was immutable (could not be changed). That made vertical scaling disruptive. So the VPA's `Recreate` mode was rarely used on busy services.

**In plain English:** you can now give a running container more or less CPU and memory without restarting it, if the node has room.

**An everyday example:** making your trousers' waist a bit wider instead of buying new ones. It is quick and easy, but only if there is spare cloth. But the person inside must notice it too. For memory, many runtimes measure themselves only once, at start-up. So they do not notice the extra room until they restart.

**In-place pod resize** removes that limit. It became **GA in Kubernetes 1.35**. (Resizing at the *pod* level, using pod-level resources, is Beta in 1.36.) You now change a running container's requests and limits through the pod's `resize` subresource.

The kubelet changes the container's **cgroup** (the Linux control that limits CPU and memory) directly. The process keeps running. Nothing restarts unless you ask for it.

This is what really happens on the node:

1. You (or the VPA) PATCH (send a change to) the pod's `resize` subresource with new requests and limits.
2. The API server checks the change. A resize **cannot change the pod's QoS class** (quality of service level). A `Guaranteed` pod must keep requests equal to limits.
3. The kubelet checks whether the node has room for the new requests. If yes, the resize is accepted. If not, the pod gets a `PodResizePending` condition, with a reason such as `Infeasible` (it can never fit on this node) or `Deferred` (it might fit later).
4. The kubelet asks the container runtime (containerd) to update the container's cgroup. Under cgroup v2, that is `cpu.max` and `cpu.weight` for CPU, and `memory.max` for memory. While it works, the pod shows `PodResizeInProgress`.
5. The pod's status records the **allocated** and **actual** resources. So you can see when the change has really taken effect.

With a `resizePolicy`, each container chooses what happens on a resize:

```yaml
resizePolicy:
  - resourceName: cpu
    restartPolicy: NotRequired      # CPU can change live: the cgroup quota just moves
  - resourceName: memory
    restartPolicy: RestartContainer # restart the container so the runtime re-reads its memory budget
```

"Why is there a restart in it at all?" asks Amit. "I thought no restart was the whole point."

"For CPU, it is," says Kiran. "But a .NET app looks at its memory limit once, when it starts. If you give it more at noon, nobody tells it."

The JVM (Java's runtime) does the same. Both set their heap (main memory area) limits from the number that they read at start-up.

- If you raise the cgroup limit while it runs, the process does not notice the new memory.
- For those runtimes, `RestartContainer` on memory is the right choice.
- Restarting one container in place is still much cheaper than moving the pod: no new IP, no image download, no new node.

Making memory smaller than what the process uses now is also risky. So be careful when you reduce memory. Check the current docs for how your version handles it.

> **Watch out!** In-place resize changes *requests*, and the scheduler uses requests to fill nodes. A resize that grows a pod may ask for more than the node has left. Then the kubelet refuses it (`Deferred` or `Infeasible`). It does not evict another pod to make room. So in-place resize lets a pod grow only where the node already has spare room. It does not replace horizontal scaling.

So far CloudCart uses in-place resize in one place:

- `search-indexer` (a StatefulSet from [Chapter 7](#k8s-stateful-storage)) cannot add more copies while it rebuilds the search index. So the VPA in `InPlaceOrRecreate` mode gives it more CPU during the nightly rebuild. It does not lose its warm cache (data already loaded in memory).

#### Worked example: the 02:00 reindex

The numbers are illustrative. Look for the restart: there isn't one.

- At 02:00 the nightly reindex starts. `search-indexer`'s CPU use jumps from 400m to 1.8 cores, but its request is 1 core.
- The VPA's target rises, and the updater asks for an in-place resize to 2 cores.
- The node has 1.5 spare cores, so the kubelet accepts the resize.
- `cpu.max` and `cpu.weight` change, and the 6 GiB warm cache stays in memory.
- The reindex finishes in 50 minutes instead of 90.

If the node had been full, the pod would have shown `PodResizePending` with reason `Deferred`. Then the VPA would have gone back to eviction.

> **Boundary check:** in-place resize can only use spare room on the pod's current node. It never moves the pod and never changes its QoS class. When one node is not enough, it cannot replace horizontal scaling.

> **Mini-challenge:** someone resizes a running `catalog-api` pod's memory limit from 1 GiB to 2 GiB, with `resizePolicy` memory `NotRequired`. A day later it is `OOMKilled` at about 1 GiB of managed heap (memory that .NET manages). Why?

<details><summary>Answer</summary>

The cgroup limit changed. But the .NET GC set its heap limit from the 1 GiB it saw at start-up. So the app behaves as if nothing changed, and the extra room is not used.

For .NET and JVM apps, use `RestartContainer` for memory, so the runtime reads the limit again. Or set the heap limit yourself.

</details>

```bash
# Resize a running container's CPU without a restart (kubectl 1.32 or later supports --subresource resize).
kubectl -n catalog patch pod catalog-api-7c9f8d-abcde --subresource resize --type merge \
  -p '{"spec":{"containers":[{"name":"catalog-api","resources":{"requests":{"cpu":"800m"},"limits":{"cpu":"1500m"}}}]}}'

# Watch what the kubelet did: allocated vs actual, and any PodResizePending reason.
kubectl -n catalog get pod catalog-api-7c9f8d-abcde -o jsonpath='{.status.conditions}{"\n"}{.status.containerStatuses[0].resources}{"\n"}'
```

> **Try this yourself:** on a test cluster with version 1.35 or later, run a pod with `resizePolicy` CPU `NotRequired`. While it runs a loop that uses lots of CPU, lower its CPU limit to `100m`. Exec into it (open a shell) and run `cat /sys/fs/cgroup/cpu.max`. You will see the limit change while it runs, and `kubectl top pod` will drop. The container's restart count stays at zero.

### KEDA: 0 to 500 order workers on queue depth

A short reminder, because the basics are covered elsewhere. **KEDA** (Kubernetes Event-Driven Autoscaling) watches an event source through a **scaler** (a connector for Service Bus, Kafka, Event Hubs, Prometheus, cron and many more). It turns the reading into a metric that the HPA understands.

It also makes the one move the HPA cannot: from **zero** replicas to one, and back. The full story, including activation thresholds and why your database is the real limit, is in [KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) and [The real ceilings](#messaging-dapr-keda/h-the-real-ceilings-partitions-sessions-brokers-and-databases).

What matters here is how it works on AKS. With the add-on, KEDA is two deployments in `kube-system`:

- the **operator** (a controller for one tool) watches `ScaledObject` and `ScaledJob` resources. For each `ScaledObject` it creates and owns a normal HPA. It checks the scaler every `pollingInterval` to decide **activation**: should this app run at all?
- the **metrics API server** registers itself as the provider of `external.metrics.k8s.io`. When the HPA asks "what is the value of the `orders` metric?", the API server passes the call to KEDA, which asks Service Bus.

So KEDA splits the job in two:

- **0 ↔ 1** is KEDA's decision. If the queue has more than `activationMessageCount` messages, the operator scales the Deployment from 0 to 1 (or to `minReplicaCount`).
- **1 ↔ N** is the HPA's decision. It uses the same formula as before. The metric is "messages per replica" and the target is your `messageCount`.

**In plain English:** KEDA reads a number from outside the cluster, such as the length of a queue, and gives it to the HPA. It also starts an app from nothing and puts it back to sleep.

**An everyday example:** a night porter at a hotel.

- When the lobby is empty, the night staff stay at home.
- The porter phones them when the first guest arrives (activation).
- After that, the duty manager decides how many staff to call, from the length of the queue (the HPA).

This porter only looks at the lobby every few seconds (`pollingInterval`). So the first guest always waits a little.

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

The operator needs to read the number of messages in the queue. CloudCart does not store a connection string (address with password) for that. KEDA uses **workload identity**:

- the `keda-operator` service account gets a projected token from the cluster's OIDC issuer (the system that signs tokens);
- Entra swaps it for an Azure token through a **federated identity credential** (a trust rule) on a user-assigned managed identity.

The full explanation is in [Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) and [AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod). Here is what is special for KEDA.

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

Three details often surprise people:

1. **The subject is KEDA's service account, not your app's.** With the add-on, the federated credential's subject is `system:serviceaccount:kube-system:keda-operator`. Your `order-worker` pods have their *own* identity for receiving messages. Two identities, two jobs: KEDA's can only *read counts*. The worker's can *receive and complete* messages.
2. **The operator must pick up the identity.** After you create the federated credential, restart the KEDA operator. Then its pods are admitted again, and the workload identity settings are added to them.
3. **The role KEDA needs is wider than you would like.** To read a queue's runtime properties, you need a management-level right in Service Bus. So KEDA's docs list a role like Data Owner. Give the role on the **one queue** only, not the whole namespace. Check the KEDA Service Bus scaler docs for the current requirement. The Service Bus security model is in [Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes).

> **Boundary check:** KEDA decides *how many* consumers (programs that take messages) run. It cannot make one consumer faster. It does not see messages that the queue does not count. Scaling from zero always costs the poll interval plus the pod start time. If your workers are at zero, you choose to make the first message wait.

**Special cases and exceptions:**

- **Activation and target are different numbers.** `activationMessageCount: "5"` decides whether the app runs at all. `messageCount: "50"` decides how many replicas. Three messages left in the queue overnight will wait until a fourth and a fifth arrive.
- **Dead-lettered messages do not count.** The dead-letter queue holds messages that could not be processed. The scaler reads only active messages. A dead-letter queue full of failed orders will not start anything, so raise a separate alert on its size.
- **Sessions limit useful replicas.** On a queue with sessions, one receiver at a time handles each session. With 40 active sessions, replica 41 and above do nothing, however long the queue is.
- **A broken scaler says nothing by default.** If KEDA cannot read the queue, the app stays as it is, possibly at zero. KEDA's `fallback` setting can keep a safe replica count while the scaler fails (check the docs for which metric types support it). The war story below shows why you should alert on scaler errors.

> **Mini-challenge:** at 02:00 the `orders` queue holds 3 messages. Nothing has been processed for an hour, and `order-worker` has 0 replicas. KEDA's logs show no errors. Is anything broken?

<details><summary>Answer</summary>

No. Three is below the `activationMessageCount` of 5, so KEDA rightly keeps the app at zero. But an order that waits an hour is a real customer. If that matters, there are two options:

- lower the activation threshold to 0, so any message starts a worker;
- or keep `minReplicaCount: 1` overnight.

</details>

#### Sizing "500"

The `maxReplicaCount` of 500 is not a guess. CloudCart based it on the slowest thing downstream (the systems that the workers call):

- after tuning, each `order-worker` replica handles about 40 messages a second in a load test (illustrative). The tuning is a prefetch of 20 (messages fetched early) and 8 calls at the same time;
- the payment provider's test system and contract allow a short peak of about 20,000 calls a second;
- the orders database accepts about 3,000 connections at once, and each worker may open at most 5.

- 500 × 5 = 2,500 database connections. This is inside the limit, with room to spare. ([The Databases track's PostgreSQL scaling chapter](#db-postgres-scale) explains why pool size times pod count is the number that matters.)
- 500 × 40 = 20,000 messages a second, which equals the payment limit.

A higher `maxReplicaCount` would only move the problem into the database. That is exactly the failure described in [The 1,000-pod database meltdown](#messaging-dapr-keda/h-the-1-000-pod-database-meltdown).

500 pods also need 500 IP addresses. With flat Azure CNI (each pod takes an address from the VNet), that could have used up the subnet at 2 a.m. again. With **CNI Overlay with Cilium** ([Chapter 4](#k8s-networking)), pod IPs come from a separate overlay range, so the VNet does not notice.

> **Boundary check:** `maxReplicaCount` is a promise about the *downstream* systems, and it can become out of date. When the payment contract, the connection pool size or the database tier changes, calculate the number again. If not, the limit protects nothing, and nobody notices.

> **Mini-challenge:** the payment provider tells CloudCart that next month the allowed peak drops from 20,000 to 12,000 calls a second. Each worker still does about 40 messages a second. What should `maxReplicaCount` be, and what else changes?

<details><summary>Answer</summary>

12,000 ÷ 40 = 300 replicas. Lower the limit to 300. Above that, extra workers would only get throttling errors (too many requests) from the provider and push messages towards the dead-letter queue.

The database connections fall to 300 × 5 = 1,500, so there is more room there. But the queue takes longer to empty at peak. The business must accept that, or negotiate with the provider.

</details>

### KEDA versus the HPA

KEDA does not replace the HPA. It **drives** it. The real question is "do I write an HPA, or a ScaledObject that creates one?"

**In plain English:** if the signal is inside the pods (CPU, requests per second), a plain HPA is enough. If it is outside (a queue, a topic, a timetable), or you need zero pods, use KEDA.

| Question | Plain HPA | KEDA ScaledObject |
|---|---|---|
| Scale to zero? | No (`minReplicas` ≥ 1 without an alpha feature gate, an early test switch) | Yes: KEDA owns 0 ↔ 1 |
| Signal | CPU, memory, or a custom/external metric if *you* install an adapter | 70+ built-in scalers, including Service Bus, Kafka, Event Hubs, Prometheus, cron |
| Azure auth | Whatever your adapter does | `TriggerAuthentication` with `azure-workload` |
| Who owns the HPA object? | You | KEDA. Do not edit `keda-hpa-*` by hand. Set `advanced.horizontalPodAutoscalerConfig` |
| Behaviour block | `spec.behavior` | `advanced.horizontalPodAutoscalerConfig.behavior` (same fields) |
| Run-to-completion work | Not applicable | `ScaledJob`: one Job per message batch |
| Extra moving parts | None | Operator plus metrics API server (the add-on manages them) |

CloudCart's rule:

- services driven by requests (`catalog-api`, `basket-api`, `checkout-api`) use a plain HPA on CPU plus a requests-per-second metric;
- consumers driven by events (`order-worker`) use KEDA.

> **Why KEDA on the cluster, and not Azure Functions?** Functions also follows a queue. A Flex Consumption app can go to 1,000 instances, so 500 workers aren't the problem. But CloudCart already runs its cluster, with network rules, identities and releases for `order-worker`. A second platform would need all of that again. **I'd change when** the team has no cluster, and the work is short and rare. [Duel in detail](#why-container-apps/h-container-apps-or-functions)

A service never has both a plain HPA and a ScaledObject pointed at it. They would fight over the replica count.

> **Watch out!** A cluster can have only one provider of external metrics. If someone installs the Prometheus adapter as an `external.metrics.k8s.io` provider next to KEDA, one replaces the other with no warning. Then half your autoscalers stop seeing metrics. Use KEDA's Prometheus scaler instead.

### When the scaling metric goes silent, not quiet

KEDA is the add-on that scales pods from outside signals, such as a queue length. It asks a source for a number. But "there is no work" and "I got no answer" are different things, and they can look the same.

With the Prometheus scaler, a query can return nothing at all. This happens when monitoring is down or a label was renamed. By default, the setting `ignoreNullValues` is true, so KEDA reads nothing as zero. With a minimum of zero replicas, it then removes every pod after the cooldown period. Work piles up and nothing scales, because the number that would wake the pods is missing.

A `fallback` block doesn't help in this case. Fallback reacts to errors, and an empty answer isn't counted as an error.

What you do:

- Set `ignoreNullValues: "false"`, so a missing value is an error.
- Add a fallback number of replicas for when errors repeat.
- Keep at least one replica for work that must never stop.
- Where you can, scale on the source of the work itself, such as the queue, not on a metric about it.

This shape shows the two settings, so check the current KEDA docs before you use it.

```yaml
fallback:
  failureThreshold: 3
  replicas: 4
triggers:
  - type: prometheus
    metadata:
      ignoreNullValues: "false"
```

To see that it works, break the query on purpose in a test cluster. CloudCart's workers should stay up or move to the fallback count. Also alert when a metric disappears, not only when it is high.

### Nodes: the cluster autoscaler versus Node Auto Provisioning

The HPA asks for 500 workers, but the scheduler can place only 60. The other 440 pods wait in `Pending` with a `FailedScheduling` event. Now the node loop starts. AKS gives you two choices for it.

**In plain English:** when pods have nowhere to run, something must get more machines. The cluster autoscaler gets more of the machine types you already chose. NAP chooses the machines for you.

**An everyday example:** the cluster autoscaler is a bus company that can only add more of the same 50-seat bus. NAP is a taxi office that looks at the waiting group and sends a van, two small cars or a coach.

But neither vehicle arrives faster. NAP's benefit is fewer empty seats, not a shorter wait.

#### The cluster autoscaler

The **cluster autoscaler** (CA) works on **node pools that you define**. Each AKS node pool is a Virtual Machine Scale Set with one VM size. The CA does this:

1. looks for pods that cannot be scheduled, every `scan-interval` (10 seconds by default on AKS);
2. for each pool with autoscaling on, **tests in its head**: "if I added a node of this pool's size, would these pods fit?";
3. picks a pool using the **expander** strategy, the rule for choosing (`random`, `least-waste`, `most-pods` or `priority`);
4. increases that scale set's size, up to the pool's `max-count`;
5. for scale-down, looks for nodes where the requested share stays below `scale-down-utilization-threshold` (0.5 by default) for `scale-down-unneeded-time` (10 minutes). It checks that every pod on them can move. Then it drains (empties) and removes them.

These profile values are the AKS defaults at the time of writing. Check `az aks show --query autoScalerProfile` on your cluster. The CA has a built-in limit: it can only add the VM size that each pool already has.

If a pod needs 64 GiB and every pool has 16 GiB nodes, the CA cannot help. Teams then create many pools "just in case". Each has its own minimum size, which costs money.

#### Node Auto Provisioning

**NAP** is **Karpenter**, installed and managed by AKS. It became **GA on 2025-07-17**. It does not grow pools that you defined.

Instead, it looks at the *waiting pods themselves*: their requests, node selectors, affinities, tolerations and topology spreads (rules about where a pod may run). Then it chooses a VM size from a set you allow, and creates that VM directly. You describe what is allowed with two resources:

- a **`NodePool`** (from the Karpenter API) with requirements (VM families, spot or on-demand, processor type, zones). It also has limits on total CPU and memory. And it has **disruption** settings for consolidation (packing pods onto fewer nodes);
- an **`AKSNodeClass`** with Azure settings such as the operating system image family and the OS disk size.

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

Read the two rows with a **No** first. They can decide for you before you compare anything else.

| | Cluster autoscaler | Node Auto Provisioning |
|---|---|---|
| Unit of scaling | A node in a pool you defined | A VM chosen for each group of waiting pods |
| VM size choice | Fixed per pool | Picked from allowed families |
| Consolidation | Removes underused nodes | Also **replaces** nodes with cheaper or fewer ones |
| Spot | Separate Spot pools | Spot and on-demand in one `NodePool` requirement |
| Windows node pools | Yes | **No** |
| IPv6 | Yes | **No** |
| Config surface | Pool count, min, max, cluster profile | `NodePool` and `AKSNodeClass` CRDs (custom object types) |

Neither one makes a VM start faster. NAP is better at *choosing well*: fewer nodes of a better shape, and no "the right pool was at its maximum" failures.

CloudCart's choice:

- keep the `system` pool (fixed size, CA off);
- move the `apps` and `batch` apps, which do not use Windows, to NAP.

Do not let NAP and the CA manage the same capacity. Check the current docs for which mixes of manual pools, CA pools and NAP are supported on one cluster. NAP also needs the modern network setup. CloudCart's move to CNI Overlay with Cilium in [Chapter 4](#k8s-networking) made it possible.

> **Boundary check:** both node autoscalers scale on *requests*. Both are limited by quota, zones and which VMs are available in the region. Neither makes a VM start faster. Neither adds a node for a pod whose rules no allowed VM can meet.

**Special cases and exceptions:**

- **Zonal disks hold pods in place.** A pod whose Azure Disk is in zone 1 (one data centre area) can only run in zone 1. If zone 1 is short of capacity, the autoscaler must add a zone 1 node, and it may not be able to. [Chapter 7](#k8s-stateful-storage) tells that story.
- **DaemonSets take part of every new node first.** A new node arrives with the log shipper, the Cilium agent and other DaemonSets already using part of it. Small VM sizes lose a bigger share to them. NAP counts this when it picks a size, and so should you when you choose pool sizes.
- **Max pods per node.** A node can look "empty" by CPU but be full by pod count, if its max-pods setting is low. Check it before you blame the autoscaler.

> **Mini-challenge:** the data team's new `basket-forecaster` pod asks for 48 GiB of memory. The `apps` pool uses 32 GiB VMs and has the cluster autoscaler on. What happens, and what changes with NAP?

<details><summary>Answer</summary>

With the cluster autoscaler, the pod stays `Pending` for ever. Its test shows that no node of the `apps` pool's size could ever fit the pod. So it never scales up, and it logs that it cannot help. You would have to create a new pool with bigger VMs.

With NAP, the `NodePool` must allow a family with VMs larger than 48 GiB (CloudCart's allows D and E). Then NAP creates a VM sized for the pod, within the pool's CPU and memory limits.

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

Tuning cannot remove the node gap. You can only **hide** it. Run placeholder pods that hold space on real nodes. Give them such a low priority that any real pod pushes them out at once.

**In plain English:** you pay for a few empty seats. Then the first real pods can sit down at once, while more seats are built behind them.

1. Create a `PriorityClass` (a level of importance for pods) with a **negative** value, say `-1`.
2. Run a Deployment of **pause** containers (they only sleep) at that priority. Each asks for about what one real pod needs.
3. When real pods arrive and do not fit, the scheduler **preempts** (pushes out) the pause pods. Real pods start in seconds on nodes that are already running.
4. The removed pause pods are now `Pending`. This starts the CA or NAP, which adds nodes **behind** the real work.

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

There are two things to be careful about.

- The CA ignores pods below its `expendable-pods-priority-cutoff` (default `-10`) when it decides to scale up. So keep the placeholder priority **above** that line. If not, the pause pods will not cause new nodes.
- Spare capacity costs money all day. CloudCart keeps about 15% spare on sale days (a scheduled job raises it at 18:00) and 5% on other days.

"So we pay for machines that do nothing?" asks Vikram.

"For three empty nodes, yes," says Ritu. "Say £150 a month each. That's £450 a month, and it helps to avoid another £120,000 evening." (The prices are illustrative.)

"And on a quiet Tuesday?"

"Then we keep 5%, not 15. I don't like empty seats either."

#### Worked example: sizing the sale-night headroom

The numbers are illustrative. The order is what counts: first measure the surge, then choose the number of pause pods.

- The month 9 load test showed this: in the first two minutes, the front end needs about 40 extra `catalog-api`, `basket-api` and `checkout-api` pods.
- After VPA sizing, each needs roughly 0.4 vCPU and 0.8 GiB. That is about 16 vCPU and 32 GiB.
- Each pause pod holds 1 vCPU and 2 GiB. So the 18:00 job raises `headroom` from 6 to 20 replicas, a little above 16 for safety.

When the push arrives, 40 real pods push out the pause pods and start on running nodes. The 20 removed pause pods ask NAP for capacity for the next wave.

> **Boundary check:** headroom takes the first wave only. A surge bigger than the headroom waits for nodes as before, just later. Base its size on a surge you have measured. For events you know about, also scale up ahead of time on a schedule.

**Special cases and exceptions:**

- **`preemptionPolicy: Never` on the pause pods.** Without it, a pause pod could push out other low-priority work when it is scheduled again. The YAML below sets it.
- **The lowest priority goes first.** The scheduler pushes out the lowest-priority pods it can. So pause pods must have the lowest priority in the cluster. A batch job at priority -5 would be removed before the pause pods at -1, which is the opposite of what you want.

### Scaling down safely

Slow scale-up loses you sales. Careless scale-down loses you **orders**. Think of closing tills at the end of a Saturday. You close them one at a time, and never while a customer is paying.

After the sale, the CA or NAP will remove nodes, and every pod on them is **evicted**. Evictions go through the Eviction API, which checks PodDisruptionBudgets. Then the pod gets the normal shutdown steps: `preStop`, `SIGTERM` (the polite "please stop" signal), `terminationGracePeriodSeconds`, `SIGKILL` (the forced stop). [Chapter 3](#k8s-pod-lifecycle) covers these.

The controls, most important first:

- **PodDisruptionBudgets.** A PDB says "at most N of these pods may be removed on purpose at once". The autoscalers obey it and drain slowly. Use `maxUnavailable` (for example `10%`, which is 30 of 300 workers) on services that scale. `minAvailable: 100%` blocks every drain and upgrade for ever. Set `unhealthyPodEvictionPolicy: AlwaysAllow`, so a pod that keeps crashing cannot block a drain.
- **Graceful shutdown in the app.** `order-worker` must stop taking new messages, then finish or give back the messages it is working on, then exit. Service Bus delivers given-back messages again after the lock (its temporary hold) ends. The .NET pattern is in [Graceful scale-in in .NET](#messaging-dapr-keda/h-11-graceful-scale-in-in-net). Its grace period (120 seconds) is longer than its slowest message.
- **Opt-outs, used rarely.** `cluster-autoscaler.kubernetes.io/safe-to-evict: "false"` stops the CA from removing a node while that pod runs. The NAP version is `karpenter.sh/do-not-disrupt: "true"`. Use them for a 40-minute reindex, never for a whole service, or the number of nodes will never go down.
- **Speed of scale-in.** The HPA's slow `scaleDown` policy and KEDA's `cooldownPeriod` mean that pods leave slowly, not all at once.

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

> **War story:** during a practice scale-down, CloudCart found a problem in the `catalog` namespace. A PDB had `minAvailable: 4`, and the HPA had `minReplicas: 4`. At the minimum, the PDB allowed **zero** removals. So no node with a catalog pod could be drained. Node pools never got smaller, and an AKS upgrade got stuck. The fix was `maxUnavailable: 1` instead. Always check a PDB against the HPA's minimum.

#### Worked example: 300 workers going home

The numbers are illustrative. Compare the clock here with the clock at 19:00: going home takes much longer than coming.

- The queue is empty at 20:10. KEDA's metric drops, but the HPA's 300-second window keeps the count until 20:15.
- Then the `scaleDown` policy removes at most 20 per cent a minute: 300, 240, 192, 154 and so on.
- Each removed worker gets `SIGTERM`, stops taking messages, finishes its current one within its 120-second grace period, and exits.
- Nodes with little work pass the autoscaler's 10-minute unneeded time. The PDB lets it drain them a few pods at a time.

By about 21:00 there are few workers again. No order was processed twice or lost.

> **Boundary check:** PDBs control only *voluntary* removals (planned ones) that go through the Eviction API. A node crash, an operating system crash or a Spot eviction ignores them completely. Then your app protects orders by handling messages at-least-once (a message may arrive twice, but is not lost).

> **Mini-challenge:** `order-worker` takes up to 90 seconds for some messages. Someone lowers `terminationGracePeriodSeconds` to 30 "to make scale-down faster". What happens to a 90-second message when its pod is removed?

<details><summary>Answer</summary>

The worker gets `SIGTERM`, then `SIGKILL` 30 seconds later, in the middle of the message.

- The message is not marked as done. So its lock ends, and Service Bus gives it to another worker, with its delivery count increased.
- Nothing is lost, but the work is done twice. So any side effect (a payment capture, a warehouse pick) must be idempotent (safe to repeat).
- If this keeps happening, a message can end up in the dead-letter queue.

Keep the grace period longer than the slowest message.

</details>

### Spot node pools

**Spot VMs** use Azure's spare capacity at a big discount. The catch: Azure can **evict** them with about **30 seconds'** warning when it needs the capacity back. The warning arrives as a Scheduled Event.

**In plain English:** Spot is cheap capacity that you may use until Azure wants it back, with little warning.

**An everyday example:** a standby plane ticket. It is much cheaper, and you usually fly. On the busiest days, you are the one left behind. With a standby ticket, you lose your seat before you get on. With Spot, you can lose it in the middle of the flight.

On AKS:

- a Spot pool is a user pool created with `--priority Spot`. It cannot be the system pool;
- AKS adds the taint `kubernetes.azure.com/scalesetpriority=spot:NoSchedule` and a matching label. So only pods that **tolerate** (accept) the taint run there;
- `--eviction-policy Delete` removes evicted VMs. `--spot-max-price -1` means "pay up to the normal price, and never evict me because of price";
- with NAP, you instead allow `karpenter.sh/capacity-type: spot` in a `NodePool`'s requirements. NAP Spot nodes do not always have the `scalesetpriority` taint above. If you want only tolerant pods there, add the taint to the `NodePool` yourself and select on `karpenter.sh/capacity-type` (check the current docs).

What goes on Spot at CloudCart:

- the nightly `batch` jobs (recommendations, report exports);
- **part** of `order-worker`. If a worker is stopped in the middle of a message, the lock ends and another worker tries again.

What does not go on Spot: `checkout-api`, anything with a PDB that must be kept, and StatefulSets (apps that keep data).

The worker is split across both kinds of node:

- a `preferredDuringScheduling` affinity (a soft preference) favours Spot;
- the toleration allows it;
- a topology spread keeps some replicas on normal (on-demand) nodes. This matters if Spot capacity disappears in a whole region at once, which happens exactly on busy evenings.

> **Aha!** Spot evictions and busy evenings happen together. When everyone in UK South needs capacity at 19:00 on a Friday, that is when Azure takes Spot capacity back. Never put the capacity you need **for** the surge only on Spot. Use Spot to make the *normal* load cheaper.

#### Worked example: a Spot node leaves mid-sale

At 19:20, Azure takes back two Spot nodes that run 30 `order-worker` pods (illustrative numbers).

- The warning is about 30 seconds. This is shorter than the workers' 120-second grace period, so some workers are stopped in the middle of a message.
- Their locks end and the messages go back to the queue.
- KEDA sees the backlog grow, and the HPA asks for new pods.
- The topology spread and the normal nodes take them.

Customers get their confirmation e-mail a minute later than usual. Nobody sees a lost order.

**Special cases and exceptions:**

- **Grace periods do not protect against eviction.** Plan for the warning time, not for `terminationGracePeriodSeconds`. Work that cannot be stopped and tried again does not belong on Spot.
- **"Preferred" is not "required".** The worker's affinity *prefers* Spot. When there is no Spot capacity, it runs on normal nodes, which is the aim. A `required` Spot affinity would leave pods `Pending` exactly when Spot disappears.

> **Mini-challenge:** finance asks to move `checkout-api` to Spot, "since order-worker copes fine". What do you say?

<details><summary>Answer</summary>

No. A customer is waiting on each `checkout-api` request. An eviction cuts live HTTP requests. Evictions happen mostly at the busiest moments, which is when checkout matters most.

`order-worker` copes because a stopped message is simply tried again later. Offer finance savings from Spot on batch jobs and on the workers' normal load instead.

</details>

### GPU node pools and serving AI models

A language model needs a **GPU** (a graphics chip that does many sums at once). GPU nodes are costly and often hard to get, so they need their own rules.

**An everyday example:** a bakery has one large oven that's expensive to heat. Only bread goes in, and it's switched off when there's nothing to bake.

To run a model on AKS, you do this:

1. Check that your subscription has GPU quota in the region.
2. Create a separate GPU node pool with a taint, so ordinary pods stay away.
3. Make sure the NVIDIA driver and device plugin (the part that tells Kubernetes about the GPUs) are there. AKS-managed GPU node pools install them for you.
4. In the pod, ask for the GPU and tolerate the taint.
5. Scale on waiting requests, not on CPU.

This command adds a managed GPU pool. Shape only: check the current docs.

```bash
az aks nodepool add --resource-group rg-cloudcart --cluster-name aks-cloudcart \
  --name gpu --node-count 1 --node-vm-size Standard_NC4as_T4_v3 \
  --node-taints sku=gpu:NoSchedule --enable-managed-gpu=true
```

The pod then asks for one GPU like this.

```yaml
tolerations:
  - { key: sku, operator: Equal, value: gpu, effect: NoSchedule }
containers:
  - name: model
    image: cloudcart.azurecr.io/review-model:1.4
    resources:
      limits:
        nvidia.com/gpu: 1
```

Two newer tools are worth knowing:

- **KAITO** (the AI toolchain operator add-on) takes a short description of a supported open model. It then creates GPU nodes and serves it with vLLM (a fast model server). It needs newer GPUs than the T4 above, so check its supported sizes.
- **Dynamic Resource Allocation** (DRA) is the newer Kubernetes way to ask for devices, stable since version 1.35. A pod makes a **claim** that can describe which device it needs, not only how many.

**Worked example:** CloudCart's review checker gets 2 requests a second at night and 60 at midday (illustrative numbers). It keeps one GPU node at night and adds nodes when requests queue. A new node plus a large model can take many minutes, so it scales up before midday.

**When to use it, and when not.** Host your own model when you need control of the data, a custom model, or very steady high use. A managed model service, such as Microsoft Foundry, is usually simpler and cheaper for light or uneven traffic.

**The mistake people make:** leaving idle GPU nodes running. Watch GPU use and the node count, not only pods. If you delete a KAITO workspace, delete its node pool too.

### An idle GPU beside a full queue

Requests wait, but the GPU is busy only a third of the time. More GPUs won't help. Something in front of the GPU lets too few requests in.

**An everyday example:** a bus has 40 seats, but the driver lets one person ride at a time. The bus is nearly empty and the queue is long.

A GPU does the same step for many requests together almost as fast as for one. This is called **batching**. Model servers such as vLLM go further: a new request can join while others are still running, so nobody waits for the whole group to finish.

But several limits decide how many requests get in, and the lowest one wins. The numbers are for illustration.

| Place | Its limit |
|---|---|
| Your app: calls at the same time | 4 |
| The proxy: connections for each pod | 16 |
| The model server: requests at once | 64 |
| GPU memory: what fits | about 50 |

Here the app's limit of 4 is the reason. Raising the 64 changes nothing.

1. Write down each limit on the way, from the app to the GPU.
2. Raise the lowest one in steps: 4, 8, 16, 32.
3. At each step, measure finished requests per second and the wait of the slow 5%.
4. Stop when the wait passes your promise, or when more requests no longer finish more work.

A higher limit makes each single answer a little slower, so keep work with a person waiting apart from night jobs. Look at GPU memory too: long texts need more of it, so fewer fit.

If the GPU still has pauses, it may be waiting for data, such as pictures that a CPU must prepare first.

**The mistake people make:** scaling out on the length of the queue. You then pay for three idle GPUs and not one.

### A full spike, from metric to pod to node

Here is the month 9 sale with everything in place, shown as the first two minutes.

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

1. **T+0–10 s.** Traffic rises. metrics-server and the Prometheus adapter see it at their next data collection (scrape).
2. **T+10 s.** At its next check, the HPA sees requests per second at 3× the target. The RPS metric wins over CPU (the HPA takes the max), and the 300% policy lets it multiply by four.
3. **T+15 s.** The scheduler places most new pods by pushing out pause pods. No new VM is needed yet.
4. **T+20 s.** KEDA's 5-second check sees the `orders` queue above the activation threshold, and scales `order-worker` from 0 to 1. At the next HPA check, the queue metric asks for hundreds of replicas.
5. **T+25 s.** The removed pause pods and the extra workers are `Pending`. NAP groups them and creates VMs of the right size.
6. **T+25–45 s.** Front-end pods finish starting and pass readiness. This is quick because of smaller requests, an image already downloaded, and start-up probes tuned in [Chapter 3](#k8s-pod-lifecycle).
7. **T+55–95 s.** New nodes join. The other workers and the pushed-out pause pods run on them. Headroom is back for the next wave.

The front end never waited for a VM. The queue reached 9,000 messages at most and was empty in under four minutes. None of this came from faster hardware. It came from the order of events:

- the pod loop acted on an early signal;
- spare space took the first wave;
- the node loop worked behind it.

> **Boundary check:** this timeline is true for a surge of the size that the headroom and load test were built for. Double the surge, and the front end waits for nodes again. That is why the monthly load test repeats the worst known surge, not an average one.

> **Interview tip:** you may be asked to "walk through what happens when traffic spikes on AKS". Tell it in this order: signal, metric pipeline, HPA check and behaviour, scheduler, preemption or `Pending`, node autoscaler, VM start, image download, readiness. Put a rough number on each step. Most candidates skip the scheduler and readiness steps. That is where the minutes hide.

### When more pods meet a fixed limit downstream

Autoscaling adds pods. It doesn't add capacity to the database, the bank system or the supplier behind them. The slowest layer sets the speed of the whole system.

**An everyday example:** a restaurant adds ten waiters, but the kitchen has one oven. Orders reach the kitchen faster and wait longer.

So before you set a maximum replica count, find the fixed limit:

1. How many calls or connections can the system behind you take?
2. How many does one pod use at peak?
3. Divide the first by the second, and keep a margin.

For illustration, a ledger database takes 600 connections. Each pod holds a pool of 20. So 30 pods use them all, whatever the autoscaler's maximum says. With KEDA, a long queue asks for more consumers, so set `maxReplicaCount` from this sum. Let the queue hold the extra work.

Slowness has the same effect as extra pods. While a step waits, it keeps holding its memory, its connection and sometimes a database lock. Suppose you move a fraud check to cheaper nodes and it takes three times longer. If it runs inside an open transaction, the database now holds each transaction three times longer. The node bill falls and the database bill can rise by more.

So judge a cheaper choice by the cost of the whole path, not of one part. Load test with the real database limits, and watch time held as well as CPU.

**The mistake people make:** raising the connection limit until errors stop. The database then does more work at once and every query gets slower. Limit work in progress instead, and release connections before slow calls.

### What every new pod asks for when it starts

A scale-out looks like pure help. But each new pod first takes something: it pulls an image, reads secrets, gets a token, looks up names and opens database connections. If 200 pods start together, all of that arrives in the same few seconds.

**The everyday analogy:** you call 200 extra helpers for a festival. They all arrive at nine and ask the same person for a key.

Do the sum before the busy day. The numbers are for illustration.

| Each pod does | For 200 pods | Who feels it |
|---|---|---|
| Reads 10 secrets | 2,000 reads | Key Vault, which has a limit for each vault |
| Opens 20 database connections | 4,000 connections | The database |
| Pulls a 900 MB image, if the node doesn't have it | Many large downloads | The registry and the network |

If the vault says "too many requests", the pods can't start. The platform or the app tries again, they all ask again, and the wave feeds itself.

What helps:

- **Read once and share.** A controller in the cluster can copy the secrets from the vault, so pods read the copy there. That copy also needs protection, with encryption and few readers.
- **Need fewer secrets.** With a workload identity, many passwords aren't needed at all. Values that belong together can be one secret.
- **Start earlier and in steps.** Before a known event, raise the lower limit an hour ahead.
- **Wait with a random part** between tries, so that the pods don't all come back together.
- **Keep running with the last good value** when a refresh fails. A pod that already works shouldn't stop.

**The mistake:** you test the scale-out with five new pods. Five never reach a limit, and 200 do.

### Shared GPU pools or one pool each team

A GPU node is expensive whether it works or waits. If every team owns a pool, each pool keeps its own spare GPUs for its own peak. Idle capacity in one pool can't help a queue in another.

**An everyday example:** five families each own a van that stands still most days. One shared fleet needs fewer vans, but it needs a booking rule.

A shared platform works like this:

1. Put the common GPU types into a few shared pools.
2. Give each team a quota: a share it can always get.
3. Let teams borrow idle GPUs above their share, and take them back when the owner returns.
4. Put jobs in a queue instead of holding a GPU while they wait. A queueing tool such as Kueue does this on Kubernetes.
5. Use spot nodes or lower priority for work that can stop and restart.

For small models, one GPU can also be split between pods. Check which sharing methods your GPU type supports.

This table shows when separate pools still make sense.

| Keep a separate pool when | Share when |
|---|---|
| A live service needs a fixed, fast response | Work can wait in a queue |
| Rules require isolation | Teams have peaks at different times |
| The hardware type is special | Many teams use the same hardware |

**Measure first.** Low average use can mean idle pools, but it can also mean slow data loading or small batches. Sharing fixes only the first.

**The mistake people make:** sharing without quotas. One large training run then takes everything, and teams go back to private pools.

### A spending limit on the path that earns money

A budget protects you from waste. It can't tell waste from success. On a big sales day, spending rises because orders rise.

**An everyday example:** a shop caps staff hours for the week. On the busiest Saturday, the cap sends people home while the queue reaches the door.

Think about each limit before the busy day:

1. **What does it stop?** An Azure budget sends alerts. It stops nothing by itself. It can call an action group, which can start automation that you build. A node or replica maximum stops growth at once.
2. **What does that path earn?** Compare the extra cost of one hour of scaling with the sales lost in one hour of errors.
3. **Where is the limit?** Make it tight for test environments and batch work. Make it wide for checkout, with an alert to a person.
4. **Who can lift it at 2 a.m.?** Name the role and write the step.

For illustration, extra nodes for one sale evening cost 900 pounds. Checkout takes 40,000 pounds of orders an hour. Freezing scale out to save 900 pounds risks far more.

You still want a hard top, so a fault or an attack can't scale without end. Set it well above the expected peak, and check your quota with Azure early, because quota is a limit too.

Watch cost per order as well as total cost. A rising total with a steady cost per order is normal growth. A rising cost per order is a problem to fix.

## Boundaries, trade-offs and anti-patterns

Autoscaling has limits you can't tune away. It's better to meet them in a load test than at 19:03.

**Think of it like this:** opening more shop tills doesn't help if there is only one card machine. The slowest part sets the pace.

> [!IMPORTANT]
> Set `maxReplicas` from what the downstream system can take. More pods can overload a database.

### When to use it

- **HPA** for any stateless (keeps no data of its own) service driven by requests, with correct requests set. Add an early metric (requests per second, requests in progress) beside CPU.
- **KEDA** for consumers of queues, topics and streams, for workers that scale to zero, and for load by timetable ("scale up at 18:00 on sale days").
- **VPA in `Off` mode** on everything, as a permanent report on the right size. `Initial` for batch jobs and workers.
- **In-place resize** for apps that cannot add copies quickly and need bigger pods without losing state. These apps keep state, depend on a big cache, or have a single leader.
- **NAP** for Linux apps of different sizes, mixes with Spot, or teams who keep asking for "one more pool".
- **Overprovisioning** wherever a minute of delay costs more than a few idle VMs.

### When NOT to use it

"If it's automatic, why do we add machines at 18:00 by the clock?" asks Kiran.

"Because marketing has told us the hour," says Ritu. "When I've read that it rains at seven, I don't wait for the first drop. I take the umbrella."

- Do not autoscale past what the **downstream systems can take**. If you add workers past the database's connection limit, a slow queue becomes an outage.
- Do not use the HPA and VPA on the **same** resource metric.
- Do not scale to zero a service that must answer **synchronous** requests (the caller waits) quickly. The user waits through the cold start.
- Do not use NAP for **Windows** pools or **IPv6** clusters. It does not support them.
- Do not depend on autoscaling for a **known** event. If marketing has the date, scale up ahead on a schedule, and let autoscaling handle what you guessed wrong.

### Hard boundaries and costs

- **The node gap cannot be removed.** Creating a VM, starting it, joining the cluster and downloading images take minutes. Only headroom hides it.
- **CPU saturates.** A CPU HPA cannot see how big a surge is. Throttling limits how much it grows each round.
- **The scheduler fills nodes by requests.** Wrong requests waste nodes, however clever the node autoscaler is. For example, `catalog-api` booked 1000m of CPU per pod and needed about 350m. The rest of the place stayed empty.
- **Max replicas are a promise about capacity.** 500 pods need IP addresses, quota (regional vCPU quota for each VM family), image downloads from `crcloudcart`, and connections downstream. Check your subscription's vCPU quota before a sale. NAP cannot create VMs that your quota forbids.
- **One external-metrics provider per cluster.**
- **Spot capacity can disappear exactly when you are busiest.**
- **Cost is real both ways.** Headroom, long scale-down windows and high minimums all cost money every day. Put a £ amount on each, and agree it with finance.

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

"If my squad goes to Container Apps, must we learn all this?" asks Divya.

"A small part of it," says Ritu. "You still choose the signal, and the smallest and the largest number of copies. The machines are Microsoft's job."

**Azure Container Apps** (ACA) has KEDA built in and runs it for you.

- A scale rule on a container app *is* a KEDA scaler.
- `minReplicas` and `maxReplicas` are set on the app.
- Consumption workloads scale to zero by default.
- Azure scalers can use a managed identity.
- In the Consumption profile there are no nodes to think about. Dedicated workload profiles scale their own capacity.

The ACA side is covered in [KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps) and [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum).

| Concern | AKS | Azure Container Apps |
|---|---|---|
| Pod-level scaling | HPA, KEDA, VPA, in-place resize, all can be tuned | scale rules based on KEDA. Changes the replica count only. No VPA |
| Behaviour tuning | Full `behavior` block | Fewer settings. Check the docs for what is available |
| Node scaling | CA or NAP, your headroom strategy | The platform's job |
| Overprovisioning | Pause pods, your design | A `minReplicas` kept running is the main tool |
| Spot | Spot pools or NAP Spot | Not a concept you manage |
| Failure modes you own | All of them | Fewer, and less control when they happen |

So with ACA, you no longer worry about the node loop, and you get KEDA without installing anything. The price is detailed control: over behaviour, pod size, headroom and Spot.

For CloudCart's flash sale front end, that control was worth having. For the loyalty squad's small event consumers, it is not. That is part of [Chapter 11](#k8s-aks-vs-aca)'s argument.

> **Mini-challenge:** the loyalty squad's `rewards-worker` on ACA scales from 0 on a Service Bus subscription. They ask if they need pause pods for the next flash sale. What does the same job on ACA?

<details><summary>Answer</summary>

There are no nodes to keep ready, so pause pods do not apply. The matching tool is a minimum replica count above zero during the sale. The pipeline raises it before the event and lowers it after.

Then the first messages do not wait for a cold start. The machines behind the replicas are the platform's job.

</details>

## Production YAML and commands

These files switch on the tools and set up scaling for the order worker and the catalogue.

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

"Twelve boxes," says Kiran. "Which one do we do first?"

"The last one," says Ritu. "It gives us the number that nobody had at 18:55."

- [ ] Every container's requests come from VPA advice reviewed in the last three months.
- [ ] Every HPA has a clear `behavior` block, chosen for that service's kind of traffic.
- [ ] Services driven by requests scale on an early metric as well as CPU.
- [ ] Event consumers use KEDA with workload identity. KEDA's role is limited to the queue.
- [ ] `maxReplicaCount` is calculated from the downstream limit, and written next to the YAML.
- [ ] No workload has both an HPA and a ScaledObject, or HPA and VPA on the same resource.
- [ ] Headroom pause pods sized and scheduled. Their priority is above the CA cutoff.
- [ ] PDBs use `maxUnavailable` and were checked against HPA minimums.
- [ ] Graceful shutdown tested: no lost messages when 50% of workers are removed.
- [ ] Spot only for interruptible work, with an on-demand fallback.
- [ ] Regional vCPU quota is enough for the nodes that `maxReplicas` pods need.
- [ ] A monthly load test repeats the worst known surge, and records the time until pods are ready.

## War stories

In all three stories, the autoscaler did what its settings said. Before you read the fix, ask what it could see, and what it couldn't.

> [!CAUTION]
> Scaling down can lose work in progress. Use disruption budgets and a graceful shutdown.

> **War story:** *The HPA that scaled on the wrong pods.* A team added a sidecar (helper container) with a very large CPU request to every pod. The HPA calculated utilisation over the whole pod. So the idle sidecar lowered the result of the busy app container, and the HPA never scaled. The fix was a `ContainerResource` metric that looks only at the app container, plus a correct request for the sidecar.

> **War story:** *Scale to zero, scale to nothing.* A KEDA worker that ran overnight scaled to zero as designed. But someone had deleted its federated credential while tidying up. KEDA could not read the queue. It logged errors that nobody watched, and never started the worker. By morning, messages had expired and moved to the dead-letter queue. Alert on KEDA scaler errors and on the age of messages in the queue, not only on pod health.

> **War story:** *Consolidation at lunchtime.* Node consolidation was turned on with no disruption budget. At 12:30 it decided that three half-empty nodes could become one. It moved 40 pods at once, in the middle of the busy lunch orders. The fix was a `nodes: "10%"` budget and a schedule that blocks consolidation during trading hours.

## Interview corner

Start with why a CPU-based autoscaler reacts slowly. The other questions build on that idea.

**Q1. Why did a CPU-based HPA react so slowly to a 10× spike?** Three reasons that add up:

- the metrics arrive tens of seconds late;
- CPU stops rising at the throttle limit, so the formula only sees "a bit over target" and grows about 1.4× each round;
- new pods count as 0% until they are ready.

Add an early metric, make the `scaleUp` policies less strict, and fix start-up time. More in [Tier 2](#k8s-interview-tier2).

**Q2. How does KEDA scale from zero, and who scales from one to N?** The KEDA operator checks the scaler. When the activation threshold is passed, it starts the Deployment from 0.

From there, an HPA that KEDA created scales from 1 to N, using KEDA's external metric. KEDA signs in with workload identity, through a federated credential on the `keda-operator` service account.

**Q3. Cluster autoscaler or NAP?** The CA grows node pools that you defined before. NAP (based on Karpenter, GA 2025-07-17) chooses VM sizes for each group of waiting pods, and packs them tightly.

Use NAP for Linux apps of different sizes. Use the CA where you need Windows or IPv6, which NAP does not support. Neither removes the node gap. Headroom does.

**Q4. After a sale, scale-down drops orders. What do you check?**

- PDBs (`maxUnavailable`, the unhealthy pod policy);
- the termination grace period compared with the slowest message;
- how the app handles `SIGTERM`;
- the HPA's `scaleDown` policy and KEDA's `cooldownPeriod`;
- whether Spot evictions happened at the same time.

See [Tier 3](#k8s-interview-tier3).

**Q5. When would you use in-place resize?** For apps that cannot add copies quickly, such as an indexer that keeps state or a process with a single leader. It adds CPU while the app runs, without losing state.

It is GA since 1.35. It cannot change the QoS class, and the kubelet refuses a resize that does not fit on the node.

## Check your understanding

**1. `catalog-api` has 5 pods at 140 per cent CPU utilisation against a 70 per cent target. What does the formula ask for?**

<details><summary>Answer</summary>

ceil(5 × 140 ÷ 70) = 10 replicas, limited by the behaviour policies and `maxReplicas`.

</details>

**2. Why can't the cluster autoscaler react to high CPU on a node?**

<details><summary>Answer</summary>

It does not look at utilisation to scale up. It only reacts to pods that the scheduler could not place. High CPU must first become new pods (through the HPA). Those pods must be `Pending` before any node is added.

</details>

**3. Who scales `order-worker` from 0 to 1, and who scales it from 1 to 240?**

<details><summary>Answer</summary>

The KEDA operator starts it from 0 to 1 when the queue passes the activation threshold. The HPA that KEDA created scales it from 1 to N, using KEDA's external metric.

</details>

**4. A PDB says `minAvailable: 3` and the HPA's minimum is 3. What happens during an AKS upgrade at quiet time?**

<details><summary>Answer</summary>

The PDB allows zero removals at the minimum. So the nodes with those pods cannot be drained, and the upgrade stops. Use `maxUnavailable` instead.

</details>

**5. A process with a single leader needs more CPU for 15 minutes during a nightly job. In-place resize, or a bigger HPA maximum?**

<details><summary>Answer</summary>

In-place resize. A process with a single leader cannot use more replicas. An in-place resize adds CPU and it keeps its state, if the node has room.

</details>

**6. Marketing has booked a flash sale for 19:00 next Friday. Do you rely on autoscaling?**

<details><summary>Answer</summary>

Not only on autoscaling. Before 19:00, raise replicas and headroom on a schedule, and let autoscaling handle what you guessed wrong. Autoscaling is for surprises. A date in the calendar is not a surprise.

</details>

## Key takeaways

1. Autoscaling is **three loops at three speeds**: pod size, pod count, node count. Design for the gap between them.
2. The HPA divides by **requests**. Correct requests from VPA advice fix both the HPA and how pods fill nodes.
3. **CPU saturates, queues do not.** Use an early signal or an event signal for spikes, and KEDA for consumers.
4. **Behaviour blocks are policy.** Scale up fast, scale down slowly, and choose for each service.
5. **Nodes take minutes.** Only headroom, scaling ahead or a scheduled warm-up hides that.
6. **NAP picks better nodes. It does not start them faster.** No Windows, no IPv6.
7. **Data loss hides in scale-down.** Use PDBs, graceful shutdown and careful opt-outs.
8. **Set `maxReplicas` from the downstream limit**, never from hope.

## Next steps

- [Chapter 10 · GitOps with Flux and Argo CD](#k8s-gitops)
- [Chapter 11 · AKS versus Azure Container Apps](#k8s-aks-vs-aca)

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
- Microsoft Learn: [AKS-managed GPU node pools](https://learn.microsoft.com/azure/aks/aks-managed-gpu-nodes) and [AI toolchain operator add-on](https://learn.microsoft.com/azure/aks/ai-toolchain-operator)
- Kubernetes docs: [Dynamic Resource Allocation](https://kubernetes.io/docs/concepts/scheduling-eviction/dynamic-resource-allocation/)
- Microsoft Learn: [Create and manage budgets](https://learn.microsoft.com/azure/cost-management-billing/costs/tutorial-acm-create-budgets)
- Microsoft Learn: [Azure Key Vault service limits](https://learn.microsoft.com/azure/key-vault/general/service-limits)
- vLLM: [Documentation](https://docs.vllm.ai/en/latest/) (continuous batching)

