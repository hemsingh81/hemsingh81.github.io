---
title: Chapter 3 · Pods, deployments and pod lifecycle mastery
track: Kubernetes and AKS
date: 2026-12-02
summary: Why the pod and not the container is the unit Kubernetes schedules, how init containers and native sidecars start and stop, what pod phases and container states really mean, how a Deployment rolls out with maxSurge and maxUnavailable, why a liveness probe that checks the database can restart a whole cluster, how the termination race causes dropped connections and how a preStop sleep fixes it, and how requests, limits, QoS classes, CFS throttling, OOMKilled, in-place resize and .NET GC settings decide whether a pod survives midnight.
---

## In short

A **pod** is the smallest thing Kubernetes runs. It isn't a container. It's a small group of containers that share one network identity, one set of volumes and one fate: they're scheduled together, started together and killed together. Almost everything that goes wrong with a service on Kubernetes goes wrong in the **lifecycle** of that pod: how it starts, how Kubernetes decides it's healthy, how it's replaced during a rollout, how it's told to stop, and how much CPU and memory it's allowed to use while it lives.

This chapter is about the four mechanisms that decide that lifecycle:

1. **Probes.** A **startup probe** buys a slow app time to boot. A **readiness probe** decides whether a pod receives traffic. A **liveness probe** decides whether the kubelet should kill and restart it. Mix them up, or let liveness check a shared database, and a two-second database blip restarts every pod you own.
2. **Rollouts.** A **Deployment** manages **ReplicaSets**, and a rolling update swaps old pods for new ones under two numbers: **maxSurge** (how many extra pods you may add) and **maxUnavailable** (how many you may lose). Get the maths right and a rollout never dips below capacity.
3. **Termination.** When a pod is deleted, Kubernetes sends `SIGTERM` and removes the pod from load balancing **at the same time, not in order**. The removal takes a few seconds to reach every node and every ingress proxy. If the app exits at once, the stragglers hit a dead pod. A short **preStop sleep** and an honest **terminationGracePeriodSeconds** close that gap.
4. **Resources.** **Requests** are what the scheduler reserves for you. **Limits** are what the kernel enforces. Memory over the limit means an instant kill (**OOMKilled**, exit code **137**). CPU over the limit means **throttling**, which shows up as mysterious p99 latency, not as an error.

Key facts to anchor on:

- **Native sidecar containers** (an init container with `restartPolicy: Always`) have been **stable since Kubernetes 1.33**. They start before your app and stop after it.
- **In-place pod resize** has been **GA since Kubernetes 1.35**. You can change a running container's CPU and memory without recreating the pod. Pod-level in-place resize is Beta in 1.36.
- AKS supports Kubernetes **1.35 to 1.37** today (1.34 on LTS only), so every feature in this chapter is available on a supported AKS cluster, except in-place resize on 1.34.
- The default **terminationGracePeriodSeconds is 30 seconds**, and it includes the time spent in the preStop hook.
- Exit code **137** is 128 + 9: the process was killed with `SIGKILL`. The reason field tells you whether the kernel's OOM killer did it.

