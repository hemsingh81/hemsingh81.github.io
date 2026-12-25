---
title: Chapter 4 · Kubernetes networking and Azure CNI deep dive
track: Kubernetes and AKS
date: 2026-12-02
summary: The four rules of the Kubernetes network model. How ClusterIP, NodePort, LoadBalancer and headless Services and EndpointSlices really work. kube-proxy in iptables, IPVS and eBPF modes. CoreDNS and the ndots:5 trap. The AKS network plugins (kubenet until its 2028 retirement, flat Azure CNI and its IP maths, dynamic pod subnets, CNI Overlay and Azure CNI Powered by Cilium with ACNS), with a chooser. IP planning inside a hub-and-spoke network, traffic out through Azure Firewall or a NAT gateway, and the internal load balancer.
---

The cluster is half empty, and still there's no room. How can both be true at two o'clock on a Saturday morning? After this chapter, you can choose a network plugin and follow a call from one pod to another. You can also plan a network that still has room next year.

## Learning objectives

After reading this page, you'll be able to:

- Explain the Kubernetes network model and who keeps its promises.
- Choose a network plugin for an AKS cluster.
- Plan IP ranges so you don't run out of addresses.
- Describe how a Service and DNS find a pod.
- Plan how traffic leaves the cluster.

## In short

Kubernetes makes one big networking promise: **every pod gets its own IP address, and every pod can reach every other pod without NAT** (changing addresses on the way). Everything else (Services, DNS names, load balancers, ingress) is built on that promise.

Kubernetes doesn't keep the promise itself. A **CNI plugin** (network plug-in) does. On AKS, your choice of plugin decides:

- where pod IP addresses come from;
- how many of your valuable VNet (Azure private network) addresses each node uses;
- whether anything outside the cluster can reach a pod directly.

The parts, from the bottom up:

