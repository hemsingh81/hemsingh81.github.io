---
title: Chapter 3 · Pods, deployments and pod lifecycle mastery
track: Kubernetes and AKS
date: 2026-12-02
summary: Why Kubernetes schedules the pod and not the container. How init containers and native sidecars start and stop. What pod phases and container states really mean. How a Deployment rolls out with maxSurge and maxUnavailable. Why a liveness probe that checks the database can restart a whole cluster. How a timing race during shutdown drops connections and how a preStop sleep fixes it. How requests, limits, QoS classes, CFS throttling, OOMKilled, in-place resize and .NET GC settings decide whether a pod survives midnight.
---

The database was away for twenty seconds. The shop was away for 23 minutes, although every service knew how to try again. After this chapter, you can decide how a pod starts, how it proves that it's healthy, how it is replaced and how it stops.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a pod is and how a Deployment manages it.
- Choose the right check for startup, readiness and liveness probes.
- Stop rollouts from dropping user requests.
- Set CPU and memory requests and limits.
- Find why a pod was killed or restarted.

## In short

A **pod** is the smallest thing Kubernetes runs. It isn't a container. It is a small group of containers that share one network identity and one set of volumes. They are scheduled together, started together and killed together. Almost every problem with a service on Kubernetes is in the **lifecycle** (life story) of its pod:

- how it starts;
- how Kubernetes decides it is healthy;
- how it is replaced during a rollout (release of a new version);
- how it is told to stop;
- how much CPU and memory it may use.

This chapter is about four things that control that lifecycle:

1. **Probes** (health checks). A **startup probe** gives a slow app time to start. A **readiness probe** decides whether a pod gets traffic. A **liveness probe** decides whether the kubelet (the agent on each node) should kill and restart it. Don't mix them up. If liveness checks a shared database, a two-second database problem restarts every pod you own.
2. **Rollouts.** A **Deployment** manages **ReplicaSets** (groups of identical pods). A rolling update swaps old pods for new ones, controlled by two numbers. **maxSurge** is how many extra pods you may add. **maxUnavailable** is how many you may lose. If you get the maths right, you never have less capacity than you need.
3. **Termination** (shutdown). When a pod is deleted, Kubernetes does two things **at the same time, not one after the other**. It sends `SIGTERM` (a polite "stop" signal) and removes the pod from load balancing. The removal takes a few seconds to reach every node and every ingress proxy (front door for traffic). If the app exits at once, late requests reach a dead pod. A short **preStop sleep** and a correct **terminationGracePeriodSeconds** (time allowed to stop) close that gap.
4. **Resources.** **Requests** are what the scheduler reserves for you. **Limits** are what the kernel (the core of the OS) enforces. Using more memory than the limit means an instant kill (**OOMKilled**, exit code **137**). Using more CPU than the limit means **throttling** (being paused). That looks like unexplained slow requests (high p99 latency), not like an error.

Key facts to remember:

- **Native sidecar containers** (helper containers: an init container with `restartPolicy: Always`) have been **stable since Kubernetes 1.33**. They start before your app and stop after it.
- **In-place pod resize** has been **GA (generally available) since Kubernetes 1.35**. You can change a running container's CPU and memory without creating the pod again. Pod-level in-place resize is Beta in 1.36.
- AKS supports Kubernetes **1.35 to 1.37** today (1.34 on LTS only). So every feature in this chapter works on a supported AKS cluster, except in-place resize on 1.34.
- The default **terminationGracePeriodSeconds is 30 seconds**. It includes the time spent in the preStop hook (a step that runs before stop).
- Exit code **137** is 128 + 9: the process was killed with `SIGKILL` (a forced stop). The reason field tells you whether the kernel's OOM (out of memory) killer did it.