> 🔗 **Deep dive:** the plain-English basics of health checks are in [Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness), rolling updates as a release strategy are in [Strategy 2: Rolling update](#services-deployments/h-strategy-2-rolling-update), and graceful shutdown as a scaling concept is in [Graceful shutdown: leaving without slamming the door](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door). This chapter goes underneath them: what the kubelet, the endpoint controller, kube-proxy and the Linux kernel actually do. The cgroups and namespaces this chapter relies on were built in [Chapter 1](#k8s-containers), and the controllers and kubelet were introduced in [Chapter 2](#k8s-control-plane).

## The cluster crisis

CloudCart moved its first nine services onto `aks-cloudcart-prod-uks` in month 1. The cluster survived its first month after Sarita Paranjape split the single node pool into `system`, `apps` and `batch` (that story is in [Chapter 2](#k8s-control-plane)). Month 2 is when the services themselves start to misbehave. Four separate problems land in the same week, and for two days everyone believes they're one problem.

### Month 2, Tuesday 14:05: the database blinked

At 14:05 the Azure SQL database behind `basket-api`, `checkout-api` and five other services goes through a planned failover. Connections drop for about twenty seconds. Every service is written to retry, so this should be a blip that customers barely notice.

Instead, CloudCart is down for 23 minutes.

At 14:06 the platform channel fills with screenshots. The storefront shows a spinning basket. The mobile app says "Something went wrong". Indira types `kubectl get pods -A | grep -c CrashLoopBackOff` and gets **212**. "The database is back," says the DBA on the call, puzzled. "I can connect from my desk." He's right. The thing that broke has recovered, and the pods are still falling over.

Indira Bhagat, the SRE and on-call lead, watches the pod list turn red. Every pod in seven namespaces shows `CrashLoopBackOff`. The database came back at 14:05:20. The pods didn't.

The cause is one line repeated in every Deployment. CloudCart's service template, copied by every team, points the **liveness probe** at `/health`. And `/health`, in the template's ASP.NET Core code, runs every registered health check, including a query against the SQL database and a ping to Redis. When the database disappeared, `/health` returned 503 on every pod. Three failed probes ten seconds apart, and the kubelet killed every container, in every pod, of every service that touched SQL.

The restarts made everything worse:

- Every restarted .NET container had to boot from cold: JIT compilation, configuration, connection pools. That takes 20 to 40 seconds.
- Every new container opened fresh connections to a database that had just failed over, at the same moment. Hundreds of pods produced a **thundering herd** of logins.
- Some containers failed their liveness probe again during that storm and were killed again. Each repeat restart waits longer: 10 seconds, then 20, then 40, up to 5 minutes. That's `CrashLoopBackOff`.

```mermaid
timeline
  title Month 2, Tuesday, the database blink that became an outage
  section The blink
    14.05.00 : Azure SQL planned failover begins
    14.05.20 : Database accepts connections again
  section The cascade
    14.05.30 : Liveness probes on health fail three times
    14.05.35 : Kubelet kills containers in 7 namespaces
    14.06.10 : Cold starts plus a login storm against SQL
    14.07.00 : Repeat failures, CrashLoopBackOff backoff grows
  section The slow recovery
    14.15.00 : Indira raises the probe threshold by hand on checkout
    14.28.00 : Last pods leave back-off and pass readiness
```

*The database was gone for twenty seconds. The probes turned it into 23 minutes.*

### Month 2, Thursday 00:04: Bhaskar's basket service is OOMKilled

Two nights later, Indira's phone goes off at 00:04. `basket-api` pods are restarting in a loop. `kubectl describe pod` shows:

```text
Last State:     Terminated
  Reason:       OOMKilled
  Exit Code:    137
Restart Count:  6
```

Bhaskar Joglekar, the backend developer who owns the basket service, joins the call from bed. At midnight a job publishes the next day's promotions, and `basket-api` reloads its promotion rules into an in-memory cache. Last month that cache held 40,000 rules. Since the loyalty campaign went live, it holds 310,000, and the cache has no size limit.

But Bhaskar's code isn't the whole story. The service template gave every container the same resources: a **request of 128 MiB** and a **limit of 512 MiB** of memory, whatever the service did. Nobody had measured `basket-api`'s real footprint. It ran at about 420 MiB on a normal day, inside a limit sized for a hello-world app, and nobody knew it was close to the edge because nothing alerted on it. The midnight reload pushed it over 512 MiB, and the Linux kernel killed the process instantly. No exception, no log line, no stack trace. Just exit code 137.

In the review, Sarita says it before anyone else can: "Bhaskar's service did exactly what the template allowed it to do. The template is ours."

### Month 2, Friday: the p99 that made no sense

On Friday, the checkout squad brings a graph to the platform stand-up. `checkout-api`'s average CPU is 30% of its limit. Its p99 latency is 850 ms, against a target of 200 ms. Adding pods doesn't help.

The template set a **CPU limit of 500m** (half a core) on every container. Half a core sounds like plenty for a service averaging 150m. But a CPU limit isn't enforced as an average. The kernel enforces it in **100-millisecond slices**: in each slice, the container may use 50 ms of CPU time, across all its threads. When a burst of requests wakes eight .NET thread-pool threads at once, they burn the 50 ms in about 6 ms of wall-clock time. Then the kernel freezes the whole container for the remaining 94 ms. Every request that arrived in that window waits. The averages look idle; the tail is on fire.

### Every rollout: 15 seconds of dropped connections

The fourth problem had been there since week 1, and everyone had learnt to live with it. Every deployment of any service causes about 15 seconds of `502 Bad Gateway` and connection-reset errors at the ingress. The checkout squad had started deploying at 6 a.m. to hide it.

The readiness probes pass. The new pods are healthy. The errors come from the **old** pods: the ingress controller keeps sending them requests for several seconds after Kubernetes has told them to stop, and the .NET apps, on receiving `SIGTERM`, stop listening almost immediately.

### What you write on the whiteboard

On Friday afternoon you gather Sarita, Indira, Bhaskar and Govind Thakkar in front of a whiteboard. Four symptoms, four mechanisms, and none of them is a bug in application code:

```mermaid
flowchart LR
  subgraph sym["Symptoms"]
    S1["CrashLoopBackOff storm<br/>after a 20 s DB blip"]
    S2["basket-api OOMKilled<br/>exit 137 at midnight"]
    S3["checkout p99 850 ms<br/>at 30 percent CPU"]
    S4["15 s of 502s<br/>on every rollout"]
  end
  subgraph mech["Mechanisms"]
    M1["Liveness probe checks<br/>a shared dependency"]
    M2["Memory limit never measured,<br/>unbounded cache"]
    M3["CFS quota throttling<br/>from a blind CPU limit"]
    M4["SIGTERM races endpoint<br/>removal at the ingress"]
  end
  S1 --> M1
  S2 --> M2
  S3 --> M3
  S4 --> M4
  M1 --> F["One fix:<br/>a lifecycle-aware<br/>service template"]
  M2 --> F
  M3 --> F
  M4 --> F
```

*Every symptom traces back to the shared template. Fix the template once and 30 services inherit the fix.*

The rest of this chapter is what you teach the team over the next fortnight, and the template you ship at the end of it.

## Under the hood

### The pod, not the container, is the unit

Think of a pod as a **shared flat**. The flatmates (containers) each have their own room: their own filesystem, their own processes, their own CPU and memory accounting. But they share one front door and one postal address (an IP address and port space), one kitchen (volumes they all mount) and one tenancy agreement (they move in and out together). If you want two processes to talk over `localhost`, share a scratch directory, and always land on the same machine, you put them in the same flat.

In Linux terms, from [Chapter 1](#k8s-containers):

- Containers in a pod share a **network namespace**. They have one IP address, one set of ports and one loopback interface. Two containers in a pod can't both listen on port 8080.
- They can share an **IPC namespace** and, if you ask for it with `shareProcessNamespace: true`, a **PID namespace**.
- Each container keeps its own **mount namespace** (its own root filesystem from its image) and its own **cgroup** for CPU and memory limits, nested inside the pod's cgroup.
- Volumes declared on the pod can be mounted into any of its containers.

Who owns the shared network namespace if containers come and go? A tiny **pause container** (sometimes called the sandbox). The container runtime starts it first, the CNI plugin gives its network namespace an IP address, and then every real container joins that namespace. The pause container does nothing but sleep and hold the namespace open, so your app container can crash and restart without the pod losing its IP address.

```mermaid
flowchart TB
  subgraph node["Node in the apps pool"]
    subgraph pod["Pod basket-api-7d9f, IP 10.244.3.17"]
      P["Pause container<br/>holds the network namespace"]
      A["basket-api container<br/>port 8080, own cgroup"]
      SC["otel-agent native sidecar<br/>port 4317, own cgroup"]
      V["emptyDir volume<br/>/tmp shared scratch"]
    end
    K["Kubelet"]
    R["containerd via CRI"]
  end
  K --> R
  R --> P
  A -.->|"joins netns"| P
  SC -.->|"joins netns"| P
  A --> V
  SC --> V
  A -->|"localhost 4317"| SC
```

*One IP, one port space, shared volumes, separate filesystems and separate resource limits.*

Why does Kubernetes insist on this extra layer instead of scheduling containers directly?

1. **Co-scheduling.** Some processes must run on the same machine: an app and the agent that reads its log files, or an app and a local proxy. The pod is the promise that they always land together.
2. **A stable network identity.** The IP belongs to the pod, not the container, so restarts inside the pod don't change addresses that other components have cached.
3. **One lifecycle for health and traffic.** Readiness is computed for the **pod**: a pod is `Ready` only when every container in it is ready. Load balancing routes to pods, never to individual containers.
4. **Atomic replacement.** You never patch a pod's image in place. A Deployment replaces whole pods, which is what makes rollouts and rollbacks predictable.

> **Aha!** "One container per pod" is the normal case, but the pod is still there. When someone asks "why can't I run two replicas of my app in one pod?", the answer is that a pod is one instance. Two replicas means two pods, so the scheduler can put them on different nodes and different zones.

**In plain English:** Kubernetes never runs a container on its own. It runs a pod: a wrapper holding one or more containers that must live on the same machine, share an address and live and die together.

Where the flat analogy breaks: flatmates can move out one at a time. Containers in a pod can restart one at a time, but they can't **leave**: you can't move one container to another node, or add a container to a running pod. Changing the line-up means a new pod.

#### Worked example: two flatmates, one front door

In week 3, a developer adds a metrics exporter to `basket-api` as a second container. Both default to port 8080:

| Step | What happens |
|---|---|
| Pod starts | The pause container takes the pod IP 10.244.3.17 |
| `basket-api` starts | Binds 8080; readiness passes |
| `metrics-exporter` starts | Tries to bind 8080 in the **same** network namespace and fails: address already in use |
| A minute later | The exporter is in `CrashLoopBackOff`; the pod shows `1/2` ready and receives no traffic |

The fix was one line: move the exporter to 9090. The lesson is that a pod is one network identity, so its containers must agree on ports like processes on one machine.

> **Boundary check:** the pod gives co-location, not isolation. Containers in a pod can reach each other on `localhost` with no network policy in between, and share volumes. Never put two workloads with different trust levels in one pod just to save a hop.

**Edge cases and exceptions:**

- **One unready container makes the whole pod unready.** A sidecar with a flaky readiness probe takes the app out of the Service with it. Give sidecars probes that reflect only what the app needs from them.
- **The pause container is real.** It counts towards node memory and shows up in low-level tools such as `crictl ps`. Don't kill it while debugging; the pod loses its network namespace.

> **Mini-challenge:** the checkout squad wants an nginx container in front of `checkout-api` in the same pod "to add caching", running 2 replicas of nginx and 6 of the API. Why can't one Deployment do that?
>
> <details><summary>Answer</summary>
>
> A pod is one instance of the whole group, so containers in a pod always scale together: six pods means six nginx containers too. Different replica counts mean different Deployments, and a Service between them.
>
> </details>

### From `kubectl apply` to a running pod

It helps to watch the whole chain once, because every lifecycle problem lives at one of these hops. When the CI pipeline applies a new `basket-api` Deployment:

```mermaid
sequenceDiagram
  participant CI as CI pipeline
  participant API as kube-apiserver
  participant ETCD as etcd
  participant DC as Deployment controller
  participant SCH as Scheduler
  participant KL as Kubelet on node
  participant CRI as containerd and CNI
  participant ES as EndpointSlice controller
  CI->>API: apply Deployment basket-api
  API->>ETCD: store the new spec
  DC->>API: watch sees a new pod template hash
  DC->>API: create ReplicaSet, scale it up by maxSurge
  Note over DC,API: The ReplicaSet controller creates Pod objects with no node
  SCH->>API: watch sees unscheduled pods
  SCH->>API: bind each pod to a node using requests
  KL->>API: watch sees a pod bound to this node
  KL->>CRI: create sandbox, CNI assigns the pod IP
  KL->>CRI: run init containers in order, then start app containers
  KL->>KL: run the startup probe, then readiness and liveness
  KL->>API: update status, condition Ready is True
  ES->>API: add the pod IP to the EndpointSlice
  Note over ES,KL: kube-proxy and ingress controllers watch slices and start routing
```

*Nothing pushes. Every component watches the API server and reconciles what it sees. That's why each step has a small, variable delay.*

Three things to notice:

- The **scheduler only looks at requests**, never at real usage and never at limits. A pod that requests 128 MiB is placed as if it needs 128 MiB, however much it really uses.
- **Readiness** is the gate to traffic. Until the kubelet reports `Ready`, the pod's IP is in the EndpointSlice as not ready, and nothing routes to it.
- The last step, routing, is **eventually consistent**. That small fact causes the rollout errors you'll fix later in this chapter.

**In plain English:** nobody tells anybody what to do. You write the wish into the API server; each component notices the bit it's responsible for and does its part. A running pod is the sum of half a dozen small reactions.

**The everyday analogy:** a restaurant ticket rail. The waiter clips an order to the rail (the API server). The head chef sees a new ticket and assigns a station (the scheduler). The grill cook sees "station 3" and starts cooking (the kubelet). The pass sees "plated" and calls a runner (the EndpointSlice controller and proxies).

#### Worked example: where the seconds go

Illustrative timings for one new `basket-api` pod on a warm node with the image already cached:

| Hop | Typical delay | What can stretch it |
|---|---|---|
| Deployment to ReplicaSet to Pod objects | Well under a second | A busy or throttled API server |
| Scheduling | Milliseconds | No node fits, so `Pending` |
| Sandbox and pod IP | About a second | IP allocation problems ([Chapter 4](#k8s-networking)) |
| Image pull | Zero if cached | A 1.2 GB image on a new node: minutes ([Chapter 1](#k8s-containers)) |
| Start-up until readiness passes | 10 to 40 s for a cold .NET service | JIT, cache warm-up, a slow dependency |
| EndpointSlice update reaches every proxy | Under a second to a few seconds | Cluster size, proxy reload style |

> **Boundary check:** "applied" isn't "running", and "running" isn't "serving". `kubectl apply` returns as soon as the API server stores the object. Use `kubectl rollout status` or your pipeline's health gate to know when the change is really live.

**Edge cases and exceptions:**

- **The scheduler only sees requests.** A pod with no requests can be placed on a node that's already busy, which is half of Bhaskar's midnight problem.
- **A pod can be bound to a node that then dies** before the kubelet starts it. The pod goes `Unknown` or is replaced by its controller; a bare pod with no controller is simply lost.

### Init containers: things that must finish first

An **init container** runs to completion before any app container starts. If you have three, they run one at a time, in order, and each must exit with code 0. If one fails, the kubelet restarts it (with back-off) until it succeeds, and the pod stays in `Init:` status meanwhile.

Good uses:

- Waiting for something the app genuinely can't start without, with a timeout.
- Fetching or rendering configuration into a shared `emptyDir` volume.
- Setting up file permissions on a volume, so the app container doesn't need extra privileges.

Risky uses:

- **Running database migrations.** Every replica runs its init container, so six pods race to migrate the same schema, and a rollout of 25% surge runs migrations again on every new pod. Run migrations once, as a Kubernetes `Job` or a pipeline step, before the rollout.
- **Long waits with no timeout.** An init container waiting forever for a dependency hides the real problem behind `Init:0/1`.

**In plain English:** init containers are set-up steps that must finish, in order, before the real app starts. If a step fails, the pod waits and retries rather than starting half-ready.

**The everyday analogy:** a pilot's pre-flight checklist. Fuel, flaps, doors, in that order. Nobody starts the engines while "doors" is unticked, and a failed item means stopping and fixing it, not taking off anyway.

> **Boundary check:** init containers run once per pod start, not once per deployment and not once per container restart. If the pod's sandbox is recreated (after a node reboot, for example), they run again, so every init step must be safe to repeat.

**Edge cases and exceptions:**

- **Requests are counted as a maximum, not a sum.** The scheduler reserves the larger of the biggest init container's request and the sum of the app containers' requests (native sidecars add to the app side). A heavy init container can make a pod harder to place than its app suggests.
- **`Init:CrashLoopBackOff`** means an init container keeps failing. The app logs are empty because the app never started; read `kubectl logs <pod> -c <init-container>`.

> **Mini-challenge:** an init container requests 1 CPU to unpack a model file. The app container requests 250m. How much CPU does the scheduler reserve for the pod, and why does that matter on a node with 900m free?
>
> <details><summary>Answer</summary>
>
> 1 CPU: the larger of the init request (1) and the app's total (250m). The pod can't land on the node with 900m free, even though it'll use only 250m once running. Size init containers honestly, or move heavy set-up into the image build or a Job.
>
> </details>

### Native sidecars: the helper that starts first and leaves last

A **sidecar** is a helper container that lives alongside the app for its whole life: a log shipper, a telemetry agent, a service-mesh proxy, a local cache. The pattern itself is covered in [Pattern: Sidecar](#dp-sidecar-ambassador/h-pattern-sidecar). The problem Kubernetes had for years was that a "sidecar" was just a second ordinary container, and ordinary containers have no ordering:

- The app might start before its proxy, so its first outbound calls failed. (The messaging track has a story about exactly that: [The sidecar that wasn't ready](#messaging-dapr-keda/h-the-sidecar-that-wasn-t-ready).)
- At shutdown, the proxy might get `SIGTERM` and exit before the app finished its last requests.
- A `Job` with a sidecar never completed, because the sidecar never exited.

**Native sidecars**, stable since **Kubernetes 1.33**, fix all three. You declare the sidecar as an **init container with `restartPolicy: Always`**. The kubelet then:

1. Starts it in its place in the init sequence, and **doesn't wait for it to exit**. If it has a startup probe, the kubelet waits for that probe to pass before starting the next init container. That's how you guarantee "the proxy is up before the app starts".
2. Keeps it running, and restarts it if it crashes, for the life of the pod.
3. At shutdown, stops the **app containers first**, and only then stops the sidecars, in **reverse order** of declaration.
4. Ignores it when deciding whether a `Job` pod has completed.

```mermaid
sequenceDiagram
  participant KL as Kubelet
  participant INIT as Init container config-render
  participant SIDE as Native sidecar otel-agent
  participant APP as App container basket-api
  KL->>INIT: start
  INIT-->>KL: exit 0
  KL->>SIDE: start, restartPolicy Always
  KL->>SIDE: startup probe
  SIDE-->>KL: probe passes
  KL->>APP: start
  Note over APP,SIDE: Pod runs. Sidecar restarts on its own if it crashes
  KL->>APP: preStop, then SIGTERM
  APP-->>KL: exits after draining
  KL->>SIDE: SIGTERM, only after the app has exited
  SIDE-->>KL: exits after flushing telemetry
```

*Start order: init containers, then sidecars, then the app. Stop order: the app first, then sidecars in reverse. The last spans and log lines from shutdown are no longer lost.*

> **Watch out!** The sidecar's shutdown shares the pod's single **terminationGracePeriodSeconds**. If the app uses 28 of the default 30 seconds draining, the sidecar gets 2 seconds to flush before `SIGKILL`. Budget the grace period for both.

**In plain English:** a native sidecar is a helper container that Kubernetes promises to start before your app and stop after it, so the app never runs without its helper.

**The everyday analogy:** a theatre's stage crew. They arrive before the actors to light the stage, stay for the whole show, and only start packing up once the last actor has taken a bow. Where the analogy breaks: if a crew member walks out mid-show, Kubernetes quietly replaces them without stopping the play. The app keeps running while the sidecar restarts.

#### Worked example: the nightly Job that never finished

Before native sidecars, the nightly `basket-cleanup` Job had an `otel-agent` as an ordinary second container. The cleanup finished at 00:12 with exit 0. The agent, which has no reason to exit, kept running, so the Job never counted as complete, and the next night's run piled up behind it. Declared as a native sidecar, the agent is ignored for completion: the Job completes at 00:12, the kubelet stops the agent after the app, and the last spans are flushed.

> **Boundary check:** native sidecars fix ordering, not dependency health. If the sidecar's startup probe passes and it later fails, the app keeps running and its calls through the sidecar fail. Give the app its own timeouts.

**Edge cases and exceptions:**

- **Sidecar requests add to the pod's footprint** alongside the app's, unlike ordinary init containers. Size them; 25m and 64Mi across 300 pods is real capacity.
- **A slow sidecar startup probe delays every app start.** A 30-second proxy start is 30 seconds added to every rollout and every scale-out.

> **Mini-challenge:** you declare `otel-agent` as a native sidecar but give it no startup probe. Is the app guaranteed to find it listening on 4317 when it starts?
>
> <details><summary>Answer</summary>
>
> No. Without a startup probe, the kubelet starts the sidecar and moves straight on to the next container. Ordering is "started first", not "ready first". The startup probe is what makes the app wait.
>
> </details>

### Pod phases: the one-word summary

Every pod has a **phase**, a deliberately coarse summary of where it is in its life. There are only five:

| Phase | Meaning |
|---|---|
| `Pending` | Accepted by the API server, but not all containers are running yet. It may be waiting for a node, pulling images or running init containers. |
| `Running` | Bound to a node, all containers created, at least one running or restarting. |
| `Succeeded` | All containers exited with 0 and won't restart. Normal for Jobs. |
| `Failed` | All containers have stopped and at least one failed. Also the phase of an **evicted** pod. |
| `Unknown` | The control plane can't get the pod's state, usually because the node stopped reporting. |

```mermaid
stateDiagram-v2
  [*] --> Pending: pod created
  Pending --> Running: scheduled, images pulled, init done
  Pending --> Failed: init container fails with restartPolicy Never
  Running --> Succeeded: all containers exit 0, no restart
  Running --> Failed: a container fails, no restart, or evicted
  Running --> Running: container restarts in place
  Running --> Unknown: node stops reporting
  Unknown --> Running: node reports again
  Unknown --> Failed: node lost, pod garbage collected
  Succeeded --> [*]
  Failed --> [*]
```

*`CrashLoopBackOff` isn't a phase. A crash-looping pod is still `Running`. That surprises people.*

The phase hides most of the interesting detail. "Running" covers a healthy pod, a pod restarting every 40 seconds and a pod that's alive but not ready. For the detail, read **conditions** (`PodScheduled`, `Initialized`, `ContainersReady`, `Ready`) and, above all, **container states**.

**In plain English:** the phase is a one-word headline. It tells you roughly where a pod is in its life, never whether it's healthy.

**The everyday analogy:** a parcel tracker that says "Out for delivery". It's true whether the van is round the corner or broken down on the motorway. For the real story you ring the driver, which in Kubernetes means reading conditions and container states.

> **Boundary check:** don't alert on phase alone. A crash-looping pod is `Running`, and a pod failing readiness for an hour is `Running`. Alert on restarts, on `Ready` being false, and on `Pending` lasting longer than a few minutes.

**Edge cases and exceptions:**

- **Evicted pods linger.** They stay in phase `Failed` until garbage-collected, so `kubectl get pods` can show dozens after a pressure event. They use no resources; clean up after reading why they were evicted.
- **An init container that keeps failing** under `restartPolicy: Always` leaves the pod `Pending`, with the status column showing `Init:CrashLoopBackOff`.

> **Mini-challenge:** during Tuesday's outage, what phase did a crash-looping `checkout-api` pod report, and which condition would have told Indira it wasn't serving?
>
> <details><summary>Answer</summary>
>
> `Running`, because its container kept being restarted in place. The `Ready` condition was `False`, which is why the Service had no endpoints from that pod.
>
> </details>

### Container states: where the real story lives

Each container in a pod is in one of three states, and each state carries a **reason**:

- **Waiting**: not running yet, or waiting to restart. Reasons include `ContainerCreating`, `PodInitializing`, `ErrImagePull`, `ImagePullBackOff`, `CreateContainerConfigError` (usually a missing ConfigMap or Secret key) and `CrashLoopBackOff`.
- **Running**: started, with a `startedAt` time.
- **Terminated**: exited, with an **exit code**, a **reason** (`Completed`, `Error`, `OOMKilled`, `ContainerCannotRun`) and start and finish times.

The kubelet also keeps **lastState**: what happened to the previous run of this container. After a restart, the current state is `Running` and the evidence is in `lastState.terminated`. That's where Indira found Bhaskar's `OOMKilled`.

```mermaid
stateDiagram-v2
  [*] --> Waiting: ContainerCreating
  Waiting --> Running: process started
  Running --> Terminated: process exits or is killed
  Terminated --> Waiting: restartPolicy allows restart
  state Waiting {
    [*] --> Creating
    Creating --> BackOff: repeated crash
    BackOff --> Creating: back-off timer expires
  }
  Terminated --> [*]: restartPolicy Never or pod deleted
```

*`CrashLoopBackOff` is the Waiting state between restarts. The timer starts at 10 seconds and doubles to a cap of 5 minutes, and resets once a container has run cleanly for 10 minutes. Recent releases add knobs to tune this back-off, so check the current docs.*

Exit codes are the first clue. Codes above 128 mean "killed by signal (code − 128)":

| Exit code | Meaning | Usual cause |
|---|---|---|
| 0 | Clean exit | Job finished, or the app returned from `Main` |
| 1 | Application error | Unhandled exception at start-up, bad configuration |
| 137 | 128 + 9, `SIGKILL` | **OOM killer** (reason `OOMKilled`), or the grace period ran out after `SIGTERM` |
| 139 | 128 + 11, `SIGSEGV` | Native crash, often a bad native library |
| 143 | 128 + 15, `SIGTERM` | The app exited in response to `SIGTERM`, a normal shutdown |

> **Watch out!** Exit 137 doesn't always mean out of memory. If the reason is `Error` rather than `OOMKilled`, the kubelet probably sent `SIGKILL` because the app didn't exit within the grace period, or a liveness probe failure killed it. Read the reason, then the events, before you add memory.

**In plain English:** each container is waiting, running or finished, and Kubernetes records why. The previous run's ending is kept too, which is where the evidence of a crash usually is.

**The everyday analogy:** a hospital chart. The phase is "on the ward". The container state is the chart at the foot of the bed: current condition, plus a note of what happened overnight (`lastState`). Doctors read the chart, not the ward list.

#### Worked example: three pods, three diagnoses

| What `describe` shows | Diagnosis | First move |
|---|---|---|
| `Waiting`, reason `CreateContainerConfigError` | A ConfigMap or Secret key the pod references doesn't exist | Check the key name against [Chapter 6](#k8s-secrets-config)'s objects |
| `Waiting`, reason `ImagePullBackOff` | Wrong tag, or the node can't authenticate to the registry | `kubectl describe` events, then the ACR attachment |
| `Running`, `lastState.terminated` reason `OOMKilled`, exit 137 | The previous run hit its memory limit | Read memory working set; don't just add memory |

> **Boundary check:** `lastState` holds only the **previous** run. After two more restarts the evidence of the first crash is gone. For anything recurring, collect events and container restarts in Container Insights rather than hoping to catch it live.

**Edge cases and exceptions:**

- **A container that exits 0 under `restartPolicy: Always`** is restarted anyway and ends up in `CrashLoopBackOff` with reason `Completed`. A web app returning from `Main` early looks exactly like this.

### Deployments and ReplicaSets: the manager and the shift

You almost never create pods directly. You create a **Deployment**, which creates a **ReplicaSet**, which creates pods.

An analogy: the **ReplicaSet** is a shift supervisor with one job: "keep exactly six of these workers on the floor". If one leaves, it hires another identical one. It knows nothing about change. The **Deployment** is the manager who handles change: when the job description (the pod template) changes, the manager opens a new shift with a new supervisor, slowly moves headcount from the old shift to the new one, and keeps the old supervisor's paperwork in a drawer in case it needs to switch back.

Mechanically:

- Each ReplicaSet is stamped with a **pod-template-hash** label computed from the pod template. Change anything in the template (image tag, an environment variable, a probe, a resource request) and the hash changes, so a new ReplicaSet is born.
- Changes outside the template (the replica count, the strategy) don't create a new ReplicaSet.
- Old ReplicaSets are kept, scaled to zero, up to **revisionHistoryLimit** (default 10). `kubectl rollout undo` simply scales an old one back up.
- The Deployment reports progress through conditions. If a rollout makes no progress for **progressDeadlineSeconds** (default 600), it's marked as failed. Kubernetes doesn't roll back automatically: your pipeline or GitOps tooling has to read that condition and act.

```mermaid
flowchart TB
  D["Deployment basket-api<br/>replicas 6, maxSurge 25 percent,<br/>maxUnavailable 0"]
  RS1["ReplicaSet hash 7d9f<br/>image 1.41, scaling down"]
  RS2["ReplicaSet hash 5c2a<br/>image 1.42, scaling up"]
  RS0["ReplicaSet hash 4b11<br/>image 1.40, kept at 0"]
  D --> RS1
  D --> RS2
  D -.->|"history for rollback"| RS0
  RS1 --> P1["Pod old"]
  RS1 --> P2["Pod old"]
  RS1 --> P3["Pod old"]
  RS1 --> P4["Pod old"]
  RS2 --> P5["Pod new, Ready"]
  RS2 --> P6["Pod new, Ready"]
  RS2 --> P7["Pod new, starting"]
  RS2 --> P8["Pod new, starting"]
```

*Mid-rollout: two ReplicaSets own pods at once. The Deployment moves headcount from one to the other within the surge and unavailability budget.*

**In plain English:** you describe the pod you want and how many; the Deployment keeps that many running and, when the description changes, swaps old pods for new ones gradually, keeping the old recipe for a quick way back.

Where the analogy breaks: the manager's drawer holds only the **job description** (the pod template). It doesn't hold the ConfigMaps, Secrets or database schema the old pods used. Roll back after someone edited a ConfigMap in place, and the "old" pods start with the **new** config. That's one reason [Chapter 6](#k8s-secrets-config) names ConfigMaps by content hash.

#### Worked example: what `kubectl rollout restart` really does

It changes nothing you'd call a change. It writes a `kubectl.kubernetes.io/restartedAt` annotation with the current time into the pod **template**. The template hash changes, so the Deployment creates a new ReplicaSet and rolls every pod under the normal surge rules. Same image, same config, fresh pods, and one more revision in history.

> **Boundary check:** a Deployment shifts traffic by **pod count**, not by percentage of requests. With 10 replicas, the smallest canary step it can express is "one pod in ten", and it can't hold a canary at a fixed share or roll back on error rate. That's what [Chapter 10](#k8s-gitops)'s Argo Rollouts adds.

**Edge cases and exceptions:**

- **The selector is immutable.** Renaming labels in `spec.selector` is rejected; you create a new Deployment and move traffic.
- **`replicas` in Git versus an HPA.** If Git says 6 and the HPA says 14, every sync scales the Deployment back to 6 in the middle of a spike. Leave `replicas` out of the manifest once an HPA owns it ([Chapter 9](#k8s-autoscaling)).

> **Mini-challenge:** a pipeline changes `basket-api` from 6 to 8 replicas and, in the same commit, bumps `revisionHistoryLimit` from 10 to 5. How many new ReplicaSets are created?
>
> <details><summary>Answer</summary>
>
> None. Neither field is in the pod template, so the hash doesn't change. The current ReplicaSet scales to 8, and the controller prunes old ReplicaSets beyond the new history limit.
>
> </details>

### The rolling update maths: maxSurge and maxUnavailable

A rolling update is governed by two numbers:

- **maxSurge**: how many pods **above** the desired count may exist during the rollout. Percentages **round up**.
- **maxUnavailable**: how many pods **below** the desired count may be unavailable during the rollout. Percentages **round down**.

Both default to 25%, and they can't both be zero (nothing could ever move). "Available" means Ready for at least **minReadySeconds** (default 0).

Work it through for `checkout-api` with **10 replicas** and the defaults:

- maxSurge = 25% of 10 = 2.5, rounded **up** to **3**. At most 13 pods exist.
- maxUnavailable = 25% of 10 = 2.5, rounded **down** to **2**. At least 8 pods are available.

The controller then loops: it creates new pods up to the 13 ceiling, deletes old pods down to the 8 floor, and waits for new pods to become available before doing more.

| Step | Old pods | New pods (ready) | Total | Available | What just happened |
|---|---|---|---|---|---|
| 0 | 10 | 0 (0) | 10 | 10 | Rollout starts |
| 1 | 8 | 3 (0) | 11 | 8 | +3 new (surge budget), −2 old (unavailable budget) |
| 2 | 8 | 3 (3) | 11 | 11 | The new pods pass readiness |
| 3 | 5 | 8 (3) | 13 | 8 | −3 old down to the floor of 8, +5 new up to the ceiling of 13 |
| 4 | 5 | 8 (8) | 13 | 13 | The new pods pass readiness |
| 5 | 0 | 10 (8) | 10 | 8 | −5 old down to the floor, +2 new to reach 10 |
| 6 | 0 | 10 (10) | 10 | 10 | Done; the old ReplicaSet is scaled to 0 |

(The exact interleaving depends on how quickly pods become ready. The invariants never change: total ≤ 13 and available ≥ 8.)

What to choose:

| Setting | Behaviour | Use it for |
|---|---|---|
| `maxSurge: 25%`, `maxUnavailable: 0` | Never drops below full capacity; needs spare room for the surge pods | Customer-facing APIs: `basket-api`, `checkout-api` |
| `maxSurge: 0`, `maxUnavailable: 1` | No extra pods; capacity dips by one at a time | Tight quota or IP budget, small internal services |
| `maxSurge: 100%`, `maxUnavailable: 0` | Starts a full new set, then removes the old one: a fast, blue-green-like swap | Small, fast-starting services where rollout speed matters |
| `Recreate` strategy | Kills all old pods, then starts new ones | Only when two versions must never run at the same time |

> **Watch out!** `maxUnavailable: 0` with `maxSurge: 25%` needs room in the cluster for the extra pods. If the node pool is full and the autoscaler can't add nodes (or, as [Chapter 4](#k8s-networking) shows, the subnet has run out of IP addresses), surge pods sit `Pending` and the rollout stalls until `progressDeadlineSeconds` marks it failed.

> **Mini-challenge:** `catalog-api` has 7 replicas, `maxSurge: 30%` and `maxUnavailable: 30%`. What's the maximum number of pods during a rollout, and the minimum number available?
>
> <details><summary>Answer</summary>
>
> maxSurge = 30% of 7 = 2.1, rounded up to 3, so at most 10 pods. maxUnavailable = 30% of 7 = 2.1, rounded down to 2, so at least 5 available. The asymmetry is deliberate: rounding always errs towards keeping capacity.
>
> </details>

`minReadySeconds` is the cheapest safety net in the spec. With `minReadySeconds: 10`, a new pod has to stay Ready for 10 seconds before it counts as available, so a pod that passes readiness once and then crashes doesn't let the rollout race ahead. For canaries and automated analysis, which go further, see [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) and, for Argo Rollouts on AKS, [Chapter 10](#k8s-gitops).

**In plain English:** two numbers decide how many extra pods may exist and how many may be missing while old pods are swapped for new ones. Together they set how fast a rollout goes and how much capacity you risk.

**The everyday analogy:** changing a ship's crew at sea. `maxSurge` is how many spare hammocks there are for new sailors to climb aboard before old ones leave. `maxUnavailable` is how many posts may stand empty during the swap. No spare hammocks and no empty posts, and nobody can ever change over.

> **Boundary check:** a rolling update assumes the old and new versions can run **side by side** for minutes. If version 1.42 writes a message format or a database column that 1.41 can't read, the rollout itself is the outage, however perfect the maths. Make changes backwards compatible first, or use `Recreate`.

**Edge cases and exceptions:**

- **One replica.** With the defaults, maxSurge rounds up to 1 and maxUnavailable rounds down to 0, so a single-pod Deployment surges to two and never drops to zero. Good, but only if there's room for the second pod.
- **An HPA scaling mid-rollout.** The controller spreads the change across both ReplicaSets in proportion to their size, so a spike during a rollout adds old and new pods alike.

### Probes: three questions, three consequences

Use a shop as the analogy:

- The **startup probe** asks "has the shop finished opening up for the day?" Until it says yes, nobody checks anything else. It exists for slow starters.
- The **readiness probe** asks "should customers be let in right now?" A no turns the sign on the door to **Closed**: the pod is removed from Service endpoints, but nothing is restarted. The shopkeeper can be busy restocking.
- The **liveness probe** asks "is the shopkeeper still conscious?" A no calls the ambulance: the kubelet **kills the container** and restarts it.

| Probe | On failure | Checks should be | Should never check |
|---|---|---|---|
| Startup | Keeps waiting until `failureThreshold × periodSeconds`, then kills | "Has my process finished booting?" | Anything slow that isn't boot |
| Readiness | Pod removed from endpoints; **no restart** | "Can **this** pod serve a request right now?" Warm-up done, not draining, not overloaded | Shared dependencies whose failure affects every pod equally (see below) |
| Liveness | Container **killed and restarted** | "Is this process wedged in a way only a restart fixes?" Deadlock, dead event loop | **Anything outside the process**: databases, caches, other services |

The probe mechanics are the same for all three. Each probe is an `httpGet`, `tcpSocket`, `grpc` or `exec` check, run by the **kubelet on the node** (so it doesn't go through the Service or the ingress). The fields and their defaults:

- `periodSeconds` (default 10): how often.
- `timeoutSeconds` (default **1**): how long to wait for an answer. One second is easy to blow on a garbage-collection pause or a throttled CPU.
- `failureThreshold` (default 3): consecutive failures before acting.
- `successThreshold` (default 1, and must be 1 for liveness and startup).
- `initialDelaySeconds` (default 0): mostly obsolete now that startup probes exist.

While a startup probe is defined and hasn't yet passed, liveness and readiness probes don't run. That's how you give a .NET service 60 seconds to boot without giving it a 60-second liveness delay forever: `startupProbe` with `periodSeconds: 5` and `failureThreshold: 12`, and a liveness probe that's strict from then on.

**In plain English:** the kubelet regularly asks each container three different questions. The answers decide whether the pod is still starting, whether it gets traffic, and whether it should be killed.

#### Worked example: the probe budget in the CloudCart template

Every probe is a small timer. Multiply it out before you ship it:

| Probe in the template | Setting | Worst-case time before it acts |
|---|---|---|
| Startup | 24 × 5 s | 120 s to boot, then a kill |
| Readiness | 2 failures × 5 s | About 10 s from "broken" to "no new traffic", plus endpoint propagation |
| Liveness | 3 failures × 10 s, 3 s timeout | Around 30 s of real failure before a restart |

Readiness is quick because a false alarm costs little (traffic moves elsewhere). Liveness is slow because a false alarm costs a cold start.

> **Boundary check:** the kubelet probes from the node, straight to the pod. A passing probe proves the process answers locally. It says nothing about the Service, DNS, the gateway or the client's network path.

**Edge cases and exceptions:**

- **`exec` probes start a process** every period. That costs CPU, counts against the container's limits, and fails outright on chiseled images that have no shell or `curl`.
- **A `grpc` probe** needs the app to implement the standard gRPC health service; a gRPC app without it fails every check.
- **CPU throttling breaks probes.** A 1-second timeout during a 94 ms freeze plus a GC pause is easy to miss. That's one more reason the template uses 2–3 seconds.

> **Mini-challenge:** a developer sets the liveness probe to `periodSeconds: 2`, `failureThreshold: 1`, `timeoutSeconds: 1` "so we recover fast". What's likely to happen on a busy afternoon?
>
> <details><summary>Answer</summary>
>
> One slow answer (a GC pause, a throttled period, a busy thread pool) kills the container. Restarts add cold starts under load, which cause more slow answers. Fast liveness probes manufacture outages; make liveness patient and readiness quick.
>
> </details>

### Why a liveness probe that checks the database kills the whole cluster

This is Tuesday's outage, and it's the most common probe mistake in production Kubernetes.

A liveness probe answers a question about **one container**. When it checks a shared dependency, it answers a question about **the dependency** instead, and the answer is the same for every pod at the same moment. The kubelet doesn't know that. It sees a failed liveness probe and does the only thing a liveness failure can do: restart. So a shared dependency failure becomes a **correlated restart of every pod that checks it**.

```mermaid
flowchart TB
  DB["Azure SQL Database<br/>20 second failover"] --> H["Every pod: health endpoint<br/>queries SQL, returns 503"]
  H --> L{"Liveness fails<br/>3 times in a row?"}
  L -->|"yes, on every pod at once"| K["Kubelet kills all<br/>containers that check SQL"]
  K --> C["Cold starts: JIT,<br/>config, empty pools"]
  C --> T["Thundering herd of<br/>logins to a fresh primary"]
  T --> S["Slow responses,<br/>probes time out again"]
  S --> L
  L -->|"repeat failures"| B["CrashLoopBackOff<br/>10 s, 20 s, 40 s, up to 5 min"]
  B --> O["Outage lasts far longer<br/>than the 20 s blip"]
```

*The feedback loop: restarts cause load, load causes probe failures, failures cause more restarts, and back-off stretches every round.*

Restarting the container can't fix a database failover. The best case is that it achieves nothing; the usual case is that it turns a 20-second blip into a long outage, exactly as it did for CloudCart.

The rules you put in the template:

1. **Liveness checks only the process.** An endpoint that returns 200 if the web server can answer a trivial request. No I/O, no dependencies. In ASP.NET Core, that's a health check endpoint filtered to a tag with no registered checks, or one cheap "self" check.
2. **Readiness checks what makes *this* pod unfit**: still warming its cache, draining for shutdown, overloaded. Be careful with shared dependencies here too. If every pod reports "not ready" because SQL is down, the Service has **zero endpoints**, and callers get connection failures instead of a fast, clean `503` with a useful message. Many teams keep shared dependencies out of readiness and let the application return degraded responses and trip circuit breakers instead (see [Pattern: Timeout](#dp-resilience/h-pattern-timeout) and the rest of that chapter).
3. **Dependency health goes to monitoring, not to the kubelet.** A `/health/deps` endpoint is excellent for dashboards and alerts. Just don't wire it to a probe.
4. **Give probes slack.** A `timeoutSeconds` of 2–3 and a `failureThreshold` of 3 for liveness means it takes about 30 seconds of real failure to restart, which rides through GC pauses and brief throttling.

> **Aha!** A liveness probe is a weapon you point at your own pods. The question to ask of every liveness check is: "if this fails on every replica at once, is restarting all of them the right response?" If the answer is no, it doesn't belong in liveness.

> **Watch out!** Node.js services need the opposite reminder. A Node process with a blocked event loop still has an open TCP socket, so a `tcpSocket` liveness probe passes while the service is dead. Use an `httpGet` that the event loop itself must answer.

**In plain English:** if a liveness probe checks something every pod shares, one outage of that thing makes every pod fail at once, and Kubernetes restarts them all. Restarting can't fix the shared thing, so you get the outage plus a stampede.

**The everyday analogy:** a smoke alarm wired to the water main. When the mains pressure drops, it evacuates every flat in the building. The pressure comes back in twenty seconds; getting two hundred residents back up the stairs takes twenty minutes.

> **Boundary check:** the rule is about **shared** dependencies. A check on something only this pod owns (its own worker thread, its own local file lock) can belong in liveness, because a restart genuinely fixes it.

**Edge cases and exceptions:**

- **A startup probe that checks the database** blocks every new pod during an outage, then kills it after the startup budget. Scale-outs during a database incident become crash loops.
- **The same mistake, one layer up.** A gateway's health check on a backend that checks SQL turns a database blip into "all backends down" at the edge.

> **Mini-challenge:** replay Tuesday 14:05 with the new template (liveness on the process only, no shared dependencies in readiness, Polly timeouts and a circuit breaker on SQL). What do customers see, and when does it end?
>
> <details><summary>Answer</summary>
>
> For about twenty seconds, requests that need SQL fail fast with a clean error or a degraded response; nothing restarts. At 14:05:20 the breaker lets trial calls through, connection pools reconnect, and service returns within seconds. No cold starts, no login storm, no back-off.
>
> </details>

### The termination sequence: the race behind the 15-second errors

Now the rollout errors. When a pod is deleted (by a rollout, a scale-in, a node drain or `kubectl delete`), two things start **at the same time**, driven by different components that don't wait for each other:

**Track A, on the node.** The kubelet notices the pod has a `deletionTimestamp`. It runs each container's **preStop hook**, if there is one. When the hook finishes, it sends **`SIGTERM`** to PID 1 in each container. The **grace period clock** started when the deletion began, and it includes the preStop time. When the clock reaches **terminationGracePeriodSeconds** (default **30**), anything still running gets **`SIGKILL`**.

**Track B, across the cluster.** The EndpointSlice controller sees the pod is terminating and marks its endpoint as not ready (and `terminating: true`). Then **every** consumer of that slice has to notice:

- **kube-proxy on every node** rewrites its iptables, IPVS or eBPF rules so new connections to the Service IP stop choosing this pod.
- **The ingress controller or gateway** (the NGINX controller in CloudCart's month 2; Gateway API from [Chapter 5](#k8s-ingress-gateway)) updates its list of upstream pod IPs. Proxies that route straight to pod IPs, bypassing the Service, are only as fast as their own reload or resync.
- **Cloud load balancers** pointing at nodes need a few health-probe intervals to react.

Track B usually takes from under a second to several seconds, depending on cluster size, API server load and how each proxy reloads. Nothing forces Track B to finish before Track A sends `SIGTERM`.

```mermaid
sequenceDiagram
  participant API as kube-apiserver
  participant KL as Kubelet
  participant APP as basket-api old pod
  participant ESC as EndpointSlice controller
  participant KP as kube-proxy on all nodes
  participant ING as Ingress controller
  participant CL as Client
  API->>KL: pod deletionTimestamp set
  API->>ESC: pod is terminating
  KL->>APP: SIGTERM at t equals 0, no preStop
  APP->>APP: stops listening almost at once
  ESC->>API: endpoint marked not ready
  Note over KP,ING: Rules still point at the old pod IP for a few seconds
  CL->>ING: new request
  ING->>APP: forwards to the stale upstream
  APP-->>ING: connection refused or reset
  ING-->>CL: 502 Bad Gateway
  KP->>KP: rules updated at t plus 2 to 5 s
  ING->>ING: upstreams reloaded at t plus 5 to 15 s
```

*The race. The app has left the building while half the city still has its old address. Every request routed in that window fails.*

CloudCart's 15 seconds came from the slowest consumer: the ingress controller's upstream refresh under the load of a rollout that was changing dozens of endpoints at once. Keep-alive connections made it worse: clients holding open HTTP/1.1 connections to an old pod kept sending requests on them until the socket was torn down.

The fix is to make Track A **wait** for Track B:

1. **A preStop sleep.** The preStop hook runs before `SIGTERM`, so a `sleep` of a few seconds keeps the app fully serving while the endpoint removal propagates. The app keeps answering anything routed to it during the sleep. Kubernetes now has a built-in `sleep` action for lifecycle hooks, which matters because **chiseled .NET images have no shell and no `sleep` binary**, so the old `exec: ["sleep", "10"]` trick fails on them. The built-in sleep action is stable in recent releases; check the current docs for your cluster version.
2. **A graceful app shutdown on `SIGTERM`.** When `SIGTERM` finally arrives, the app should stop accepting new connections, let in-flight requests finish, close idle keep-alive connections, and exit. ASP.NET Core does this through `IHostApplicationLifetime` and the host's **ShutdownTimeout**; its default has changed between .NET versions, so set it explicitly. Node.js needs a `SIGTERM` handler that calls `server.close()`.
3. **An honest grace period.** **terminationGracePeriodSeconds ≥ preStop sleep + longest drain + a margin.** For `basket-api`: 10 s sleep + up to 25 s of draining (the host's ShutdownTimeout) + 5 s margin + the sidecar's flush = **45 seconds**.

```mermaid
sequenceDiagram
  participant KL as Kubelet
  participant APP as basket-api old pod
  participant ESC as EndpointSlice controller
  participant ING as Ingress and kube-proxy
  participant SIDE as otel-agent sidecar
  Note over KL,SIDE: t equals 0, deletion starts, grace period 45 s begins
  KL->>APP: preStop sleep 10 s, app still serving
  ESC->>ING: endpoint not ready, terminating
  ING->>ING: rules and upstreams updated within a few seconds
  Note over APP,ING: New requests stop arriving, in-flight ones complete
  KL->>APP: SIGTERM at t equals 10
  APP->>APP: stop accepting, drain in-flight, close keep-alives
  APP-->>KL: exit 0 at about t equals 14
  KL->>SIDE: SIGTERM after the app exits
  SIDE-->>KL: flush and exit at about t equals 16
  Note over KL: SIGKILL would come at t equals 45, never needed
```

*The fix. The preStop sleep covers the propagation gap, the app drains on `SIGTERM`, and the grace period leaves room for both plus the sidecar.*

How long should the sleep be? Long enough to cover your slowest consumer of endpoint changes, measured, not guessed. Five to fifteen seconds covers most clusters. Measure it by watching ingress logs for requests reaching a pod after its `deletionTimestamp`. The Tier 3 interview bank works through a harder version of this race, a 30-second 502 spike, in [Interview bank · Tier 3](#k8s-interview-tier3).

> **Watch out!** PID 1 matters. If your container's entrypoint is a shell script that starts the app as a child (`CMD` in shell form, or `sh -c`), `SIGTERM` goes to the shell, which by default doesn't forward it. The app never hears it, waits out the whole grace period and dies by `SIGKILL` with exit 137. Use the exec form of `ENTRYPOINT` so the app is PID 1, or a minimal init such as tini. [Chapter 1](#k8s-containers) covers why PID 1 is special.

**In plain English:** when a pod is deleted, two things happen at the same time: the pod is told to stop, and the rest of the cluster is told to stop sending it traffic. The second one is slower. Shutdown done right waits for the slow one.

**The everyday analogy:** a shop closing for good. You flip the sign and stop new customers coming in, but every satnav in town still lists your address for a few minutes. Locking the door at once leaves drivers at a closed shop. The preStop sleep is standing at the door, still serving, until the satnavs update.

> **Boundary check:** the preStop sleep covers **endpoint propagation**, not long-lived connections. A WebSocket or a gRPC stream opened before deletion stays open through the sleep. The app has to end those itself on `SIGTERM` (an HTTP/2 GOAWAY, a close message to the client), within the grace period.

**Edge cases and exceptions:**

- **Spot evictions and node shutdowns** give pods a short, fixed window that can be smaller than your grace period. Keep the app's real drain short, and assume a spot node can disappear mid-request ([Chapter 9](#k8s-autoscaling)).
- **Queue consumers** have no endpoints to propagate. For `order-worker`, `SIGTERM` should stop receiving new messages and finish or abandon the in-flight ones so their locks are released, not sleep.

> **Mini-challenge:** a team keeps the default 30-second grace period, adds a 10-second preStop sleep, and sets ASP.NET Core's `ShutdownTimeout` to 25 seconds. A slow request is in flight when `SIGTERM` arrives. What happens to it?
>
> <details><summary>Answer</summary>
>
> `SIGTERM` arrives at t = 10. The host would wait until t = 35, but the kubelet sends `SIGKILL` at t = 30. The request dies mid-flight and the container exits 137 with reason `Error`. Either raise the grace period or keep sleep + shutdown timeout + margin inside it.
>
> </details>

### PodDisruptionBudgets: how many may leave at once

A rollout respects the Deployment's own `maxUnavailable`. But pods also get removed by things that aren't the Deployment: an AKS upgrade draining a node, the cluster autoscaler consolidating, an operator running `kubectl drain`. These are **voluntary disruptions**, and they go through the **Eviction API**. A **PodDisruptionBudget (PDB)** tells the Eviction API how many pods of a set must stay up.

- `minAvailable: 4` or `maxUnavailable: 1` (a number or a percentage), with a label selector.
- An eviction that would break the budget is **refused** with HTTP 429, and the caller (the drain) retries later.
- PDBs **don't** protect against **involuntary** disruptions: a node crash, a kernel panic, an OOM kill, a zone outage. Spread replicas across zones and nodes for those.
- PDBs **don't** apply to a Deployment's own rolling update, which uses `maxUnavailable` from its strategy.

The classic trap is a PDB that can never be satisfied: `minAvailable: 100%`, `maxUnavailable: 0`, or `minAvailable: 2` on a Deployment with 2 replicas. Every eviction is refused, the node can never drain, and an AKS upgrade either stalls or fails on that node after its drain timeout. Sarita found three of those in month 1's upgrade rehearsal (see [Chapter 2](#k8s-control-plane)).

Two more settings worth knowing:

- **`unhealthyPodEvictionPolicy: AlwaysAllow`** lets drains evict pods that are already not Ready, so a crash-looping pod can't block a node upgrade by "protecting" itself. Use it on almost every PDB.
- On AKS, **node surge** during upgrades (`--max-surge` on the node pool) adds new nodes before draining old ones, and there are drain-timeout and soak settings per node pool. They work together with your PDBs, not instead of them.

```mermaid
flowchart LR
  U["AKS node pool upgrade<br/>max surge 33 percent"] --> D["Cordon and drain node"]
  D --> E{"Eviction API:<br/>would this break the PDB?"}
  E -->|"no"| EV["Pod evicted, graceful<br/>termination as above"]
  E -->|"yes, HTTP 429"| W["Wait and retry"]
  W --> E
  EV --> RS["ReplicaSet creates<br/>replacement on a new node"]
  RS --> R["Replacement Ready,<br/>budget freed"]
  R --> E
  W -->|"drain timeout reached"| F["Upgrade blocked<br/>on this node"]
```

*A PDB paces a drain. A PDB that can never be satisfied stops it.*

For CloudCart's customer-facing services the template now ships `maxUnavailable: 1` (or 20% for large Deployments) with `unhealthyPodEvictionPolicy: AlwaysAllow`, and a policy check in CI rejects any PDB whose budget is zero.

**In plain English:** a PDB is a rule that says "never voluntarily take away more than this many of my pods at once". Maintenance tools ask before evicting, and wait when the answer is no.

**The everyday analogy:** a hospital ward's staffing rule: no more than one nurse on break at a time. It paces the breaks perfectly. It can't stop a nurse going home ill, which is an involuntary disruption.

#### Worked example: draining a node with two basket pods

`basket-api` has 6 replicas and `maxUnavailable: 1`. The `apps` pool upgrade drains node 2, which hosts two of them:

| Time | Event | Ready pods | Eviction allowed? |
|---|---|---|---|
| 0 s | Drain asks to evict pod A | 6 | Yes, budget 1 |
| 1 s | Drain asks to evict pod B | 5 | No, HTTP 429 |
| About 25 s | A's replacement passes readiness on a new node | 6 | |
| About 30 s | Drain retries pod B | 6 | Yes |

Capacity never drops below 5, and the drain takes a little longer. That's the trade the PDB is for.

> **Boundary check:** a PDB counts **Ready** pods and governs **evictions** only. `kubectl delete pod`, a Deployment rollout and a node crash all ignore it.

**Edge cases and exceptions:**

- **A PDB on a single replica** with `maxUnavailable: 1` allows the eviction, so the service is fully down while its pod moves. PDBs can't create redundancy; run at least two replicas.
- **A selector that matches two Deployments** pools their pods into one budget, so one team's crash loop can block another team's drain.

### Requests and limits: the reservation and the bouncer

Think of a node as a restaurant.

- A **request** is a **table reservation**. The scheduler (the maître d') only seats a pod on a node that has enough unreserved capacity for its requests. Once seated, you're guaranteed that much, even when the restaurant is full.
- A **limit** is the **bouncer at the bar**. However empty the restaurant is, you can't drink past your limit.

The two resources behave very differently when you hit the bouncer:

- **CPU is compressible.** Exceed your CPU limit and the kernel makes you wait (throttling). Nothing dies; things get slow.
- **Memory is not compressible.** You can't give memory back on demand. Exceed your memory limit and the kernel's OOM killer ends the process (OOMKilled, exit 137).

What the kubelet actually configures, on the **cgroup v2** nodes AKS runs today (Azure Linux 3.0 and Ubuntu):

| Spec field | cgroup v2 setting | Effect |
|---|---|---|
| `requests.cpu` | `cpu.weight` | Your **share** when the node's CPU is contended. Idle CPU is free for anyone. |
| `limits.cpu` | `cpu.max` (quota per 100 ms period) | A hard **ceiling**, enforced every period even when the node is idle. |
| `requests.memory` | Used by the scheduler and for eviction ranking | No kernel-level reservation by default. |
| `limits.memory` | `memory.max` | Allocate past this and the OOM killer acts. |

The scheduler subtracts requests from a node's **allocatable** capacity, which is the node's raw capacity minus what AKS reserves for the kubelet, the operating system and the eviction threshold. AKS's reservations vary by node size and version, so check the current docs, and run `kubectl describe node` to see the real numbers.

**In plain English:** a request is what the scheduler sets aside for your pod; a limit is the most the kernel will let it use. The scheduler plans with requests; the kernel polices limits.

Where the restaurant analogy breaks: an unused restaurant table sits empty. Unused requested **CPU** doesn't: other pods can use it until you need it back. What it does block is **seating**: the scheduler won't place another pod against capacity that's already reserved, even if it's idle.

#### Worked example: how many basket pods fit on a node?

Illustrative numbers for a 4 vCPU, 16 GiB node, with allocatable of about 3.8 CPU and 12.5 GiB after AKS's reservations and the DaemonSets:

| Resource | Allocatable (illustrative) | `basket-api` request | Pods that fit |
|---|---|---|---|
| CPU | 3.8 | 500m | 7 |
| Memory | 12.5 GiB | 1 GiB | 12 |

Seven, limited by CPU. Halve the CPU request to 250m and memory becomes the limit at 12. Requests decide density, and density decides the bill.

> **Boundary check:** requests guarantee a **share**, not speed. A pod with 500m requested is guaranteed half a core under contention, but if the node is idle it can use more (no CPU limit).

**Edge cases and exceptions:**

- **A request bigger than any node's allocatable** leaves the pod `Pending` forever, with `Insufficient cpu` or `memory` in the events. The autoscaler won't add a node that can't fit it either.
- **Ephemeral storage is a resource too.** Logs and `emptyDir` writes count against the node's disk; set `ephemeral-storage` requests and limits on pods that write a lot, or disk-pressure eviction will choose for you.

### QoS classes: who gets evicted first

From requests and limits, Kubernetes assigns every pod a **Quality of Service class**:

```mermaid
flowchart TB
  Q{"Does every container set<br/>CPU and memory requests<br/>equal to limits?"}
  Q -->|"yes"| G["Guaranteed<br/>evicted last,<br/>oom_score_adj -997"]
  Q -->|"no"| Q2{"Does any container set<br/>any request or limit?"}
  Q2 -->|"yes"| BU["Burstable<br/>evicted by how far usage<br/>exceeds requests"]
  Q2 -->|"no"| BE["BestEffort<br/>evicted first,<br/>oom_score_adj 1000"]
```

*Setting limits equal to requests for both CPU and memory buys Guaranteed. Setting nothing buys BestEffort, the first to go.*

QoS matters in two situations:

1. **Node-pressure eviction.** When a node runs low on memory or disk, the kubelet evicts pods to protect itself, starting with BestEffort, then Burstable pods using the most above their requests. An evicted pod moves to phase `Failed` with reason `Evicted`, and its ReplicaSet replaces it elsewhere.
2. **The kernel OOM killer**, when the node itself runs out of memory before the kubelet reacts. The kernel's `oom_score_adj` values, set from the QoS class, decide which process dies.

These are different from a container hitting its **own** memory limit. That's a cgroup-level OOM kill: only that container dies, the node is fine, and the reason is `OOMKilled`. That was Bhaskar's midnight.

| Symptom | What happened | Where to look |
|---|---|---|
| `OOMKilled`, exit 137, restart count rising | Container exceeded **its own** `limits.memory` | `lastState.terminated`, container memory working set |
| Phase `Failed`, reason `Evicted`, a new pod elsewhere | **Node** under memory or disk pressure; kubelet evicted by QoS | `kubectl get events`, node conditions `MemoryPressure`, `DiskPressure` |
| Exit 137, reason `Error` | `SIGKILL` after the grace period, or a liveness kill | Events: `Killing`, probe failures |

**In plain English:** Kubernetes sorts pods into three classes from their requests and limits, and uses the class to decide who's thrown off a node first when it runs out of memory.

**The everyday analogy:** an overbooked flight. Passengers without a seat reservation (BestEffort) are bumped first. Next are passengers who brought far more luggage than they booked (Burstable pods well over their requests). Passengers whose booking exactly matches what they carry (Guaranteed) fly last to be bumped. Where the analogy breaks: the airline also checks loyalty status. Kubernetes checks **priority classes** too.

> **Boundary check:** QoS only matters when the **node** is short of memory or disk. It does nothing for a container that hits its **own** limit: a Guaranteed pod that exceeds its memory limit is OOMKilled like any other.

> **Mini-challenge:** after the month 2 template, `basket-api` has memory request = limit = 1 GiB, a CPU request of 500m and no CPU limit. What QoS class is it, and does that worry you?
>
> <details><summary>Answer</summary>
>
> Burstable, because Guaranteed needs CPU limits equal to requests as well. It doesn't worry you much: memory is reserved in full, so the pod is never "over its request" on memory, and that's what eviction ranking looks at first.
>
> </details>

### CFS throttling: why a CPU limit hurts when the node is idle

Friday's p99 graph comes from how Linux enforces `cpu.max`. The **Completely Fair Scheduler** (CFS) bandwidth control gives each cgroup a **quota** of CPU time per **period** of 100 ms. A limit of `500m` means a quota of 50 ms per 100 ms period, summed across **all** threads of all processes in the container.

A multi-threaded runtime spends quota in parallel. Eight threads busy at once spend 50 ms of quota in about 6 ms of wall-clock time:

```mermaid
sequenceDiagram
  participant REQ as Burst of requests
  participant TP as Eight .NET thread pool threads
  participant CFS as Kernel CFS, quota 50 ms per 100 ms
  REQ->>TP: 40 requests arrive at t equals 0
  TP->>CFS: eight threads run in parallel
  Note over TP,CFS: 8 threads times 6.25 ms equals 50 ms of quota used
  CFS-->>TP: throttled at t equals 6 ms
  Note over TP,CFS: Whole container frozen for 94 ms
  REQ->>TP: more requests queue, nothing runs
  CFS-->>TP: new period at t equals 100 ms, quota refilled
  TP->>REQ: responses resume, p99 includes the 94 ms stall
```

*A 500m limit doesn't mean "half a core, smoothly". It means "full speed for a few milliseconds, then frozen". Averages hide it; tail latency shows it.*

You can see it directly: cgroup v2 exposes `nr_throttled` and `throttled_usec` in `cpu.stat`, and Container Insights and Prometheus export them as throttling metrics. For `checkout-api`, 38% of periods were throttled while average CPU sat at 30% of the limit.

So why do blind CPU limits hurt?

- They cap **bursts**, and web services are bursty: request spikes, JIT compilation at start-up, garbage collections, TLS handshakes.
- They throttle **even when the node has idle CPU** that nobody else wants.
- They interact badly with runtimes that size themselves from the CPU count (see the .NET section below).
- A CPU **request** already protects neighbours under contention: `cpu.weight` makes sure each pod gets its fair share when CPU is scarce.

The CloudCart rule, which matches what many large platforms do:

- **Always set CPU requests**, sized from measured usage (around the p90 of steady-state use).
- **Don't set CPU limits on latency-sensitive services** by default. Allow them where you need hard isolation: batch jobs on shared nodes, untrusted or multi-tenant workloads, or where a namespace's cost must be capped.
- **Always set memory limits**, and for important services set **memory request = memory limit**, so the scheduler reserves what the pod will really use.

> **Watch out!** Removing CPU limits means those pods are **Burstable**, not Guaranteed, because Guaranteed needs limits equal to requests for both resources. That's usually the right trade. If you truly need Guaranteed (for example, to use the static CPU manager policy for pinned cores), set CPU limits equal to requests in **whole cores** and size them for peak.

**In plain English:** a CPU limit isn't a speed limit; it's an allowance that refills every tenth of a second. Spend it fast and you sit still until the refill.

**The everyday analogy:** a canteen card topped up with 50 ms of food every 100 ms. Eight hungry people share one card. They clear it in a few bites, then everyone waits at the till until the next top-up, however empty the canteen is.

> **Boundary check:** removing CPU limits removes throttling, not contention. On a node where every pod is busy, each gets its `cpu.weight` share and no more, so accurate requests matter more once limits are gone.

> **Mini-challenge:** `checkout-api` is given a CPU limit of 2 instead of 500m. Eight thread-pool threads still wake together. How long can they run before throttling, and how long is the freeze?
>
> <details><summary>Answer</summary>
>
> A limit of 2 is 200 ms of quota per 100 ms period. Eight busy threads spend it in 25 ms, then freeze for 75 ms. Better, but the same shape.
>
> </details>

### OOMKilled: what the kernel sees

Memory limits are enforced on the container's **working set**: memory the kernel can't easily reclaim. That includes much more than "the heap":

- The managed heap (.NET GC heap, V8 heap in Node.js).
- Native allocations: the runtime itself, native libraries, SQL client and TLS buffers, compression.
- Thread stacks.
- Memory-mapped files and some page cache that counts against the cgroup.

So an app whose GC heap is well under the limit can still be OOMKilled, because the **process** total crossed `memory.max`. When it does, the kernel picks a process in the cgroup and sends `SIGKILL`. There's no graceful shutdown, no `finally` block, no log line. The only evidence is the container's `lastState` and the kernel's OOM message on the node.

**In plain English:** the memory limit covers everything the container's processes hold, not only the part your language runtime manages. Cross it and the kernel ends the process on the spot.

**The everyday analogy:** a bank account with a hard overdraft limit and no letters. The moment the balance crosses the line, the account is closed. No warning, no chance to move money.

**Edge cases and exceptions:**

- **`emptyDir` with `medium: Memory`** is a RAM disk, and every byte written to it counts against the container's memory limit. A "temporary file" can OOMKill the app.
- **More than one process.** If the container runs a helper process, the kernel may kill that instead of the app, and the container carries on with a missing piece.

### In-place pod resize: changing resources without a restart

Until recently, changing a pod's requests or limits meant replacing the pod. **In-place pod resize** went **GA in Kubernetes 1.35**, so on AKS 1.35 and later you can change a running container's CPU and memory by patching the pod's **`resize` subresource**.

How it behaves:

- Each container declares a **`resizePolicy`** per resource: `NotRequired` (apply without a restart, the default) or `RestartContainer` (restart just that container to apply it).
- The kubelet checks whether the node has room. If not, the resize waits, and the pod reports that through its status conditions (pending or in progress). The exact condition names are in the docs.
- The QoS class can't change through a resize.
- Decreasing a memory limit below current usage is refused or deferred rather than causing an OOM kill; the rules here have been refined across releases, so check the current docs.
- **Pod-level** resources (a budget for the whole pod rather than per container) can also be resized in place; that's **Beta in 1.36**.

Where it shines:

- **Start-up boost.** Give a .NET or Java service extra CPU while it JIT-compiles and warms up, then shrink it. This is the clearest win for CloudCart's slow-starting services.
- **The Vertical Pod Autoscaler**, which can apply its recommendations in place instead of evicting pods. The AKS VPA add-on is v1.7.1 on 1.37; its in-place update mode and status are covered in [Chapter 9](#k8s-autoscaling).
- **Fixing a production incident** at midnight without a rollout.

> **Watch out!** Resizing memory in place only helps if the **runtime notices**. .NET computes its GC heap hard limit from the container's memory limit **at start-up**. Raise the limit in place and the GC keeps using the old ceiling, unless the app calls `GC.RefreshMemoryLimit()` (available from .NET 8; check the current docs). For .NET containers, either set `resizePolicy` for memory to `RestartContainer`, or build the refresh into the app.

**In plain English:** you can now give a running container more or less CPU and memory without replacing the pod, as long as the node has room and the app can use the change.

> **Boundary check:** a resize can't move a pod. If its node is full, the request waits; the scheduler won't migrate the pod to a bigger node for you. And it never changes the QoS class, so a Burstable pod stays Burstable however you resize it.

### .NET in containers: GC settings that matter

Most of CloudCart's 30 services are .NET. Modern .NET is container-aware, but it still makes decisions from what the container reports, and some defaults surprise people.

**What .NET reads from the container:**

- **Memory limit.** When a memory limit is set, the GC sets a **heap hard limit** of **75% of the container limit** by default. The other 25% is meant for native memory, stacks and the runtime. Allocations past the heap limit throw `OutOfMemoryException` (catchable and logged) instead of a silent kernel kill, *if* the heap is what grows.
- **CPU limit.** `Environment.ProcessorCount` follows the CPU limit, rounded up. That count sizes the thread pool and, with Server GC, the number of GC heaps. **With no CPU limit, .NET sees every core on the node**, so a pod requesting 250m on a 16-core node thinks it has 16 processors.

**Server GC vs Workstation GC.** ASP.NET Core apps use **Server GC** by default: one heap and one GC thread per logical processor, tuned for throughput. On a big node with no CPU limit that means 16 heaps, each with its own allocation budget, which costs real memory. Since **.NET 9**, Server GC enables **DATAS** (Dynamic Adaptation To Application Sizes) by default, which starts with fewer heaps and adapts heap count to the load. That makes .NET 9 and later far friendlier to small containers. Services still on .NET 8 don't get it by default.

**The settings CloudCart's template now sets**, as environment variables:

| Setting | Value in the template | Why |
|---|---|---|
| `DOTNET_PROCESSOR_COUNT` | Matches the CPU request rounded up, for example `2` | Without a CPU limit, stops .NET sizing itself for the whole node |
| `DOTNET_GCHeapHardLimitPercent` | `0x46` (70%) for services with heavy native use | Leaves more room for native memory. **GC config values in environment variables are hexadecimal.** |
| `DOTNET_GCConserveMemory` | `0` by default, raised for memory-tight services | Trades CPU for a smaller heap by compacting more |
| `DOTNET_gcServer` | Left at the default; set `0` for tiny sidecar-like services | Workstation GC uses far less memory for small apps |

> **Watch out!** `DOTNET_GCHeapHardLimitPercent=70` doesn't mean 70%. It's read as hex: `0x70` is 112, an invalid percentage. Write `0x46` for 70% or `0x4B` for 75%. This catches almost everyone once.

**What Bhaskar's service actually needed:**

```mermaid
pie title basket-api memory at midnight, illustrative, MiB
  "GC heap, promotion cache" : 290
  "GC heap, everything else" : 95
  "Native: SQL client, TLS, gRPC buffers" : 70
  "Thread stacks" : 30
  "Runtime, JIT code, loaded assemblies" : 45
```

*About 530 MiB in total against a 512 MiB limit. The heap alone was under its own 384 MiB ceiling, so the GC never threw; the process total crossed `memory.max` and the kernel killed it.*

The fix had three parts, and only one was in Bhaskar's code:

1. **Bound the cache.** `MemoryCache` with a `SizeLimit` and a size per entry, plus a metric for entries and evictions. Bhaskar shipped that on Thursday morning.
2. **Measure, then size.** Two weeks of the container memory working-set metric showed a p99 of 610 MiB at the midnight reload. The template now gives `basket-api` **request = limit = 1 GiB** of memory.
3. **Alert before the kill.** An alert at 85% of the memory limit, sustained for 5 minutes, sends a warning to the owning squad, not to the on-call SRE. The full alerting design belongs to the [Observability and SRE track](#sre-story).

**In plain English:** .NET reads the container's limits at start-up and sizes its heap and thread pool from them. Give it wrong or missing numbers and it plans for a machine it doesn't have.

**The everyday analogy:** a household budget. By default .NET spends up to 75% of the income on groceries (the heap) and leaves 25% for bills (native memory). If the bills run over, the bank closes the account even though the grocery budget was never exceeded. That was Bhaskar's midnight.

> **Mini-challenge:** a team removes the CPU limit from a .NET 8 service on a 16-core node but forgets `DOTNET_PROCESSOR_COUNT`. Its memory limit is 512 MiB. What two things go wrong?
>
> <details><summary>Answer</summary>
>
> .NET sees 16 processors. Server GC creates 16 heaps (no DATAS by default on .NET 8), which eats memory against a small limit, and the thread pool sizes itself for 16 cores. Set `DOTNET_PROCESSOR_COUNT` to match the request, or move to .NET 9+ for DATAS.
>
> </details>

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Startup probes** for anything that takes more than a few seconds to boot: .NET services with heavy start-up, anything that warms a cache or loads a model.
- **Readiness probes** on every pod that receives traffic. A pod without one is considered ready the moment its process starts.
- **Liveness probes** only where a restart genuinely fixes a known failure mode (deadlock, a wedged event loop). A liveness probe is optional; a wrong one is worse than none.
- **Native sidecars** for any helper that must start before the app or outlive it at shutdown: mesh proxies, telemetry agents, log shippers, and any sidecar inside a `Job`.
- **preStop sleep plus graceful shutdown** on every service behind a Service, an ingress or a gateway.
- **PDBs** on every service with two or more replicas that customers or other services depend on.
- **In-place resize** for start-up CPU boosts and for VPA on long-lived pods, on AKS 1.35 and later.

### When NOT to use it

- **Don't** use a liveness probe to check databases, caches, queues or downstream services. Ever.
- **Don't** run schema migrations in init containers of a multi-replica Deployment. Use a `Job` or a pipeline step that runs once.
- **Don't** set `maxUnavailable: 0` on a PDB, or `minAvailable` equal to the replica count. You've written "never drain this node".
- **Don't** copy one set of requests and limits into every service. That's exactly what OOMKilled `basket-api`.
- **Don't** set CPU limits by reflex on latency-sensitive services. Set accurate requests and decide on limits deliberately.
- **Don't** use the `Recreate` strategy for anything customer-facing unless two versions truly can't coexist.
- **Don't** rely on in-place memory resize for runtimes that size themselves at start-up, unless the runtime is told to refresh.

### Hard boundaries and costs

| Boundary | Number or rule |
|---|---|
| Default grace period | 30 s, including the preStop hook; then `SIGKILL` |
| Probe defaults | period 10 s, timeout 1 s, failure threshold 3 |
| CrashLoopBackOff | 10 s doubling to a 5-minute cap; resets after 10 minutes of clean running |
| CFS period | 100 ms; quota = CPU limit × 100 ms |
| .NET default heap hard limit | 75% of the container memory limit |
| Rolling update rounding | maxSurge rounds up, maxUnavailable rounds down; both can't be 0 |
| progressDeadlineSeconds | 600 s by default; failure is reported, not rolled back |
| Native sidecars | Stable since 1.33 |
| In-place pod resize | GA since 1.35; pod-level resize Beta in 1.36 |

Costs to keep in mind:

- **Surge costs capacity.** `maxSurge: 25%` needs 25% headroom in nodes, IP addresses and quota during every rollout.
- **Memory request = limit costs money.** You pay for reserved memory even when it's idle. It's still cheaper than a midnight outage for the services that matter; use Burstable memory for low-risk internal tools.
- **No CPU limits needs good requests.** Without limits, a pod with an under-sized request can still crowd neighbours on a busy node until contention kicks in. Requests have to be measured and reviewed, which is a process cost.
- **Longer grace periods slow drains.** A 45-second grace period across 200 pods makes a node drain take longer. That's fine; a fast drain that drops traffic isn't.

## AKS vs Azure Container Apps lens

Azure Container Apps runs on Kubernetes underneath, but it hides most of this chapter. Whether that's a gift or a cage depends on the team. The basic compute comparison is in [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) and [4. Azure Kubernetes Service (AKS): owning the building](#services-compute/h-4-azure-kubernetes-service-aks-owning-the-building); here's the lifecycle view.

| Lifecycle concern | AKS: you own | ACA: the platform owns |
|---|---|---|
| Pods and containers | Full pod spec | **Replicas** of a **revision**; containers, init containers and sidecars are supported |
| Probes | All three, every field | Startup, liveness and readiness, with a subset of fields; ACA applies default probes in some configurations, so check the current docs |
| Rollouts | maxSurge, maxUnavailable, minReadySeconds, Argo Rollouts | **Revisions** with traffic splitting by percentage; single or multiple revision mode |
| Termination | preStop, grace period, sidecar ordering, ingress timing | A configurable termination grace period; the platform's ingress (Envoy) handles drain timing |
| Disruptions | PDBs, node surge, drain timeouts | Platform maintenance is managed for you; no PDBs |
| Resources | Any requests and limits, QoS by design, in-place resize | Fixed CPU and memory combinations per container on the Consumption profile; dedicated workload profiles give more room |
| Runtime tuning | Everything: `DOTNET_*` variables, node sizes, CPU manager | The same environment variables, but no control over node sizes on Consumption |

```mermaid
quadrantChart
  title Lifecycle control vs operational effort
  x-axis Low operational effort --> High operational effort
  y-axis Low lifecycle control --> High lifecycle control
  quadrant-1 Full control, full responsibility
  quadrant-2 Sweet spot if it fits
  quadrant-3 Managed and simple
  quadrant-4 Avoid
  ACA Consumption: [0.15, 0.25]
  ACA dedicated profiles: [0.3, 0.42]
  AKS Automatic: [0.5, 0.68]
  AKS Standard tier: [0.78, 0.9]
  AKS with no template: [0.85, 0.35]
```

*AKS Automatic sits in the middle: Kubernetes control with many of the defaults chosen for you. AKS with no shared template is the worst corner: all of the effort and, in practice, little of the control.*

What you **gain** on ACA: nobody on the loyalty squad has to know what `maxUnavailable` rounds to, revisions give blue-green and canary with a slider, and platform maintenance doesn't need PDBs. What you **lose**: fine control of probe semantics, termination ordering and resources, and the ability to fix a CFS throttling problem by changing how limits are set. A team that has never been burnt by any of this chapter's four crises will be happier on ACA. Mahesh Ranganathan's month-10 debate weighs exactly that, in [Chapter 11](#k8s-aks-vs-aca).

## Production YAML and commands

This is the lifecycle-aware template CloudCart ships at the end of month 2, shown for `basket-api`. Every service now starts from it and changes the numbers, not the shape. Identity (Workload ID) and network policy are added in [Chapter 8](#k8s-security), and the HPA in [Chapter 9](#k8s-autoscaling).

### 1. The Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: basket-api
  namespace: basket
  labels:
    app.kubernetes.io/name: basket-api
    app.kubernetes.io/part-of: cloudcart
spec:
  replicas: 6
  revisionHistoryLimit: 5            # enough history for rollback, not clutter
  progressDeadlineSeconds: 300       # the pipeline fails the rollout after 5 minutes stuck
  minReadySeconds: 10                # a new pod must stay Ready 10 s to count as available
  selector:
    matchLabels:
      app.kubernetes.io/name: basket-api
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 25%                  # 6 replicas: up to 2 extra pods (rounds up)
      maxUnavailable: 0              # never below 6 available during a rollout
  template:
    metadata:
      labels:
        app.kubernetes.io/name: basket-api
        app.kubernetes.io/part-of: cloudcart
    spec:
      terminationGracePeriodSeconds: 45   # 10 s preStop + up to 25 s drain + sidecar flush + margin
      automountServiceAccountToken: false # Chapter 8 adds Workload ID where it is needed
      priorityClassName: cloudcart-critical
      nodeSelector:
        agentpool: apps
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: DoNotSchedule      # spread across the three UK South zones
          labelSelector:
            matchLabels:
              app.kubernetes.io/name: basket-api
        - maxSkew: 1
          topologyKey: kubernetes.io/hostname
          whenUnsatisfiable: ScheduleAnyway     # prefer different nodes too
          labelSelector:
            matchLabels:
              app.kubernetes.io/name: basket-api
      securityContext:
        runAsNonRoot: true
        runAsUser: 1654                  # the 'app' user in chiseled .NET images
        runAsGroup: 1654
        fsGroup: 1654
        seccompProfile:
          type: RuntimeDefault
      initContainers:
        # Native sidecar: an init container with restartPolicy Always.
        # Starts before the app, keeps running, stops after the app at shutdown.
        - name: otel-agent
          image: crcloudcart.azurecr.io/platform/otel-agent:1.8.0
          restartPolicy: Always
          ports:
            - name: otlp-grpc
              containerPort: 4317
          startupProbe:                  # the app starts only after this passes
            tcpSocket:
              port: otlp-grpc
            periodSeconds: 2
            failureThreshold: 15
          resources:
            requests:
              cpu: 25m
              memory: 64Mi
            limits:
              memory: 64Mi
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
      containers:
        - name: basket-api
          image: crcloudcart.azurecr.io/basket/basket-api:1.42.0   # built on aspnet:10.0-noble-chiseled
          ports:
            - name: http
              containerPort: 8080
          env:
            - name: ASPNETCORE_HTTP_PORTS
              value: "8080"
            - name: DOTNET_PROCESSOR_COUNT     # no CPU limit, so tell .NET what it really has
              value: "2"
            - name: DOTNET_GCHeapHardLimitPercent
              value: "0x46"                    # 70 percent, written in HEX
            - name: OTEL_EXPORTER_OTLP_ENDPOINT
              value: "http://localhost:4317"   # the sidecar shares the pod's network namespace
          resources:
            requests:
              cpu: 500m                        # measured p90 of steady state
              memory: 1Gi
            limits:
              memory: 1Gi                      # request = limit for memory; no CPU limit
          resizePolicy:
            - resourceName: cpu
              restartPolicy: NotRequired       # CPU can change in place (1.35+)
            - resourceName: memory
              restartPolicy: RestartContainer  # .NET reads its heap limit at start-up
          startupProbe:
            httpGet:
              path: /healthz/startup
              port: http
            periodSeconds: 5
            failureThreshold: 24               # up to 120 s to boot, then liveness takes over
          readinessProbe:
            httpGet:
              path: /healthz/ready             # warm-up done and not draining; no shared deps
              port: http
            periodSeconds: 5
            timeoutSeconds: 2
            failureThreshold: 2
          livenessProbe:
            httpGet:
              path: /healthz/live              # the process only; never the database
              port: http
            periodSeconds: 10
            timeoutSeconds: 3
            failureThreshold: 3
          lifecycle:
            preStop:
              sleep:
                seconds: 10                    # built-in sleep: chiseled images have no shell
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
          volumeMounts:
            - name: tmp
              mountPath: /tmp
      volumes:
        - name: tmp
          emptyDir:
            sizeLimit: 256Mi
```

### 2. The Service and the PodDisruptionBudget

```yaml
apiVersion: v1
kind: Service
metadata:
  name: basket-api
  namespace: basket
spec:
  type: ClusterIP
  selector:
    app.kubernetes.io/name: basket-api
  ports:
    - name: http
      port: 80
      targetPort: http
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: basket-api
  namespace: basket
spec:
  maxUnavailable: 1                        # drains move one pod at a time
  unhealthyPodEvictionPolicy: AlwaysAllow  # a crash-looping pod can't block an upgrade
  selector:
    matchLabels:
      app.kubernetes.io/name: basket-api
```

### 3. Namespace guardrails: defaults so nobody ships nothing

```yaml
apiVersion: v1
kind: LimitRange
metadata:
  name: defaults
  namespace: basket
spec:
  limits:
    - type: Container
      defaultRequest:          # applied when a container sets no request
        cpu: 100m
        memory: 256Mi
      default:                 # applied when a container sets no limit
        memory: 256Mi          # note: no default CPU limit, on purpose
      max:
        memory: 4Gi
---
apiVersion: v1
kind: ResourceQuota
metadata:
  name: basket-quota
  namespace: basket
spec:
  hard:
    requests.cpu: "12"
    requests.memory: 24Gi
    limits.memory: 24Gi
    pods: "60"
```

### 4. Migrations as a Job, not an init container

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: basket-db-migrate-1-42-0
  namespace: basket
spec:
  backoffLimit: 2
  activeDeadlineSeconds: 600
  ttlSecondsAfterFinished: 86400
  template:
    spec:
      restartPolicy: Never
      securityContext:
        runAsNonRoot: true
        runAsUser: 1654
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: migrate
          image: crcloudcart.azurecr.io/basket/basket-migrations:1.42.0
          resources:
            requests:
              cpu: 250m
              memory: 256Mi
            limits:
              memory: 256Mi
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
```

The pipeline runs this Job once, waits for it with `kubectl wait --for=condition=complete`, and only then applies the Deployment.

### 5. C#: probe endpoints and graceful shutdown in ASP.NET Core

```csharp
using Microsoft.Extensions.Diagnostics.HealthChecks;

var builder = WebApplication.CreateBuilder(args);

// Give in-flight requests time to finish after SIGTERM.
// Keep it below terminationGracePeriodSeconds minus the preStop sleep.
builder.Services.Configure<HostOptions>(o => o.ShutdownTimeout = TimeSpan.FromSeconds(25));

builder.Services.AddSingleton<ShutdownState>();
builder.Services.AddHealthChecks()
    // Liveness: the process can answer. No I/O, no dependencies.
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
    // Startup and readiness: caches warmed.
    .AddCheck<WarmupCheck>("warmup", tags: ["startup", "ready"])
    // Readiness: not draining.
    .AddCheck<NotDrainingCheck>("not-draining", tags: ["ready"]);
    // Dependency checks (SQL, Redis) are registered with the tag "deps"
    // and exposed for dashboards only, never wired to a probe.

var app = builder.Build();

var state = app.Services.GetRequiredService<ShutdownState>();
app.Lifetime.ApplicationStopping.Register(() => state.Draining = true);

app.MapHealthChecks("/healthz/live", new() { Predicate = c => c.Tags.Contains("live") });
app.MapHealthChecks("/healthz/startup", new() { Predicate = c => c.Tags.Contains("startup") });
app.MapHealthChecks("/healthz/ready", new() { Predicate = c => c.Tags.Contains("ready") });

app.MapBasketEndpoints();
app.Run();

public sealed class ShutdownState { public volatile bool Draining; }

public sealed class NotDrainingCheck(ShutdownState state) : IHealthCheck
{
    public Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default) =>
        Task.FromResult(state.Draining
            ? HealthCheckResult.Unhealthy("draining")
            : HealthCheckResult.Healthy());
}
```

The pattern is described for any platform in [C#: graceful shutdown with a readiness switch](#sd-scaling/h-c-graceful-shutdown-with-a-readiness-switch). On Kubernetes the readiness switch is a second line of defence: the endpoint is already being removed when deletion starts, and the preStop sleep is what actually covers the propagation gap.

### 6. Node.js: handle SIGTERM yourself

```javascript
// Node is PID 1 here (exec-form ENTRYPOINT), so it must handle SIGTERM itself.
const server = app.listen(8080);
let draining = false;

app.get("/healthz/ready", (req, res) => res.status(draining ? 503 : 200).end());
app.get("/healthz/live", (req, res) => res.status(200).end()); // the event loop answered

process.on("SIGTERM", () => {
  draining = true;
  server.close(() => process.exit(0));          // stop accepting, finish in-flight
  server.closeIdleConnections?.();              // drop idle keep-alives (Node 18.2+)
  setTimeout(() => process.exit(1), 25_000).unref(); // hard stop before SIGKILL
});
```

### 7. Commands you'll use every week

```bash
# Rollouts
kubectl -n basket rollout status deploy/basket-api --timeout=5m
kubectl -n basket rollout history deploy/basket-api
kubectl -n basket rollout undo deploy/basket-api --to-revision=41
kubectl -n basket get rs -l app.kubernetes.io/name=basket-api   # old and new ReplicaSets

# Why is this pod unhappy?
kubectl -n basket get pods -o wide
kubectl -n basket describe pod basket-api-7d9f8c6b5-x2k4q        # events, probe failures, last state
kubectl -n basket get pod basket-api-7d9f8c6b5-x2k4q \
  -o jsonpath='{.status.containerStatuses[*].lastState.terminated}'
kubectl -n basket logs basket-api-7d9f8c6b5-x2k4q -c basket-api --previous   # logs of the run that died
kubectl -n basket get events --sort-by=.lastTimestamp | tail -30
kubectl -n basket top pods --containers

# QoS class of every pod in a namespace
kubectl -n basket get pods -o custom-columns=NAME:.metadata.name,QOS:.status.qosClass

# Debug a chiseled (shell-less) container with an ephemeral debug container
kubectl -n basket debug -it basket-api-7d9f8c6b5-x2k4q \
  --image=crcloudcart.azurecr.io/platform/debug-tools:1.0 --target=basket-api

# In-place resize (Kubernetes 1.35+; needs a recent kubectl)
kubectl -n basket patch pod basket-api-7d9f8c6b5-x2k4q --subresource resize --patch \
  '{"spec":{"containers":[{"name":"basket-api","resources":{"requests":{"cpu":"1"}}}]}}'

# Endpoint state during a rollout: watch pods leave the slice
kubectl -n basket get endpointslices -l kubernetes.io/service-name=basket-api -w

# PDBs that would block a drain (ALLOWED DISRUPTIONS = 0)
kubectl get pdb -A

# AKS: surge and drain settings for the apps pool (check current CLI flags)
az aks nodepool update -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  -n apps --max-surge 33% --drain-timeout 45
az aks nodepool upgrade -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  -n apps --kubernetes-version 1.36
```

### Production checklist

- [ ] Every container sets **CPU and memory requests**, sized from measured usage, not copied.
- [ ] Every container sets a **memory limit**; important services set memory request = limit.
- [ ] **CPU limits** are a deliberate choice per service, not a template default; throttling is on a dashboard.
- [ ] .NET services set `DOTNET_PROCESSOR_COUNT` when they have no CPU limit, and any GC percentages are written in **hex**.
- [ ] **Startup probe** for anything that boots in more than a few seconds.
- [ ] **Readiness probe** on every pod that receives traffic; it reflects warm-up and draining, not shared dependencies.
- [ ] **Liveness probe** checks only the process, with timeouts of 2–3 s, or is omitted.
- [ ] **preStop sleep** of 5–15 s (built-in `sleep` action for shell-less images) and a graceful `SIGTERM` handler.
- [ ] **terminationGracePeriodSeconds** ≥ preStop + drain + sidecar flush + margin.
- [ ] The app is **PID 1** through an exec-form entrypoint, or runs under a minimal init.
- [ ] Helpers that must start first or stop last are **native sidecars**.
- [ ] No migrations in init containers; migrations run once as a **Job**.
- [ ] Rolling update: `maxUnavailable: 0` and a sensible `maxSurge` for customer-facing services; `minReadySeconds` set.
- [ ] Every multi-replica service has a **PDB** with a non-zero budget and `unhealthyPodEvictionPolicy: AlwaysAllow`.
- [ ] Replicas are **spread across zones** with topology spread constraints.
- [ ] Each namespace has a **LimitRange** and a **ResourceQuota**.
- [ ] Alerts fire on memory working set near the limit, on restarts, and on CPU throttling, routed to the owning squad.

## War stories

> **War story:** *The readiness probe that took down checkout.* A team followed the advice "readiness should check dependencies" literally and pointed `checkout-api`'s readiness probe at the payment provider's status endpoint. One afternoon the provider's status page slowed to 3 seconds while payments themselves still worked. Every checkout pod went unready within 15 seconds, the Service had zero endpoints, and customers got connection errors instead of a working checkout. **Lesson:** readiness is about whether **this pod** can serve. A shared dependency that every pod sees the same way is a job for timeouts, circuit breakers and alerts, not for the kubelet.

> **War story:** *Exit 137 at exactly 30 seconds.* A Node.js service took exactly 30 seconds to stop on every rollout and always ended with exit 137. Memory was fine. The Dockerfile used `CMD npm start`, so PID 1 was `npm`, which started `node` as a child and didn't forward `SIGTERM`. The app never heard it, kept serving until the grace period ran out, and died by `SIGKILL`, dropping in-flight requests. **Lesson:** exit 137 with reason `Error` and a stop time equal to the grace period means "the signal never arrived". Make the app PID 1 with an exec-form entrypoint.

## Interview corner

**Q1. What's the difference between liveness, readiness and startup probes, and what should each check?**

Readiness decides traffic: failing removes the pod from Service endpoints without restarting it, so it should reflect whether this pod can serve now (warmed up, not draining, not overloaded). Liveness decides restarts: failing makes the kubelet kill the container, so it should check only whether the process itself is wedged, never a database or a downstream service, because a shared dependency failure would restart every pod at once and cause a CrashLoopBackOff storm. Startup protects slow starters: until it passes, the other two don't run, so you can allow a long boot without a permanently slow liveness check. More in [Interview bank · Tier 1](#k8s-interview-tier1).

**Q2. Why do users see 502s during a rolling update even though readiness probes pass?**

Because deletion starts two things in parallel: the kubelet sends SIGTERM (after any preStop hook), and the EndpointSlice controller removes the pod, which kube-proxy on every node and the ingress controller then pick up a few seconds later. If the app stops listening on SIGTERM straight away, requests routed during that propagation window hit a dead pod. The fix is a preStop sleep long enough to cover propagation, a graceful drain on SIGTERM that also closes keep-alive connections, and a terminationGracePeriodSeconds that covers both. The longer forensic version is in [Interview bank · Tier 3](#k8s-interview-tier3).

**Q3. A pod shows OOMKilled with exit code 137, but the .NET GC heap was only 380 MiB of a 512 MiB limit. How?**

The memory limit applies to the whole container's working set, not the managed heap. Native memory (client buffers, TLS, the runtime and JIT code), thread stacks and some page cache all count. .NET's default heap hard limit is 75% of the container limit precisely to leave room for that, but if native use is high, the process crosses `memory.max` and the kernel kills it with SIGKILL before the GC ever throws. Measure the working set, set memory request = limit from real data, bound caches, and consider a lower heap percentage (written in hex) for native-heavy services.

**Q4. Should you set CPU limits?**

Set CPU requests always; they drive scheduling and give fair shares under contention through cgroup weights. CPU limits are enforced by CFS quota in 100 ms periods, so a multi-threaded service can use its quota in a few milliseconds and be frozen for the rest of the period, which shows up as p99 latency at low average CPU. I leave them off latency-sensitive services by default, and use them for batch jobs, multi-tenant or untrusted workloads and cost caps. Without a limit, .NET sizes itself from the node's cores, so I set `DOTNET_PROCESSOR_COUNT`.

## Check your understanding

1. **Recall:** what are the defaults for a probe's period, timeout and failure threshold?

<details><summary>Answer</summary>

10 seconds, 1 second and 3. The 1-second timeout is the one that bites.

</details>

2. **What happens if** a liveness probe checks Redis and Redis fails over for 30 seconds?

<details><summary>Answer</summary>

Every pod that checks Redis fails liveness at the same time and is restarted together, adding cold starts and a reconnect storm to the outage. Keep shared dependencies out of liveness.

</details>

3. **Recall:** `checkout-api` has 10 replicas with the default rolling update. What are the most pods that can exist and the fewest available?

<details><summary>Answer</summary>

13 and 8: maxSurge rounds 2.5 up to 3, maxUnavailable rounds 2.5 down to 2.

</details>

4. **What happens if** a container exits with code 137 and reason `Error` exactly at the grace period?

<details><summary>Answer</summary>

`SIGTERM` was never handled, often because PID 1 was a shell or `npm` that didn't forward it, so the kubelet sent `SIGKILL` at the deadline. Make the app PID 1.

</details>

5. **Which would you choose** for a latency-sensitive API: a CPU limit equal to its request, or an accurate request and no CPU limit?

<details><summary>Answer</summary>

An accurate request and no limit, plus `DOTNET_PROCESSOR_COUNT` for .NET. Limits throttle bursts even on an idle node; requests already protect neighbours under contention.

</details>

6. **What happens if** a PDB says `minAvailable: 2` for a two-replica Deployment and the node pool is upgraded?

<details><summary>Answer</summary>

Every eviction is refused, the drain can't finish, and the upgrade stalls or fails on that node after its drain timeout. Use `maxUnavailable: 1` and at least two replicas.

</details>

## Key takeaways

1. **The pod is the unit**: one IP, shared volumes, one lifecycle. Scaling means more pods, never more containers in a pod.
2. **Liveness checks the process, never its dependencies.** A liveness probe on a shared database is a cluster-wide restart button.
3. **Readiness is the traffic gate**, and should describe this pod's fitness: warm-up, draining, overload.
4. **Rolling updates are arithmetic**: maxSurge rounds up, maxUnavailable rounds down. `maxUnavailable: 0` keeps capacity, if you have room for the surge.
5. **Termination is a race**: SIGTERM and endpoint removal happen in parallel, and PDBs pace drains. A preStop sleep, a graceful drain and an honest grace period end the rollout 502s.
6. **Native sidecars (stable since 1.33)** fix start and stop ordering. **In-place resize (GA since 1.35)** changes resources without a new pod, but runtimes must notice.
7. **Requests are reservations; limits are ceilings.** Memory over the limit kills (exit 137); CPU over the limit throttles. Measure first, then size.
8. **.NET is container-aware, not container-psychic**: set `DOTNET_PROCESSOR_COUNT` without CPU limits, write GC percentages in hex, and prefer .NET 9+ for DATAS.

## Sources

- Kubernetes docs: [Pods](https://kubernetes.io/docs/concepts/workloads/pods/), [Pod lifecycle](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/) and [Init containers](https://kubernetes.io/docs/concepts/workloads/pods/init-containers/)
- Kubernetes docs: [Sidecar containers](https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/) and the [Kubernetes v1.33 release blog](https://kubernetes.io/blog/2025/04/23/kubernetes-v1-33-release/)
- Kubernetes docs: [Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) and [ReplicaSet](https://kubernetes.io/docs/concepts/workloads/controllers/replicaset/)
- Kubernetes docs: [Configure liveness, readiness and startup probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- Kubernetes docs: [Container lifecycle hooks](https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/) and [Termination of pods](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination)
- Kubernetes docs: [Disruptions](https://kubernetes.io/docs/concepts/workloads/pods/disruptions/) and [Specifying a disruption budget](https://kubernetes.io/docs/tasks/run-application/configure-pdb/)
- Kubernetes docs: [Resource management for pods and containers](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/), [Pod quality of service classes](https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/) and [Node-pressure eviction](https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/)
- Kubernetes blog: [In-place pod resize GA in v1.35](https://kubernetes.io/blog/2025/12/19/kubernetes-v1-35-in-place-pod-resize-ga) and [Pod-level resources in-place resize Beta in v1.36](https://kubernetes.io/blog/2026/04/30/kubernetes-v1-36-inplace-pod-level-resources-beta/)
- Kubernetes: [Releases](https://kubernetes.io/releases/)
- Linux kernel docs: [Control Group v2](https://docs.kernel.org/admin-guide/cgroup-v2.html) and [CFS bandwidth control](https://docs.kernel.org/scheduler/sched-bwc.html)
- Microsoft Learn: [Supported Kubernetes versions in AKS](https://learn.microsoft.com/azure/aks/supported-kubernetes-versions) and [Upgrade options for AKS clusters](https://learn.microsoft.com/azure/aks/upgrade-cluster)
- Microsoft Learn: [Resource management best practices for AKS](https://learn.microsoft.com/azure/aks/developer-best-practices-resource-management) and [Node pool resource reservations](https://learn.microsoft.com/azure/aks/node-resource-reservations)
- Microsoft Learn: [Runtime configuration options for garbage collection](https://learn.microsoft.com/dotnet/core/runtime-config/garbage-collector) and [Health checks in ASP.NET Core](https://learn.microsoft.com/aspnet/core/host-and-deploy/health-checks)
- Microsoft Learn: [.NET 10 default container images use Ubuntu](https://learn.microsoft.com/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu)
- Microsoft Learn: [Health probes in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/health-probes) and [Revisions in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/revisions)
- AKS engineering blog: [blog.aks.azure.com](https://blog.aks.azure.com/)