1. **The pod network.** A CNI plugin gives each pod an IP and moves traffic between pods. On AKS it is one of these:
   - **kubenet** (ending on **2028-03-31**);
   - **flat Azure CNI** (pods take real VNet IPs from the node's subnet);
   - **Azure CNI with a pod subnet** (pods take VNet IPs from a separate subnet);
   - **Azure CNI Overlay** (pods take IPs from a private range that never touches the VNet).

   Any Azure CNI mode can use the **Cilium** eBPF dataplane (the part that moves packets).
2. **Services.** Pods come and go, so a **Service** gives a group of pods one stable virtual IP and DNS name. **kube-proxy** (or Cilium's eBPF replacement) changes that virtual IP into a real pod IP on every node. It uses rules built from **EndpointSlices** (lists of pod addresses).
3. **DNS** (turning names into addresses). **CoreDNS** answers names like `basket-api.basket.svc.cluster.local`. Its default search settings, especially **`ndots:5`**, silently create many extra DNS queries for every outside name.
4. **The edges.** Traffic leaves the cluster through an **egress** (outgoing) path that you choose. It can be a load balancer's outbound rules, a **NAT gateway**, or a **UDR** (your own route rule) to **Azure Firewall** in the hub. It comes in through an **internal or public load balancer**, usually in front of an ingress or gateway (that is [Chapter 5](#k8s-ingress-gateway)).

Key facts to remember:

- **kubenet retires on 2028-03-31.** You should move to **Azure CNI Overlay**.
- **Azure CNI Powered by Cilium is GA** (generally available). With Overlay, it is the default for **AKS Automatic**.
- **ACNS** (Advanced Container Networking Services) is a **paid** add-on. It gives network monitoring, **FQDN filtering** (rules by full domain name) and **L7 policy** (rules on HTTP level). FQDN filtering needs Cilium.
- **Azure Network Policy Manager (NPM) on Linux retires on 2028-09-30.** Clusters that use it for network policy (firewall rules between pods) need a plan. Cilium is the usual answer.
- With **flat Azure CNI**, every node reserves `maxPods + 1` VNet addresses from the start. That maths used up CloudCart's subnet.

> 🔗 **Deep dive:** this chapter assumes you know the Azure network around the cluster.
>
> - Hub-and-spoke design, IPAM (planning IP addresses) and routing:
>   [CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo) and [How a packet really flows: system routes, UDRs and effective routes](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes).
> - Private endpoint DNS, which CoreDNS sends queries to: [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16).
> - General DNS: [DNS: the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book).

## Words you need

| Word | Simple meaning |
|---|---|
| Node | One machine (a VM) in the cluster |
| Pod | The smallest thing Kubernetes runs; it has its own IP |
| VNet / subnet | Your private network in Azure / one section of it |
| CIDR | A way to write a range of addresses, such as `/24` |
| CNI plugin | The part that gives pods their IP and connects them |
| Service | A stable name and address for a group of pods |
| DNS | The system that turns names into IP addresses |
| NAT / SNAT | Changing the address on a packet / changing the sender address |
| Ingress / egress | Traffic coming in / traffic going out |
| Load balancer | Spreads incoming connections over several machines |
| Hub and spoke | One central network (hub) connected to many others (spokes) |
| Firewall | A guard that allows or blocks network traffic |
| eBPF | Small safe programs that run inside the Linux kernel |
| conntrack | The kernel's table of open connections |

## The cluster crisis

### Month 3, Saturday 02:07: Pending pods on a half-empty cluster

At 02:07 on a Saturday, Kiran's phone alert rings. `order-worker` pods have been `Pending` (waiting) for six minutes. The `orders` queue on Service Bus (Azure's message queue) is growing. The nightly price import has just started on the `batch` pool. The cluster autoscaler is trying to add a node for it. It can't.

Kiran opens her laptop in the dark. `kubectl top nodes` says the `apps` pool uses 41% CPU and 52% memory. "Pending," she types into the incident channel, "on a cluster that's half empty."

The queue holds Saturday's first grocery orders. The warehouse workers start picking at 05:00 with whatever has been processed by then.

The node pools aren't short of CPU. `kubectl describe pod` on a Pending pod says the scheduler can't place it. The autoscaler's events show that the new node could not be created. The Azure activity log has the real reason: the subnet has no free IP addresses.

Two minutes later a second alert starts. The weekly node image auto-upgrade, planned for 02:00, has failed on the `apps` pool. It needs a **surge node** (an extra temporary node) to move pods into. The surge node can't get addresses either.

Manoj, the network engineer, joins the call by 02:20. He finds the cause quickly. The first cluster was built in a hurry before you arrived.

It was created with **flat Azure CNI** in one subnet, `snet-aks` at `10.40.1.0/24`. The reason was "a /24 is 256 addresses and we'll only have a few nodes". Nobody had told him that with flat Azure CNI, **each node reserves an IP for every pod it might ever run**, even if the pods don't exist.

```mermaid
timeline
  title Month 3, Saturday night, the subnet runs dry
  section The trigger
    02.00 : Node image auto-upgrade starts on the apps pool
    02.03 : Nightly price import scales the batch pool
    02.04 : Surge node and batch node both fail, subnet full
  section The symptoms
    02.07 : order-worker pods Pending, orders queue grows
    02.09 : Upgrade on apps pool fails and stops
  section The workaround
    02.20 : Manoj finds 2 free addresses in a 256-address subnet
    02.45 : New subnet carved from spare spoke space
    03.10 : New node pool on the new subnet, pods scheduled
    03.40 : Queue drained, incident closed, real fix planned
```

*The cluster had spare CPU and memory all night. It ran out of addresses.*

### Where 256 addresses went

On Monday, Manoj draws the subnet on the whiteboard. A /24 has 256 addresses, and Azure keeps 5 in every subnet, so **251** are left. With flat Azure CNI and the default of **30 pods per node**, every node takes **31** addresses: one for itself and 30 reserved for pods.

- 3 `system` nodes, 4 `apps` nodes and 1 `batch` node: 8 nodes × 31 = **248** addresses.
- The internal load balancer's front-end IP for the ingress: **1** address.
- Free: **2**. Not enough for a single extra node, which needs 31.

```mermaid
pie title snet-aks 10.40.1.0/24 at 02.04, all 256 addresses
  "Azure reserved per subnet" : 5
  "Node IPs, 8 nodes" : 8
  "Pre-allocated pod IPs, 8 nodes x 30" : 240
  "Internal load balancer front end" : 1
  "Free" : 2
```

*The real number of pods that night was 131. Another 109 pod addresses were reserved and unused, and still nothing could grow.*

"We ran out of addresses for pods that don't exist?" Kiran asks.

"Think of a car park," Manoj says. "240 places have a 'reserved' sign, and 131 cars are in it. The next driver sees only the signs."

Upgrades make it worse. An upgrade with one surge node needs 31 free addresses before it can start. The cluster was one upgrade away from being unable to patch (update) itself.

> **Mini-challenge:** keep the same /24 and the same one ILB (internal load balancer) address. How many nodes could the subnet hold with `maxPods: 20`? And with `maxPods: 110`, a value some teams choose "to be safe"?
>
> <details><summary>Answer</summary>
>
> 251 usable minus 1 for the ILB leaves 250. At `maxPods: 20` each node needs 21, so 250 ÷ 21 = 11 nodes. At `maxPods: 110` each node needs 111, so only **2** nodes. "To be safe" would have stopped the cluster from growing past two nodes.
>
> </details>

### And then there's DNS

While he looks, Manoj sees something else in the Container Insights (Azure monitoring) data. CoreDNS is the busiest program in `kube-system`. It answers about **9,000 queries a second**, for a cluster that serves about 1,200 requests a second.

Most answers are `NXDOMAIN`: "no such name". And the p99 latency of `catalog-api` shows a strange delay. About 1 in 2,000 requests takes **just over 5 seconds**.

The 5 seconds always happen before the SQL connection opens.

Both problems come from the same setting: `ndots:5` in every pod's `/etc/resolv.conf` (the DNS settings file).

### What you write on the whiteboard

You list the decisions the team has to make, in order:

1. **Stop the damage now**: keep the new node pool on its new subnet. Turn off the node image upgrade until there is spare room.
2. **Choose a network model that doesn't use VNet addresses for pods**: Azure CNI Overlay with the Cilium dataplane. Cilium also replaces Azure NPM before NPM ends on Linux.
3. **Plan addresses again with Manoj's IPAM**: node subnets sized for nodes. A pod CIDR and a service CIDR that never overlap the hub, the spokes or the warehouses.
4. **Fix DNS**: lower `ndots`, use full names for outside hosts, and cache on each node.
5. **Make outgoing traffic clear and planned**: all of it goes through Azure Firewall in the hub. Incoming traffic uses an internal load balancer.

"Can't we simply take a bigger subnet?" Ritu asks.

"We can," Manoj says. "Then we get the same night again, only later."

## Under the hood

Start at the bottom: how does one pod get one address? Services and names stand on top of that. When you know them, the choice between the AKS plugins is much easier.

A **Service** is a stable address in front of pods that change.

### The four rules of the Kubernetes network model

Think of the cluster as an office building with a phone system.

1. **Every pod gets its own IP address**, unique in the whole cluster. Every desk has its own phone number. No two desks share one.
2. **Every pod can reach every other pod, on any node, without NAT.** Any desk can call any other desk directly. The person who answers sees the caller's real number, not the company's main number.
3. **Agents on a node (the kubelet, system programs) can reach every pod on that node.** The floor manager can call any desk on the floor. This is how health probes work.
4. **Containers in a pod share one network namespace** (one private network view), so they reach each other on `localhost`. People at the same desk share one phone.

Kubernetes defines these rules and leaves the work to the CNI plugin. It is just as important to know what Kubernetes does **not** promise:

- It doesn't promise that anything **outside** the cluster can reach a pod IP. Whether your VNet, your hub or your warehouses can depends on the CNI mode.
- It doesn't promise **separation**. Rule 2 means "everything can talk to everything" by default. Network policies (enforced by Cilium, Azure NPM or Calico) take that away. [Chapter 8](#k8s-security) does this properly.
- It doesn't promise that pod IPs **stay the same**. A replaced pod gets a new IP. That is why Services exist.

```mermaid
flowchart LR
  subgraph n1["Node 1, IP 10.40.16.4"]
    P1["Pod basket-api<br/>10.244.0.17"]
    P2["Pod catalog-api<br/>10.244.0.23"]
    K1["Kubelet<br/>probes pods on node 1"]
  end
  subgraph n2["Node 2, IP 10.40.16.5"]
    P3["Pod checkout-api<br/>10.244.1.9"]
    P4["Pod order-worker<br/>10.244.1.31"]
  end
  P1 -->|"rule 2: direct,<br/>no NAT"| P3
  P2 -->|"rule 2: same node,<br/>no NAT"| P1
  K1 -->|"rule 3"| P2
  P4 -->|"rule 2: sees real<br/>source 10.244.1.31"| P2
```

*The model: one flat network, every pod reachable, no NAT between pods. Moving packets between nodes is the CNI's job.*

**In plain English:** every pod gets its own address. Any pod can call any other pod by that address, as if they were all on one big network.

But an office phone number stays with a desk for years. A pod's IP lasts only as long as the pod. The next pod gets a different number. A minute later the old number can go to a stranger.

#### Worked example: one call, four rules

Take one `checkout-api` request on Overlay and watch which rule does the work:

| What happens | Source the receiver sees | Rule |
|---|---|---|
| `checkout-api` (10.244.1.9, node 2) calls a `basket-api` pod (10.244.0.17, node 1) | 10.244.1.9, the real pod IP | 2 |
| The kubelet on node 1 probes `basket-api` on `/healthz/ready` | The node's own address, 10.40.16.4 | 3 |
| `basket-api` sends spans to its `otel-agent` sidecar | `localhost` | 4 |
| A warehouse system at 10.30.4.20 tries 10.244.0.17 directly | Nothing arrives: Overlay pod IPs aren't routed outside the cluster | None of the four |

The model is a promise **inside** the cluster only.

> **Boundary check:** the four rules apply to pods on the pod network. Pods with `hostNetwork: true` (CNI agents, some monitoring DaemonSets) do not follow rule 1. They use the node's IP and ports. So two of them can't use the same port, and network policy treats them as node traffic.

**Edge cases and exceptions:**

- **A saved pod IP.** A client may store a pod IP (in a config file, or a long-lived DNS answer from a headless Service). Later it can reach a *different* pod that got the same address. Call Services by name and let DNS and EndpointSlices follow the pods.
- **Probes and default-deny** (block everything unless allowed). Rule 3 traffic comes from the node, not from a pod. When [Chapter 8](#k8s-security) adds default-deny policies, check how your policy tool treats node traffic. If it blocks it, the kubelet's probes fail and pods become unready.

> **Mini-challenge:** rule 2 says "no NAT between pods". But on Overlay the hub firewall sees every pod's traffic arriving from a node IP. Is the cluster breaking the rules?
>
> <details><summary>Answer</summary>
>
> No. Rule 2 covers pod-to-pod traffic **inside** the cluster, which really has no NAT. Traffic that **leaves** the cluster for the firewall is outside the model. Overlay changes its sender address to the node's IP (SNAT). Both statements are true.
>
> </details>

### How a pod gets its IP address

When the kubelet starts a pod, it asks the container runtime to create the **sandbox** (the pause container from [Chapter 3](#k8s-pod-lifecycle)) and its network namespace. The runtime then calls the **CNI plugin** with an `ADD` command. On AKS with Azure CNI, this happens:

1. The plugin asks an IP address manager for an address.
2. It creates a **veth pair**: a virtual cable. One end is inside the pod's namespace as `eth0`, the other is on the node.
3. It sets up routes and returns the IP.

When the pod is deleted, a `DEL` command gives the address back.

```mermaid
sequenceDiagram
  participant KL as Kubelet
  participant CT as containerd
  participant CNI as Azure CNI plugin
  participant IPAM as IP address manager on the node
  participant AZ as Azure network control plane
  KL->>CT: create pod sandbox
  CT->>CT: create network namespace
  CT->>CNI: ADD, namespace path, pod name
  CNI->>IPAM: request an IP for this pod
  alt flat CNI, addresses pre-allocated to the node
    IPAM-->>CNI: next free IP from the node's reserved block
  else dynamic pod subnet
    IPAM->>AZ: top up a batch from the pod subnet if running low
    IPAM-->>CNI: IP from the batch
  else Overlay
    IPAM-->>CNI: next IP from the node's slice of the pod CIDR
  end
  CNI->>CNI: create veth pair, set routes in pod and host
  CNI-->>CT: result with pod IP
  CT-->>KL: sandbox ready, start containers
```

*The only real difference between the Azure CNI modes is where the address comes from. After that, it looks the same to the pod.*

The CNI sections below explain how each mode gives out addresses and routes traffic. First come the layers that sit on top of all of them.

**In plain English:** before your app starts, a plug-in gives the pod's private network an address and connects a virtual cable to the node. When the pod goes away, the address goes back to be used again.

**An everyday comparison:** a hotel check-in.

- The receptionist (CNI plugin) takes a key card from the drawer (IP address manager) and connects the room phone (veth pair).
- Flat Azure CNI is a hotel that gives 30 room numbers to every floor as soon as the floor opens, booked or not.
- Overlay is a hotel where each floor numbers its own rooms from a private list that the city's post office never sees.

But hotel guests check out at the desk. A node that crashes never runs `DEL`. So the address manager must notice and take back the lost addresses itself.

#### Worked example: Pending versus ContainerCreating

Saturday's pods were `Pending` because no node could be added. A different failure looks different. Knowing which one you have saves an hour:

| What you see | What it means | Where the problem is |
|---|---|---|
| `Pending`, event `FailedScheduling` | No node has room, and the autoscaler couldn't add one | Capacity, or the node subnet (Saturday) |
| `ContainerCreating`, event `FailedCreatePodSandBox` with an IP allocation error | The pod has a node, but the CNI couldn't get it an address | The pod subnet or the node's IP pool |

"To me, both of them look stuck," a developer from the catalog team says.

"Ask one question," Manoj says. "Does the pod have a node already?"

> **Boundary check:** `ADD` runs once for each pod **sandbox**, not for each container. A crashed app container restarts inside the same sandbox and keeps its IP. A new sandbox (pod created again, node rebooted) gets a new IP.

**Edge cases and exceptions:**

- **`maxPods` is chosen when the node pool is created.** On flat CNI it also sets how many addresses are reserved. Changing it usually means a new node pool and a move, so choose it carefully. For example, to go from 30 to 50 pods per node, you build a second pool and move everything.
- **A dynamic pod subnet can run out on its own.** Nodes join without problems, then pods stay in `ContainerCreating`. Alert on free addresses in the **pod** subnet, not only the node subnet.

### Services: a stable name in front of moving pods

Pods are replaceable: every rollout, scale change and node drain replaces them, and each new pod has a new IP. A **Service** is the stable front. It has a fixed virtual IP, a DNS name, and a label selector that picks the pods behind it.

Think of it as a **department's main phone number**. Callers dial one number, and the call goes to whoever is at a desk today.

There are four kinds, and three of them are built on top of each other:

| Type | What you get | Typical use at CloudCart |
|---|---|---|
| `ClusterIP` (default) | A virtual IP reachable only inside the cluster | Every internal API: `basket-api`, `catalog-api` |
| `NodePort` | ClusterIP **plus** a port (30000–32767) opened on every node | Rarely directly; it's what a cloud load balancer targets |
| `LoadBalancer` | NodePort **plus** an Azure Load Balancer rule that points at the nodes | The front door of the ingress or gateway, internal or public |
| Headless (`clusterIP: None`) | **No** virtual IP; DNS returns the pod IPs themselves | StatefulSets (apps with their own data), where clients must reach one specific pod ([Chapter 7](#k8s-stateful-storage)) |

(`ExternalName` is a fifth kind. It is only a DNS alias (second name) for an outside name. It forwards no traffic itself.)

```mermaid
flowchart TB
  C["Client in another VNet<br/>or on the internet"] --> LB["Load Balancer<br/>front-end IP, rule on port 443"]
  LB --> NP["NodePort 31443<br/>open on every node"]
  NP --> CIP["ClusterIP 10.245.12.7<br/>virtual, exists only as rules"]
  IN["Pod inside the cluster"] --> DNS["CoreDNS:<br/>gateway.platform.svc.cluster.local"]
  DNS --> CIP
  CIP --> EP1["Pod 10.244.0.17"]
  CIP --> EP2["Pod 10.244.1.9"]
  CIP --> EP3["Pod 10.244.2.40"]
```

*A LoadBalancer Service contains a NodePort, which contains a ClusterIP. The ClusterIP is not on any network card. It is only a rule on every node.*

Two settings change how a LoadBalancer or NodePort Service behaves:

- **`externalTrafficPolicy: Cluster`** (the default) lets any node accept the traffic and send it to a pod on any node. It spreads load evenly but adds one extra step. It also **SNATs** (replaces) the client's source IP, so the pod sees a node IP.
- **`externalTrafficPolicy: Local`** only sends traffic to pods on the node that received it. The Azure Load Balancer's health probe checks a special health port, so it stops using nodes with no local pod. You keep the **real client IP** and avoid the extra step. The cost is uneven load if pods are not spread evenly.

**In plain English:** a Service is a permanent name and address for a changing group of pods. Callers use the Service. Kubernetes keeps track of which pods are behind it today.

But a real switchboard is one box that you could unplug. A ClusterIP is not on any box. Every node's kernel has its own copy of the forwarding rule. So a broken kube-proxy on one node only hurts callers on that node. The fault then looks random.

#### Worked example: the uneven `Local` gateway

The internal gateway Service uses `externalTrafficPolicy: Local`. It has four gateway pods on three nodes: one, one and two. The Azure Load Balancer spreads connections about evenly across **healthy nodes**, not pods:

| Node | Gateway pods | Share of connections | Share per pod |
|---|---|---|---|
| Node 1 | 1 | about 33% | about 33% |
| Node 2 | 1 | about 33% | about 33% |
| Node 3 | 2 | about 33% | about 17% each |

The two single pods do twice the work of each of the other pods. With `Cluster`, each pod would get about 25%. The price is an extra step and a hidden client IP.

CloudCart kept `Local`. It added a topology spread constraint (a rule to spread pods) so that gateway pods go one on each node.

> **Boundary check:** a Service works at layer 4 (connections, not HTTP requests). It doesn't retry or balance single HTTP requests. It doesn't know that a pod is slow. It knows a pod is unhealthy only through readiness.

**Edge cases and exceptions:**

- **A spelling mistake in the selector.** The Service exists, DNS works, and there are no endpoints. In iptables mode kube-proxy adds a reject rule, so callers quickly get "connection refused". Check `kubectl get endpointslices` before you blame the network.
- **NodePorts are open on every node.** The node subnet's NSG (network security group, a simple firewall) decides who can reach 30000–32767. Don't assume "internal" means nobody can reach it.

> **Mini-challenge:** the `loyalty-api` Service selects `app: loyalty`, but the pods are labelled `app.kubernetes.io/name: loyalty-api`. A developer runs `curl http://loyalty-api.loyalty` from another pod. What happens, and which one command proves it?
>
> <details><summary>Answer</summary>
>
> DNS returns the ClusterIP, and the connection is refused at once, because the Service has no endpoints. `kubectl -n loyalty get endpointslices -l kubernetes.io/service-name=loyalty-api` shows an empty list. Fix the selector, not the network.
>
> </details>

### EndpointSlices: the list behind the Service

The Service is the name. The **EndpointSlice** is the list of who is really behind it. The EndpointSlice controller watches pods that match the selector. It writes their IPs, ports and **conditions** into slices. Each slice holds up to 100 endpoints (by default):

- **`ready`**: the pod passes readiness and isn't stopping. Traffic goes here.
- **`serving`**: the pod passes readiness, even if it is stopping.
- **`terminating`**: the pod is shutting down.

These conditions cause the shutdown race in [Chapter 3](#k8s-pod-lifecycle). When a pod starts to stop, its endpoint becomes not ready, and every user of the list must notice.

Splitting into slices matters for large systems. The older `Endpoints` object held every address of a Service in one object. So a 1,000-pod Service rewrote one huge object (and sent it to every node) on every change.

With slices, each update sends only the slice that changed. The old `Endpoints` API is deprecated (being phased out) in recent releases. Anything that still reads it, such as old ingress controllers or scripts, should move to EndpointSlices.

A related setting is **`trafficDistribution: PreferClose`**. It asks the proxy to prefer endpoints in the caller's own zone. For example, a `basket-api` pod in zone 1 then calls a `catalog-api` pod in zone 1. On Azure, **traffic between availability zones has been free since May 2024**. So on AKS this is a choice about speed, not cost. Check the current docs for its status on your version.

**In plain English:** the Service is the name on the door. The EndpointSlice is the list of who is inside now and whether each one is ready to help. Everything that sends traffic reads that list.

"So when a pod dies, the Service gets a new address?" Amit asks.

"No," Manoj says. "The name stays, and its address stays. Only the list behind it changes."

**An everyday comparison:** a list of who is on duty, kept next to the switchboard. It is printed on separate pages of up to 100 names. When one person goes home, you print only one page again, not the whole book. Every operator swaps in the new page.

#### Worked example: a sale-day scale-out

Illustrative. In month 8's flash sale (a short sale with huge traffic), `catalog-api` runs 400 pods across 40 nodes. That is four slices.

When one pod is replaced, the controller rewrites **one** slice of about 100 entries. Each of the 40 kube-proxies (or Cilium agents) receives only that one slice. With the old `Endpoints` object, each change sent all 400 addresses to all 40 nodes.

> **Boundary check:** slices become correct after a short time and have no order. For a moment, a reader can see the same endpoint in two slices, or an old slice next to a new one.

**Edge cases and exceptions:**

- **`publishNotReadyAddresses: true`** puts not-ready pods into DNS for a headless Service. StatefulSet pods use it to find each other while they start ([Chapter 7](#k8s-stateful-storage)).
- **Stopping but still serving.** A `Local` Service may have no ready endpoints on a node. Recent kube-proxy versions then use endpoints that are stopping but still `serving`. So a draining node doesn't silently lose traffic. Check the current docs for how your dataplane handles it.
- **`PreferClose` with uneven zones.** Say zone 1 has two pods and zone 3 has six. Callers in zone 1 all crowd onto two pods. Spread replicas evenly across zones before you prefer close ones.

### kube-proxy: turning a virtual IP into a real one

Nobody owns a ClusterIP. No network card answers ARP (the "who has this address?" question) for `10.245.12.7`. Instead, **kube-proxy**, a DaemonSet (one pod on every node), watches Services and EndpointSlices.

It sets up the node's kernel. A packet sent to the virtual IP gets a real pod IP before it leaves the sending pod's node. There are three ways to do that.

#### iptables mode: a list of rules, read top to bottom

This is the default on AKS without Cilium. kube-proxy writes chains (ordered lists) of **iptables** rules into the `nat` table:

- `KUBE-SERVICES` matches the target ClusterIP and port, and jumps to a chain for that Service, `KUBE-SVC-…`.
- `KUBE-SVC-…` picks a backend (a pod behind the Service) **at random** using probability rules. With three backends: 1/3, then 1/2 of the rest, then the remainder. It then jumps to a chain for that endpoint, `KUBE-SEP-…`.
- `KUBE-SEP-…` does the **DNAT**: it changes the target address to the pod IP and port.

The kernel's **conntrack** table (list of open connections) remembers the change. So the rest of the connection and its replies follow the same path without reading the rules again.

```mermaid
sequenceDiagram
  participant SRC as checkout-api pod
  participant NF as Node kernel, iptables nat table
  participant CT as conntrack table
  participant DST as basket-api pod 10.244.1.9
  SRC->>NF: SYN to 10.245.12.7 port 80
  NF->>NF: KUBE-SERVICES matches the ClusterIP
  NF->>NF: KUBE-SVC picks an endpoint at random
  NF->>NF: KUBE-SEP rewrites destination to 10.244.1.9 port 8080
  NF->>CT: record the translation
  NF->>DST: SYN to 10.244.1.9 port 8080
  DST-->>NF: SYN-ACK from 10.244.1.9
  NF->>CT: look up the connection
  NF-->>SRC: reply rewritten to come from 10.245.12.7 port 80
  Note over SRC,DST: Later packets on this connection skip the rule walk
```

*The ClusterIP is swapped on the sender's node. The packet that crosses the network already has a real pod IP as its target.*

It works well, and most clusters run it. Its limits show in large clusters:

- **The number of rules grows with Services × endpoints.** Tens of thousands of rules are normal in big clusters.
- **Updates are costly.** A change rewrites large parts of the table. This takes longer as the table grows, so endpoint changes reach the kernel later. That makes the shutdown race longer.
- **Balancing is per connection only.** A long-lived HTTP/2 or gRPC connection stays on one pod for its whole life, however many pods you add.

#### IPVS mode: a hash table instead of a list

**IPVS** is the kernel's built-in layer-4 load balancer. In IPVS mode, kube-proxy creates one virtual server for each Service and adds the pods as real servers. Lookups use a hash table (an index), so they are fast at any size.

It also offers more ways to balance (round robin, least connections and others). It still needs conntrack and some iptables rules for special cases.

Upstream Kubernetes has since added an **nftables** mode and has said that IPVS is declining. On AKS, IPVS is a non-default kube-proxy setting, so check the current docs before you choose it. In 2026, the real choice on AKS is between the default iptables mode and replacing kube-proxy completely with Cilium.

#### eBPF: translate at the socket, skip the rules

**eBPF** lets small, checked programs run inside the kernel at fixed points, without changing the kernel. **Cilium** uses it to replace kube-proxy completely:

- **Load balancing at the socket** (the app's connection point). When a pod calls `connect()` to a ClusterIP, an eBPF program on the socket picks a backend and connects **straight to the pod IP**. There is no NAT on each packet for that connection.
- **eBPF maps** (hash tables in the kernel) hold Services and backends. So lookups and updates cost the same with ten Services or ten thousand.
- The same dataplane enforces **network policy** by identity (labels), not by lists of IPs. It can also report every flow for monitoring.

```mermaid
flowchart TB
  P["Pod calls connect<br/>to ClusterIP 10.245.12.7"] --> Q{"Which dataplane?"}
  Q -->|"iptables"| I1["Walk KUBE-SERVICES<br/>and KUBE-SVC chains"]
  I1 --> I2["DNAT per packet,<br/>conntrack remembers"]
  Q -->|"IPVS"| V1["Hash lookup of<br/>the virtual server"]
  V1 --> V2["DNAT, conntrack,<br/>choice of algorithm"]
  Q -->|"eBPF with Cilium"| E1["Socket hook rewrites<br/>the connect target"]
  E1 --> E2["Packets go straight<br/>to the pod IP"]
  I2 --> D["Backend pod"]
  V2 --> D
  E2 --> D
```

*Three ways to keep the same promise. They differ in the cost of updates at large size, the work per packet, and what else the dataplane can do.*

> **Aha!** With Cilium, `kubectl get pods -n kube-system` shows no `kube-proxy` pods at all. `iptables -t nat -L` on a node shows almost nothing for Services. Engineers who debug by reading iptables need new tools: `cilium` and `hubble` commands, or ACNS flow logs.

**In plain English:** a ClusterIP is not a real address. Something on every node must swap it for a real pod address before the packet leaves. kube-proxy (or Cilium) does this, and the three modes are three ways to do the swap.

**An everyday comparison:** a company mail room.

| Mode | What the mail room does |
|---|---|
| **iptables** | A clerk reads a long list from top to bottom for every new letter |
| **IPVS** | The clerk has an index and goes straight to the right page |
| **eBPF** | The address is corrected at the sender's own desk, before the letter reaches the mail room |

But in all three, only the **first** packet of a connection is looked up. Every later packet follows the conntrack entry or the connected socket.

#### Worked example: how "random" is the iptables choice?

The `KUBE-SVC` chain for `basket-api`'s three pods looks like this:

| Rule | Matches with probability | Share of all new connections |
|---|---|---|
| 1 | 1/3 | 1/3 |
| 2 | 1/2 of what's left | 1/2 × 2/3 = 1/3 |
| 3 | Everything left | 1/3 |

This is fair for **new connections**. Now remember the war story below. Six `catalog-api` pods each hold one long-lived HTTP/2 connection to `pricing`. Six connections can reach at most six of the twelve `pricing` pods, however fair each random choice was.

> **Boundary check:** in every mode, Service balancing is per connection, at layer 4, and knows nothing about load. For balancing each request, sending to the least busy pod, or retries, you need a client library, a gateway or a mesh, never kube-proxy.

**Edge cases and exceptions:**

- **conntrack fills up.** A service that opens a new connection for every request can fill the node's conntrack table. Then the kernel starts to drop new packets (`nf_conntrack: table full` in the kernel log). First reuse connections. Then tune the table.
- **UDP has no goodbye.** When a CoreDNS pod is replaced, conntrack entries that point at it must be removed. If not, DNS queries keep going to a dead address until the entries expire. kube-proxy and Cilium do this. Bugs here have caused DNS timeouts in the past. Keep CoreDNS stable with a PDB and keep the dataplane patched.

> **Mini-challenge:** you scale `basket-api` from 3 to 4 pods. What are the new probabilities in its `KUBE-SVC` chain? Do the existing connections move?
>
> <details><summary>Answer</summary>
>
> 1/4, then 1/3, then 1/2, then everything left. So each pod gets a quarter of **new** connections. Existing connections don't move. conntrack keeps them on their old pods until they close.
>
> </details>

### When a node's connection table fills up

The Linux kernel keeps a table of connections, called conntrack. It is used when addresses are rewritten, as when kube-proxy sends Service traffic to a pod. The table has a fixed maximum number of entries. When it is full, the kernel drops packets that would start new connections. Old connections keep working, so the fault looks random. CPU and memory can look normal.

Long-lived connections make this likely. For illustration, a node runs 20 gateway pods, each holding 40,000 WebSockets (long-lived two-way connections). That is 800,000 entries before health checks and calls to other services. Lose two nodes and their users reconnect to the rest, so each table grows fast.

What you do:

- Watch the current count against the maximum on each node, and alert at a level such as 70%.
- Spread the connections over more nodes, with fewer on each.
- Reuse connections between services, so fewer are opened and closed.
- Raise the maximum through the AKS node configuration, within its allowed range. Keep room for a reconnect storm.
- Make clients wait a random, growing time before they reconnect.

On a node, these two values show how full the table is:

```bash
cat /proc/sys/net/netfilter/nf_conntrack_count
cat /proc/sys/net/netfilter/nf_conntrack_max
```

To confirm a past problem, look for `nf_conntrack: table full` in the kernel log. Then run a load test that drops one node. The new connections should all succeed, with the count well under the maximum.

### CoreDNS: the cluster's phone book

Every Service gets a DNS name: `<service>.<namespace>.svc.cluster.local`. **CoreDNS** is a Deployment in `kube-system`, behind a Service whose ClusterIP is the cluster's **DNS service IP**. It answers those names from the Kubernetes API and sends everything else upstream (to the next DNS server). On AKS, "upstream" is whatever DNS the VNet uses:

- Azure DNS at `168.63.129.16`; or
- your own DNS servers, such as a DNS Private Resolver in the hub. This is how private endpoint names turn into private IPs.

AKS lets you add CoreDNS settings through a `coredns-custom` ConfigMap. You don't edit the managed one.

The kubelet writes each pod's `/etc/resolv.conf`. In the `catalog` namespace on AKS it looks like this:

```plaintext
nameserver 10.245.0.10
search catalog.svc.cluster.local svc.cluster.local cluster.local <vnet-dns-suffix>
options ndots:5
```

(The fourth search domain is the VNet's internal DNS ending. Its exact form depends on the VNet's DNS settings.)

**In plain English:** CoreDNS turns Service names into addresses for every pod. It passes every other name to the network's own DNS. If it is slow or down, every service that looks up a name is slow or down.

**An everyday comparison:** a receptionist with the company phone list. Ask for "basket" and she knows the number. Ask for an outside company and she calls a number enquiry service for you.

But this receptionist is a pod. She can be evicted, slowed down or moved like any other pod. That is how CoreDNS lost its node in [Chapter 2](#k8s-control-plane).

"A name lookup fails," Kiran says. "Where do I look first?"

"Is it one of our names?" Manoj asks. "Then ask CoreDNS. If it isn't, look at the DNS that CoreDNS asks."

> **Boundary check:** CoreDNS only knows cluster names. For everything else it is only as correct as the upstream DNS it asks. If the VNet's own DNS servers can't resolve `privatelink` zones, pods get public addresses for private endpoints, and the firewall drops the traffic. For example, `catalog-api` asks for its SQL database and then waits for an answer that never comes.

**Edge cases and exceptions:**

- **Your own VNet DNS that doesn't forward to `168.63.129.16`** (directly or through a DNS Private Resolver) breaks private endpoint names for every pod. Fix it in the hub's DNS design ([Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16)), not in CoreDNS.
- **`coredns-custom` changes need a reload.** The AKS docs tell you to restart the CoreDNS deployment after you change it. Until then the old settings are used.

### ndots:5: the setting that multiplies your queries

`ndots:5` means: "if a name has **fewer than five dots**, first try it with each search domain added. **Only then** try it as written". It exists so that `basket-api` and `basket-api.basket` find the right Service. But almost every outside name has fewer than five dots.

When `catalog-api` connects to `sql-cloudcart-prod.database.windows.net` (three dots), the resolver (the DNS code in the app's system) tries:

```mermaid
sequenceDiagram
  participant APP as catalog-api, glibc resolver
  participant DNS as CoreDNS
  participant UP as Upstream DNS in the hub
  APP->>DNS: A and AAAA for name plus catalog.svc.cluster.local
  DNS-->>APP: NXDOMAIN twice
  APP->>DNS: A and AAAA for name plus svc.cluster.local
  DNS-->>APP: NXDOMAIN twice
  APP->>DNS: A and AAAA for name plus cluster.local
  DNS-->>APP: NXDOMAIN twice
  APP->>DNS: A and AAAA for name plus the VNet suffix
  DNS->>UP: forward, not a cluster name
  UP-->>DNS: NXDOMAIN
  DNS-->>APP: NXDOMAIN twice
  APP->>DNS: A and AAAA for the name as written
  DNS->>UP: forward
  UP-->>DNS: private endpoint address
  DNS-->>APP: answer, after ten queries
```

*Ten queries for one name, and eight of them are sure to fail. Multiply that by every outgoing call that does not reuse a connection.*

That explained the 9,000 queries a second. The **5-second** delays had a second cause. glibc (the standard Linux C library) sends the A (IPv4) and AAAA (IPv6) queries at the same time from the **same UDP socket**.

Under load, the kernel's conntrack has a race (a timing bug) with these two UDP packets, and one can be lost. The resolver waits its default **5-second timeout** before it tries again. One request in a couple of thousand hit this, and it always cost exactly 5 seconds.

The fixes, cheapest first:

1. **Write outside names in full, with a dot at the end**, in configuration (`sql-cloudcart-prod.database.windows.net.`). The last dot means "this name is complete; don't search". It works, but people forget it, and some libraries and TLS (encryption) checks do not like it.
2. **Lower `ndots` for each pod** with `dnsConfig` (`ndots: 2` is a common choice). Short names inside the cluster, like `basket-api.basket`, still work through the search list. Names with two or more dots go straight out.
3. **Reuse connections.** The `HttpClient` and SQL connection pooling advice in [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) reduces lookups by a very large amount.
4. **Save DNS answers on every node.** Upstream **NodeLocal DNSCache** runs a small DNS cache program on each node, at a local address. Pod queries skip conntrack, and most answers come from the local cache. Other queries go to CoreDNS over **TCP**, which avoids the UDP race completely. AKS also offers its own node-local DNS option. With Cilium's kube-proxy replacement, the upstream add-on needs extra setup. So check the current AKS docs for the supported way on your cluster.
5. **Use `single-request-reopen`** in `dnsConfig.options` for images that use glibc. It sends A and AAAA from different sockets. It doesn't help images that use musl (a different C library), such as Alpine, which ignore it.

CloudCart did 2, 3 and 4. CoreDNS queries fell from about 9,000 a second to about 1,100, and the 5-second delays stopped.

> **Watch out!** A lower `ndots` changes how medium-length names are looked up. With `ndots: 2`, a name with two or more dots is tried **as written first**. So `basket-api.basket.svc` now costs one wasted upstream lookup before the search list finds it. Choose one habit: short names (`basket-api` or `basket-api.basket`) or the full `basket-api.basket.svc.cluster.local`. With the default `ndots:5`, even the full name has only four dots and is searched first. That is one more reason to lower `ndots`.

**In plain English:** for any name with fewer than five dots, the pod thinks it might be an internal name. It tries every internal ending first. So one outside name costs ten queries.

**An everyday comparison:** you ask the receptionist for "Bharat Stores, accounts". She checks every department on your floor, then the whole building, then the business park. Only then does she call the outside line.

#### Worked example: where 9,000 queries a second came from

Illustrative. There are 1,200 requests a second. Suppose about 900 of them look up an outside name, because the client opened a new connection. Each lookup costs ten queries with `ndots:5`: 900 × 10 = **9,000**. After `ndots: 2`, each costs two. Reusing connections also cuts the lookups to a few hundred a second.

> **Mini-challenge:** `checkout-api` calls `api.payments-provider.example` (two dots). How many DNS queries does one lookup cost with `ndots:5`, and with `ndots: 2`, if the name exists?
>
> <details><summary>Answer</summary>
>
> With `ndots:5`: four search endings × A and AAAA = 8 failures, plus 2 for the name as written: **10**. With `ndots: 2`, the name has two dots, so it is tried as written first: **2**.
>
> </details>

> **Boundary check:** a lower `ndots` cuts the number of queries. That makes the 5-second conntrack race rarer, but still possible. Only removing the race makes it go away: TCP to a local cache on the node, or separate sockets with `single-request-reopen`.

**Edge cases and exceptions:**

- **.NET on Linux doesn't cache DNS itself**, and glibc has no cache either. Every new connection does a new lookup. So connection pooling with a sensible `PooledConnectionLifetime` fixes DNS load as well as speed.
- **Alpine and other musl-based images** handle search differently from glibc and ignore some options. Test DNS settings for each base image.

### The AKS network plugins, one by one

AKS offers several ways to keep the four rules. The most important difference is: **where do pod IP addresses come from?** The answer decides three things. How many VNet addresses you use, whether the rest of your network can reach pods directly, and how big the cluster can grow.

**In plain English:** some modes give every pod a real address on your company network. Others give pods private numbers that only the cluster understands. Real addresses are easy for outsiders but use a lot of address space. Private numbers are cheap, and outsiders can't see them.

**An everyday comparison:** a block of flats.

| Mode | How the building numbers flats |
|---|---|
| **Flat Azure CNI** | Registers a post address for every flat with the post service on opening day, used or not |
| **Dynamic pod subnet** | Registers an address only when someone moves in |
| **Overlay** | The building has one post address and numbers the flats inside, so the post worker never sees them |
| **kubenet** | The same, but with a handwritten list of flats taped to the front door (the route table) |
| **Cilium** | Not a numbering method. It is how the building sorts its post after it arrives |

But in Overlay, there is no doorman step in between. Azure's network itself knows which node holds which pod range.

#### kubenet: the legacy you migrate away from

With **kubenet**, nodes get VNet IPs, but pods get IPs from a separate **pod CIDR** (pod address range) that the VNet knows nothing about. Each node owns a part of that range. AKS writes a **route table** (a UDR) on the subnet with one route for each node: "pods 10.244.3.0/24 live behind node 10.40.16.7".

Traffic that leaves the cluster gets the node's IP (NAT).

It uses few VNet addresses, but it has real limits:

- an extra routing step through the route table;
- a maximum of a few hundred nodes, because route tables have a maximum number of routes;
- no Windows node pools;
- few network policy options.

**kubenet retires on 2028-03-31**, and you should move to **Azure CNI Overlay**. It keeps kubenet's good idea (pods not on the VNet) and removes the route table. A new cluster on kubenet in 2026 is technical debt (work you must redo later) from the first day.

#### Flat Azure CNI: pods are first-class VNet citizens

With **flat Azure CNI**, pods get **real VNet IP addresses from the same subnet as their node**. Microsoft now calls it the "node subnet" model, and treats it as legacy (old) like kubenet. A pod at `10.40.1.57` can be reached from anywhere the VNet connects to.

That means peered (linked) spokes, the hub, and on-premises (your own buildings) over ExpressRoute (a private line to Azure). Firewalls and NSGs see real pod IPs.

The price is how addresses are given out. When a node joins, Azure adds **`maxPods` extra IP addresses** to its network card at once, whether or not those pods ever exist. That is what hit CloudCart.

**The IP maths for flat Azure CNI:**

> **Addresses needed = (maximum nodes + surge nodes) × (maxPods + 1) + other things in the subnet**. Other things are internal load balancer IPs and private endpoints. Every subnet also loses **5** addresses to Azure.

Here is CloudCart's real need: up to **40 nodes** across all pools at peak, plus **4 surge nodes** for upgrades:

| maxPods per node | Per node | 44 nodes need | Smallest subnet that fits | Usable addresses |
|---|---|---|---|---|
| 30 (the usual default) | 31 | 1,364 | /21 | 2,043 |
| 50 | 51 | 2,244 | /20 | 4,091 |
| 110 | 111 | 4,884 | /19 | 8,187 |

A /19 is 8,192 addresses from a spoke's address space, for one cluster. In a hub-and-spoke network, every spoke must fit in one plan that also covers on-premises ranges. Then this is the difference between "fine" and "we need a new address block from the network team, and they need six weeks".

> **Mini-challenge:** the loyalty team wants its own flat-CNI node pool in a /25 subnet. It uses `maxPods: 20`, autoscaling to 4 nodes and 1 surge node for upgrades. There is also one internal load balancer address in the same subnet. Does it fit? What is the largest maximum node count the /25 could support?
>
> <details><summary>Answer</summary>
>
> A /25 has 128 addresses, minus Azure's 5, so 123 usable. Each node needs 20 + 1 = 21. Five nodes (4 plus 1 surge) need 105, plus 1 for the ILB is 106. So it fits, with 17 spare.
> The limit is (123 − 1) ÷ 21 = 5.8, so 5 nodes in total including surge. So the autoscaler maximum is **4** if one surge node must always be possible. With Overlay, the same /25 would hold over a hundred nodes.
>
> </details>

> **Try this yourself:** on any flat-CNI cluster, run `az network vnet subnet list-available-ips` against the node subnet. Then add one node to a node pool and run it again. The count drops by `maxPods + 1`, not by one, before any new pod is placed.

#### Azure CNI with dynamic IP allocation: a separate pod subnet

The **pod subnet** model keeps pods on real VNet addresses. But it takes them from a **separate subnet**, not the node subnet. It gives them out **dynamically** (as needed) in small groups when pods are created.

It does not reserve `maxPods` for each node at the start. Several node pools can share one pod subnet, or each pool can have its own. Then you can apply different NSG rules or route tables to different workloads' pods.

Microsoft has also added a version that gives **fixed-size blocks** of addresses to each node, for very large clusters. Check the current docs for its status and for the exact group sizes.

It is the right model when something outside the cluster really needs to reach pod IPs directly, or to see them as senders. It still uses many more VNet addresses than Overlay. You pay one VNet address for every **running** pod, but not for every **possible** pod.

#### Azure CNI Overlay: pods off the VNet, without kubenet's baggage

With **Azure CNI Overlay**, nodes get VNet IPs from the node subnet. Pods get IPs from a **private pod CIDR** (for example `10.244.0.0/16`) that isn't part of any VNet. Each node gets its own part of the pod CIDR (a /24 per node).

So a /16 covers 256 nodes, and a node can run up to 250 pods.

Why it is better than kubenet:

- **No route table to manage.** Azure's network itself routes pod ranges to nodes. So traffic between pods on different nodes goes directly, **without encapsulation** (no wrapping in another packet) and without a UDR for each node.
- **Size.** No route table limit. Check the current docs for the node and pod limits.
- It supports both **Windows and Linux** node pools.

What you give up:

- **Pods can't be reached from outside the cluster by pod IP.** Incoming traffic arrives through a Service, a load balancer or a gateway.
- **Outgoing traffic gets the node's IP (SNAT).** A firewall in the hub sees node addresses, not pod addresses. So it can't tell `basket-api` from `order-worker` by source IP.

```mermaid
flowchart LR
  subgraph aks["Cluster nodes in snet-aks-nodes 10.40.16.0/22"]
    N1["Node 10.40.16.4<br/>pods 10.244.0.0/24"]
    N2["Node 10.40.16.5<br/>pods 10.244.1.0/24"]
  end
  N1 -->|"pod to pod:<br/>native routing, no NAT"| N2
  N2 -->|"egress: SNAT<br/>to node IP 10.40.16.5"| FW["Azure Firewall<br/>in the hub"]
  FW --> SQL["Azure SQL Database<br/>through a private endpoint"]
  LB["Load Balancer<br/>internal front end"] -->|"inbound via Service"| N1
  ONP["Warehouse network<br/>over ExpressRoute"] -->|"reaches the ILB,<br/>never a pod IP"| LB
```

*Overlay in one picture: pod addresses exist only inside the cluster. The VNet, the hub and on-premises only see node IPs and load balancer IPs.*

The pod CIDR never appears on the VNet. So **every cluster can use the same pod CIDR**. The only rule: it must not overlap anything the pods need to reach, such as the cluster's own VNet, peered VNets and on-premises ranges. This ends the long discussions about address space.

#### Azure CNI Powered by Cilium: the eBPF dataplane

The plugins above decide **where addresses come from**. **Cilium** decides **how packets are handled on the node**. Azure CNI Powered by Cilium combines Azure's IP address management (Overlay or a pod subnet) with Cilium's **eBPF dataplane**. It is GA, and it is the default for AKS Automatic.

What you get:

- **It replaces kube-proxy.** Service load balancing happens in eBPF, as described above.
- **Network policy is built in**, both Kubernetes `NetworkPolicy` and Cilium's own policy types. Rules use pod identity, not lists of IPs. This replaces **Azure NPM**, whose Linux support **retires on 2028-09-30**.
- **It works better in large clusters**: table lookups and small updates instead of rewriting whole tables.

**ACNS** (Advanced Container Networking Services) is a **paid** add-on on top:

- **Network monitoring for containers**: flow logs and network numbers for each pod. This data answers "which pod is talking to what, and is DNS failing?"
- **FQDN filtering** (Cilium only): outgoing rules by DNS name, such as "`checkout-api` may reach `api.payments-provider.example` and nothing else".
- **L7 policy**: rules on HTTP methods and paths, not only ports.

Limits to know:

- The Cilium dataplane is for **Linux** node pools.
- Moving an existing cluster to Cilium can't be reversed.
- Cilium replaces other policy engines; they don't run side by side.

Check the current docs for the requirements before you move.

#### Worked example: Saturday night, replayed on Overlay

The same 8 nodes, the same 131 pods, and the same /24 for the node subnet:

| | Flat Azure CNI (what happened) | Overlay (after the move) |
|---|---|---|
| Node subnet addresses used | 248 + 1 ILB | 8 + 1 ILB |
| Pod addresses on the VNet | 240 reserved, 131 used | 0: pods use `10.244.0.0/16` |
| Room for the batch node and the surge node | No (2 free) | Yes (241 free) |
| Largest cluster the subnet allows | 8 nodes | About 250 nodes; the /16 pod CIDR caps it at 256 anyway |

> **Boundary check:** Overlay hides pods from the VNet. Before you switch, check anything outside the cluster that targets **pod IPs**. Examples are an older ingress controller that gives Application Gateway pod addresses, or a partner's list of allowed pod IPs. A pod CIDR is also chosen once. A /16 means 256 nodes, and growing beyond that needs a rebuild. So choose the range for the cluster you will have in three years.

**Edge cases and exceptions:**

- **The move changes every pod IP.** Firewall rules, SQL firewall entries or NSGs that allowed flat-CNI pod addresses stop matching the next day. First change them to node subnets or, better, to identity-based rules.
- **Mixed Linux and Windows pools.** Cilium covers only the Linux pools, so Windows pods need another answer for network policy. Plan it before the security review, not after.

### Choosing: the CNI chooser

```mermaid
quadrantChart
  title AKS network models, VNet address cost vs direct reachability of pods
  x-axis Low VNet address use --> High VNet address use
  y-axis Pods hidden behind nodes --> Pods directly routable
  quadrant-1 Routable but hungry
  quadrant-2 Ideal if you need it
  quadrant-3 Frugal and simple
  quadrant-4 Worst of both
  Overlay with Cilium: [0.12, 0.2]
  Overlay: [0.15, 0.17]
  kubenet retiring: [0.2, 0.12]
  Pod subnet with Cilium: [0.55, 0.85]
  Pod subnet dynamic: [0.58, 0.82]
  Flat Azure CNI: [0.9, 0.88]
```

*Overlay is in the corner that uses few addresses. If you really need pods that can be reached directly, a dynamic pod subnet uses far fewer addresses than flat CNI.*

```mermaid
flowchart TB
  S["New AKS cluster<br/>or a migration"] --> Q1{"Must anything outside the<br/>cluster reach pods by pod IP,<br/>or see pod IPs as sources?"}
  Q1 -->|"no, the usual case"| OV["Azure CNI Overlay"]
  Q1 -->|"yes"| Q2{"Can it be solved with a<br/>Service, an ILB or<br/>a dedicated node pool?"}
  Q2 -->|"yes"| OV
  Q2 -->|"no"| PS["Azure CNI with a<br/>dynamic pod subnet"]
  OV --> Q3{"Linux node pools<br/>for these workloads?"}
  PS --> Q3
  Q3 -->|"yes"| CI["Add the Cilium dataplane:<br/>network policy, no kube-proxy"]
  Q3 -->|"Windows pools too"| MIX["Cilium for Linux pools,<br/>check current Windows options"]
  CI --> Q4{"Need FQDN egress rules,<br/>L7 policy or flow logs?"}
  Q4 -->|"yes"| AC["Add ACNS, paid"]
  Q4 -->|"no"| DONE["Done"]
```

*kubenet and flat Azure CNI are not end points in this chart. They are starting points that you move away from.*

> **Mini-challenge:** the warehouse scanner company says its gateway only accepts calls from a list of allowed source IPs, "one per calling service". Only `order-worker` calls it. Do you need a pod subnet?
>
> <details><summary>Answer</summary>
>
> No. Put `order-worker` on its own node pool in its own small subnet and keep Overlay. Give the company that subnet's range (or the outgoing IP of the path it takes). The source is still "only `order-worker`", and you don't spend VNet addresses on every pod.
>
> </details>

> **Boundary check:** the chooser answers "where do pod addresses come from?" It doesn't answer "who may talk to whom?" With every model, all pods can reach all pods at first. Separating them is the job of network policy, in [Chapter 8](#k8s-security).

| Model | Pod IPs from | VNet addresses spent | Pods routable from VNet | Status in 2026 |
|---|---|---|---|---|
| kubenet | Private pod CIDR, UDR per node | Nodes only | No | **Retires 2028-03-31** |
| Flat Azure CNI | Node's own subnet, pre-allocated | Nodes × (maxPods + 1) | Yes | Legacy; avoid for new clusters |
| Dynamic pod subnet | Separate pod subnet, on demand | Nodes + running pods | Yes | Current, for routable-pod needs |
| Overlay | Private pod CIDR, native routing | Nodes only | No | **Recommended default** |
| Any of the Azure CNI modes + Cilium | Same as the mode | Same as the mode | Same as the mode | GA; default on AKS Automatic |

### IP planning inside the hub and spoke

Manoj manages CloudCart's IPAM. The cluster must fit a plan that already covers the hub, every spoke, and the warehouse and office networks reached over ExpressRoute. The general method, and why a subnet decision is hard to undo, is in [CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo).

For AKS, the plan has **four different ranges**, and they follow different rules:

| Range | CloudCart's choice | Rule |
|---|---|---|
| **Node subnet** (VNet) | `snet-aks-nodes` `10.40.16.0/22` (1,019 usable) | Sized for nodes + surge + ILB addresses, with room for years of growth. Reachable across the hub. |
| **Pod CIDR** (Overlay, not in any VNet) | `10.244.0.0/16`: 256 nodes × /24 | Must not overlap the VNet, peered VNets or on-premises ranges that the pods talk to. Can be reused in other clusters. |
| **Service CIDR** (virtual, not in any VNet) | `10.245.0.0/16`, DNS service IP `10.245.0.10` | Same non-overlap rule. Don't use the default if your network already uses `10.0.0.0/16`. |
| **ILB subnet** (VNet) | `snet-aks-ilb` `10.40.4.0/27` | Small and used only for this, so NSG rules for incoming traffic are clear. |

Manoj's IPAM records `10.244.0.0/16` and `10.245.0.0/16` as "cluster-internal, never routed, reserved for every AKS cluster". A /22 for nodes does the job that a /19 of flat-CNI space would have done, with an eighth of the addresses.

> **Watch out!** The no-overlap rule hurts when a pod must reach something on-premises that sits inside the pod or service CIDR. The packet never leaves the node, because it is sent into the cluster's own range. Check every range the pods will ever call, including partner networks over VPN, before you fix the CIDRs. Changing them later needs a rebuild.

**In plain English:** the node subnet is real address space that the whole company network can see, so size it with care. The pod and service ranges are private to the cluster. So they can be big and reused, if they never clash with anything the pods need to call.

**An everyday comparison:** street addresses and room numbers. Two office buildings can both have a "room 101". But suppose your building numbers its rooms like a street in the next town. Then your mail room keeps a letter meant for that street, because it thinks the address is one of its own rooms.

#### Worked example: does `/22` really last for years?

| Item | Addresses in `snet-aks-nodes` |
|---|---|
| Peak nodes across pools | 40 |
| Surge nodes during upgrades | 4 |
| Room for a second large pool or NAP growth (illustrative) | 60 |
| Total | 104 of 1,019 usable |

The ILB addresses are in `snet-aks-ilb`, so they are not counted here. That is the benefit of "sized for nodes, not pods".

> **Boundary check:** the no-overlap rule only protects you from ranges you know about. A new partner VPN next year can still be inside the pod or service CIDR. So check every new range against the cluster's entries in IPAM.

**Edge cases and exceptions:**

- **The DNS service IP** must be inside the service CIDR and must not be its first address. `10.245.0.10` follows the usual custom.

> **Mini-challenge:** a partner's network over VPN is `10.245.8.0/24`. Which of Manoj's ranges clashes with it, and what do the pods see?
>
> <details><summary>Answer</summary>
>
> The service CIDR, `10.245.0.0/16`. The node's Service rules catch calls to the partner, and the calls go nowhere: timeouts and no errors. That is the war story below. Choose a service CIDR that doesn't overlap before you build the cluster.
>
> </details>

### Egress: how traffic leaves the cluster

Every AKS cluster has an **outbound type**. It decides how pods and nodes reach anything outside the VNet:

| Outbound type | How it works | Good for | Watch out for |
|---|---|---|---|
| `loadBalancer` (default) | Outbound rules on the cluster's Standard Load Balancer. It changes the source to its public IPs (SNAT) | Simple clusters that go straight to the internet | **SNAT port exhaustion** (running out of ports) with many connections; all nodes share the ports |
| `managedNATGateway` / `userAssignedNATGateway` | A NAT gateway on the node subnet | Many outgoing connections, stable outgoing IPs | No inspection or filtering; you still need a firewall for rules |
| `userDefinedRouting` | A route table sends `0.0.0.0/0` (all traffic) to **Azure Firewall** (or an NVA, a network appliance VM) in the hub | Regulated or strictly controlled companies; central outgoing rules and logs | You must allow the outgoing addresses that AKS needs, and plan incoming traffic carefully |

Two changes in Azure mean you must make this decision. **Default outbound access for VMs ended on 2026-03-31** for new VNets. New subnets are private by default, so you must design outgoing traffic and can't just assume it.

And **Basic Load Balancer retired on 2025-09-30**, so every AKS cluster uses the Standard type. The general NAT gateway and SNAT story is in [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).

The firewall's role in the hub is in [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop).

CloudCart's spoke already sends everything through the hub. So the cluster uses `userDefinedRouting`:

```mermaid
flowchart LR
  subgraph spoke["Spoke VNet 10.40.0.0/16"]
    AKS["Azure Kubernetes Service<br/>aks-cloudcart-prod-uks"]
    ILB["Load Balancer<br/>internal, snet-aks-ilb"]
    PE["Private Endpoint<br/>Azure SQL, Service Bus"]
  end
  subgraph hub["Hub VNet"]
    FW["Azure Firewall"]
    DNSR["DNS Private Resolver"]
  end
  AKS -->|"UDR 0.0.0.0/0"| FW
  FW -->|"allowed FQDNs only"| NET["Internet: MCR, partner APIs"]
  AKS -->|"private, no firewall hop"| PE
  AKS -->|"CoreDNS forwards"| DNSR
  AGW["Application Gateway<br/>or Azure Front Door"] --> ILB
  ILB --> AKS
  OP["Warehouses over ExpressRoute"] --> ILB
```

*Outgoing traffic goes through the firewall. Incoming traffic goes through an internal load balancer. Azure services use private endpoints (private addresses). DNS goes through the hub's resolver. Nothing in the cluster has a public IP.*

> **Why a private endpoint, and not a service endpoint, for Azure SQL?** The warehouses come in over ExpressRoute. A private endpoint has an address in the spoke, so they can reach it too. A service endpoint is free and needs no DNS work, but the database keeps its public address. It also doesn't work from your own data centre. **I'd change when** unimportant data flows from one subnet only, and nobody outside Azure needs it. [Duel in detail](#why-network/h-private-endpoint-or-service-endpoint)

Problems to avoid on this path:

- **Required outgoing access.** Nodes must reach the AKS control plane, Microsoft Container Registry, node image and package servers, and Microsoft Entra ID. Azure Firewall has an **`AzureKubernetesService` FQDN tag** (a ready-made list of names) that covers most of them. Check the current AKS egress docs for the full list, which changes.
- **Different paths in and out (asymmetric routing).** Suppose you also add a **public** LoadBalancer Service. Incoming packets arrive on the load balancer's public IP. But replies follow the UDR to the firewall. The firewall never saw the incoming half and drops them. Either bring incoming traffic in through the firewall (DNAT) or, better, keep the cluster private and put a gateway in front ([Chapter 5](#k8s-ingress-gateway)).
- **The firewall can't see pods.** With Overlay, every packet arrives from a node IP. So outgoing rules for each workload must be **inside the cluster**: Cilium network policy, and ACNS FQDN filtering for "this namespace may reach only these names". A workload that needs its own traceable outgoing IP should have its own node pool and subnet.
- **Private endpoints skip the firewall** by default, because the private endpoint's /32 route (one exact address) wins over the `0.0.0.0/0` UDR. That is usually what you want. [Private endpoint network policies: NSGs and UDRs](#az-private-endpoints-dns/h-private-endpoint-network-policies-nsgs-and-udrs) explains when it isn't.

**In plain English:** the outbound type is the cluster's one door to the outside world. You choose what the door does. It can only put your return address on outgoing traffic (a load balancer or NAT gateway). Or it can also check where each packet is going (a firewall).

**An everyday comparison:** the company mail room. Every letter leaves with the company's return address. A NAT gateway is a mail room that stamps everything. Azure Firewall is a mail room that also reads the address and refuses letters to places that are not on the approved list.

#### Worked example: whose address does the partner see?

```mermaid
sequenceDiagram
  participant P as basket-api pod 10.244.3.17
  participant N as Node 10.40.16.7
  participant FW as Azure Firewall in the hub
  participant X as Partner API
  P->>N: connect to the partner on 443
  N->>N: SNAT, source becomes 10.40.16.7
  N->>FW: UDR sends 0.0.0.0/0 to the firewall
  FW->>FW: rule check by FQDN, then SNAT to its public IP
  FW->>X: request from the firewall's public IP
  X-->>FW: response
  FW-->>N: back to 10.40.16.7
  N-->>P: back to the pod
```

*Two address changes. The partner allows the firewall's public IPs. The firewall's logs show node IPs. Only the cluster knows which pod it was.*

> **Boundary check:** you choose the outbound type when you create the cluster. Only some changes can be made later without rebuilding, so check the current docs before you plan to switch.

**Edge cases and exceptions:**

- **Blocking outgoing traffic too strictly** breaks node image upgrades, package updates and clock sync before it breaks any app. First allow the `AzureKubernetesService` FQDN tag, then tighten.

> **Mini-challenge:** a team adds a public `LoadBalancer` Service for a webhook receiver (a program that receives calls) on the UDR cluster. The partner's calls time out. But the pods are healthy and the load balancer probe is green. What is happening?
>
> <details><summary>Answer</summary>
>
> Asymmetric routing. The first packet (SYN) arrives on the public load balancer. But the reply (SYN-ACK) follows the UDR to the firewall, which never saw the first half and drops it. Bring the webhook in through the gateway behind the firewall or Front Door instead ([Chapter 5](#k8s-ingress-gateway)).
>
> </details>

### The internal load balancer

A `LoadBalancer` Service with the annotation (extra setting) `service.beta.kubernetes.io/azure-load-balancer-internal: "true"` gets its address from a **VNet subnet**, not a public IP. It is the standard way to offer something to the rest of your private network.

Examples are the front door of the ingress or gateway, or a TCP service that warehouse scanners call over ExpressRoute.

> **Why ExpressRoute, and not a VPN, for the warehouses?** Scanners wait for an answer at each scan, so a stable response time matters more than a quick start. ExpressRoute is a private line of a provider. A VPN goes over the internet, but it's encrypted by itself and ready much earlier. ExpressRoute isn't encrypted by default. **I'd change when** a warehouse only sends a few megabytes at night. [Duel in detail](#why-network/h-peering-vpn-or-expressroute)

The important annotations:

- `service.beta.kubernetes.io/azure-load-balancer-internal-subnet`: which subnet the address comes from (use one only for this).
- `service.beta.kubernetes.io/azure-load-balancer-ipv4`: a **fixed** address, so DNS records and firewall rules don't change. (The old `spec.loadBalancerIP` field is deprecated.)
- `service.beta.kubernetes.io/azure-pls-create: "true"`: also creates an **Azure Private Link Service** in front of the ILB. Then Azure Front Door Premium or another tenant (another company's Azure) can reach it privately.

AKS manages one internal Standard Load Balancer per cluster for all internal Services. It adds an address and rules for each Service. The ILB health checks the nodes, so the `externalTrafficPolicy` choice from earlier applies here too.

**In plain English:** an internal load balancer gives a Service a private address on your company network. Other VNets and the warehouses can reach it, and nothing is on the internet.

**An everyday comparison:** an internal phone number. Colleagues can call it from any office. The public can't, because it isn't in the public phone book.

"What makes this address private?" Sanjay asks.

"One line," Manoj says.

"And if somebody deletes the line?"

"Then it's public. And nothing turns red."

> **Boundary check:** "internal" is just one annotation. If you spell it wrong, or a Helm chart removes it, AKS treats it as a normal `LoadBalancer` Service and creates a **public** IP. Add a policy that blocks public `LoadBalancer` Services on this cluster ([Chapter 8](#k8s-security)).

**Edge cases and exceptions:**

- **The fixed IP is already used.** The Service stays with `EXTERNAL-IP <pending>`, and an event explains why. For example, a second team copies the gateway's file, with its address in it. Record ILB addresses in IPAM like any other address.
- **NSGs on `snet-aks-ilb`** must allow the Azure Load Balancer's health probes, or every backend looks down.

> **Mini-challenge:** after a chart upgrade, `kubectl get svc gateway-internal` shows an external IP of `20.x.x.x`. What happened, and what should have stopped it?
>
> <details><summary>Answer</summary>
>
> The internal annotation was lost or misspelt, so Azure created a public address. An admission policy (a check before saving) should have refused it. It can reject `LoadBalancer` Services without the internal annotation, or block public IPs in the node resource group.
>
> </details>

### When a service mesh moves traffic to another region

A service mesh is a layer of small proxies that handles calls between services. It can prefer copies in the same area and use another region when the local ones are unhealthy. This is called locality failover.

The surprise is that it moves traffic bit by bit, long before all local copies fail. In Envoy, the proxy that Istio uses, each priority group gets its healthy share multiplied by 1.4, up to 100%. So local traffic stays whole only while about 72% or more of local pods are healthy.

For illustration, a CloudCart service has 10 local pods. With 8 healthy, 80% times 1.4 is over 100%, so all traffic stays. With 5 healthy, 50% times 1.4 is 70%. The other 30% goes to the second region.

Outlier detection (removing pods that return errors) lowers the healthy share. A very sensitive setting, such as removal after one error, can push traffic away for a small fault. Crossing regions adds delay and data transfer cost, and the other region may not have room.

What you do:

- Run enough local pods that losing a few stays above the threshold.
- Require several errors in a row before a pod is removed, and limit how many can be removed.
- Make readiness probes remove broken pods quickly.
- Keep spare capacity in the backup region for the share you expect.
- Decide which services may cross regions. Those that write data may need other rules.

To see that it works, fail a few pods on purpose and watch the share of requests in each region. Alert on cross-region traffic, so a silent failover doesn't surprise you later.

## Boundaries, trade-offs and anti-patterns

Five network decisions matter most. The first and the last are hard to change later.

**Think of it like this:** house numbers are easy to plan before a street is built. Renumbering after people move in is painful.

> [!IMPORTANT]
> Don't build new clusters on kubenet. It retires on 2028-03-31.

```mermaid
mindmap
  root((AKS networking decisions))
    Pod addresses
      Overlay by default
      Pod subnet only for routable pods
      kubenet and flat CNI are migrations
    Dataplane
      Cilium eBPF
      kube-proxy iptables legacy
      ACNS for FQDN and L7
    Names
      CoreDNS
      ndots 2
      Node-local cache
    Edges
      Internal load balancer
      Egress via firewall or NAT gateway
      No public IPs on nodes
    Plan
      Node subnet for nodes
      Pod and service CIDRs non-overlapping
      Surge headroom
```

*Five decisions. Get the first and the last right on day one. You can change the others later.*

### When to use it

- **Azure CNI Overlay** for almost every new cluster and every move from kubenet. It uses VNet addresses only for nodes, grows without route tables, and supports Windows.
- **The Cilium dataplane** on Linux pools when you need network policy (everywhere, after [Chapter 8](#k8s-security)). Also use it in large clusters, or to replace Azure NPM before 2028-09-30.
- **ACNS** when you need outgoing rules by domain name, L7 policy or a view of each pod's traffic, and the budget covers a paid add-on.
- **A dynamic pod subnet** when a real need requires pod IPs on the VNet. Examples:
  - old firewalls that must allow single pods;
  - outside clients that connect to specific pods (some message brokers and databases give out pod addresses);
  - NSG rules on pod traffic for each workload.
- **`userDefinedRouting` through Azure Firewall** in regulated or hub-and-spoke companies. **A NAT gateway** when you need stable outgoing IPs and many outgoing connections without central inspection.
- **An internal load balancer** for anything offered to the private network, with a fixed IP from its own subnet.

### When NOT to use it

- **Don't** build new clusters on **kubenet**. It retires on 2028-03-31, and moving later means doing the work twice.
- **Don't** use **flat Azure CNI** in a shared address plan. It costs `maxPods + 1` addresses per node, whether pods exist or not.
- **Don't** choose a pod subnet "just in case" something needs to reach pods. Ask for the exact need. A Service or an ILB usually meets it. For example, the scanner company above needed one small node pool, not an address for every pod.
- **Don't** open **public LoadBalancer Services** on a cluster whose outgoing traffic must go through a firewall. You will get different paths in and out, and lost replies.
- **Don't** depend on the firewall for outgoing rules **for each workload** with Overlay. It only sees node IPs. Enforce the rules in the cluster.
- **Don't** keep `ndots:5` and short outside names on services that make many calls.
- **Don't** use IPVS mode to solve size problems on AKS when Cilium is available. Upstream is moving away from IPVS.

### Hard boundaries and costs

| Boundary | Number or rule |
|---|---|
| Addresses Azure reserves per subnet | 5 |
| Flat Azure CNI address cost | (nodes + surge) × (maxPods + 1) |
| Overlay pod slice per node | a /24 from the pod CIDR; up to 250 pods per node |
| kubenet | Route-table route limit caps node count; Linux only; **retires 2028-03-31** |
| Azure NPM on Linux | **Retires 2028-09-30** |
| NodePort range | 30000–32767 |
| EndpointSlice size | Up to 100 endpoints per slice by default |
| DNS resolver timeout | 5 s default in glibc, which is why the conntrack race costs exactly 5 s |
| Cilium dataplane | Linux node pools; switching a cluster to it is one-way |
| Network plugin and CIDRs | Pod and service CIDRs are effectively fixed once chosen; check the current docs before any in-place change |

"And what does the move cost us, apart from the bill?" Vikram asks.

"Practice," Manoj says. "The step to Cilium has no way back. I'd like to make my mistakes on a test cluster."

Costs to keep in mind:

- **ACNS** is a paid add-on, billed per node. Check the current pricing page, not a number you remember.
- **Azure Firewall** has a large fixed monthly cost plus a charge for data. Most companies already pay for one in the hub. So the extra cost of AKS traffic through it is the data charge. The firewall types are compared in [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop).
- **Traffic between zones is free on Azure since May 2024.** So spreading across zones costs a little speed, not money.
- **Moving is the hidden cost.** Moving from flat CNI or kubenet to Overlay rebuilds (reimages) nodes. Moving to Cilium can't be reversed. Practise on a test cluster first.

## AKS vs Azure Container Apps lens

Azure Container Apps (ACA) hides almost everything in this chapter. You give an ACA **environment** a subnet, and the platform does the rest. There is no CNI to choose, no pod CIDR, no kube-proxy, no CoreDNS to tune and no network policy objects.

The wider comparison is in [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) and in the senior interview answer [Q36. Azure Container Apps vs AKS: how do you choose?](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

| Networking concern | AKS: you decide | ACA: the platform decides |
|---|---|---|
| Pod addressing | Overlay, pod subnet, flat CNI | Hidden; you choose the environment subnet size (minimum sizes differ by environment type, so check the current docs) |
| Service discovery | Services, EndpointSlices, kube-proxy or Cilium | Built-in: apps call each other by app name through the environment's ingress |
| DNS | CoreDNS, `ndots`, node-local cache, `coredns-custom` | Uses the VNet's DNS; no per-app resolver tuning |
| Inbound | ILB or public LB, any gateway | **Internal** or **external** environment; built-in Envoy ingress |
| Egress | Load balancer, NAT gateway, UDR to firewall | UDR to firewall and NAT gateway on **workload profiles** environments |
| East-west policy (between services) | NetworkPolicy, Cilium, ACNS FQDN and L7 | No policy objects inside an environment; separate with different environments and NSGs |
| Observability | ACNS flow logs, Hubble-style tools | Platform logs and metrics only |

What you **gain** on ACA: the Saturday night incident in this chapter can't happen to you in that way. There is no `maxPods` maths to get wrong. What you **lose** is control of traffic between your own services.

A security review may ask "can `loyalty` reach `checkout`'s database?" and want the answer enforced inside the platform. AKS with Cilium gives you a policy object to show. ACA gives you environment borders.

This trade is one of Vikram's twelve areas in [Chapter 11](#k8s-aks-vs-aca).

## Production YAML and commands

These files and commands create the network, move an old cluster, expose Services, tune DNS and help you debug at night.

### 1. Creating the cluster: Overlay, Cilium, private egress

```bash
# Variables (subnets come from Manoj's IPAM; the spoke is peered to the hub)
RG=rg-cloudcart-prod-uks
CLUSTER=aks-cloudcart-prod-uks
NODE_SUBNET_ID=$(az network vnet subnet show -g rg-net-prod-uks \
  --vnet-name vnet-cloudcart-prod-uks -n snet-aks-nodes --query id -o tsv)

# The route table on snet-aks-nodes must already send 0.0.0.0/0 to the hub firewall,
# and the firewall must allow AKS's required egress (AzureKubernetesService FQDN tag).
az aks create -g $RG -n $CLUSTER --location uksouth \
  --tier standard \
  --kubernetes-version 1.36 \
  --network-plugin azure \
  --network-plugin-mode overlay \
  --network-dataplane cilium \
  --pod-cidr 10.244.0.0/16 \
  --service-cidr 10.245.0.0/16 \
  --dns-service-ip 10.245.0.10 \
  --vnet-subnet-id $NODE_SUBNET_ID \
  --outbound-type userDefinedRouting \
  --zones 1 2 3 \
  --nodepool-name system --node-count 3 \
  --enable-acns          # paid add-on: flow logs, FQDN filtering, L7 policy

# Check what you got
az aks show -g $RG -n $CLUSTER --query networkProfile -o jsonc
```

### 2. Migrating the old cluster in place

CloudCart practised this on `aks-cloudcart-stg-uks` first. Then it ran it on production in a Sunday morning window. Both steps rebuild nodes. So the PDBs and clean shutdown from [Chapter 3](#k8s-pod-lifecycle) matter.

```bash
# Step 1: flat Azure CNI to Overlay (nodes are reimaged; pods get new IPs from the pod CIDR)
az aks update -g $RG -n $CLUSTER \
  --network-plugin-mode overlay \
  --pod-cidr 10.244.0.0/16

# For a kubenet cluster, the same move is:
# az aks update -g $RG -n $CLUSTER --network-plugin azure --network-plugin-mode overlay

# Step 2: switch the dataplane to Cilium (one-way; replaces kube-proxy and Azure NPM)
az aks update -g $RG -n $CLUSTER --network-dataplane cilium

# Check the current docs for prerequisites first: supported versions, node pool types,
# and whether the existing network policy engine must be removed beforehand.
```

```mermaid
flowchart LR
  A["Week 1<br/>New node pool on a<br/>fresh subnet, stop the bleed"] --> B["Week 2<br/>IPAM: node subnet,<br/>pod and service CIDRs"]
  B --> C["Week 3<br/>Staging: flat CNI<br/>to Overlay"]
  C --> D["Week 3<br/>Staging: Cilium dataplane,<br/>policy tests"]
  D --> E["Week 4<br/>Production in a<br/>Sunday window"]
  E --> F["Week 5<br/>ndots, node-local DNS,<br/>egress review"]
  F --> G["Week 6<br/>Retire the old<br/>/24 subnet"]
```

*Six weeks from a 2 a.m. alert to a network that uses addresses only for nodes.*

### 3. Bicep: the network profile

The same choices in Bicep (Azure's infrastructure language). Property names and the API version are **shape only — check the current docs**, especially for the ACNS block.

```bicep
resource aks 'Microsoft.ContainerService/managedClusters@2025-05-01' = {
  name: 'aks-cloudcart-prod-uks'
  location: 'uksouth'
  sku: { name: 'Base', tier: 'Standard' }
  identity: { type: 'SystemAssigned' }
  properties: {
    kubernetesVersion: '1.36'
    dnsPrefix: 'aks-cloudcart-prod-uks'
    agentPoolProfiles: [
      {
        name: 'system'
        mode: 'System'
        count: 3
        vmSize: 'Standard_D4ds_v5'
        availabilityZones: [ '1', '2', '3' ]
        vnetSubnetID: nodeSubnetId          // snet-aks-nodes 10.40.16.0/22
        osSKU: 'AzureLinux'
      }
    ]
    networkProfile: {
      networkPlugin: 'azure'
      networkPluginMode: 'overlay'
      networkDataplane: 'cilium'
      networkPolicy: 'cilium'
      podCidr: '10.244.0.0/16'               // never routed; same in every cluster
      serviceCidr: '10.245.0.0/16'
      dnsServiceIP: '10.245.0.10'
      outboundType: 'userDefinedRouting'     // 0.0.0.0/0 to Azure Firewall in the hub
      loadBalancerSku: 'standard'
      advancedNetworking: {                  // ACNS, paid: shape only
        enabled: true
        observability: { enabled: true }
        security: { enabled: true }
      }
    }
  }
}
```

### 4. Services: ClusterIP, internal LoadBalancer and headless

```yaml
# Internal API: ClusterIP, the default
apiVersion: v1
kind: Service
metadata:
  name: catalog-api
  namespace: catalog
spec:
  type: ClusterIP
  selector:
    app.kubernetes.io/name: catalog-api
  ports:
    - name: http
      port: 80
      targetPort: http
  trafficDistribution: PreferClose      # prefer same-zone endpoints; check support on your version
---
# The gateway's front door: an internal Azure Load Balancer with a fixed IP
apiVersion: v1
kind: Service
metadata:
  name: gateway-internal
  namespace: platform
  annotations:
    service.beta.kubernetes.io/azure-load-balancer-internal: "true"
    service.beta.kubernetes.io/azure-load-balancer-internal-subnet: "snet-aks-ilb"
    service.beta.kubernetes.io/azure-load-balancer-ipv4: "10.40.4.10"   # fixed; DNS and firewall rules depend on it
spec:
  type: LoadBalancer
  externalTrafficPolicy: Local          # keep client IPs, no extra hop; spread gateway pods evenly
  selector:
    app.kubernetes.io/name: cloudcart-gateway
  ports:
    - name: https
      port: 443
      targetPort: 8443
---
# Headless: DNS returns pod IPs directly (StatefulSets, client-side load balancing)
apiVersion: v1
kind: Service
metadata:
  name: search-index
  namespace: catalog
spec:
  clusterIP: None
  selector:
    app.kubernetes.io/name: search-index
  ports:
    - name: http
      port: 9200
      targetPort: 9200
```

### 5. A Deployment with DNS tuned

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: catalog-api
  namespace: catalog
  labels:
    app.kubernetes.io/name: catalog-api
spec:
  replicas: 6
  selector:
    matchLabels:
      app.kubernetes.io/name: catalog-api
  strategy:
    rollingUpdate:
      maxSurge: 25%
      maxUnavailable: 0
  template:
    metadata:
      labels:
        app.kubernetes.io/name: catalog-api
    spec:
      terminationGracePeriodSeconds: 45
      automountServiceAccountToken: false
      dnsPolicy: ClusterFirst
      dnsConfig:
        options:
          - name: ndots
            value: "2"                       # names with 2+ dots go straight out
          - name: single-request-reopen      # glibc: separate sockets for A and AAAA
      securityContext:
        runAsNonRoot: true
        runAsUser: 1654
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: catalog-api
          image: crcloudcart.azurecr.io/catalog/catalog-api:3.8.1
          ports:
            - name: http
              containerPort: 8080
          env:
            - name: Sql__Server                # fully qualified with a trailing dot: no search list
              value: "sql-cloudcart-prod.database.windows.net."
            - name: DOTNET_PROCESSOR_COUNT
              value: "2"
          resources:
            requests:
              cpu: 500m
              memory: 768Mi
            limits:
              memory: 768Mi
          startupProbe:
            httpGet: { path: /healthz/startup, port: http }
            periodSeconds: 5
            failureThreshold: 24
          readinessProbe:
            httpGet: { path: /healthz/ready, port: http }
            periodSeconds: 5
            timeoutSeconds: 2
          livenessProbe:
            httpGet: { path: /healthz/live, port: http }
            periodSeconds: 10
            timeoutSeconds: 3
          lifecycle:
            preStop:
              sleep:
                seconds: 10
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
```

> **Watch out!** A dot at the end of a host name can upset TLS certificate checks and HTTP `Host` headers in some client libraries. Test it in each client. Where it causes problems, use `ndots: 2` instead.

### 6. CoreDNS: forward the warehouse zone to the hub resolver

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: coredns-custom          # AKS merges this into the managed CoreDNS configuration
  namespace: kube-system
data:
  warehouse.server: |
    warehouse.cloudcart.internal:53 {
      errors
      cache 30
      forward . 10.30.2.4       # DNS Private Resolver inbound endpoint in the hub
    }
```

### 7. Egress by name with ACNS (Cilium only)

Network policy design is the job of [Chapter 8](#k8s-security). This is the one outgoing rule that Overlay makes necessary, because the firewall can't tell pods apart. **Shape only — check the current ACNS docs**, which also require you to allow DNS traffic through a DNS proxy rule.

```yaml
apiVersion: cilium.io/v2
kind: CiliumNetworkPolicy
metadata:
  name: checkout-egress-payments
  namespace: checkout
spec:
  endpointSelector:
    matchLabels:
      app.kubernetes.io/name: checkout-api
  egress:
    - toEndpoints:                       # allow DNS to CoreDNS so FQDN rules can learn IPs
        - matchLabels:
            k8s:io.kubernetes.pod.namespace: kube-system
            k8s:k8s-app: kube-dns
      toPorts:
        - ports:
            - port: "53"
              protocol: ANY
          rules:
            dns:
              - matchPattern: "*"
    - toFQDNs:                           # only the payment provider, on 443
        - matchName: "api.payments-provider.example"
      toPorts:
        - ports:
            - port: "443"
              protocol: TCP
```

### 8. Commands for the 2 a.m. call

```bash
# How many addresses are left in a subnet?
az network vnet subnet list-available-ips -g rg-net-prod-uks \
  --vnet-name vnet-cloudcart-prod-uks -n snet-aks-nodes -o tsv | wc -l

# Network plugin, mode, dataplane, CIDRs and outbound type
az aks show -g $RG -n $CLUSTER --query "networkProfile.{plugin:networkPlugin,mode:networkPluginMode,dataplane:networkDataplane,pods:podCidr,services:serviceCidr,outbound:outboundType}" -o table

# Why is this pod Pending? Look for IP or subnet errors in events
kubectl -n basket describe pod basket-api-7d9f8c6b5-x2k4q | sed -n '/Events/,$p'
kubectl get events -A --field-selector reason=FailedCreatePodSandBox

# Service to endpoints: is anything Ready behind it?
kubectl -n catalog get svc catalog-api -o wide
kubectl -n catalog get endpointslices -l kubernetes.io/service-name=catalog-api -o yaml

# DNS from inside a pod's namespace, with a debug image from your own registry
kubectl -n catalog run dnsdebug --rm -it --restart=Never \
  --image=crcloudcart.azurecr.io/platform/debug-tools:1.0 -- \
  sh -c 'cat /etc/resolv.conf; dig +search +showsearch sql-cloudcart-prod.database.windows.net'

# CoreDNS health and load
kubectl -n kube-system get pods -l k8s-app=kube-dns -o wide
kubectl -n kube-system top pods -l k8s-app=kube-dns

# Cilium: agent status on a node (command names vary by version; check the current docs)
kubectl -n kube-system get pods -l k8s-app=cilium -o wide
kubectl -n kube-system exec ds/cilium -- cilium-dbg status --brief

# Effective routes on a node's NIC: is 0.0.0.0/0 really going to the firewall?
# (the az-hub-spoke chapter shows how to read these)
```

### Production checklist

- [ ] New clusters use **Azure CNI Overlay**; any pod subnet has a written requirement behind it.
- [ ] No cluster on **kubenet** without a dated migration plan ahead of **2028-03-31**.
- [ ] Linux pools run the **Cilium dataplane**; nothing depends on Azure NPM after **2028-09-30**.
- [ ] The **node subnet** is sized for maximum nodes plus surge plus ILB front ends, with headroom for years.
- [ ] **Pod and service CIDRs** are recorded in IPAM and overlap nothing the pods must reach, including partner VPNs.
- [ ] **Outbound type** is explicit: UDR to Azure Firewall or a NAT gateway; required AKS egress allowed by FQDN tag.
- [ ] **No public LoadBalancer Services** on firewall-routed clusters; inbound comes through an ILB and a gateway.
- [ ] ILBs use a **dedicated subnet** and **fixed IPs** by annotation.
- [ ] Chatty services set **`ndots: 2`** (or fully qualify external names) and reuse connections.
- [ ] **Node-local DNS caching** is on, using the AKS-supported option for the dataplane in use.
- [ ] **Per-workload egress** is enforced in the cluster (Cilium policy, ACNS FQDN rules), not assumed from the firewall.
- [ ] Alerts on **subnet free addresses**, **SNAT port usage** (if using LB or NAT gateway egress), **CoreDNS errors and latency**, and **Pending pods**.
- [ ] Network migrations are **rehearsed on staging** with PDBs and graceful termination in place.

## War stories

Three short stories. Before you read each lesson, try to guess it.

> [!WARNING]
> A service range that is never routed can still clash. Write it into your IP address plan.

> **War story:** *The service CIDR that swallowed the warehouses.* A team created a cluster with the default service CIDR, because "it's virtual, it doesn't matter". Months later, the gateway for the warehouses' handheld scanners moved to an on-premises range inside that same block. Its new address was also the ClusterIP of a Service. So the node's Service rules caught every call from the pods to the gateway, and no call reached it. There was no clear error, only timeouts. The cluster had to be rebuilt with a new service CIDR. **Lesson:** virtual ranges still need a line in IPAM. "Not routed" doesn't mean "can't clash".

> **War story:** *One pod doing all the work.* `catalog-api` called the pricing service over gRPC. The team scaled pricing from 3 to 12 pods during a sale. CPU on one pricing pod stayed at 100% while the other eleven did nothing. kube-proxy balances **connections**, and each catalog pod held one long-lived HTTP/2 connection. So the new pods never got any. **Lesson:** for gRPC and HTTP/2, balance each request. You can balance in the client against a headless Service, renew connections regularly, or use a mesh or gateway that balances requests.

> **War story:** *SNAT, the hidden limit.* Before the move to the firewall, a batch job called a partner API. It opened a new outgoing connection for each request, with no pooling. With the default load balancer outbound type, each node had a fixed number of SNAT ports to the same target. At around a few thousand new connections a minute per node, new connections started to time out. (This figure is illustrative; the real limit depends on the configuration.) CPU, memory and the partner were fine. **Lesson:** use connection pooling first. Then use a NAT gateway or more outgoing IPs for real volume. Add an alert on SNAT port use before the job runs at sale size.

## Interview corner

Say each answer aloud before you read it. And if you have time for only one, take Q2: it is Kiran's Saturday night.

**Q1. What are the rules of the Kubernetes network model, and who implements them?**

Every pod gets its own IP that is unique in the cluster. Pods reach each other across nodes without NAT. Node agents such as the kubelet can reach every pod on their node. Containers in a pod share a network namespace and talk over localhost.

Kubernetes only defines the model. A CNI plugin does the work: on AKS, Azure CNI in Overlay or pod subnet mode, optionally with the Cilium dataplane. Services, kube-proxy and CoreDNS are built on top. More in [Interview bank · Tier 1](#k8s-interview-tier1).

**Q2. Your pods are Pending and the nodes have free CPU. What do you check on AKS?**

Check in this order:

1. The scheduler's events (not enough resources, taints, affinity, volume zones).
2. Whether the autoscaler could add a node.
3. Whether the subnet has addresses.

With flat Azure CNI, each node reserves maxPods plus one VNet addresses from the start. So a /24 with 30 pods per node holds only eight nodes, and the upgrade surge needs addresses too. The long-term fix is Azure CNI Overlay, which uses VNet addresses only for nodes.

The short-term fix is a new node pool on a new subnet.

**Q3. Explain the ndots:5 problem.**

The pod's resolv.conf has four search domains and ndots:5. So any name with fewer than five dots is tried with each search domain first. An outside name, like a SQL server's host name, causes about eight failed queries (A and AAAA per ending) before the real lookup.

This loads CoreDNS and adds delay. A and AAAA queries sent at the same time over one UDP socket can also hit a conntrack race and wait for the resolver's 5-second timeout. The fixes are ndots 2 through dnsConfig, full names, reusing connections and a DNS cache on each node.

**Q4. Overlay or a pod subnet: how do you choose, and what about Cilium?**

Choose Overlay by default:

- pods use a private CIDR;
- VNet addresses are used only for nodes;
- the same pod CIDR can be used in every cluster;
- kubenet clusters move to it before kubenet retires on 2028-03-31.

Choose a dynamic pod subnet only when something outside the cluster must reach pods by IP, or see their IPs as senders. And only if a Service or a separate node pool can't solve it.

On top of either, I would run the Cilium dataplane on Linux pools for eBPF service routing and network policy. I would add ACNS where outgoing rules by domain name or flow logs are needed.

This matters most with Overlay, because the firewall only sees node IPs. More detail is in [Interview bank · Tier 2](#k8s-interview-tier2).

## Check your understanding

1. **Recall:** with flat Azure CNI and `maxPods: 30`, how many VNet addresses does one node cost, before any pod is scheduled?

<details><summary>Answer</summary>

31: one for the node and 30 pre-allocated for pods.

</details>

2. **What happens if** a pod is `ContainerCreating` with a `FailedCreatePodSandBox` event about IP allocation?

<details><summary>Answer</summary>

The pod has a node, but the CNI couldn't give it an address. Look at the pod subnet or the node's IP pool, not at the scheduler.

</details>

3. **What happens if** you scale a gRPC service from 3 to 12 pods while its callers hold long-lived HTTP/2 connections?

<details><summary>Answer</summary>

Little changes. kube-proxy balances connections, so existing connections stay on the first pods. You need balancing per request: in the client with a headless Service, renewing connections, or a gateway or mesh.

</details>

4. **Recall:** why does `sql-cloudcart-prod.database.windows.net` cost ten DNS queries under `ndots:5`?

<details><summary>Answer</summary>

It has three dots, fewer than five. So it is tried with all four search endings first (A and AAAA each, 8 failures), then as written (2 more).

</details>

5. **Which would you choose** for a new cluster that only needs inbound traffic through a gateway: flat Azure CNI, a dynamic pod subnet or Overlay?

<details><summary>Answer</summary>

Overlay, with the Cilium dataplane on Linux pools. Nothing outside needs pod IPs, so using VNet addresses for pods gives nothing.

</details>

6. **What happens if** the service CIDR overlaps a partner network the pods call?

<details><summary>Answer</summary>

The node's Service rules catch the traffic, so calls to the partner time out with no useful error. The only fix is a cluster with a different service CIDR.

</details>

## Key takeaways

1. **The network model is four promises, and the CNI keeps them.** On AKS, the CNI mode decides where pod addresses come from. That decides how many IPs you use.
2. **Flat Azure CNI costs (nodes + surge) × (maxPods + 1) addresses.** A /24 holds eight nodes with the default. That is why CloudCart's pods were `Pending`.
3. **Azure CNI Overlay is the default answer**: VNet addresses for nodes only, a pod CIDR you can reuse, and the place to move kubenet before **2028-03-31**.
4. **Cilium replaces kube-proxy and Azure NPM** with eBPF. **ACNS** adds paid FQDN filtering, L7 policy and a view of traffic flows.
5. **A Service is a rule, not a box.** The ClusterIP is swapped on the sender's node using EndpointSlices. kube-proxy balances connections, not requests.
6. **`ndots:5` creates many extra DNS queries.** Lower it, write outside names in full, reuse connections and cache on the node.
7. **Plan three kinds of range with the hub**: a node subnet that is routed, and pod and service CIDRs that are never routed but must never clash.
8. **Plan outgoing traffic and keep incoming traffic private.** Going out: a UDR to Azure Firewall or a NAT gateway. Coming in: an internal load balancer with a fixed IP. Also set outgoing rules for each workload inside the cluster.

## Next steps

- [Chapter 5 · Ingress, Gateway API and TLS](#k8s-ingress-gateway)
- [Chapter 8 · Zero Trust AKS security and identity](#k8s-security)

## Sources

- Kubernetes docs: [Cluster networking](https://kubernetes.io/docs/concepts/cluster-administration/networking/) and [The Kubernetes network model](https://kubernetes.io/docs/concepts/services-networking/)
- Kubernetes docs: [Service](https://kubernetes.io/docs/concepts/services-networking/service/), [EndpointSlices](https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/) and [Virtual IPs and service proxies](https://kubernetes.io/docs/reference/networking/virtual-ips/)
- Kubernetes docs: [DNS for Services and Pods](https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/) and [Using NodeLocal DNSCache](https://kubernetes.io/docs/tasks/administer-cluster/nodelocaldns/)
- Kubernetes: [Releases](https://kubernetes.io/releases/)
- Microsoft Learn: [AKS CNI networking overview](https://learn.microsoft.com/azure/aks/concepts-network-cni-overview) and [Legacy CNI options: kubenet and node subnet](https://learn.microsoft.com/en-us/azure/aks/concepts-network-legacy-cni)
- Microsoft Learn: [Azure CNI Overlay](https://learn.microsoft.com/azure/aks/azure-cni-overlay) and [Azure CNI with dynamic IP allocation](https://learn.microsoft.com/azure/aks/configure-azure-cni-dynamic-ip-allocation)
- Microsoft Learn: [Azure CNI Powered by Cilium](https://learn.microsoft.com/azure/aks/azure-cni-powered-by-cilium) and [Advanced Container Networking Services](https://learn.microsoft.com/azure/aks/advanced-container-networking-services-overview)
- Microsoft Learn: [Customize CoreDNS in AKS](https://learn.microsoft.com/azure/aks/coredns-custom)
- Microsoft Learn: [Outbound types in AKS](https://learn.microsoft.com/azure/aks/egress-outboundtype), [Control egress traffic with Azure Firewall](https://learn.microsoft.com/azure/aks/limit-egress-traffic) and [Managed NAT gateway for AKS](https://learn.microsoft.com/azure/aks/nat-gateway)
- Microsoft Learn: [Use an internal load balancer with AKS](https://learn.microsoft.com/azure/aks/internal-lb) and [Standard Load Balancer in AKS](https://learn.microsoft.com/azure/aks/load-balancer-standard)
- Microsoft Learn: [Default outbound access in Azure](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access) and [Basic Load Balancer retirement](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-basic-upgrade-guidance)
- Microsoft Learn: [Networking in Azure Container Apps environments](https://learn.microsoft.com/azure/container-apps/networking)
- Azure: [Bandwidth pricing](https://azure.microsoft.com/pricing/details/data-transfers/) (inter-availability-zone transfer)
- Microsoft 365 message centre mirror: [kubenet retirement](https://mc.merill.net/message/AZ485172) and [Azure NPM on Linux retirement](https://mc.merill.net/message/AZ500268)
- Cilium docs: [cilium.io](https://cilium.io/) and [Kubernetes without kube-proxy](https://docs.cilium.io/en/stable/network/kubernetes/kubeproxy-free/)
- AKS engineering blog: [blog.aks.azure.com](https://blog.aks.azure.com/)