> 🔗 **Deep dive:** these pages give related basics:
> - health checks in [Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness);
> - rolling updates as a release method in [Strategy 2: Rolling update](#services-deployments/h-strategy-2-rolling-update);
> - clean shutdown when you scale in [Graceful shutdown: leaving without slamming the door](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door).
>
> This chapter goes deeper: what the kubelet, the endpoint controller, kube-proxy and the Linux kernel really do. [Chapter 1](#k8s-containers) explained the cgroups and namespaces used here. [Chapter 2](#k8s-control-plane) introduced the controllers and the kubelet.

## Words you need

| Word | Simple meaning |
|---|---|
| Pod | The smallest thing Kubernetes runs: one or more containers together |
| kubelet | The agent on each node that runs and checks containers |
| Probe | A health check that the kubelet runs on a container |
| Rollout | Replacing old pods with a new version, step by step |
| Sidecar | A helper container that runs next to the app |
| Init container | A set-up container that must finish before the app starts |
| SIGTERM / SIGKILL | "Please stop" / forced stop with no warning |
| Grace period | Time a pod has to stop before it is forced |
| Endpoint | The address of a pod that can receive traffic |
| Drain | Move all pods off a node before you work on it |
| Request | CPU or memory reserved for a pod |
| Limit | The most CPU or memory a container may use |
| Throttling | The kernel pauses your process because it used its CPU share |
| Eviction | The system removes a pod from a node |
| p99 latency | 99 out of 100 requests are faster than this |

## The cluster crisis

CloudCart moved its first nine services to `aks-cloudcart-prod-uks` in month 1. The cluster survived its first month after Ritu split the one node pool into `system`, `apps` and `batch` (see [Chapter 2](#k8s-control-plane)). In month 2 the services themselves start to fail.

Four separate problems arrive in the same week. For two days everyone believes they are one problem.

### Month 2, Tuesday 14:05: the database blinked

At 14:05 the Azure SQL database starts a planned failover (switch to a backup server). It serves `basket-api`, `checkout-api` and five other services. Connections drop for about twenty seconds. Every service is written to retry, so customers should hardly notice.

Instead, CloudCart is down for 23 minutes.

At 14:06 the platform team's channel fills with screenshots. The web shop shows a basket icon that keeps spinning. The mobile app says "Something went wrong".

Kiran types `kubectl get pods -A | grep -c CrashLoopBackOff` and gets **212**. The DBA (database administrator) on the call is puzzled: "The database is back. I can connect from my desk." He is right.

The database has recovered, but the pods are still failing.

Kiran, the SRE (site reliability engineer) on call, watches the pod list turn red. Every pod in seven namespaces shows `CrashLoopBackOff` (crash, wait, restart, again). The database came back at 14:05:20. The pods did not.

The cause is one line that every Deployment repeats. Every team copied CloudCart's service template. It points the **liveness probe** at `/health`.

In the template's ASP.NET Core code, `/health` runs every health check, including a SQL database query and a ping to Redis. When the database was gone, `/health` returned 503 on every pod. After three failed probes, ten seconds apart, the kubelet killed every container.

This happened in every pod of every service that used SQL.

The restarts made everything worse:

- Every restarted .NET container had to start cold: compile code (JIT), load configuration, open connection pools. That takes 20 to 40 seconds.
- Every new container opened new connections at the same moment, to a database that had just switched servers. Hundreds of pods logged in at once. This rush is called a **thundering herd**.
- Some containers failed their liveness probe again during that rush and were killed again. Each new restart waits longer: 10 seconds, then 20, then 40, up to 5 minutes. That is `CrashLoopBackOff`.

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
    14.15.00 : Kiran raises the probe threshold by hand on checkout
    14.28.00 : Last pods leave back-off and pass readiness
```

*The database was gone for twenty seconds. The probes turned it into 23 minutes of outage.*

### Month 2, Thursday 00:04: Amit's basket service is OOMKilled

Two nights later, Kiran's phone rings at 00:04. `basket-api` pods are restarting again and again. `kubectl describe pod` shows:

```text
Last State:     Terminated
  Reason:       OOMKilled
  Exit Code:    137
Restart Count:  6
```

Amit, the backend developer who owns the basket service, joins the call from bed. At midnight a job publishes the next day's promotions. `basket-api` then reloads its promotion rules into a cache in memory.

Last month that cache held 40,000 rules. Since the loyalty campaign started, it holds 310,000. The cache has no size limit.

But Amit's code isn't the whole problem. The service template gave every container the same resources, whatever it did: a **request of 128 MiB** and a **limit of 512 MiB** of memory. Nobody had measured how much memory `basket-api` really used.

It used about 420 MiB on a normal day. The limit was sized for a tiny test app. Nobody knew it was near the edge, because no alert watched it.

The midnight reload pushed it over 512 MiB. The Linux kernel killed the process at once. There was no exception, no log line and no stack trace. Only exit code 137.

In the review, Ritu says it before anyone else can: "Amit's service did exactly what the template allowed. The template is ours."

### Month 2, Friday: the p99 that made no sense

On Friday, the checkout team brings a graph to the platform stand-up (short daily meeting). `checkout-api`'s average CPU is 30% of its limit. But its p99 latency is 850 ms, and the target is 200 ms. Adding pods doesn't help.

"It uses 30% of what it may use," a developer from the checkout team says. "So why is it slow?"

"30% on average," you say. "Ask what happens inside a tenth of a second."

The template set a **CPU limit of 500m** (half a core) on every container. Half a core sounds like enough for a service that uses 150m on average. But the kernel does not check a CPU limit as an average.

It checks in **100-millisecond slices** (short time windows). In each slice, the container may use 50 ms of CPU time, across all its threads. A burst of requests can wake eight .NET threads at once.

Together they use the 50 ms in about 6 ms of real time. Then the kernel freezes the whole container for the other 94 ms. Every request that arrived in that time must wait.

The averages look quiet, but the slowest requests are very slow.

### Every rollout: 15 seconds of dropped connections

The fourth problem had existed since week 1, and everyone had learnt to live with it. Every release of any service causes about 15 seconds of `502 Bad Gateway` and connection reset errors at the ingress. The checkout team had started to release at 6 a.m. to hide it.

"Why six in the morning?" you ask.

"Because almost nobody shops then," their developer says. "I've got used to the alarm clock. My family hasn't."

The readiness probes pass. The new pods are healthy. The errors come from the **old** pods. The ingress controller keeps sending them requests for several seconds after Kubernetes told them to stop. The .NET apps stop listening almost at once when they get `SIGTERM`.

### What you write on the whiteboard

On Friday afternoon you meet at a whiteboard with Ritu, Kiran, Amit and Manoj. There are four symptoms and four causes. None of them is a bug in the application code:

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

*Every symptom comes from the shared template. Fix the template once and 30 services get the fix.*

The rest of this chapter is what you teach the team over the next two weeks, and the template you release at the end.

## Under the hood

Four symptoms stand on the whiteboard. To find the causes, follow one pod from its first second to its last.

### The pod, not the container, is the unit

Think of a pod as a **shared flat**. The people who share it are the containers.

- Each one has their own room: its own filesystem, its own processes, its own CPU and memory counting.
- They share one front door and one postal address (an IP address and its ports).
- They share one kitchen (volumes that they all mount).
- They have one rental contract: they move in and out together.

Do you want two processes to talk over `localhost`, share a temporary folder and always run on the same machine? Then put them in the same flat.

In Linux words, from [Chapter 1](#k8s-containers):

- Containers in a pod share a **network namespace** (their own private view of the network). They have one IP address, one set of ports and one loopback interface (`localhost`). Two containers in a pod can't both listen on port 8080.
- They can share an **IPC namespace** (for messages between processes). If you ask with `shareProcessNamespace: true`, they can share a **PID namespace** (process list).
- Each container keeps its own **mount namespace** (its own root filesystem from its image). It also keeps its own **cgroup** (resource box) for CPU and memory limits, inside the pod's cgroup.
- Volumes declared on the pod can be mounted into any of its containers.

Containers come and go, so who owns the shared network namespace? A tiny **pause container** (sometimes called the sandbox). The container runtime starts it first.

The CNI plugin (network set-up) gives its network namespace an IP address. Then every real container joins that namespace. The pause container only sleeps and keeps the namespace open.

So your app container can crash and restart, and the pod keeps its IP address.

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

*One IP, one set of ports and shared volumes, but separate filesystems and separate resource limits.*

Why does Kubernetes add this extra layer instead of scheduling containers directly?

1. **Running together.** Some processes must run on the same machine: an app and the agent that reads its log files, or an app and a local proxy. The pod promises that they always go to the same place.
2. **A stable network identity.** The IP belongs to the pod, not the container. So restarts inside the pod don't change addresses that other parts have saved.
3. **One lifecycle for health and traffic.** Readiness is worked out for the whole **pod**: a pod is `Ready` only when every container in it is ready. Load balancing sends traffic to pods, never to single containers.
4. **Replace the whole thing.** You never change a pod's image while it runs. A Deployment replaces whole pods, so rollouts and rollbacks are predictable.

> **Aha!** "One container per pod" is the normal case, but the pod is still there. Someone may ask "why can't I run two copies of my app in one pod?". The answer: a pod is one instance. Two copies means two pods, so the scheduler can put them on different nodes and zones.

**In plain English:** Kubernetes never runs a container alone. It runs a pod: a wrapper with one or more containers. They must live on the same machine, share an address, and live and die together.

But people can leave a flat one at a time. Containers in a pod can only restart one at a time. They can't **leave**. You can't move one container to another node, or add a container to a running pod. To change the group you need a new pod.

#### Worked example: two flatmates, one front door

In week 3, a developer adds a metrics exporter (a tool that reports numbers) to `basket-api` as a second container. Both use port 8080 by default:

| Step | What happens |
|---|---|
| Pod starts | The pause container takes the pod IP 10.244.3.17 |
| `basket-api` starts | Binds 8080; readiness passes |
| `metrics-exporter` starts | Tries to bind 8080 in the **same** network namespace and fails: the address is already in use |
| A minute later | The exporter is in `CrashLoopBackOff`; the pod shows `1/2` ready and receives no traffic |

The fix was one line: move the exporter to port 9090. The lesson: a pod is one network identity. So its containers must agree on ports, like processes on one machine.

> **Boundary check:** the pod puts containers together, but does not separate them safely. They can reach each other on `localhost` with no network policy (firewall rule) between them, and they share volumes. Never put two workloads with different trust levels in one pod just to save a network step.

**Edge cases and exceptions:**

- **One unready container makes the whole pod unready.** A sidecar with an unreliable readiness probe takes the app out of the Service too. Give sidecars probes that check only what the app needs from them.
- **The pause container is real.** It counts towards node memory and appears in low-level tools such as `crictl ps`. Don't kill it while you debug, or the pod loses its network namespace.

> **Mini-challenge:** the checkout team wants an nginx container in front of `checkout-api` in the same pod "to add caching". They want 2 copies of nginx and 6 of the API. Why can't one Deployment do that?
>
> <details><summary>Answer</summary>
>
> A pod is one instance of the whole group. So containers in a pod always scale together: six pods means six nginx containers too. Different numbers of copies need different Deployments, with a Service between them.
>
> </details>

### From `kubectl apply` to a running pod

It helps to watch the whole chain once, because every lifecycle problem happens at one of these steps. The CI pipeline applies a new `basket-api` Deployment:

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

*Nothing is pushed to anyone. Every part watches the API server and acts on what it sees. So each step has a small delay that varies.*

Notice three things:

- The **scheduler only looks at requests**, never at real use and never at limits. A pod that requests 128 MiB is placed as if it needs 128 MiB, however much it really uses.
- **Readiness** opens the door to traffic. Until the kubelet reports `Ready`, the pod's IP is listed in the EndpointSlice (list of pod addresses) as not ready, and no traffic goes to it.
- The last step, routing, is **eventually consistent** (it becomes correct after a short time). For example, a pod can be `Ready` on its node while one proxy still doesn't know its address. That small fact causes the rollout errors you fix later in this chapter.

**In plain English:** nobody gives orders to anybody. You write your wish into the API server. Each part notices its own piece and does its job. A running pod is the result of about six small reactions.

**An everyday comparison:** orders in a restaurant.

- The waiter clips an order to a rail (the API server).
- The head chef sees the new order and picks a cooking station (the scheduler).
- The grill cook sees "station 3" and starts to cook (the kubelet).
- When the food is ready, a helper calls a waiter to carry it (the EndpointSlice controller and proxies).

#### Worked example: where the seconds go

Illustrative times for one new `basket-api` pod on a warm node (already running) with the image already saved:

| Step | Typical delay | What can make it longer |
|---|---|---|
| Deployment to ReplicaSet to Pod objects | Well under a second | A busy or throttled API server |
| Scheduling | Milliseconds | No node fits, so `Pending` |
| Sandbox and pod IP | About a second | IP allocation problems ([Chapter 4](#k8s-networking)) |
| Image pull | Zero if cached | A 1.2 GB image on a new node: minutes ([Chapter 1](#k8s-containers)) |
| Start-up until readiness passes | 10 to 40 s for a cold .NET service | JIT compiling, filling caches, a slow dependency |
| EndpointSlice update reaches every proxy | Under a second to a few seconds | Cluster size, how the proxy reloads |

> **Boundary check:** "applied" isn't "running", and "running" isn't "serving". `kubectl apply` returns as soon as the API server saves the object. Use `kubectl rollout status` or your pipeline's health check to know when the change is really live.

**Edge cases and exceptions:**

- **The scheduler only sees requests.** A pod with no requests can be put on a node that is already busy. That is half of Amit's midnight problem.
- **A pod can be assigned to a node that then dies** before the kubelet starts it. The pod becomes `Unknown` or its controller replaces it. A single pod with no controller is just lost.

### Init containers: things that must finish first

An **init container** must finish before any app container starts. If you have three, they run one at a time, in order. Each must exit with code 0 (success). If one fails, the kubelet restarts it, with growing waits, until it succeeds. Meanwhile the pod status shows `Init:`.

Good uses:

- Waiting, with a time limit, for something the app really can't start without.
- Getting or building configuration files into a shared `emptyDir` volume (temporary folder).
- Setting file permissions on a volume, so the app container doesn't need extra rights.

Risky uses:

- **Running database migrations** (changes to the database structure). Every copy runs its init container, so six pods compete to change the same schema. A rollout with 25% surge runs migrations again on every new pod. Run migrations once, as a Kubernetes `Job` or a pipeline step, before the rollout.
- **Long waits with no time limit.** An init container that waits for ever hides the real problem behind `Init:0/1`. For example, it waits all night for a database, because somebody mistyped the name.

"We run our migration in an init container," a developer from the catalog team says. "Then it's always done before the app starts."

"With six pods, it's done six times," Ritu says. "All at the same moment."

**In plain English:** init containers are set-up steps that must finish, in order, before the real app starts. If a step fails, the pod waits and retries. It does not start half-ready.

**An everyday comparison:** a pilot's check list before flight: fuel, wings, doors, in that order. Nobody starts the engines while "doors" is not ticked. A failed item means you stop and fix it.

> **Boundary check:** init containers run once each time the pod starts, not once per deployment and not once per container restart. If the pod's sandbox is created again (for example after a node reboot), they run again. So every init step must be safe to repeat.

**Edge cases and exceptions:**

- **Requests are counted as a maximum, not a total.** The scheduler reserves the larger of two numbers. One is the biggest init container request. The other is the total of the app containers' requests. Native sidecars count with the app side. A heavy init container can make a pod harder to place than the app suggests.
- **`Init:CrashLoopBackOff`** means an init container keeps failing. The app logs are empty because the app never started. Read `kubectl logs <pod> -c <init-container>`.

> **Mini-challenge:** an init container requests 1 CPU to unpack a model file. The app container requests 250m. How much CPU does the scheduler reserve for the pod? Why does this matter on a node with 900m free?
>
> <details><summary>Answer</summary>
>
> It reserves 1 CPU: the larger of the init request (1) and the app's total (250m). The pod can't go on the node with 900m free, even though it will use only 250m when running. Give init containers correct sizes, or move heavy set-up into the image build or a Job.
>
> </details>

### Native sidecars: the helper that starts first and leaves last

A **sidecar** is a helper container that runs next to the app for its whole life. Examples: a log sender, a telemetry agent (sends monitoring data), a service mesh proxy, a local cache. [Pattern: Sidecar](#dp-sidecar-ambassador/h-pattern-sidecar) covers the pattern.

For years Kubernetes had a problem: a "sidecar" was just a second normal container, and normal containers have no order:

- The app might start before its proxy, so its first outgoing calls failed. (The messaging track has a story about exactly that: [The sidecar that wasn't ready](#messaging-dapr-keda/h-the-sidecar-that-wasn-t-ready).)
- At shutdown, the proxy might get `SIGTERM` and exit before the app finished its last requests.
- A `Job` with a sidecar never finished, because the sidecar never stopped.

**Native sidecars**, stable since **Kubernetes 1.33**, fix all three. You declare the sidecar as an **init container with `restartPolicy: Always`**. The kubelet then:

1. Starts it in its place in the init order, and **doesn't wait for it to exit**. If it has a startup probe, the kubelet waits for that probe to pass before it starts the next init container. This guarantees "the proxy is up before the app starts".
2. Keeps it running for the life of the pod, and restarts it if it crashes.
3. At shutdown, stops the **app containers first**. Only then does it stop the sidecars, in the **reverse order** of declaration.
4. Ignores it when it decides whether a `Job` pod has finished.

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

*Start order: init containers, then sidecars, then the app. Stop order: the app first, then sidecars in reverse. The last monitoring data and log lines from shutdown are no longer lost.*

> **Watch out!** The sidecar's shutdown uses the pod's single **terminationGracePeriodSeconds**. Suppose the app uses 28 of the default 30 seconds to finish its requests. Then the sidecar has 2 seconds to send its data before `SIGKILL`. Plan the grace period for both.

**In plain English:** a native sidecar is a helper container. Kubernetes promises to start it before your app and stop it after your app. So the app never runs without its helper.

**An everyday comparison:** a theatre's stage crew. They arrive before the actors to set up the lights. They stay for the whole show and pack up only after the last actor leaves.

And if a crew member walks out during the show, Kubernetes quietly replaces them. The app keeps running while the sidecar restarts.

#### Worked example: the nightly Job that never finished

Before native sidecars, the nightly `basket-cleanup` Job had an `otel-agent` as a normal second container. The cleanup finished at 00:12 with exit 0. The agent has no reason to exit, so it kept running.

The Job never counted as complete, and the next night's run waited behind it. As a native sidecar, the agent is ignored for completion. The Job completes at 00:12, the kubelet stops the agent after the app, and the last data is sent.

> **Boundary check:** native sidecars fix the order, not the health of dependencies. A sidecar's startup probe can pass and the sidecar can fail later. Then the app keeps running and its calls through the sidecar fail. Give the app its own timeouts.

**Edge cases and exceptions:**

- **Sidecar requests are added to the pod's total** together with the app's, unlike normal init containers. Choose their size carefully; 25m and 64Mi across 300 pods is a lot of real capacity.
- **A slow sidecar startup probe delays every app start.** A 30-second proxy start adds 30 seconds to every rollout and every scale-out (adding pods).

> **Mini-challenge:** you declare `otel-agent` as a native sidecar but give it no startup probe. Will the app always find it listening on 4317 when the app starts?
>
> <details><summary>Answer</summary>
>
> No. Without a startup probe, the kubelet starts the sidecar and moves straight to the next container. The order is "started first", not "ready first". The startup probe is what makes the app wait.
>
> </details>

### Pod phases: the one-word summary

Every pod has a **phase**, a very rough summary of where it is in its life. There are only five:

| Phase | Meaning |
|---|---|
| `Pending` | The API server accepted it, but not all containers are running yet. It may be waiting for a node, downloading images or running init containers. |
| `Running` | Bound to a node, all containers created, at least one running or restarting. |
| `Succeeded` | All containers exited with 0 and won't restart. Normal for Jobs. |
| `Failed` | All containers have stopped and at least one failed. An **evicted** (removed) pod also has this phase. |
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

The phase hides most of the useful detail. "Running" can be a healthy pod, a pod that restarts every 40 seconds, or a pod that is alive but not ready. For detail, read the **conditions** (`PodScheduled`, `Initialized`, `ContainersReady`, `Ready`) and, most of all, the **container states**.

**In plain English:** the phase is a one-word headline. It tells you roughly where a pod is in its life. It never tells you whether it is healthy.

**An everyday comparison:** a parcel tracking page that says "Out for delivery". It is true whether the van is near your house or broken down on the road. To know more, you call the driver. In Kubernetes that means reading conditions and container states.

> **Boundary check:** don't send alerts from the phase alone. A crash-looping pod is `Running`, and a pod that has failed readiness for an hour is `Running`. Alert on restarts, on `Ready` being false, and on `Pending` for more than a few minutes.

**Edge cases and exceptions:**

- **Evicted pods stay in the list.** They stay in phase `Failed` until they are cleaned up automatically. So `kubectl get pods` can show dozens after a shortage of memory or disk. They use no resources. Read why they were evicted, then delete them.
- **An init container that keeps failing** with `restartPolicy: Always` leaves the pod `Pending`, and the status column shows `Init:CrashLoopBackOff`.

> **Mini-challenge:** during Tuesday's outage, what phase did a crash-looping `checkout-api` pod report? Which condition would have told Kiran it wasn't serving?
>
> <details><summary>Answer</summary>
>
> `Running`, because its container kept restarting inside the same pod. The `Ready` condition was `False`, so the Service had no address for that pod.
>
> </details>

### Container states: where the real story lives

Each container in a pod is in one of three states, and each state carries a **reason**:

- **Waiting**: not running yet, or waiting to restart. Reasons include `ContainerCreating`, `PodInitializing`, `ErrImagePull`, `ImagePullBackOff`, `CreateContainerConfigError` (usually a missing ConfigMap or Secret key) and `CrashLoopBackOff`.
- **Running**: started, with a `startedAt` time.
- **Terminated**: exited, with an **exit code**, a **reason** (`Completed`, `Error`, `OOMKilled`, `ContainerCannotRun`) and start and finish times.

The kubelet also keeps **lastState**: what happened to the previous run of this container. After a restart, the current state is `Running` and the proof is in `lastState.terminated`. Kiran found Amit's `OOMKilled` there.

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

*`CrashLoopBackOff` is the Waiting state between restarts. The wait starts at 10 seconds and doubles up to 5 minutes. It resets after a container has run without problems for 10 minutes. Recent releases add settings to change this wait, so check the current docs.*

Exit codes are the first clue. A code above 128 means "killed by a signal (code − 128)":

| Exit code | Meaning | Usual cause |
|---|---|---|
| 0 | Clean exit | Job finished, or the app returned from `Main` |
| 1 | Application error | Unhandled exception at start-up, bad configuration |
| 137 | 128 + 9, `SIGKILL` | **OOM killer** (reason `OOMKilled`), or the grace period ran out after `SIGTERM` |
| 139 | 128 + 11, `SIGSEGV` | Native crash, often a bad native library |
| 143 | 128 + 15, `SIGTERM` | The app exited in response to `SIGTERM`, a normal shutdown |

> **Watch out!** Exit 137 doesn't always mean out of memory. The reason may be `Error`, not `OOMKilled`. Then the kubelet probably sent `SIGKILL`, because the app didn't exit in the grace period or a liveness probe failed. Read the reason, then the events, before you add memory.

**In plain English:** each container is waiting, running or finished, and Kubernetes records why. It also keeps how the previous run ended. That is where you usually find the reason for a crash.

**An everyday comparison:** a hospital chart. The phase is "on the ward". The container state is the chart at the end of the bed: the current condition, plus a note of what happened in the night (`lastState`). Doctors read the chart, not the ward list.

#### Worked example: three pods, three diagnoses

| What `describe` shows | Diagnosis (the cause) | First step |
|---|---|---|
| `Waiting`, reason `CreateContainerConfigError` | A ConfigMap or Secret key the pod references doesn't exist | Check the key name against [Chapter 6](#k8s-secrets-config)'s objects |
| `Waiting`, reason `ImagePullBackOff` | Wrong tag, or the node can't authenticate to the registry | `kubectl describe` events, then the ACR attachment |
| `Running`, `lastState.terminated` reason `OOMKilled`, exit 137 | The previous run hit its memory limit | Read memory working set; don't just add memory |

> **Boundary check:** `lastState` holds only the **previous** run. After two more restarts, the proof of the first crash is gone. For anything that happens again and again, collect events and container restarts in Container Insights (Azure monitoring). Don't hope to catch it live.

**Edge cases and exceptions:**

- **A container that exits 0 with `restartPolicy: Always`** is restarted anyway. It ends in `CrashLoopBackOff` with reason `Completed`. A web app that returns from `Main` too early looks exactly like this.

### Deployments and ReplicaSets: the manager and the shift

You almost never create pods directly. You create a **Deployment**. It creates a **ReplicaSet**, which creates pods.

A comparison with a workplace:

- The **ReplicaSet** is a shift leader with one job: "keep exactly six of these workers at work". If one leaves, the leader hires an identical one. The leader knows nothing about change.
- The **Deployment** is the manager who handles change. When the job description (the pod template) changes, the manager starts a new shift with a new leader.
- The manager slowly moves workers from the old shift to the new one.
- The manager keeps the old shift's papers, in case they need to switch back.

How it works:

- Each ReplicaSet gets a **pod-template-hash** label (a short code worked out from the pod template). Change anything in the template and the code changes, so a new ReplicaSet is created. Examples are the image tag, an environment variable, a probe or a resource request.
- Changes outside the template (the number of replicas, the strategy) don't create a new ReplicaSet.
- Old ReplicaSets are kept, scaled to zero, up to **revisionHistoryLimit** (default 10). `kubectl rollout undo` just scales an old one up again.
- The Deployment reports progress through conditions. If a rollout makes no progress for **progressDeadlineSeconds** (default 600), it is marked as failed. Kubernetes doesn't roll back by itself. Your pipeline or GitOps tool must read that condition and act.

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

*In the middle of a rollout, two ReplicaSets own pods at once. The Deployment moves pods from one to the other within the limits for extra and missing pods.*

**In plain English:** you describe the pod you want and how many. The Deployment keeps that many running. When the description changes, it swaps old pods for new ones slowly. It keeps the old description so you can go back quickly.

But this manager keeps only the **job description** (the pod template), not the ConfigMaps, Secrets or database schema that the old pods used. Suppose someone edited a ConfigMap in place and you roll back.

The "old" pods then start with the **new** config. That is one reason [Chapter 6](#k8s-secrets-config) puts a content code in ConfigMap names.

#### Worked example: what `kubectl rollout restart` really does

It changes nothing that you would call a change. It writes a `kubectl.kubernetes.io/restartedAt` note with the current time into the pod **template**. The template hash changes. So the Deployment creates a new ReplicaSet and replaces every pod using the normal surge rules. Same image, same config, new pods, and one more version in history.

> **Boundary check:** a Deployment moves traffic by **number of pods**, not by percentage of requests. With 10 replicas, the smallest canary (test) step is "one pod in ten". It can't keep a canary at a fixed share or roll back on error rate. Argo Rollouts, in [Chapter 10](#k8s-gitops), adds this.

**Edge cases and exceptions:**

- **The selector can't be changed.** A rename of labels in `spec.selector` is rejected. You create a new Deployment and move traffic to it.
- **`replicas` in Git against an HPA (autoscaler).** Say Git says 6 and the HPA says 14. Then every sync sets the Deployment back to 6 during a traffic peak. Remove `replicas` from the manifest once an HPA owns it ([Chapter 9](#k8s-autoscaling)).

> **Mini-challenge:** in one commit, a pipeline changes `basket-api` from 6 to 8 replicas and changes `revisionHistoryLimit` from 10 to 5. How many new ReplicaSets are created?
>
> <details><summary>Answer</summary>
>
> None. Neither field is in the pod template, so the hash doesn't change. The current ReplicaSet grows to 8, and the controller deletes old ReplicaSets beyond the new history limit.
>
> </details>

### The rolling update maths: maxSurge and maxUnavailable

Two numbers control a rolling update:

- **maxSurge**: how many pods **above** the wanted number may exist during the rollout. Percentages **round up**.
- **maxUnavailable**: how many pods **below** the wanted number may be unavailable during the rollout. Percentages **round down**.

Both are 25% by default, and they can't both be zero (then nothing could ever move). "Available" means Ready for at least **minReadySeconds** (default 0).

Here is the maths for `checkout-api` with **10 replicas** and the defaults:

- maxSurge = 25% of 10 = 2.5, rounded **up** to **3**. At most 13 pods exist.
- maxUnavailable = 25% of 10 = 2.5, rounded **down** to **2**. At least 8 pods are available.

The controller then repeats these steps. It creates new pods up to the top limit of 13. It deletes old pods down to the minimum of 8. It waits for new pods to become available before it does more.

| Step | Old pods | New pods (ready) | Total | Available | What just happened |
|---|---|---|---|---|---|
| 0 | 10 | 0 (0) | 10 | 10 | Rollout starts |
| 1 | 8 | 3 (0) | 11 | 8 | +3 new (surge budget), −2 old (unavailable budget) |
| 2 | 8 | 3 (3) | 11 | 11 | The new pods pass readiness |
| 3 | 5 | 8 (3) | 13 | 8 | −3 old down to the minimum of 8, +5 new up to the limit of 13 |
| 4 | 5 | 8 (8) | 13 | 13 | The new pods pass readiness |
| 5 | 0 | 10 (8) | 10 | 8 | −5 old down to the minimum, +2 new to reach 10 |
| 6 | 0 | 10 (10) | 10 | 10 | Done; the old ReplicaSet is scaled to 0 |

(The exact order depends on how fast pods become ready. Two rules never change: total ≤ 13 and available ≥ 8.)

Amit points at step 1. "Only 8 of our 10 pods are working. We get smaller at the moment when we release?"

"With the defaults, yes," Ritu says. "Set `maxUnavailable` to 0, and we stay at 10. But then the cluster needs room for three more."

What to choose:

| Setting | Behaviour | Use it for |
|---|---|---|
| `maxSurge: 25%`, `maxUnavailable: 0` | Never goes below full capacity. Needs free room for the extra pods | APIs that customers use: `basket-api`, `checkout-api` |
| `maxSurge: 0`, `maxUnavailable: 1` | No extra pods. Capacity drops by one at a time | Little quota or few IP addresses, small internal services |
| `maxSurge: 100%`, `maxUnavailable: 0` | Starts a full new set, then removes the old one. A fast swap, like blue-green | Small, fast-starting services where speed matters |
| `Recreate` strategy | Kills all old pods, then starts new ones | Only when two versions must never run together |

> **Watch out!** `maxUnavailable: 0` with `maxSurge: 25%` needs room in the cluster for the extra pods. The node pool may be full and the autoscaler may be unable to add nodes. Or the subnet may have no free IP addresses, as [Chapter 4](#k8s-networking) shows. Then the extra pods stay `Pending` and the rollout stops until `progressDeadlineSeconds` marks it failed.

> **Mini-challenge:** `catalog-api` has 7 replicas, `maxSurge: 30%` and `maxUnavailable: 30%`. What is the largest number of pods during a rollout, and the smallest number available?
>
> <details><summary>Answer</summary>
>
> maxSurge = 30% of 7 = 2.1, rounded up to 3, so at most 10 pods. maxUnavailable = 30% of 7 = 2.1, rounded down to 2, so at least 5 available. The two round in different directions on purpose: rounding always favours keeping capacity.
>
> </details>

`minReadySeconds` is the cheapest safety setting in the spec. With `minReadySeconds: 10`, a new pod must stay Ready for 10 seconds before it counts as available. For example, a new pod passes readiness once and crashes four seconds later. It never counted, so the rollout waits.

For canaries and automatic analysis, which go further, see [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting). For Argo Rollouts on AKS, see [Chapter 10](#k8s-gitops).

**In plain English:** two numbers decide how many extra pods may exist and how many may be missing while old pods are replaced. Together they set how fast a rollout goes and how much capacity you risk.

**An everyday comparison:** changing a ship's crew at sea. `maxSurge` is the number of spare beds, so new sailors can come on board before old ones leave. `maxUnavailable` is the number of jobs that may be empty during the change. With no spare beds and no empty jobs, nobody can ever change.

> **Boundary check:** a rolling update assumes that the old and new versions can run **side by side** for minutes. Suppose version 1.42 writes a message format or database column that 1.41 can't read. Then the rollout itself causes the outage, however good the maths. First make changes work with both versions, or use `Recreate`.

**Edge cases and exceptions:**

- **One replica.** With the defaults, maxSurge rounds up to 1 and maxUnavailable rounds down to 0. So a one-pod Deployment goes up to two pods and never drops to zero. This is good, but only if there is room for the second pod.
- **An HPA scaling during a rollout.** The controller shares the change between both ReplicaSets according to their size. So a traffic peak during a rollout adds old and new pods.

### A rollout that hangs with no new pod

Sometimes a release waits and nothing looks broken. The old pods are healthy, and there is no new pod, not even a Pending one. A missing pod usually means that the request to create it was refused.

A common reason is a ResourceQuota. It is a limit on what one namespace (a team's own area) may use, such as pods, CPU or memory. A rolling update with a surge needs room for old and new pods at the same time. If the namespace is already at its limit, the extra pod is rejected. Free space on the nodes doesn't help, because the quota is a separate rule. Admission policies and security rules can refuse pods in the same way.

The message is not on a pod, because no pod exists. It is on the ReplicaSet, the object that creates the pods. These commands show it:

```bash
kubectl rollout status deployment/basket-api -n basket
kubectl describe replicaset -n basket
kubectl get events -n basket --field-selector reason=FailedCreate
kubectl describe resourcequota -n basket
```

To fix it now, raise the quota or lower the usage. For later, size each quota for the normal pods plus the surge. For illustration, three pods that need 1 CPU each, with one extra pod, need a quota of at least 4 CPU.

You can also set `maxSurge: 0` with `maxUnavailable: 1`. Then no extra room is needed, but you have fewer pods during the release.

Make the pipeline run `rollout status` with a time limit and print these events when it fails.

### Probes: three questions, three consequences

Think of a shop:

- The **startup probe** asks "has the shop finished opening for the day?" Until it says yes, nothing else is checked. It exists for slow starters.
- The **readiness probe** asks "may customers come in now?" A "no" turns the door sign to **Closed**. The pod is removed from the Service's address list, but nothing restarts. The shop owner can be busy filling shelves.
- The **liveness probe** asks "is the shop owner still awake?" A "no" calls an ambulance: the kubelet **kills the container** and restarts it.

| Probe | On failure | Checks should be | Should never check |
|---|---|---|---|
| Startup | Keeps waiting until `failureThreshold × periodSeconds`, then kills | "Has my process finished starting?" | Anything slow that isn't part of starting |
| Readiness | Pod removed from endpoints; **no restart** | "Can **this** pod serve a request right now?" Warm-up done, not shutting down, not overloaded | Shared dependencies whose failure hits every pod the same way (see below) |
| Liveness | Container **killed and restarted** | "Is this process stuck in a way that only a restart fixes?" Deadlock, stopped event loop | **Anything outside the process**: databases, caches, other services |

All three probes work the same way. Each is an `httpGet`, `tcpSocket`, `grpc` or `exec` check. The **kubelet on the node** runs it, so it doesn't go through the Service or the ingress. The fields and their defaults:

- `periodSeconds` (default 10): how often.
- `timeoutSeconds` (default **1**): how long to wait for an answer. A pause for garbage collection (memory clean-up) or a slowed CPU can easily take more than one second.
- `failureThreshold` (default 3): failures in a row before it acts.
- `successThreshold` (default 1, and must be 1 for liveness and startup).
- `initialDelaySeconds` (default 0): rarely needed now that startup probes exist.

While a startup probe exists and has not passed, liveness and readiness probes don't run. So you can give a .NET service 60 seconds to start without a 60-second liveness delay for ever. Use a `startupProbe` with `periodSeconds: 5` and `failureThreshold: 12`, and then a strict liveness probe.

**In plain English:** the kubelet regularly asks each container three different questions. The answers decide whether the pod is still starting, whether it gets traffic, and whether it should be killed.

#### Worked example: the probe budget in the CloudCart template

Every probe is a small timer. Multiply the numbers before you release it:

| Probe in the template | Setting | Worst-case time before it acts |
|---|---|---|
| Startup | 24 × 5 s | 120 s to start, then a kill |
| Readiness | 2 failures × 5 s | About 10 s from "broken" to "no new traffic", plus the time for the address list to update |
| Liveness | 3 failures × 10 s, 3 s timeout | Around 30 s of real failure before a restart |

Readiness acts fast because a false alarm costs little (traffic goes elsewhere). Liveness acts slowly because a false alarm costs a cold start.

> **Boundary check:** the kubelet checks from the node, straight to the pod. A passing probe proves the process answers locally. It says nothing about the Service, DNS, the gateway or the user's network path.

**Edge cases and exceptions:**

- **`exec` probes start a new process** every time. That uses CPU and counts against the container's limits. They fail completely on chiseled images (very small images) that have no shell or `curl`.
- **A `grpc` probe** needs the app to implement the standard gRPC health service; a gRPC app without it fails every check.
- **CPU throttling breaks probes.** A 1-second timeout is easy to miss with a 94 ms freeze plus a GC (garbage collection) pause. That is one more reason the template uses 2–3 seconds.

> **Mini-challenge:** a developer sets the liveness probe to `periodSeconds: 2`, `failureThreshold: 1`, `timeoutSeconds: 1` "so we recover fast". What will probably happen on a busy afternoon?
>
> <details><summary>Answer</summary>
>
> One slow answer (a GC pause, a throttled period, all threads busy) kills the container. Restarts add cold starts under load, which cause more slow answers. Fast liveness probes create outages. Make liveness patient and readiness quick.
>
> </details>

### Why a liveness probe that checks the database kills the whole cluster

This is Tuesday's outage, and it is the most common probe mistake in real Kubernetes systems.

A liveness probe answers a question about **one container**. When it checks a shared dependency, it answers a question about **the dependency** instead. The answer is the same for every pod at the same moment.

The kubelet doesn't know that. It sees a failed liveness probe and does the only thing it can: restart. So one failure in a shared dependency **restarts every pod that checks it, at the same time**.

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

*This is a loop. Restarts cause load, load makes probes fail, failures cause more restarts, and the growing wait makes every round longer.*

Restarting the container can't fix a database switching servers. At best it does nothing. Usually it turns a 20-second problem into a long outage, exactly as for CloudCart.

The rules you put in the template:

1. **Liveness checks only the process.** Use an endpoint that returns 200 if the web server can answer a very simple request. No disk or network work, no dependencies. In ASP.NET Core, use a health check endpoint filtered to a tag with no checks, or one cheap "self" check.
2. **Readiness checks what makes *this* pod unfit**: still filling its cache, shutting down, overloaded. Be careful with shared dependencies here too. If every pod says "not ready" because SQL is down, the Service has **no addresses at all**. Callers then get connection failures instead of a fast, clear `503` with a useful message. Many teams leave shared dependencies out of readiness. The application returns reduced answers and uses circuit breakers (stop calling a broken service) instead. See [Pattern: Timeout](#dp-resilience/h-pattern-timeout) and the rest of that chapter.
3. **Dependency health goes to monitoring, not to the kubelet.** A `/health/deps` endpoint is very good for dashboards and alerts. Just don't connect it to a probe.
4. **Give probes some room.** For liveness use a `timeoutSeconds` of 2–3 and a `failureThreshold` of 3. Then it takes about 30 seconds of real failure to restart. Short GC pauses and throttling don't cause restarts.

> **Aha!** A liveness probe can harm your own pods. For every liveness check, ask a question. "If this fails on every replica at once, is it right to restart all of them?" If the answer is no, it does not belong in liveness.

> **Watch out!** Node.js services need the opposite reminder. A Node process with a blocked event loop (its main worker is stuck) still has an open TCP socket. So a `tcpSocket` liveness probe passes while the service is dead. Use an `httpGet` that the event loop itself must answer.

**In plain English:** suppose a liveness probe checks something that every pod shares. One failure of that thing makes every pod fail at once, and Kubernetes restarts them all. A restart can't fix the shared thing. So you get the outage plus a rush of restarts.

**An everyday comparison:** a smoke alarm connected to the main water pipe. When the water pressure drops, the alarm makes everyone leave the building. The pressure returns in twenty seconds. Getting two hundred people back upstairs takes twenty minutes.

> **Boundary check:** the rule is about **shared** dependencies. Some things only this pod owns, such as its own worker thread or local file lock. A check on those can be in liveness, because a restart really fixes it.

**Edge cases and exceptions:**

- **A startup probe that checks the database** blocks every new pod during an outage, then kills it when the startup time runs out. Adding pods during a database problem creates crash loops.
- **The same mistake, one level higher.** A gateway may have a health check on a backend that checks SQL. That turns a short database problem into "all backends down" at the front door.

> **Mini-challenge:** replay Tuesday 14:05 with the new template. Liveness checks the process only, readiness has no shared dependencies, and SQL has Polly timeouts and a circuit breaker. (Polly is a .NET retry library.) What do customers see, and when does it end?
>
> <details><summary>Answer</summary>
>
> For about twenty seconds, requests that need SQL fail fast with a clear error or a reduced answer. Nothing restarts. At 14:05:20 the breaker allows test calls, connection pools reconnect, and the service is back within seconds. No cold starts, no login rush, no growing waits.
>
> </details>

### The termination sequence: the race behind the 15-second errors

Now the rollout errors. A pod may be deleted by a rollout, a scale-in (fewer pods), a node drain or `kubectl delete`. Then two things start **at the same time**. Different parts do them, and they don't wait for each other.

**Track A, on the node.**

1. The kubelet sees that the pod has a `deletionTimestamp`.
2. It runs each container's **preStop hook**, if there is one.
3. When the hook ends, it sends **`SIGTERM`** to PID 1 (the first process) in each container.
4. The **grace period clock** started when the deletion began. It includes the preStop time.
5. When the clock reaches **terminationGracePeriodSeconds** (default **30**), anything still running gets **`SIGKILL`**.

**Track B, across the cluster.** The EndpointSlice controller sees that the pod is stopping. It marks its address as not ready (and `terminating: true`). Then **every** user of that list must notice:

- **kube-proxy on every node** rewrites its iptables, IPVS or eBPF rules, so new connections to the Service IP stop choosing this pod.
- **The ingress controller or gateway** updates its list of pod IPs. In CloudCart's month 2 this is the NGINX controller; [Chapter 5](#k8s-ingress-gateway) covers Gateway API. Some proxies send traffic straight to pod IPs, not through the Service. They are only as fast as their own reload or resync.
- **Cloud load balancers** that point at nodes need a few health check periods to react.

Track B usually takes from under a second to several seconds. It depends on cluster size, API server load and how each proxy reloads. Nothing forces Track B to finish before Track A sends `SIGTERM`.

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

*This is the race. The app has already gone, but many parts still have its old address. Every request sent in that time fails.*

CloudCart's 15 seconds came from the slowest part: the ingress controller updating its pod list. A rollout was changing dozens of addresses at once. Keep-alive connections (connections kept open for reuse) made it worse. Clients with open HTTP/1.1 connections to an old pod kept sending requests on them until the connection was closed.

The fix is to make Track A **wait** for Track B:

1. **A preStop sleep.** The preStop hook runs before `SIGTERM`. So a `sleep` of a few seconds keeps the app serving normally while the removal spreads. The app answers anything sent to it during the sleep. Kubernetes now has a built-in `sleep` action for these hooks. This matters because **chiseled .NET images have no shell and no `sleep` program**. So the old `exec: ["sleep", "10"]` trick fails on them. The built-in sleep action is stable in recent releases; check the current docs for your cluster version.
2. **A clean app shutdown on `SIGTERM`.** When `SIGTERM` arrives, the app should stop accepting new connections, finish running requests, close idle keep-alive connections, and exit. ASP.NET Core does this through `IHostApplicationLifetime` and the host's **ShutdownTimeout**. Its default differs between .NET versions, so set it yourself. Node.js needs a `SIGTERM` handler that calls `server.close()`.
3. **A correct grace period.** **terminationGracePeriodSeconds ≥ preStop sleep + longest drain (finishing requests) + a margin.** For `basket-api` it is **45 seconds**:
   - 10 s sleep;
   - up to 25 s of draining (the host's ShutdownTimeout);
   - 5 s margin;
   - plus time for the sidecar to send its data.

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

*The fix. The preStop sleep covers the delay, the app finishes its requests on `SIGTERM`, and the grace period has room for both and the sidecar.*

"So how long should it sleep?" Amit asks. "A minute, to be safe?"

"As long as our slowest part needs to hear the news," Kiran says. "We measure that. We don't guess."

Five to fifteen seconds is enough for most clusters. To measure, watch the ingress logs for requests that reach a pod after its `deletionTimestamp`. A harder version of this race, a 30-second 502 peak, is in [Interview bank · Tier 3](#k8s-interview-tier3).

> **Watch out!** PID 1 matters. Your container may start with a shell script that starts the app as a child (`CMD` in shell form, or `sh -c`). Then `SIGTERM` goes to the shell, which by default doesn't pass it on. The app never gets it. It waits for the whole grace period and dies by `SIGKILL` with exit 137. Use the exec form of `ENTRYPOINT` so the app is PID 1, or a tiny init program such as tini. [Chapter 1](#k8s-containers) explains why PID 1 is special.

**In plain English:** when a pod is deleted, two things happen at once. The pod is told to stop, and the rest of the cluster is told to stop sending it traffic. The second one is slower. A good shutdown waits for the slow one.

**An everyday comparison:** a shop that is closing for good. You turn the sign to stop new customers. But map apps in every car still show your address for a few minutes.

If you lock the door at once, drivers arrive at a closed shop. The preStop sleep is like standing at the door, still serving, until the maps update.

> **Boundary check:** the preStop sleep covers the **delay in updating addresses**, not long-lived connections. A WebSocket or gRPC stream opened before deletion stays open during the sleep. The app must close these itself on `SIGTERM`, within the grace period. It can send an HTTP/2 GOAWAY or a close message to the client.

**Edge cases and exceptions:**

- **Spot evictions and node shutdowns** give pods a short, fixed time that may be shorter than your grace period. Keep the app's real drain short. Assume a spot node (cheap VM Azure can take back) can disappear during a request ([Chapter 9](#k8s-autoscaling)).
- **Queue consumers** (programs that read messages) have no addresses to update. So `order-worker` should not sleep. On `SIGTERM` it should stop taking new messages. It should finish or give back the current ones, so their locks are freed.

> **Mini-challenge:** a team keeps the default 30-second grace period, adds a 10-second preStop sleep, and sets ASP.NET Core's `ShutdownTimeout` to 25 seconds. A slow request is running when `SIGTERM` arrives. What happens to it?
>
> <details><summary>Answer</summary>
>
> `SIGTERM` arrives at t = 10. The host would wait until t = 35, but the kubelet sends `SIGKILL` at t = 30. The request dies halfway and the container exits 137 with reason `Error`. Increase the grace period, or keep sleep + shutdown timeout + margin inside it.
>
> </details>

### PodDisruptionBudgets: how many may leave at once

A rollout follows the Deployment's own `maxUnavailable`. But other things also remove pods: an AKS upgrade draining a node, the cluster autoscaler packing pods onto fewer nodes, or a person running `kubectl drain`. These are **voluntary disruptions** (planned removals), and they go through the **Eviction API**.

A **PodDisruptionBudget (PDB)** tells the Eviction API how many pods of a group must stay up.

- `minAvailable: 4` or `maxUnavailable: 1` (a number or a percentage), with a label selector.
- An eviction that would break the budget is **refused** with HTTP 429, and the caller (the drain) tries again later.
- PDBs **don't** protect against **involuntary** (unplanned) disruptions: a node crash, a kernel crash, an out of memory kill, a zone outage. Spread replicas across zones and nodes for those.
- PDBs **don't** apply to a Deployment's own rolling update, which uses `maxUnavailable` from its strategy.

The classic mistake is a PDB that can never be met: `minAvailable: 100%`, `maxUnavailable: 0`, or `minAvailable: 2` on a Deployment with 2 replicas. Every eviction is refused, so the node can never be drained.

An AKS upgrade then gets stuck or fails on that node after its drain timeout. Ritu found three of these in month 1's upgrade practice run (see [Chapter 2](#k8s-control-plane)).

Two more settings are worth knowing:

- **`unhealthyPodEvictionPolicy: AlwaysAllow`** lets drains remove pods that are already not Ready. So a crash-looping pod can't block a node upgrade. Use it on almost every PDB.
- On AKS, **node surge** during upgrades (`--max-surge` on the node pool) adds new nodes before old ones are drained. Each node pool also has drain timeout and soak (wait) settings. These work together with your PDBs, not instead of them.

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

*A PDB slows a drain to a safe speed. A PDB that can never be met stops it.*

For CloudCart's services that customers use, the template now includes `maxUnavailable: 1` (or 20% for large Deployments) with `unhealthyPodEvictionPolicy: AlwaysAllow`. A policy check in CI rejects any PDB that allows zero pods to be removed.

**In plain English:** a PDB is a rule that says "never remove more than this many of my pods at once on purpose". Maintenance tools ask before they evict, and wait when the answer is no.

**An everyday comparison:** a rule on a hospital ward: only one nurse on break at a time. It controls breaks perfectly. It can't stop a nurse from going home ill. That is an involuntary disruption.

#### Worked example: draining a node with two basket pods

`basket-api` has 6 replicas and `maxUnavailable: 1`. The `apps` pool upgrade drains node 2, which has two of them:

| Time | Event | Ready pods | Eviction allowed? |
|---|---|---|---|
| 0 s | Drain asks to evict pod A | 6 | Yes, budget 1 |
| 1 s | Drain asks to evict pod B | 5 | No, HTTP 429 |
| About 25 s | A's replacement passes readiness on a new node | 6 | |
| About 30 s | Drain retries pod B | 6 | Yes |

Capacity never goes below 5, and the drain takes a little longer. That is the price you accept for a PDB.

> **Boundary check:** a PDB counts **Ready** pods and controls **evictions** only. `kubectl delete pod`, a Deployment rollout and a node crash all ignore it.

**Edge cases and exceptions:**

- **A PDB on a single replica** with `maxUnavailable: 1` allows the eviction. So the service is fully down while its pod moves. PDBs can't create spare copies; run at least two replicas.
- **A selector that matches two Deployments** puts their pods into one budget. So one team's crash loop can block another team's drain.

### Requests and limits: the reservation and the bouncer

Think of a node as a restaurant.

- A **request** is a **table booking**. The scheduler (the head waiter) only puts a pod on a node that has enough unbooked capacity. Once it is there, you are sure to get that much, even when the restaurant is full.
- A **limit** is the **door guard at the bar**. However empty the restaurant is, you can't drink more than your limit.

CPU and memory behave very differently when you reach the limit:

- **CPU can be squeezed.** If you go over your CPU limit, the kernel makes you wait (throttling). Nothing dies; things get slow.
- **Memory can't be squeezed.** You can't simply take memory back. If you go over your memory limit, the kernel's OOM killer ends the process (OOMKilled, exit 137).

This is what the kubelet really sets, on the **cgroup v2** nodes that AKS runs today (Azure Linux 3.0 and Ubuntu):

| Spec field | cgroup v2 setting | Effect |
|---|---|---|
| `requests.cpu` | `cpu.weight` | Your **share** when many pods want the node's CPU. Unused CPU is free for anyone. |
| `limits.cpu` | `cpu.max` (quota per 100 ms period) | A strict **top limit**, applied every period, even when the node is idle. |
| `requests.memory` | Used by the scheduler and to rank pods for eviction | The kernel reserves nothing by default. |
| `limits.memory` | `memory.max` | Allocate past this and the OOM killer acts. |

"I asked for 128 MiB, and on a normal day I got 420," Amit says. "So the request doesn't matter?"

"It matters to the scheduler," Ritu says. "It planned 128 for you. Nobody planned the other 292."

The scheduler subtracts requests from a node's **allocatable** capacity. This is the node's full capacity minus what AKS keeps for the kubelet, the operating system and the eviction threshold. These amounts vary by node size and version. So check the current docs, and run `kubectl describe node` to see the real numbers.

**In plain English:** a request is what the scheduler keeps for your pod. A limit is the most the kernel will let it use. The scheduler plans with requests; the kernel enforces limits.

But a booked table that nobody uses stays empty. Booked **CPU** does not: other pods can use it until you need it back. It does block **seating**. The scheduler won't put another pod on capacity that is already reserved, even if it is unused.

#### Worked example: how many basket pods fit on a node?

Illustrative numbers for a 4 vCPU, 16 GiB node. After AKS's reservations and the DaemonSets, about 3.8 CPU and 12.5 GiB can be used:

| Resource | Allocatable (illustrative) | `basket-api` request | Pods that fit |
|---|---|---|---|
| CPU | 3.8 | 500m | 7 |
| Memory | 12.5 GiB | 1 GiB | 12 |

Seven pods fit, limited by CPU. Halve the CPU request to 250m and memory becomes the limit, at 12 pods. Requests decide how many pods fit on a node, and that decides the bill.

> **Boundary check:** requests guarantee a **share**, not speed. A pod with 500m requested is sure to get half a core when the node is busy. If the node is idle it can use more (when there is no CPU limit).

**Edge cases and exceptions:**

- **A request bigger than any node can offer** leaves the pod `Pending` for ever, with `Insufficient cpu` or `memory` in the events. For example, a pod that asks for 5 CPUs never fits if every node has 4. The autoscaler won't add a node that can't fit it either.
- **Temporary disk space is a resource too.** Logs and `emptyDir` writes use the node's disk. Set `ephemeral-storage` requests and limits on pods that write a lot. If you don't, eviction for low disk space will choose for you.

### QoS classes: who gets evicted first

From requests and limits, Kubernetes gives every pod a **Quality of Service class** (QoS, a priority group):

```mermaid
flowchart TB
  Q{"Does every container set<br/>CPU and memory requests<br/>equal to limits?"}
  Q -->|"yes"| G["Guaranteed<br/>evicted last,<br/>oom_score_adj -997"]
  Q -->|"no"| Q2{"Does any container set<br/>any request or limit?"}
  Q2 -->|"yes"| BU["Burstable<br/>evicted by how far usage<br/>exceeds requests"]
  Q2 -->|"no"| BE["BestEffort<br/>evicted first,<br/>oom_score_adj 1000"]
```

*Setting limits equal to requests for both CPU and memory buys Guaranteed. Setting nothing buys BestEffort, the first to go.*

QoS matters in two cases:

1. **Eviction when the node is short.** When a node is low on memory or disk, the kubelet removes pods to protect itself. It starts with BestEffort, then Burstable pods that use the most above their requests. A removed pod gets phase `Failed` with reason `Evicted`, and its ReplicaSet creates a new one elsewhere.
2. **The kernel OOM killer**, when the node runs out of memory before the kubelet reacts. The kernel's `oom_score_adj` values, set from the QoS class, decide which process dies.

Both are different from a container reaching its **own** memory limit. That is an OOM kill inside the cgroup: only that container dies, the node is fine, and the reason is `OOMKilled`. That was Amit's midnight.

| Symptom | What happened | Where to look |
|---|---|---|
| `OOMKilled`, exit 137, restart count rising | Container exceeded **its own** `limits.memory` | `lastState.terminated`, container memory working set |
| Phase `Failed`, reason `Evicted`, a new pod elsewhere | **Node** under memory or disk pressure; kubelet evicted by QoS | `kubectl get events`, node conditions `MemoryPressure`, `DiskPressure` |
| Exit 137, reason `Error` | `SIGKILL` after the grace period, or a liveness kill | Events: `Killing`, probe failures |

**In plain English:** Kubernetes puts pods into three classes, based on their requests and limits. When a node runs out of memory, the class decides which pods are removed first.

**An everyday comparison:** a flight with too many passengers.

| Passengers | Pods | When they are removed |
|---|---|---|
| No seat booking | BestEffort | First |
| Much more luggage than they booked | Burstable, well over requests | Next |
| Luggage exactly as booked | Guaranteed | Last |

An airline also looks at loyalty status. Kubernetes looks at **priority classes** in the same way.

> **Boundary check:** QoS only matters when the **node** is short of memory or disk. It does nothing for a container that reaches its **own** limit. A Guaranteed pod that goes over its memory limit is OOMKilled like any other.

> **Mini-challenge:** after the month 2 template, `basket-api` has memory request = limit = 1 GiB, a CPU request of 500m and no CPU limit. What QoS class is it, and should you worry?
>
> <details><summary>Answer</summary>
>
> Burstable, because Guaranteed also needs CPU limits equal to requests. You need not worry much. Memory is fully reserved, so the pod is never "over its request" on memory. Eviction ranking looks at that first.
>
> </details>

### CFS throttling: why a CPU limit hurts when the node is idle

Friday's p99 graph comes from how Linux applies `cpu.max`. The **Completely Fair Scheduler** (CFS, the Linux CPU scheduler) gives each cgroup a **quota** (allowance) of CPU time in each **period** of 100 ms. A limit of `500m` means a quota of 50 ms per 100 ms period.

It is shared by **all** threads of all processes in the container.

A runtime with many threads uses the quota in parallel. Eight busy threads use 50 ms of quota in about 6 ms of real time:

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

*A 500m limit doesn't mean "half a core, smoothly". It means "full speed for a few milliseconds, then frozen". Averages hide this. The slowest requests show it.*

You can see it directly. cgroup v2 shows `nr_throttled` and `throttled_usec` in `cpu.stat`. Container Insights and Prometheus collect them as throttling metrics. For `checkout-api`, 38% of periods were throttled, while average CPU was 30% of the limit.

So why do CPU limits set without thought cause harm?

- They stop **bursts** (short peaks), and web services have many: request peaks, compiling at start-up, garbage collection, TLS handshakes (secure connection set-up).
- They throttle **even when the node has idle CPU** that nobody else wants.
- They work badly with runtimes that choose their size from the CPU count (see the .NET section below).
- A CPU **request** already protects other pods when CPU is short: `cpu.weight` gives each pod its fair share.

The CloudCart rule, which many large platforms also use:

- **Always set CPU requests**, based on measured use (around the p90 of normal use).
- **Don't set CPU limits on services where speed matters** by default. Use them where you need strict separation: batch jobs on shared nodes, untrusted or shared (multi-tenant) workloads, or to cap a namespace's cost.
- **Always set memory limits**. For important services set **memory request = memory limit**, so the scheduler reserves what the pod really uses.

> **Watch out!** Without CPU limits, those pods are **Burstable**, not Guaranteed, because Guaranteed needs limits equal to requests for both resources. That is usually the right choice. If you really need Guaranteed, set CPU limits equal to requests in **whole cores** and size them for peak load. An example is the static CPU manager policy, which gives a pod its own cores.

**In plain English:** a CPU limit isn't a speed limit. It is an allowance that is filled again every tenth of a second. If you use it fast, you wait until the next fill.

**An everyday comparison:** a shared food card that gets 50 ms of food every 100 ms. Eight hungry people use one card. They empty it in a few bites. Then everyone waits until the next top-up, even if the canteen is empty.

> **Boundary check:** removing CPU limits removes throttling, not competition. On a node where every pod is busy, each gets its `cpu.weight` share and no more. So correct requests matter even more without limits.

> **Mini-challenge:** `checkout-api` gets a CPU limit of 2 instead of 500m. Eight threads still wake together. How long can they run before throttling, and how long is the freeze?
>
> <details><summary>Answer</summary>
>
> A limit of 2 is 200 ms of quota per 100 ms period. Eight busy threads use it in 25 ms, then freeze for 75 ms. Better, but the same pattern.
>
> </details>

### OOMKilled: what the kernel sees

The kernel applies memory limits to the container's **working set**: memory that it can't easily take back. That is much more than "the heap" (the runtime's object memory):

- The managed heap (.NET GC heap, V8 heap in Node.js).
- Native memory: the runtime itself, native libraries, SQL client and TLS (encryption) buffers, compression.
- Thread stacks.
- Files mapped into memory, and some file cache that counts against the cgroup.

So an app whose heap is well under the limit can still be OOMKilled, because the **process** total went over `memory.max`. Then the kernel picks a process in the cgroup and sends `SIGKILL`. There is no clean shutdown, no `finally` block and no log line.

The only proof is the container's `lastState` and the kernel's OOM message on the node.

**In plain English:** the memory limit covers everything the container's processes hold, not only the part your language runtime manages. If you go over it, the kernel ends the process at once.

**An everyday comparison:** a bank account with a strict overdraft limit and no warning letters. The moment you pass the limit, the account is closed. No warning, and no time to move money.

**Edge cases and exceptions:**

- **`emptyDir` with `medium: Memory`** is a disk held in RAM. Every byte written to it counts against the container's memory limit. A "temporary file" can get the app OOMKilled.
- **More than one process.** If the container runs a helper process, the kernel may kill that instead of the app. The container keeps running with a part missing.

### In-place pod resize: changing resources without a restart

In the past, to change a pod's requests or limits you had to replace the pod. **In-place pod resize** became **GA in Kubernetes 1.35**. So on AKS 1.35 and later, you can change a running container's CPU and memory by patching the pod's **`resize` subresource** (a special part of the API).

How it works:

- Each container declares a **`resizePolicy`** for each resource. `NotRequired` (the default) applies the change without a restart. `RestartContainer` restarts just that container to apply it.
- The kubelet checks that the node has room. If not, the resize waits, and the pod reports this in its status conditions (pending or in progress). The exact names are in the docs.
- A resize can't change the QoS class.
- Lowering a memory limit below current use is refused or delayed, so it does not cause an OOM kill. These rules have improved across releases, so check the current docs.
- **Pod-level** resources (one budget for the whole pod, not per container) can also be resized in place; that is **Beta in 1.36**.

Where it helps most:

- **Extra power at start-up.** Give a .NET or Java service more CPU while it compiles and warms up, then reduce it. For example, 2 CPUs for the first 40 seconds, and 500m after that. This is the clearest benefit for CloudCart's slow-starting services.
- **The Vertical Pod Autoscaler** (VPA, which changes a pod's requests) can apply its advice in place instead of evicting pods. The AKS VPA add-on is v1.7.1 on 1.37. [Chapter 9](#k8s-autoscaling) covers its in-place update mode and status.
- **Fixing a live problem** at midnight without a rollout.

> **Watch out!** A memory resize only helps if the **runtime notices**. .NET works out its GC heap limit from the container's memory limit **at start-up**. If you raise the limit later, the GC keeps the old value, unless the app calls `GC.RefreshMemoryLimit()` (available from .NET 8; check the current docs). For .NET containers, set `resizePolicy` for memory to `RestartContainer`, or add the refresh call to the app.

**In plain English:** you can now give a running container more or less CPU and memory without replacing the pod. The node must have room, and the app must be able to use the change.

> **Boundary check:** a resize can't move a pod. If its node is full, the request waits. The scheduler won't move the pod to a bigger node for you. A resize also never changes the QoS class, so a Burstable pod stays Burstable.

### .NET in containers: GC settings that matter

Most of CloudCart's 30 services use .NET. Modern .NET understands containers. But it still makes choices from what the container reports, and some defaults surprise people.

**What .NET reads from the container:**

- **Memory limit.** When a memory limit is set, the GC (garbage collector) sets a **heap hard limit** of **75% of the container limit** by default. The other 25% is for native memory, stacks and the runtime. If the heap grows past its limit, you get an `OutOfMemoryException` (you can catch and log it) instead of a silent kill. This works only *if* it is the heap that grows.
- **CPU limit.** `Environment.ProcessorCount` follows the CPU limit, rounded up. .NET uses that number to size the thread pool and, with Server GC, the number of GC heaps. **With no CPU limit, .NET sees every core on the node.** So a pod that requests 250m on a 16-core node thinks it has 16 processors.

**Server GC vs Workstation GC.** ASP.NET Core apps use **Server GC** by default: one heap and one GC thread for each logical processor, built for high throughput. On a big node with no CPU limit that means 16 heaps, and each one costs real memory.

Since **.NET 9**, Server GC turns on **DATAS** (Dynamic Adaptation To Application Sizes) by default. It starts with fewer heaps and changes the number with the load. So .NET 9 and later work much better in small containers.

Services still on .NET 8 don't get it by default.

**The settings CloudCart's template now sets**, as environment variables:

| Setting | Value in the template | Why |
|---|---|---|
| `DOTNET_PROCESSOR_COUNT` | Matches the CPU request rounded up, for example `2` | Without a CPU limit, stops .NET from sizing itself for the whole node |
| `DOTNET_GCHeapHardLimitPercent` | `0x46` (70%) for services that use much native memory | Leaves more room for native memory. **GC config values in environment variables are hexadecimal (base 16).** |
| `DOTNET_GCConserveMemory` | `0` by default, raised for services short of memory | Uses more CPU to keep the heap smaller by packing it more |
| `DOTNET_gcServer` | Left at the default; set `0` for very small sidecar-like services | Workstation GC uses much less memory for small apps |

> **Watch out!** `DOTNET_GCHeapHardLimitPercent=70` doesn't mean 70%. It is read as hex: `0x70` is 112, which is not a valid percentage. Write `0x46` for 70% or `0x4B` for 75%. Almost everyone makes this mistake once.

**What Amit's service actually needed:**

```mermaid
pie title basket-api memory at midnight, illustrative, MiB
  "GC heap, promotion cache" : 290
  "GC heap, everything else" : 95
  "Native: SQL client, TLS, gRPC buffers" : 70
  "Thread stacks" : 30
  "Runtime, JIT code, loaded assemblies" : 45
```

*About 530 MiB in total, with a limit of 512 MiB. The heap was still under its own limit of 384 MiB, so the GC raised no error. The process total went over `memory.max` and the kernel killed it.*

"My heap was fine?" Amit asks. "Then who killed us?"

"The kernel," Kiran says. "It has never heard of your heap. It counts everything in the container."

The fix had three parts, and only one was in Amit's code:

1. **Limit the cache.** Use `MemoryCache` with a `SizeLimit` and a size for each entry, plus a metric for entries and removals. Amit released that on Thursday morning.
2. **Measure, then size.** Two weeks of the memory working set metric showed a p99 of 610 MiB at the midnight reload. The template now gives `basket-api` **request = limit = 1 GiB** of memory.
3. **Alert before the kill.** An alert at 85% of the memory limit, for 5 minutes, sends a warning to the owning team, not to the on-call SRE. The full alert design is in the [Observability and SRE track](#sre-story).

**In plain English:** .NET reads the container's limits at start-up and sizes its heap and thread pool from them. If the numbers are wrong or missing, it plans for a machine it doesn't have.

**An everyday comparison:** a home budget. By default .NET spends up to 75% of the income on food (the heap) and keeps 25% for bills (native memory). If the bills are higher than that, the bank closes the account, even though the food budget was fine. That was Amit's midnight.

> **Mini-challenge:** a team removes the CPU limit from a .NET 8 service on a 16-core node but forgets `DOTNET_PROCESSOR_COUNT`. Its memory limit is 512 MiB. What two things go wrong?
>
> <details><summary>Answer</summary>
>
> .NET sees 16 processors. Server GC creates 16 heaps (.NET 8 has no DATAS by default), which uses much of a small memory limit. The thread pool also sizes itself for 16 cores. Set `DOTNET_PROCESSOR_COUNT` to match the request, or move to .NET 9+ to get DATAS.
>
> </details>

### Draining nodes that hold long-running sessions

Draining a node means moving its pods away before you patch or replace it. That is easy for a web pod that can stop and start anywhere. It is hard for a pod that holds live state, such as a game match or a long video call. Ending that pod loses the session.

The problem grows with time. A drain lasts as long as the longest session still running on the node. Nodes are often upgraded one at a time, so the waits add up. For illustration, 10 nodes with 40-minute sessions need almost 7 hours. Very large nodes make one failure end many sessions at once.

What you do:

1. Stop new sessions first. The app marks itself as not accepting work, but keeps serving current ones.
2. Set a termination grace period longer than the longest session, and handle the stop signal.
3. Check the drain timeout of the upgrade. If a pod is still running when it ends, the upgrade stops.
4. Upgrade more nodes at once, if you have the quota, or add a fresh node pool and let the old one empty.
5. Put a maximum length on a session, or save state outside the pod, so it can move.

A PodDisruptionBudget can slow evictions, but it can't keep a failed node alive. A blue-green node pool gives you most control: new sessions go to the new nodes, old ones finish where they are.

To see that it works, run a practice upgrade with test sessions. Count the sessions cut short, which should be zero, and time the whole upgrade against your maintenance window.

## Boundaries, trade-offs and anti-patterns

Every safety step in this chapter has a price: spare room, reserved memory or slower drains.

**Think of it like this:** a smoke alarm should test the room it is in. A fire somewhere else is no reason to knock down your wall.

> [!WARNING]
> Don't let a liveness probe check a database or another service. One short fault there can restart many healthy pods.

### When to use it

- **Startup probes** for anything that takes more than a few seconds to start. Examples: .NET services with heavy start-up, or anything that fills a cache or loads a model.
- **Readiness probes** on every pod that gets traffic. A pod without one is treated as ready as soon as its process starts.
- **Liveness probes** only where a restart really fixes a known failure (deadlock, a stuck event loop). A liveness probe is optional. A wrong one is worse than none.
- **Native sidecars** for any helper that must start before the app or stop after it. Examples: mesh proxies, telemetry agents, log senders, and any sidecar inside a `Job`.
- **preStop sleep plus clean shutdown** on every service behind a Service, an ingress or a gateway.
- **PDBs** on every service with two or more replicas that customers or other services need.
- **In-place resize** for extra CPU at start-up and for VPA on long-running pods, on AKS 1.35 and later.

### When NOT to use it

- **Don't** use a liveness probe to check databases, caches, queues or other services. Ever.
- **Don't** run database migrations in init containers of a Deployment with several replicas. Use a `Job` or a pipeline step that runs once.
- **Don't** set `maxUnavailable: 0` on a PDB, or `minAvailable` equal to the number of replicas. That means "never drain this node".
- **Don't** copy the same requests and limits into every service. That is exactly what got `basket-api` OOMKilled.
- **Don't** set CPU limits out of habit on services where speed matters. Set correct requests and choose limits with care.
- **Don't** use the `Recreate` strategy for anything that customers use, unless two versions really can't run together.
- **Don't** depend on in-place memory resize for runtimes that size themselves at start-up, unless the runtime is told to refresh.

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

"So on a quiet day, we pay for memory that nobody uses?" Vikram asks.

"On a quiet day, yes," you say. "At four minutes past midnight, somebody uses it."

Costs to remember:

- **Surge costs capacity.** `maxSurge: 25%` needs 25% spare room in nodes, IP addresses and quota during every rollout. For example, a service with 40 pods needs room for 10 more.
- **Memory request = limit costs money.** You pay for reserved memory even when it is unused. That is still cheaper than a midnight outage for important services. Use Burstable memory for low-risk internal tools.
- **No CPU limits needs good requests.** Without limits, a pod with too small a request can still take CPU from others on a busy node. This lasts until sharing rules start to apply. Requests must be measured and reviewed, and that takes work.
- **Longer grace periods slow drains.** A 45-second grace period across 200 pods makes a node drain take longer. That is fine. A fast drain that loses requests is not.

## AKS vs Azure Container Apps lens

Azure Container Apps (ACA) runs on Kubernetes, but it hides most of this chapter. Whether that is good or bad depends on the team. The basic comparison of compute services is in [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) and [4. Azure Kubernetes Service (AKS): owning the building](#services-compute/h-4-azure-kubernetes-service-aks-owning-the-building). Here is the lifecycle view.

| Lifecycle concern | AKS: you own | ACA: the platform owns |
|---|---|---|
| Pods and containers | Full pod spec | **Replicas** of a **revision**; containers, init containers and sidecars are supported |
| Probes | All three, every field | Startup, liveness and readiness, with a subset of fields; ACA applies default probes in some configurations, so check the current docs |
| Rollouts | maxSurge, maxUnavailable, minReadySeconds, Argo Rollouts | **Revisions** with traffic splitting by percentage; single or multiple revision mode |
| Termination | preStop, grace period, sidecar order, ingress timing | A grace period you can set; the platform's ingress (Envoy) handles the drain timing |
| Disruptions | PDBs, node surge, drain timeouts | The platform does maintenance for you; no PDBs |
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

*AKS Automatic is in the middle: Kubernetes control, with many defaults chosen for you. AKS with no shared template is the worst corner: all of the work and, in real life, little of the control.*

"In which column do I have less to learn?" Divya asks.

"In the right one," you say.

"And in which one can I repair more?"

"In the left one."

What you **gain** on ACA:

- Nobody on the loyalty team needs to know how `maxUnavailable` is rounded.
- Revisions give blue-green and canary releases with a slider.
- Platform maintenance needs no PDBs.

What you **lose**: fine control of probes, shutdown order and resources. You also lose the ability to fix CFS throttling by changing how limits are set. A team that never had any of this chapter's four problems will be happier on ACA. In [Chapter 11](#k8s-aks-vs-aca), Vikram's month-10 debate weighs exactly this.

## Production YAML and commands

These are CloudCart's templates for one service. They cover the Deployment, disruption budget, migrations, shutdown code and useful commands.

This is the template CloudCart releases at the end of month 2, shown for `basket-api`. It is built around the pod lifecycle. Every service now starts from it and changes the numbers, not the structure. [Chapter 8](#k8s-security) adds identity (Workload ID) and network policy. [Chapter 9](#k8s-autoscaling) adds the HPA.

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

The pipeline runs this Job once and waits for it with `kubectl wait --for=condition=complete`. Only then does it apply the Deployment.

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

The page [C#: graceful shutdown with a readiness switch](#sd-scaling/h-c-graceful-shutdown-with-a-readiness-switch) describes this pattern for any platform. On Kubernetes the readiness switch is only a second protection. The address is already being removed when deletion starts, and the preStop sleep is what really covers the delay.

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

Two short stories. In both of them, the app itself was fine.

> [!TIP]
> Exit code 137 at exactly the grace period often means your app never got the stop signal.

> **War story:** *The readiness probe that stopped checkout.* A team read "readiness should check dependencies" and followed it exactly. They pointed `checkout-api`'s readiness probe at the payment provider's status page. One afternoon that status page took 3 seconds to answer, while payments still worked. Every checkout pod became unready within 15 seconds. The Service had no addresses, and customers got connection errors instead of a working checkout. **Lesson:** readiness asks whether **this pod** can serve. For a shared dependency that every pod sees the same way, use timeouts, circuit breakers and alerts, not the kubelet.

> **War story:** *Exit 137 at exactly 30 seconds.* A Node.js service took exactly 30 seconds to stop on every rollout and always ended with exit 137. Memory was fine. The Dockerfile used `CMD npm start`, so PID 1 was `npm`. It started `node` as a child and didn't pass on `SIGTERM`. The app never got it, kept serving until the grace period ended, and died by `SIGKILL`. Running requests were lost. **Lesson:** exit 137 with reason `Error`, at exactly the grace period, means "the signal never arrived". Make the app PID 1 with an exec-form entrypoint.

## Interview corner

"I once said that liveness is readiness, only more serious," a developer from the checkout team says.

"And what did they ask next?"

"What happens when the database blinks."

Say each answer aloud before you read it.

**Q1. What's the difference between liveness, readiness and startup probes, and what should each check?**

Readiness decides traffic. If it fails, the pod is removed from the Service's address list without a restart. So it should show whether this pod can serve now (warmed up, not shutting down, not overloaded).

Liveness decides restarts. If it fails, the kubelet kills the container. So it should check only whether the process itself is stuck, never a database or another service. A shared failure would restart every pod at once and cause a CrashLoopBackOff storm.

Startup protects slow starters. Until it passes, the other two don't run. So you can allow a long start without a liveness check that is slow for ever. More in [Interview bank · Tier 1](#k8s-interview-tier1).

**Q2. Why do users see 502s during a rolling update even though readiness probes pass?**

Deletion starts two things at the same time. The kubelet sends SIGTERM (after any preStop hook). The EndpointSlice controller removes the pod's address, and kube-proxy and the ingress controller learn this a few seconds later. If the app stops listening on SIGTERM at once, requests sent in that gap reach a dead pod.

The fix has three parts:

- a preStop sleep long enough to cover the delay;
- a clean drain on SIGTERM that also closes keep-alive connections;
- a terminationGracePeriodSeconds that covers both.

The longer investigation is in [Interview bank · Tier 3](#k8s-interview-tier3).

**Q3. A pod shows OOMKilled with exit code 137, but the .NET GC heap was only 380 MiB of a 512 MiB limit. How?**

The memory limit applies to the whole container's working set, not only the managed heap. Native memory (client buffers, TLS, the runtime and compiled code), thread stacks and some file cache all count. .NET's default heap limit is 75% of the container limit to leave room for that.

If native use is high, the process goes over `memory.max` and the kernel kills it with SIGKILL before the GC raises any error. Measure the working set, set memory request = limit from real data, and limit caches.

For services with much native memory, think about a lower heap percentage (written in hex).

**Q4. Should you set CPU limits?**

Always set CPU requests. They drive scheduling and give fair shares when CPU is short, through cgroup weights. CPU limits are applied by CFS quota in 100 ms periods.

So a service with many threads can use its quota in a few milliseconds and be frozen for the rest of the period. This shows as high p99 latency while average CPU is low. By default I don't set limits on services where speed matters.

I use them for batch jobs, shared or untrusted workloads and cost limits. Without a limit, .NET sizes itself from the node's cores, so I set `DOTNET_PROCESSOR_COUNT`.

## Check your understanding

1. **Recall:** what are the defaults for a probe's period, timeout and failure threshold?

<details><summary>Answer</summary>

10 seconds, 1 second and 3. The 1-second timeout is the one that causes trouble.

</details>

2. **What happens if** a liveness probe checks Redis and Redis fails over for 30 seconds?

<details><summary>Answer</summary>

Every pod that checks Redis fails liveness at the same time and restarts together. This adds cold starts and a reconnect rush to the outage. Keep shared dependencies out of liveness.

</details>

3. **Recall:** `checkout-api` has 10 replicas with the default rolling update. What are the most pods that can exist and the fewest available?

<details><summary>Answer</summary>

13 and 8: maxSurge rounds 2.5 up to 3, maxUnavailable rounds 2.5 down to 2.

</details>

4. **What happens if** a container exits with code 137 and reason `Error` exactly at the grace period?

<details><summary>Answer</summary>

The app never handled `SIGTERM`, often because PID 1 was a shell or `npm` that didn't pass it on. So the kubelet sent `SIGKILL` when the time ran out. Make the app PID 1.

</details>

5. **Which would you choose** for a latency-sensitive API: a CPU limit equal to its request, or an accurate request and no CPU limit?

<details><summary>Answer</summary>

An accurate request and no limit, plus `DOTNET_PROCESSOR_COUNT` for .NET. Limits throttle bursts even on an idle node. Requests already protect other pods when CPU is short.

</details>

6. **What happens if** a PDB says `minAvailable: 2` for a two-replica Deployment and the node pool is upgraded?

<details><summary>Answer</summary>

Every eviction is refused, so the drain can't finish. The upgrade gets stuck or fails on that node after its drain timeout. Use `maxUnavailable: 1` and at least two replicas.

</details>

## Key takeaways

1. **The pod is the unit**: one IP, shared volumes, one lifecycle. To scale you add pods, never containers inside a pod.
2. **Liveness checks the process, never its dependencies.** A liveness probe on a shared database can restart the whole cluster.
3. **Readiness controls traffic.** It should describe whether this pod is fit: warm-up, shutting down, overload.
4. **Rolling updates are simple maths**: maxSurge rounds up, maxUnavailable rounds down. `maxUnavailable: 0` keeps capacity, if you have room for the extra pods.
5. **Termination is a race**: SIGTERM and address removal happen at the same time, and PDBs slow drains to a safe speed. A preStop sleep, a clean drain and a correct grace period end the rollout 502s.
6. **Native sidecars (stable since 1.33)** fix the start and stop order. **In-place resize (GA since 1.35)** changes resources without a new pod, but runtimes must notice.
7. **Requests are bookings; limits are top limits.** Memory over the limit kills (exit 137); CPU over the limit throttles. Measure first, then size.
8. **.NET understands containers, but it can't guess**: set `DOTNET_PROCESSOR_COUNT` without CPU limits, write GC percentages in hex, and prefer .NET 9+ for DATAS.

## Next steps

- [Chapter 4 · Kubernetes networking and Azure CNI](#k8s-networking)
- [Chapter 9 · Autoscaling pods, nodes and events](#k8s-autoscaling)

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
- Microsoft Learn: [Rolling upgrades for AKS node pools](https://learn.microsoft.com/azure/aks/upgrade-aks-node-pools-rolling)
- Microsoft Learn: [.NET 10 default container images use Ubuntu](https://learn.microsoft.com/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu)
- Microsoft Learn: [Health probes in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/health-probes) and [Revisions in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/revisions)
- AKS engineering blog: [blog.aks.azure.com](https://blog.aks.azure.com/)
