---
title: Chapter 4 · Kubernetes networking and Azure CNI deep dive
track: Kubernetes and AKS
date: 2026-12-02
summary: The four rules of the Kubernetes network model, how ClusterIP, NodePort, LoadBalancer and headless Services and EndpointSlices really work, kube-proxy in iptables, IPVS and eBPF modes, CoreDNS and the ndots:5 trap, and the AKS network plugins (kubenet until its 2028 retirement, flat Azure CNI and its IP maths, dynamic pod subnets, CNI Overlay and Azure CNI Powered by Cilium with ACNS), with a chooser, IP planning inside a hub-and-spoke network, egress through Azure Firewall or a NAT gateway, and the internal load balancer.
---

## In short

Kubernetes makes one big promise about networking: **every pod gets its own IP address, and every pod can reach every other pod without NAT**. Everything else (Services, DNS names, load balancers, ingress) is built on top of that promise. Kubernetes doesn't keep the promise itself. A **CNI plugin** does, and on AKS the plugin you choose decides where pod IP addresses come from, how many of your precious VNet addresses each node eats, and whether anything outside the cluster can reach a pod directly.

The pieces, from the bottom up:

1. **The pod network.** A CNI plugin gives each pod an IP and routes between pods. On AKS that's one of: **kubenet** (retiring on **2028-03-31**), **flat Azure CNI** (pods take real VNet IPs from the node's subnet), **Azure CNI with a pod subnet** (pods take VNet IPs from a separate subnet), or **Azure CNI Overlay** (pods take IPs from a private range that never touches the VNet). Any Azure CNI mode can run with the **Cilium** eBPF dataplane.
2. **Services.** Pods come and go, so a **Service** gives a set of pods one stable virtual IP and DNS name. **kube-proxy** (or Cilium's eBPF replacement) turns that virtual IP into a real pod IP on every node, using rules built from **EndpointSlices**.
3. **DNS.** **CoreDNS** answers names like `basket-api.basket.svc.cluster.local`. Its default search settings, especially **`ndots:5`**, quietly multiply the DNS queries for every external name.
4. **The edges.** Traffic leaves the cluster through an **egress** path you choose (a load balancer's outbound rules, a **NAT gateway**, or a **UDR to Azure Firewall** in the hub) and enters through an **internal or public load balancer**, usually fronting an ingress or gateway (that's [Chapter 5](#k8s-ingress-gateway)).

Key facts to anchor on:

- **kubenet retires on 2028-03-31.** The migration target is **Azure CNI Overlay**.
- **Azure CNI Powered by Cilium is GA**, and it's the default (with Overlay) for **AKS Automatic**.
- **ACNS** (Advanced Container Networking Services) is a **paid** add-on for network observability, **FQDN filtering** and **L7 policy**; FQDN filtering needs Cilium.
- **Azure Network Policy Manager (NPM) on Linux retires on 2028-09-30**, so clusters using it for network policy need a plan, and Cilium is the usual answer.
- With **flat Azure CNI**, every node reserves `maxPods + 1` VNet addresses up front. That's the arithmetic that broke CloudCart's subnet.

> 🔗 **Deep dive:** this chapter assumes the Azure network around the cluster. Hub-and-spoke design, IPAM and routing are taught in [CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo) and [How a packet really flows: system routes, UDRs and effective routes](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes). Private endpoint DNS, which CoreDNS forwards into, is in [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16). General DNS is in [DNS: the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book).

## The cluster crisis

### Month 3, Saturday 02:07: Pending pods on a half-empty cluster

At 02:07 on a Saturday, Indira Bhagat's pager fires: `order-worker` pods have been `Pending` for six minutes, and the `orders` queue on Service Bus is growing. The nightly price import has just started on the `batch` pool, and the cluster autoscaler is trying to add a node for it. It can't.

Indira props her laptop on her knees in the dark. `kubectl top nodes` says the `apps` pool is at 41% CPU and 52% memory. "Pending," she types into the incident channel, "on a cluster that's half empty." The stakes are on her other screen: the queue holds Saturday's first grocery orders, and the warehouse pickers start at 05:00 with whatever has been processed by then.

The node pools aren't short of CPU. `kubectl describe pod` on a Pending pod says the scheduler can't place it, and the autoscaler's events show that the new node failed to provision. The Azure activity log has the real reason: the subnet has no free IP addresses.

Two minutes later a second alert fires. The weekly node-image auto-upgrade, scheduled for 02:00, has failed on the `apps` pool. It needs a **surge node** to drain into, and the surge node can't get addresses either.

Govind Thakkar, the network engineer, is on the call by 02:20. He doesn't need long. Before you arrived, when the first cluster was built in a hurry, it was created with **flat Azure CNI** in one subnet, `snet-aks` at `10.40.1.0/24`, because "a /24 is 256 addresses and we'll only have a handful of nodes". Nobody had told him that with flat Azure CNI, **each node reserves an IP for every pod it might ever run**, whether or not the pods exist.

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
    02.20 : Govind finds 2 free addresses in a 256-address subnet
    02.45 : New subnet carved from spare spoke space
    03.10 : New node pool on the new subnet, pods scheduled
    03.40 : Queue drained, incident closed, real fix planned
```

*The cluster had spare CPU and memory all night. It ran out of addresses.*

### Where 256 addresses went

On Monday, Govind draws the subnet on the whiteboard. A /24 has 256 addresses, and Azure reserves 5 in every subnet, leaving **251**. With flat Azure CNI and the default of **30 pods per node**, every node takes **31** addresses: one for itself and 30 pre-allocated for pods.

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

*The real pod count that night was 131. Another 109 pod addresses were reserved and unused, and still nothing could grow.*

The surge needed for upgrades makes it worse: an upgrade with one surge node needs 31 free addresses before it can start. The cluster was one upgrade away from being unable to patch itself.

> **Mini-challenge:** keep the same /24 and the same single ILB front end. How many nodes could the subnet have held with `maxPods: 20`? And with `maxPods: 110`, the value some teams pick "to be safe"?
>
> <details><summary>Answer</summary>
>
> 251 usable minus 1 for the ILB leaves 250. At `maxPods: 20` each node costs 21, so 250 ÷ 21 = 11 nodes. At `maxPods: 110` each node costs 111, so just **2** nodes. "To be safe" would have made the cluster unable to grow past two nodes.
>
> </details>

### And then there's DNS

While digging, Govind notices something else in the Container Insights data. CoreDNS is the busiest workload in `kube-system`, answering about **9,000 queries a second** for a cluster serving about 1,200 requests a second. Most of the answers are `NXDOMAIN`: "no such name". And `catalog-api`'s p99 latency has a strange floor: about 1 in 2,000 requests takes **just over 5 seconds**, and the 5 seconds is always spent before the SQL connection opens.

Both turn out to be the same setting: `ndots:5` in every pod's `/etc/resolv.conf`.

### What you write on the whiteboard

You list the decisions the team has to make, in the order they have to be made:

1. **Stop the bleeding**: keep the new node pool on its new subnet, and turn off the node-image upgrade until there's headroom.
2. **Choose a network model that doesn't spend VNet addresses on pods**: Azure CNI Overlay, with the Cilium dataplane, which also replaces Azure NPM before its Linux retirement.
3. **Re-plan addresses with Govind's IPAM**: node subnets sized for nodes, a pod CIDR and a service CIDR that never collide with the hub, the spokes or the warehouses.
4. **Fix DNS**: lower `ndots`, use fully qualified names for external hosts, and cache on each node.
5. **Make egress explicit**: all outbound traffic through Azure Firewall in the hub, with an internal load balancer for inbound.

The rest of this chapter is how each piece works, so the team understands what it's choosing.

## Under the hood

### The four rules of the Kubernetes network model

Think of the cluster as an office building with a phone system.

1. **Every pod gets its own IP address**, unique across the cluster. Every desk has its own extension number. Nobody shares an extension with someone at another desk.
2. **Every pod can reach every other pod, on any node, without NAT.** Any desk can dial any other desk directly, and the person who answers sees the caller's real extension, not the switchboard's.
3. **Agents on a node (the kubelet, system daemons) can reach every pod on that node.** The floor manager can call any desk on their floor, which is how probes work.
4. **Containers in a pod share one network namespace**, so they reach each other on `localhost`. People at the same desk share one phone.

Kubernetes defines these rules and leaves the implementation to the CNI plugin. What Kubernetes does **not** promise is just as important:

- It doesn't promise that anything **outside** the cluster can reach a pod IP. Whether your VNet, your hub or your warehouses can is a property of the CNI mode.
- It doesn't promise **isolation**. Rule 2 means "everything can talk to everything" by default. Network policies (enforced by Cilium, Azure NPM or Calico) are how you take that away, and [Chapter 8](#k8s-security) does it properly.
- It doesn't promise that pod IPs are **stable**. A replaced pod gets a new IP, which is why Services exist.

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

*The model: flat, routable, no NAT between pods. How the packets actually travel between nodes is the CNI's job.*

**In plain English:** every pod gets its own address, and any pod can call any other pod by that address, as if they were all plugged into one big flat network.

Where the analogy breaks: an office extension stays with a desk for years. A pod's IP lives only as long as the pod. The next pod gets a different number, and the old number can be handed to a stranger a minute later.

#### Worked example: one call, four rules

Take a single `checkout-api` request on Overlay and watch which rule is doing the work:

| What happens | Source the receiver sees | Rule |
|---|---|---|
| `checkout-api` (10.244.1.9, node 2) calls a `basket-api` pod (10.244.0.17, node 1) | 10.244.1.9, the real pod IP | 2 |
| The kubelet on node 1 probes `basket-api` on `/healthz/ready` | The node's own address, 10.40.16.4 | 3 |
| `basket-api` sends spans to its `otel-agent` sidecar | `localhost` | 4 |
| A warehouse system at 10.30.4.20 tries 10.244.0.17 directly | Nothing arrives: Overlay pod IPs aren't routed outside the cluster | None of the four |

The model is a promise **inside** the cluster only.

> **Boundary check:** the four rules hold for pods on the pod network. Pods with `hostNetwork: true` (CNI agents, some monitoring DaemonSets) opt out of rule 1: they use the node's IP and port space, so two of them can't bind the same port, and network policy sees them as host traffic.

**Edge cases and exceptions:**

- **A cached pod IP.** A client that stores a pod IP (a config file, a long-lived DNS answer from a headless Service) can later reach a *different* pod that inherited the address. Call Services by name and let DNS and EndpointSlices do the tracking.
- **Probes and default-deny.** Rule 3 traffic comes from the node, not from a pod. When [Chapter 8](#k8s-security) adds default-deny policies, check how your policy engine treats host traffic, or the kubelet's probes fail and pods go unready.

> **Mini-challenge:** rule 2 says "no NAT between pods". Yet on Overlay the hub firewall sees every pod's traffic arriving from a node IP. Is the cluster breaking the model?
>
> <details><summary>Answer</summary>
>
> No. Rule 2 covers pod-to-pod traffic **inside** the cluster, which really is un-NAT'd. Traffic that **leaves** the cluster for the firewall is outside the model, and Overlay SNATs it to the node's IP. Both statements are true at once.
>
> </details>

### How a pod gets its IP address

When the kubelet starts a pod, it asks the container runtime to create the **sandbox** (the pause container from [Chapter 3](#k8s-pod-lifecycle)) and its network namespace. The runtime then calls the **CNI plugin** with an `ADD` command. On AKS with Azure CNI, the plugin asks an IP address manager for an address, creates a **veth pair** (a virtual cable with one end inside the pod's namespace as `eth0` and the other on the host), sets up routes, and returns the IP. When the pod is deleted, a `DEL` command gives the address back.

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

*Where the address comes from is the whole difference between the Azure CNI modes. Everything after it looks the same to the pod.*

The detail of how each mode allocates and routes is in the CNI sections below. First, the layers that sit on top of any of them.

**In plain English:** before your app starts, a plug-in gives the pod's private network an address and plugs in a virtual cable to the node. When the pod goes away, the address goes back in the drawer.

**The everyday analogy:** a hotel check-in. The receptionist (the CNI plugin) takes a key card from the drawer (the IP address manager) and connects the room's phone line (the veth pair). Flat Azure CNI is a hotel that pre-assigns 30 room numbers to every floor the moment the floor opens, booked or not. Overlay is a hotel where each floor numbers its own rooms from a private list that the city's post office never sees. Where the analogy breaks: hotel guests always check out at the desk. A node that crashes never runs `DEL`, so the address manager has to notice and reclaim the leaked addresses itself.

#### Worked example: Pending versus ContainerCreating

Saturday's pods were `Pending` because no node could be added. A different failure looks different, and telling them apart saves an hour:

| What you see | What it means | Where the problem is |
|---|---|---|
| `Pending`, event `FailedScheduling` | No node has room, and the autoscaler couldn't add one | Capacity, or the node subnet (Saturday) |
| `ContainerCreating`, event `FailedCreatePodSandBox` with an IP allocation error | The pod has a node, but the CNI couldn't get it an address | The pod subnet or the node's IP pool |

> **Boundary check:** `ADD` runs once per pod **sandbox**, not per container. A crashed app container restarts inside the same sandbox and keeps its IP. A new sandbox (pod recreated, node rebooted) gets a new one.

**Edge cases and exceptions:**

- **`maxPods` is chosen when the node pool is created.** On flat CNI it also sets the reservation. Changing it usually means a new node pool and a migration, so pick it deliberately.
- **A dynamic pod subnet can run dry on its own.** Nodes join happily, then pods sit in `ContainerCreating`. Alert on free addresses in the **pod** subnet, not only the node subnet.

### Services: a stable name in front of moving pods

Pods are cattle: they're replaced on every rollout, every scale event and every node drain, and each replacement has a new IP. A **Service** is the stable front: a fixed virtual IP, a DNS name, and a label selector that picks the pods behind it. Think of it as the **department's main number**: callers dial one number, and the switchboard forwards each call to whoever is at a desk today.

There are four kinds, and three of them are layers on top of each other:

| Type | What you get | Typical use at CloudCart |
|---|---|---|
| `ClusterIP` (default) | A virtual IP reachable only inside the cluster | Every internal API: `basket-api`, `catalog-api` |
| `NodePort` | ClusterIP **plus** a port (30000–32767) opened on every node | Rarely directly; it's what a cloud load balancer targets |
| `LoadBalancer` | NodePort **plus** an Azure Load Balancer rule pointing at the nodes | The ingress or gateway's front door, internal or public |
| Headless (`clusterIP: None`) | **No** virtual IP; DNS returns the pod IPs themselves | StatefulSets, where clients must reach a specific pod ([Chapter 7](#k8s-stateful-storage)) |

(`ExternalName` is a fifth kind that's only a DNS alias to an outside name. It has no proxying at all.)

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

*A LoadBalancer Service contains a NodePort, which contains a ClusterIP. The ClusterIP isn't on any interface; it's a rule on every node.*

Two settings change how a LoadBalancer or NodePort Service behaves:

- **`externalTrafficPolicy: Cluster`** (the default) lets any node accept the traffic and forward it to a pod on any node. It spreads load evenly but adds a hop and **SNATs** the client's source IP, so the pod sees a node IP.
- **`externalTrafficPolicy: Local`** only sends traffic to pods on the node that received it. The Azure Load Balancer's health probe checks a special health port so that nodes with no local pod are taken out of rotation. You keep the **real client IP** and lose the extra hop, at the cost of uneven load if pods aren't spread evenly.

**In plain English:** a Service is a permanent name and address for a changing group of pods. Callers use the Service; Kubernetes keeps track of which pods are behind it today.

Where the switchboard analogy breaks: a real switchboard is a box you could unplug. A ClusterIP isn't on any box. Every node's kernel holds its own copy of the forwarding rule, so a broken kube-proxy on one node only hurts the callers on that node, which makes the fault look random.

#### Worked example: the uneven `Local` gateway

The internal gateway Service uses `externalTrafficPolicy: Local`. It has four gateway pods on three nodes: one, one and two. The Azure Load Balancer spreads connections roughly evenly across **healthy nodes**, not pods:

| Node | Gateway pods | Share of connections | Share per pod |
|---|---|---|---|
| Node 1 | 1 | about 33% | about 33% |
| Node 2 | 1 | about 33% | about 33% |
| Node 3 | 2 | about 33% | about 17% each |

The lone pods do twice the work of their colleagues. With `Cluster` each pod would get about 25%, at the price of a hop and a hidden client IP. CloudCart kept `Local` and added a topology spread constraint so gateway pods land one per node.

> **Boundary check:** a Service is layer 4. It doesn't retry, doesn't balance individual HTTP requests, doesn't know a pod is slow, and knows a pod is unhealthy only through readiness.

**Edge cases and exceptions:**

- **A selector typo.** The Service exists, DNS resolves, and there are zero endpoints. In iptables mode kube-proxy installs a reject rule, so callers get a fast "connection refused". Check `kubectl get endpointslices` before blaming the network.
- **NodePorts are open on every node.** The node subnet's NSG decides who can reach 30000–32767; don't assume "internal" means unreachable.

> **Mini-challenge:** the `loyalty-api` Service selects `app: loyalty`, but the pods are labelled `app.kubernetes.io/name: loyalty-api`. A developer runs `curl http://loyalty-api.loyalty` from another pod. What happens, and what single command proves it?
>
> <details><summary>Answer</summary>
>
> DNS returns the ClusterIP, and the connection is refused at once, because the Service has no endpoints. `kubectl -n loyalty get endpointslices -l kubernetes.io/service-name=loyalty-api` shows an empty slice. Fix the selector, not the network.
>
> </details>

### EndpointSlices: the list behind the Service

The Service is the name; the **EndpointSlice** is the list of who's actually behind it. The EndpointSlice controller watches pods matching the selector and writes their IPs, ports and **conditions** into slices of up to 100 endpoints each (by default):

- **`ready`**: the pod passes readiness and isn't terminating. Traffic goes here.
- **`serving`**: the pod passes readiness, even if it's terminating.
- **`terminating`**: the pod is shutting down.

Those conditions are what [Chapter 3](#k8s-pod-lifecycle)'s termination race is made of: when a pod starts terminating, its endpoint flips to not ready, and every consumer has to notice. Slicing matters for scale. The older `Endpoints` object held every address of a Service in one object, so a 1,000-pod Service rewrote one huge object (and sent it to every node) on every change. Slices limit each update to the slice that changed. The old `Endpoints` API is deprecated in recent releases; anything that still reads it, such as old ingress controllers or scripts, should move to EndpointSlices.

A related setting is **`trafficDistribution: PreferClose`**, which asks the proxy to prefer endpoints in the caller's own zone. On Azure, **traffic between availability zones has been free since May 2024**, so on AKS this is a latency choice, not a cost one. Check the current docs for its status on your version.

**In plain English:** the Service is the name on the door; the EndpointSlice is the list of who's inside right now and whether each one is ready to help. Everything that routes traffic reads that list.

**The everyday analogy:** the duty rota pinned up by the switchboard, printed as separate pages of up to 100 names. When one person goes home, you reprint one page, not the whole book, and every operator swaps in the new page.

#### Worked example: a sale-day scale-out

Illustrative. In month 8's flash sale, `catalog-api` runs 400 pods across 40 nodes. That's four slices. When one pod is replaced, the controller rewrites **one** slice of about 100 entries, and each of the 40 kube-proxies (or Cilium agents) receives that one slice. Under the old `Endpoints` object, each change sent the full 400-address list to all 40 nodes.

> **Boundary check:** slices are eventually consistent and not ordered. For a moment, a consumer can see the same endpoint in two slices, or an old slice next to a new one.

**Edge cases and exceptions:**

- **`publishNotReadyAddresses: true`** puts not-ready pods into DNS for a headless Service. StatefulSet peers use it to find each other during start-up ([Chapter 7](#k8s-stateful-storage)).
- **Terminating but serving.** If a `Local` Service has no ready endpoints on a node, recent kube-proxy versions fall back to endpoints that are terminating but still `serving`, so a draining node doesn't black-hole traffic. Check the current docs for how your dataplane handles it.
- **`PreferClose` with lopsided zones.** If zone 1 has two pods and zone 3 has six, callers in zone 1 pile onto two pods. Spread replicas evenly across zones before you prefer them.

### kube-proxy: turning a virtual IP into a real one

Nobody owns a ClusterIP. No interface answers ARP for `10.245.12.7`. Instead, **kube-proxy**, a DaemonSet on every node, watches Services and EndpointSlices and programs the node's kernel so that a packet sent to the virtual IP is rewritten, on its way out of the sending pod's node, to a real pod IP. There are three ways to do that.

#### iptables mode: a list of rules, read top to bottom

The default on AKS without Cilium. kube-proxy writes chains of **iptables** rules into the `nat` table:

- `KUBE-SERVICES` matches the destination ClusterIP and port, and jumps to a per-Service chain, `KUBE-SVC-…`.
- `KUBE-SVC-…` picks a backend **at random** using probability rules (with three backends: 1/3, then 1/2 of the rest, then the remainder), and jumps to a per-endpoint chain, `KUBE-SEP-…`.
- `KUBE-SEP-…` does the **DNAT**: rewrites the destination to the pod IP and port.

The kernel's **conntrack** table remembers the translation, so the rest of the connection and its replies follow the same path without walking the rules again.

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

*The ClusterIP is a translation performed on the sender's node. The packet that crosses the network already has a real pod IP as its destination.*

It works well, and it's what most clusters run. Its limits show at scale:

- **Rule count grows with Services × endpoints.** Tens of thousands of rules are normal in big clusters.
- **Updates are expensive.** A change rewrites large parts of the table, which takes longer as the table grows, so endpoint changes reach the kernel later. That widens the termination race.
- **Connection-level balancing only.** A long-lived HTTP/2 or gRPC connection sticks to one pod for its life, however many pods you add.

#### IPVS mode: a hash table instead of a list

**IPVS** is the kernel's built-in layer-4 load balancer. kube-proxy in IPVS mode creates a virtual server per Service and adds pods as real servers. Lookups are hash-table fast whatever the size, and it offers more balancing algorithms (round robin, least connections and others). It still relies on conntrack and some iptables rules for edge cases. Upstream Kubernetes has since added an **nftables** mode and has signalled that IPVS is in decline, and on AKS IPVS is a non-default kube-proxy setting, so check the current docs before choosing it. On AKS, the practical choice in 2026 is between the default iptables mode and replacing kube-proxy altogether with Cilium.

#### eBPF: translate at the socket, skip the rules

**eBPF** lets small, verified programs run inside the kernel at hook points, without changing the kernel. **Cilium** uses it to replace kube-proxy entirely:

- **Socket-level load balancing.** When a pod calls `connect()` to a ClusterIP, an eBPF program attached to the socket picks a backend and connects **straight to the pod IP**. No per-packet NAT happens at all for that connection.
- **eBPF maps** (kernel hash tables) hold Services and backends, so lookups and updates cost the same with ten Services or ten thousand.
- The same dataplane enforces **network policy** by identity (labels), not by IP lists, and can report every flow for observability.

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

*Three ways to keep the same promise. They differ in update cost at scale, per-packet work, and what else the dataplane can do for you.*

> **Aha!** With Cilium, `kubectl get pods -n kube-system` shows no `kube-proxy` pods at all, and `iptables -t nat -L` on a node shows almost nothing for Services. Engineers who debug by reading iptables need a new tool: `cilium` and `hubble` commands, or ACNS flow logs.

**In plain English:** a ClusterIP is a fake address. Something on every node has to swap it for a real pod address before the packet leaves. kube-proxy (or Cilium) is that something, and the three modes are three ways of doing the swap.

**The everyday analogy:** a company post room. In **iptables** mode a clerk reads a long list top to bottom for every new letter. In **IPVS** mode the clerk has an indexed directory and goes straight to the right page. With **eBPF** the address is corrected at the sender's own desk, before the letter ever reaches the post room. Where the analogy breaks: in all three, only the **first** packet of a connection is looked up. Every later packet follows the conntrack entry or the connected socket.

#### Worked example: how "random" is the iptables choice?

The `KUBE-SVC` chain for `basket-api`'s three pods reads like this:

| Rule | Matches with probability | Share of all new connections |
|---|---|---|
| 1 | 1/3 | 1/3 |
| 2 | 1/2 of what's left | 1/2 × 2/3 = 1/3 |
| 3 | Everything left | 1/3 |

Fair for **new connections**. Now remember the war story below: six `catalog-api` pods, each holding one long-lived HTTP/2 connection to `pricing`. Six connections can land on at most six of the twelve `pricing` pods, however fair each draw was.

> **Boundary check:** whichever mode you run, Service balancing is per connection, at layer 4, with no idea of load. If you need per-request balancing, least-loaded routing or retries, that's a client library, a gateway or a mesh, never kube-proxy.

**Edge cases and exceptions:**

- **conntrack fills up.** A service that opens a new connection per request can fill the node's conntrack table, and the kernel starts dropping new packets (`nf_conntrack: table full` in the kernel log). Reuse connections first; tune the table second.
- **UDP has no goodbye.** When a CoreDNS pod is replaced, conntrack entries pointing at it must be cleared, or DNS queries keep going to a dead address until they expire. kube-proxy and Cilium do this, and bugs here have caused DNS timeouts in the past. Keep CoreDNS stable with a PDB and keep the dataplane patched.

> **Mini-challenge:** you scale `basket-api` from 3 to 4 pods. What are the new per-rule probabilities in its `KUBE-SVC` chain, and do the existing connections rebalance?
>
> <details><summary>Answer</summary>
>
> 1/4, then 1/3, then 1/2, then everything left: each pod gets a quarter of **new** connections. Existing connections don't move; conntrack keeps them on their old pods until they close.
>
> </details>

### CoreDNS: the cluster's phone book

Every Service gets a DNS name: `<service>.<namespace>.svc.cluster.local`. **CoreDNS**, a Deployment in `kube-system` behind a Service whose ClusterIP is the cluster's **DNS service IP**, answers those names from the Kubernetes API and forwards everything else upstream. On AKS, "upstream" is whatever DNS the VNet uses: Azure-provided DNS at `168.63.129.16`, or custom DNS servers such as a DNS Private Resolver in the hub, which is how private endpoint names resolve to private IPs. AKS lets you add CoreDNS configuration through a `coredns-custom` ConfigMap rather than editing the managed one.

The kubelet writes each pod's `/etc/resolv.conf`. In the `catalog` namespace on AKS it looks like this:

```plaintext
nameserver 10.245.0.10
search catalog.svc.cluster.local svc.cluster.local cluster.local <vnet-dns-suffix>
options ndots:5
```

(The fourth search domain is the VNet's internal DNS suffix; its exact form depends on the VNet's DNS settings.)

**In plain English:** CoreDNS turns Service names into addresses for every pod, and passes every other name to the network's own DNS. If it's slow or down, every service that looks anything up is slow or down.

**The everyday analogy:** a receptionist with the internal phone list. Ask for "basket" and she knows the extension. Ask for an outside company and she rings directory enquiries for you. Where the analogy breaks: this receptionist is a pod. She can be evicted, throttled or rescheduled like any other pod, which is how CoreDNS lost its node in [Chapter 2](#k8s-control-plane).

> **Boundary check:** CoreDNS only knows cluster names. For everything else it's exactly as right as the upstream DNS it forwards to. If the VNet's custom DNS servers can't resolve `privatelink` zones, pods get public addresses for private endpoints and the firewall drops the traffic.

**Edge cases and exceptions:**

- **Custom VNet DNS that doesn't forward to `168.63.129.16`** (directly or through a DNS Private Resolver) breaks private endpoint names for every pod. Fix it in the hub's DNS design ([Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16)), not in CoreDNS.
- **`coredns-custom` changes need a reload.** The AKS docs tell you to restart the CoreDNS deployment after changing it; until then the old configuration serves.

### ndots:5: the setting that multiplies your queries

`ndots:5` means: "if a name has **fewer than five dots**, try it with each search domain appended **before** trying it as written". It exists so `basket-api` and `basket-api.basket` resolve to the right Service. But almost every external name has fewer than five dots.

When `catalog-api` connects to `sql-cloudcart-prod.database.windows.net` (three dots), the resolver tries:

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

*Ten queries for one name, eight of them guaranteed failures. Multiply by every outbound call that doesn't reuse a connection.*

That explained the 9,000 queries a second. The **5-second** stalls had a second cause. glibc sends the A and AAAA queries in parallel from the **same UDP socket**. Under load, a race in the kernel's conntrack handling of those two simultaneous UDP packets can drop one of them. The resolver waits its default **5-second timeout** before retrying. One request in a couple of thousand hit it, and it always cost exactly 5 seconds.

The fixes, cheapest first:

1. **Fully qualify external names with a trailing dot** in configuration (`sql-cloudcart-prod.database.windows.net.`). A trailing dot means "this is complete; don't search". It works, but people forget it, and some libraries and TLS checks dislike it.
2. **Lower `ndots` per pod** with `dnsConfig` (`ndots: 2` is a common choice). Short in-cluster names like `basket-api.basket` still work through the search list; names with two or more dots go straight out.
3. **Reuse connections.** The `HttpClient` and SQL connection pooling advice in [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) cuts lookups by orders of magnitude.
4. **Cache DNS on every node.** Upstream **NodeLocal DNSCache** runs a caching DNS agent on each node at a link-local address. Pod queries skip conntrack, most answers come from the local cache, and misses go to CoreDNS over **TCP**, which avoids the UDP race altogether. AKS also offers its own node-local DNS option, and with Cilium's kube-proxy replacement the upstream add-on needs extra configuration, so check the current AKS docs for the supported way on your cluster.
5. **Use `single-request-reopen`** in `dnsConfig.options` for glibc-based images, which sends A and AAAA from different sockets. It doesn't help musl-based images such as Alpine, which ignore it.

CloudCart did 2, 3 and 4. CoreDNS queries fell from about 9,000 a second to about 1,100, and the 5-second stalls disappeared.

> **Watch out!** Lowering `ndots` changes how middle-length names resolve. With `ndots: 2`, a name with two or more dots is tried **as written first**, so `basket-api.basket.svc` now costs one wasted upstream lookup before the search list finds it. Pick one of two habits: short names (`basket-api` or `basket-api.basket`) or the full `basket-api.basket.svc.cluster.local`. Under the default `ndots:5`, even the full name has only four dots and is searched first, which is one more reason to lower `ndots`.

**In plain English:** for any name with fewer than five dots, the pod guesses it might be an internal name and tries every internal suffix first. So an external name costs ten queries.

**The everyday analogy:** you ask the receptionist for "Bharat Stores, accounts". She checks every department on your floor, then the whole building, then the business park, and only then dials the outside line.

#### Worked example: where 9,000 queries a second came from

Illustrative. Of 1,200 requests a second, suppose about 900 trigger a lookup of an external name because their client opened a fresh connection. Each lookup costs ten queries under `ndots:5`: 900 × 10 = **9,000**. After `ndots: 2`, each costs two, and connection reuse cuts the lookups themselves to a few hundred a second.

> **Mini-challenge:** `checkout-api` calls `api.payments-provider.example` (two dots). How many DNS queries does one lookup cost under `ndots:5`, and under `ndots: 2`, if the name exists?
>
> <details><summary>Answer</summary>
>
> Under `ndots:5`: four search suffixes × A and AAAA = 8 failures, plus 2 for the name as written: **10**. Under `ndots: 2`, the name has two dots, so it's tried as written first: **2**.
>
> </details>

> **Boundary check:** lowering `ndots` cuts the number of queries, which makes the 5-second conntrack race rarer, not impossible. Only removing the race (TCP to a node-local cache, or separate sockets with `single-request-reopen`) makes it go away.

**Edge cases and exceptions:**

- **.NET on Linux doesn't cache DNS itself**, and glibc has no cache either. Every new connection is a fresh lookup, so connection pooling with a sensible `PooledConnectionLifetime` is a DNS fix as much as a performance one.
- **Alpine and other musl-based images** behave differently from glibc in search handling and ignore some options. Test DNS settings per base image.

### The AKS network plugins, one by one

AKS offers several ways to keep the four rules. They differ on one question above all: **where do pod IP addresses come from?** The answer decides how many VNet addresses you spend, whether the rest of your network can reach pods directly, and how far the cluster can grow.

**In plain English:** some modes give every pod a real address on your company network; others give pods private numbers that only the cluster understands. Real addresses are convenient for outsiders and expensive in address space. Private numbers are cheap and invisible.

**The everyday analogy:** a block of flats. **Flat Azure CNI** registers a postal address for every flat with the Royal Mail the day the building opens, occupied or not. A **dynamic pod subnet** registers an address only when someone moves in. **Overlay** gives the building one postal address and numbers the flats internally, so the postman never sees them. **kubenet** does the same with a hand-written list of flats taped to the front door (the route table). **Cilium** isn't a numbering scheme at all: it's how the building sorts its post once it arrives. Where the analogy breaks: in Overlay there's no concierge hop. Azure's network itself knows which node holds which pod range.

#### kubenet: the legacy you migrate away from

With **kubenet**, nodes get VNet IPs, but pods get IPs from a separate **pod CIDR** that the VNet knows nothing about. Each node owns a slice of that range, and AKS writes a **route table** (a UDR) on the subnet with one route per node: "pods 10.244.3.0/24 live behind node 10.40.16.7". Traffic leaving the cluster is NAT'd to the node's IP.

It's frugal with VNet addresses, but it has real limits: an extra routing hop through the route table, a ceiling of a few hundred nodes because route tables have a maximum number of routes, no Windows node pools, and limited network policy options. **kubenet retires on 2028-03-31**, and the migration target is **Azure CNI Overlay**, which keeps kubenet's good idea (pods off the VNet) and removes the route table. Any new cluster on kubenet in 2026 is technical debt from day one.

#### Flat Azure CNI: pods are first-class VNet citizens

With **flat Azure CNI** (Microsoft now calls it the "node subnet" model, and treats it as legacy alongside kubenet), pods get **real VNet IP addresses from the same subnet as their node**. A pod at `10.40.1.57` is reachable from anywhere the VNet routes: peered spokes, the hub, on-premises over ExpressRoute. Firewalls and NSGs see real pod IPs.

The price is the allocation model. When a node joins, Azure attaches **`maxPods` secondary IP addresses** to its network interface up front, whether or not those pods ever exist. That's what CloudCart hit.

**The IP maths for flat Azure CNI:**

> **Addresses needed = (maximum nodes + surge nodes) × (maxPods + 1) + other things in the subnet** (internal load balancer IPs, private endpoints), and every subnet loses **5** addresses to Azure.

Work it through for CloudCart's real need: up to **40 nodes** across pools at peak, plus **4 surge nodes** for upgrades:

| maxPods per node | Per node | 44 nodes need | Smallest subnet that fits | Usable addresses |
|---|---|---|---|---|
| 30 (the usual default) | 31 | 1,364 | /21 | 2,043 |
| 50 | 51 | 2,244 | /20 | 4,091 |
| 110 | 111 | 4,884 | /19 | 8,187 |

A /19 is 8,192 addresses of a spoke's address space for one cluster. In a hub-and-spoke network where every spoke has to fit inside a plan that also covers on-premises ranges, that's the difference between "fine" and "we need a new address block from the network team, and they need six weeks".

> **Mini-challenge:** the loyalty squad wants its own flat-CNI node pool in a /25 subnet, with `maxPods: 20`, autoscaling to 4 nodes and 1 surge node for upgrades, plus one internal load balancer front end in the same subnet. Does it fit? What's the largest maximum node count the /25 could support?
>
> <details><summary>Answer</summary>
>
> A /25 has 128 addresses, minus Azure's 5, so 123 usable. Each node costs 20 + 1 = 21. Five nodes (4 plus 1 surge) cost 105, plus 1 for the ILB is 106, so it fits with 17 to spare. The ceiling is (123 − 1) ÷ 21 = 5.8, so 5 nodes in total including surge: a maximum of **4** for the autoscaler if one surge node must always be possible. With Overlay, the same /25 would hold over a hundred nodes.
>
> </details>

> **Try this yourself:** on any flat-CNI cluster, run `az network vnet subnet list-available-ips` against the node subnet, then scale a node pool up by one node and run it again. The count drops by `maxPods + 1`, not by one, before a single new pod is scheduled.

#### Azure CNI with dynamic IP allocation: a separate pod subnet

The **pod subnet** model keeps pods on real VNet addresses but takes them from a **separate subnet** from the nodes, and allocates them **dynamically** in small batches as pods are created, rather than reserving `maxPods` per node up front. Several node pools can share one pod subnet, or each pool can have its own, which lets you apply different NSG rules or route tables to different workloads' pods. Microsoft has also added a variant that allocates **fixed-size blocks** of addresses per node for very large clusters; check the current docs for its status and for the exact batch sizes.

It's the right model when something outside the cluster genuinely needs to reach pod IPs directly or see them as sources. It's still VNet-hungry compared with Overlay: you pay a VNet address for every **running** pod, just not for every **possible** pod.

#### Azure CNI Overlay: pods off the VNet, without kubenet's baggage

With **Azure CNI Overlay**, nodes get VNet IPs from the node subnet, and pods get IPs from a **private pod CIDR** (for example `10.244.0.0/16`) that isn't part of any VNet. Each node is given its own slice of the pod CIDR (a /24 per node), so a /16 covers 256 nodes, and a node can run up to 250 pods.

What makes it better than kubenet:

- **No route table to manage.** Azure's network programs the pod-CIDR-to-node routing natively, so pod-to-pod traffic between nodes travels directly, **without encapsulation** and without a UDR per node.
- **Scale.** No route-table ceiling. Check the current docs for the node and pod limits.
- **Windows and Linux** node pools are both supported.

What you give up:

- **Pods aren't reachable from outside the cluster by pod IP.** Inbound traffic arrives through a Service, a load balancer or a gateway.
- **Outbound traffic is SNAT'd to the node's IP.** A firewall in the hub sees node addresses, not pod addresses, so it can't tell `basket-api` from `order-worker` by source IP.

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

*Overlay in one picture: pod addresses live only inside the cluster. The VNet, the hub and on-premises only ever see node IPs and load balancer IPs.*

Because the pod CIDR never appears on the VNet, **every cluster can reuse the same pod CIDR**, as long as it doesn't overlap anything the pods need to reach: the cluster's own VNet, peered VNets and on-premises ranges. That's the property that ends the address-space negotiations.

#### Azure CNI Powered by Cilium: the eBPF dataplane

The plugins above decide **where addresses come from**. **Cilium** decides **how packets are handled once they're on the node**. Azure CNI Powered by Cilium combines Azure's IP address management (Overlay or a pod subnet) with Cilium's **eBPF dataplane**. It's GA, and it's the default for AKS Automatic.

What you get:

- **kube-proxy replacement.** Service load balancing in eBPF, as described above.
- **Network policy enforcement** built in, both Kubernetes `NetworkPolicy` and Cilium's own policy types, keyed on pod identity rather than IP lists. That replaces **Azure NPM**, whose Linux support **retires on 2028-09-30**.
- **Better behaviour at scale**: map lookups and incremental updates instead of whole-table rewrites.

**ACNS** (Advanced Container Networking Services) is a **paid** add-on on top:

- **Container network observability**: flow logs and per-pod network metrics, the kind of data that answers "which pod is talking to what, and is DNS failing?"
- **FQDN filtering** (Cilium only): egress policy by DNS name, such as "`checkout-api` may reach `api.payments-provider.example` and nothing else".
- **L7 policy**: rules on HTTP methods and paths, not just ports.

The boundaries to know: the Cilium dataplane is for **Linux** node pools, switching an existing cluster to Cilium is a one-way change, and Cilium replaces other policy engines rather than running beside them. Check the current docs for the prerequisites before you migrate.

#### Worked example: Saturday night, replayed on Overlay

Same 8 nodes, same 131 pods, same /24 for the node subnet:

| | Flat Azure CNI (what happened) | Overlay (after the move) |
|---|---|---|
| Node subnet addresses used | 248 + 1 ILB | 8 + 1 ILB |
| Pod addresses on the VNet | 240 reserved, 131 used | 0: pods use `10.244.0.0/16` |
| Room for the batch node and the surge node | No (2 free) | Yes (241 free) |
| Largest cluster the subnet allows | 8 nodes | About 250 nodes; the /16 pod CIDR caps it at 256 anyway |

> **Boundary check:** Overlay hides pods from the VNet. Anything that targets **pod IPs** from outside the cluster (an older ingress controller that programs Application Gateway with pod addresses, a partner allow-list of pod IPs) needs checking before you switch. And a pod CIDR is chosen once: a /16 means 256 nodes, and growing past that is a rebuild, so pick the range for the cluster you'll have in three years.

**Edge cases and exceptions:**

- **The migration changes every pod IP.** Firewall rules, SQL firewall entries or NSGs that allow-listed flat-CNI pod addresses stop matching the morning after. Move them to node subnets or, better, to identity-based rules first.
- **Mixed Linux and Windows pools.** Cilium covers the Linux pools only, so Windows pods need a different answer for network policy. Plan it before the security review, not after.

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

*Overlay sits in the frugal corner. If you truly need routable pods, a dynamic pod subnet costs far fewer addresses than flat CNI.*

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

*kubenet and flat Azure CNI don't appear as destinations. They're starting points you migrate from.*

> **Mini-challenge:** the warehouse scanner vendor says their gateway will only accept calls from an allow-list of source IPs, "one per calling service". Only `order-worker` calls it. Does this force a pod subnet?
>
> <details><summary>Answer</summary>
>
> No. Put `order-worker` on its own node pool in its own small subnet, keep Overlay, and give the vendor that subnet's range (or the egress IP of the path it takes). The source is still "only `order-worker`", without spending VNet addresses on every pod in the cluster.
>
> </details>

> **Boundary check:** the chooser answers "where do pod addresses come from?" It doesn't answer "who may talk to whom?" Every model on it starts with all pods able to reach all pods; isolation is network policy's job, in [Chapter 8](#k8s-security).

| Model | Pod IPs from | VNet addresses spent | Pods routable from VNet | Status in 2026 |
|---|---|---|---|---|
| kubenet | Private pod CIDR, UDR per node | Nodes only | No | **Retires 2028-03-31** |
| Flat Azure CNI | Node's own subnet, pre-allocated | Nodes × (maxPods + 1) | Yes | Legacy; avoid for new clusters |
| Dynamic pod subnet | Separate pod subnet, on demand | Nodes + running pods | Yes | Current, for routable-pod needs |
| Overlay | Private pod CIDR, native routing | Nodes only | No | **Recommended default** |
| Any of the Azure CNI modes + Cilium | Same as the mode | Same as the mode | Same as the mode | GA; default on AKS Automatic |

### IP planning inside the hub and spoke

Govind owns CloudCart's IPAM. The cluster has to fit a plan that already covers the hub, every spoke, and the warehouse and office networks reached over ExpressRoute. The general method, including why you can't easily undo a subnet decision, is in [CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo). For AKS, the plan has **three different kinds of range**, and they follow different rules:

| Range | CloudCart's choice | Rule |
|---|---|---|
| **Node subnet** (VNet) | `snet-aks-nodes` `10.40.16.0/22` (1,019 usable) | Sized for nodes + surge + ILB front ends, with years of headroom. Routable across the hub. |
| **Pod CIDR** (Overlay, not in any VNet) | `10.244.0.0/16`: 256 nodes × /24 | Must not overlap the VNet, peered VNets or on-premises ranges the pods talk to. Reusable across clusters. |
| **Service CIDR** (virtual, not in any VNet) | `10.245.0.0/16`, DNS service IP `10.245.0.10` | Same non-overlap rule. Don't use the default if your network already uses `10.0.0.0/16`. |
| **ILB subnet** (VNet) | `snet-aks-ilb` `10.40.4.0/27` | Small, dedicated, so NSG rules for inbound are clear. |

Govind's IPAM records `10.244.0.0/16` and `10.245.0.0/16` as "cluster-internal, never routed, reserved for every AKS cluster". A /22 for nodes is what a /19 of flat-CNI space would have bought, with an eighth of the address cost.

> **Watch out!** The non-overlap rule bites when a pod needs to reach something on-premises that happens to sit inside the pod or service CIDR. The packet never leaves the node: it's routed into the cluster's own range. Check every range the pods will ever call, including partner networks over VPN, before you fix the CIDRs. Changing them later is a rebuild.

**In plain English:** the node subnet is real address space that the whole company network can see, so size it carefully. The pod and service ranges are private to the cluster, so they can be big and reused, as long as they never collide with anything the pods need to call.

**The everyday analogy:** street addresses and internal room numbers. Two office buildings can both have a "room 101". But if your building numbers its rooms like a street in the next town, the internal post room will keep a letter meant for that street, because it thinks the address is one of its own rooms.

#### Worked example: does `/22` really last for years?

| Item | Addresses in `snet-aks-nodes` |
|---|---|
| Peak nodes across pools | 40 |
| Surge nodes during upgrades | 4 |
| Room for a second large pool or NAP growth (illustrative) | 60 |
| Total | 104 of 1,019 usable |

ILB front ends live in `snet-aks-ilb`, so they don't appear here. That's what "sized for nodes, not pods" buys.

> **Boundary check:** non-overlap protects you only from ranges you know about. A new partner VPN next year can still land inside the pod or service CIDR, so every new range gets checked against the cluster's entries in IPAM.

**Edge cases and exceptions:**

- **The DNS service IP** must sit inside the service CIDR and mustn't be its first address. `10.245.0.10` follows the convention.

> **Mini-challenge:** a partner's network reached over VPN is `10.245.8.0/24`. Which of Govind's ranges collides, and what do the pods see?
>
> <details><summary>Answer</summary>
>
> The service CIDR, `10.245.0.0/16`. Calls to the partner are caught by the node's Service rules and go nowhere: timeouts, no errors. That's the war story below. Pick a non-overlapping service CIDR before the cluster is built.
>
> </details>

### Egress: how traffic leaves the cluster

Every AKS cluster has an **outbound type**, which decides how pods and nodes reach anything outside the VNet:

| Outbound type | How it works | Good for | Watch out for |
|---|---|---|---|
| `loadBalancer` (default) | Outbound rules on the cluster's Standard Load Balancer, SNAT to its public IPs | Simple clusters with direct internet egress | **SNAT port exhaustion** at high connection rates; ports are shared across nodes |
| `managedNATGateway` / `userAssignedNATGateway` | A NAT gateway on the node subnet | High outbound connection volume, stable egress IPs | No inspection or filtering; you still need a firewall for policy |
| `userDefinedRouting` | A route table sends `0.0.0.0/0` to **Azure Firewall** (or an NVA) in the hub | Regulated or locked-down estates; central egress policy and logging | You must allow AKS's required outbound endpoints, and plan inbound carefully |

Two changes in Azure make this decision unavoidable. **Default outbound access for VMs ended on 2026-03-31** for new VNets: new subnets are private by default, so egress has to be designed, never assumed. And **Basic Load Balancer retired on 2025-09-30**, so every AKS cluster uses the Standard SKU. The general NAT gateway and SNAT story is in [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access); the firewall's role in the hub is in [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop).

CloudCart's spoke already sends everything through the hub, so the cluster uses `userDefinedRouting`:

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

*Egress through the firewall, inbound through an internal load balancer, private endpoints for Azure services, DNS through the hub's resolver. Nothing in the cluster has a public IP.*

The traps on this path:

- **Required outbound access.** Nodes must reach the AKS control plane, Microsoft Container Registry, node-image and package endpoints, and Microsoft Entra ID. Azure Firewall has an **`AzureKubernetesService` FQDN tag** that covers most of them; check the current AKS egress docs for the full list, which changes.
- **Asymmetric routing.** If you also expose a **public** LoadBalancer Service, inbound packets arrive on the load balancer's public IP but the replies follow the UDR to the firewall, which never saw the inbound half and drops them. Either bring inbound traffic in through the firewall (DNAT) or, better, keep the cluster internal and put a gateway in front ([Chapter 5](#k8s-ingress-gateway)).
- **The firewall can't see pods.** With Overlay, every packet arrives from a node IP. Per-workload egress control therefore lives **in the cluster**: Cilium network policy, and ACNS FQDN filtering for "this namespace may reach only these names". Put workloads that need a distinct, auditable egress IP on their own node pool and subnet.
- **Private endpoints skip the firewall** by default, because the private endpoint's /32 route beats the `0.0.0.0/0` UDR. That's usually what you want; [Private endpoint network policies: NSGs and UDRs](#az-private-endpoints-dns/h-private-endpoint-network-policies-nsgs-and-udrs) explains when it isn't.

**In plain English:** the outbound type is the cluster's one door to the outside world. You choose whether that door just stamps your return address on outgoing traffic (a load balancer or NAT gateway) or also checks where each packet is going (a firewall).

**The everyday analogy:** the company post room. Every letter leaves with the company's return address. A NAT gateway is a post room that franks everything. Azure Firewall is a post room that also reads the address and refuses letters to places not on the approved list.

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

*Two translations. The partner allow-lists the firewall's public IPs; the firewall's logs show node IPs; only the cluster knows which pod it was.*

> **Boundary check:** the outbound type is chosen at creation, and only some changes are supported in place, so check the current docs before you plan on switching later.

**Edge cases and exceptions:**

- **Locking egress down too tightly** breaks node-image upgrades, package updates and time sync before it breaks any app. Allow the `AzureKubernetesService` FQDN tag first, then tighten.

> **Mini-challenge:** a team adds a public `LoadBalancer` Service for a webhook receiver on the UDR cluster. The partner's calls time out, yet the pods are healthy and the load balancer probe is green. What's happening?
>
> <details><summary>Answer</summary>
>
> Asymmetric routing. The SYN arrives on the public load balancer, but the SYN-ACK follows the UDR to the firewall, which never saw the first half and drops it. Bring the webhook in through the gateway behind the firewall or Front Door instead ([Chapter 5](#k8s-ingress-gateway)).
>
> </details>

### The internal load balancer

A `LoadBalancer` Service with the annotation `service.beta.kubernetes.io/azure-load-balancer-internal: "true"` gets a front-end IP from a **VNet subnet** instead of a public IP. It's the standard way to expose something to the rest of your private network: the ingress or gateway's front door, or a TCP service that warehouse scanners call over ExpressRoute.

The annotations that matter:

- `service.beta.kubernetes.io/azure-load-balancer-internal-subnet`: which subnet the front end comes from (use a dedicated one).
- `service.beta.kubernetes.io/azure-load-balancer-ipv4`: a **fixed** front-end IP, so DNS records and firewall rules don't change. (The old `spec.loadBalancerIP` field is deprecated.)
- `service.beta.kubernetes.io/azure-pls-create: "true"`: also creates an **Azure Private Link Service** in front of the ILB, so Azure Front Door Premium or another tenant can reach it privately.

AKS manages one internal Standard Load Balancer per cluster for all internal Services, adding a front-end IP and rules per Service. The ILB health-probes nodes, so the `externalTrafficPolicy` choice from earlier applies here too.

**In plain English:** an internal load balancer gives a Service a private address on your company network, so other VNets and the warehouses can reach it without anything being on the internet.

**The everyday analogy:** an internal extension on the switchboard. Colleagues can ring it from any office; the public can't, because it isn't in the phone book.

> **Boundary check:** "internal" is one annotation. Misspell it, or let a Helm chart drop it, and AKS does what an unannotated `LoadBalancer` Service asks for: a **public** IP. Back it with a policy that denies public `LoadBalancer` Services on this cluster ([Chapter 8](#k8s-security)).

**Edge cases and exceptions:**

- **The fixed IP is already in use.** The Service sits with `EXTERNAL-IP <pending>` and an event explaining why. Reserve ILB addresses in IPAM like any other.
- **NSGs on `snet-aks-ilb`** must allow the Azure Load Balancer's health probes, or every backend looks down.

> **Mini-challenge:** after a chart upgrade, `kubectl get svc gateway-internal` shows an external IP of `20.x.x.x`. What happened, and what should have stopped it?
>
> <details><summary>Answer</summary>
>
> The internal annotation was lost or misspelt, so Azure created a public front end. An admission policy that rejects `LoadBalancer` Services without the internal annotation (or denies public IPs in the node resource group) would have refused it at apply time.
>
> </details>

## Boundaries, trade-offs and anti-patterns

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

*Five decisions. Get the first and the last right on day one; the others can be changed later.*

### When to use it

- **Azure CNI Overlay** for almost every new cluster and every kubenet migration: it spends VNet addresses only on nodes, scales without route tables, and supports Windows.
- **The Cilium dataplane** on Linux pools wherever you'll need network policy (which is everywhere, after [Chapter 8](#k8s-security)), at scale, or as the replacement for Azure NPM before 2028-09-30.
- **ACNS** when you need FQDN-based egress rules, L7 policy or per-pod flow visibility, and the budget covers a paid add-on.
- **A dynamic pod subnet** when a real requirement needs pod IPs on the VNet: legacy firewalls that must allow individual pods, clients outside the cluster that connect to specific pods (some brokers and databases advertise pod addresses), or per-workload NSGs on pod traffic.
- **`userDefinedRouting` through Azure Firewall** in regulated or hub-and-spoke estates; **a NAT gateway** when you need stable egress IPs and high outbound connection volume without central inspection.
- **An internal load balancer** for anything exposed to the private network, with a fixed IP from a dedicated subnet.

### When NOT to use it

- **Don't** build new clusters on **kubenet**. It retires on 2028-03-31, and migrating later is work you've chosen to do twice.
- **Don't** use **flat Azure CNI** in a shared address plan. Its address cost is `maxPods + 1` per node, paid whether pods exist or not.
- **Don't** pick a pod subnet "in case" something needs routable pods. Ask for the concrete requirement; a Service or an ILB usually meets it.
- **Don't** expose **public LoadBalancer Services** from a cluster whose egress is forced through a firewall. You'll get asymmetric routing and dropped replies.
- **Don't** rely on the firewall for **per-workload** egress control with Overlay: it only sees node IPs. Enforce it in the cluster.
- **Don't** leave `ndots:5` and short external names on chatty services.
- **Don't** use IPVS mode as a fix for scale on AKS when Cilium is available; you'd be choosing the path upstream is moving away from.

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

Costs to keep in mind:

- **ACNS** is a paid add-on billed per node; check the current pricing page rather than any number you remember.
- **Azure Firewall** is a significant fixed monthly cost plus data processing; most estates already pay for one in the hub, so the marginal cost of AKS egress through it is the data processed. Firewall SKU differences are in [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop).
- **Inter-zone traffic is free on Azure since May 2024**, so zone spreading costs latency, not money.
- **Migration is the hidden cost.** Moving from flat CNI or kubenet to Overlay reimages nodes; moving to Cilium is one-way. Rehearse on a non-production cluster.

## AKS vs Azure Container Apps lens

Azure Container Apps hides almost everything in this chapter. An ACA **environment** is deployed into a subnet you provide, and the platform does the rest: there's no CNI to choose, no pod CIDR, no kube-proxy, no CoreDNS to tune and no network policy objects. The broader comparison is in [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) and the senior interview answer [Q36. Azure Container Apps vs AKS: how do you choose?](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

| Networking concern | AKS: you decide | ACA: the platform decides |
|---|---|---|
| Pod addressing | Overlay, pod subnet, flat CNI | Hidden; you size the environment subnet (minimum sizes differ by environment type, so check the current docs) |
| Service discovery | Services, EndpointSlices, kube-proxy or Cilium | Built-in: apps call each other by app name through the environment's ingress |
| DNS | CoreDNS, `ndots`, node-local cache, `coredns-custom` | Uses the VNet's DNS; no per-app resolver tuning |
| Inbound | ILB or public LB, any gateway | **Internal** or **external** environment; built-in Envoy ingress |
| Egress | Load balancer, NAT gateway, UDR to firewall | UDR to firewall and NAT gateway on **workload profiles** environments |
| East-west policy | NetworkPolicy, Cilium, ACNS FQDN and L7 | No in-environment policy objects; isolate with separate environments and NSGs |
| Observability | ACNS flow logs, Hubble-style tools | Platform logs and metrics only |

What you **gain** on ACA is that the Saturday-night incident in this chapter can't happen to you in that form: there's no `maxPods` arithmetic to get wrong. What you **lose** is east-west control. If a security review asks "can `loyalty` reach `checkout`'s database?" and the answer must be enforced inside the platform, AKS with Cilium gives you a policy object to show; ACA gives you environment boundaries. That trade is one of Mahesh Ranganathan's twelve dimensions in [Chapter 11](#k8s-aks-vs-aca).

## Production YAML and commands

### 1. Creating the cluster: Overlay, Cilium, private egress

```bash
# Variables (subnets come from Govind's IPAM; the spoke is peered to the hub)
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

CloudCart rehearsed this on `aks-cloudcart-stg-uks` first, then ran it on production in a Sunday-morning window. Both steps reimage nodes, so PDBs and graceful termination from [Chapter 3](#k8s-pod-lifecycle) matter.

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

*Six weeks from a 2 a.m. page to a network that spends addresses only on nodes.*

### 3. Bicep: the network profile

The same choices in Bicep. Property names and the API version are **shape only — check the current docs**, particularly for the ACNS block.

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

> **Watch out!** A trailing dot in a host name can upset TLS certificate checks and HTTP `Host` headers in some client libraries. Test it per client; where it misbehaves, rely on `ndots: 2` instead.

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

Network policy design is [Chapter 8](#k8s-security)'s job; this is the one egress rule Overlay makes necessary, because the firewall can't tell pods apart. **Shape only — check the current ACNS docs**, which also require DNS traffic to be allowed through a DNS proxy rule.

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

> **War story:** *The service CIDR that ate the warehouses.* A team created a cluster with the default service CIDR because "it's virtual, it doesn't matter". Months later, the warehouses' handheld scanner gateway moved to an on-premises range inside that same block. Every call from the pods to the scanner gateway was captured by the node's Service rules and went nowhere; there was no error, just timeouts. The cluster had to be rebuilt with a new service CIDR. **Lesson:** virtual ranges still need a line in IPAM. "Not routed" doesn't mean "can't collide".

> **War story:** *One pod doing all the work.* `catalog-api` called the pricing service over gRPC. The team scaled pricing from 3 to 12 pods during a sale, and CPU on one pricing pod stayed at 100% while the other eleven idled. kube-proxy balances **connections**, and each catalog pod held one long-lived HTTP/2 connection, so new pods never received any. **Lesson:** for gRPC and HTTP/2, balance per request: client-side balancing against a headless Service, periodic connection recycling, or a mesh or gateway that balances requests.

> **War story:** *SNAT, the invisible quota.* Before the move to the firewall, a batch job that called a partner API opened a new outbound connection per request, with no pooling. With the default load balancer outbound type, each node had a fixed share of SNAT ports to the same destination. At around a few thousand new connections a minute per node (an illustrative figure, as the real limit depends on the configuration), new connections started failing with timeouts while CPU, memory and the partner were fine. **Lesson:** connection pooling first; then a NAT gateway or more outbound IPs for genuine volume; and an alert on SNAT port usage before the job runs at sale volumes.

## Interview corner

**Q1. What are the rules of the Kubernetes network model, and who implements them?**

Every pod gets its own cluster-wide IP; pods reach each other across nodes without NAT; node agents such as the kubelet can reach every pod on their node; and containers in a pod share a network namespace and talk over localhost. Kubernetes only defines the model. A CNI plugin implements it: on AKS, Azure CNI in Overlay or pod-subnet mode, optionally with the Cilium dataplane. Services, kube-proxy and CoreDNS are layered on top. More in [Interview bank · Tier 1](#k8s-interview-tier1).

**Q2. Your pods are Pending and the nodes have free CPU. What do you check on AKS?**

The scheduler's events first (insufficient resources, taints, affinity, volume zones), then whether the autoscaler could add a node, then whether the subnet has addresses. With flat Azure CNI, each node reserves maxPods plus one VNet addresses up front, so a /24 with 30 pods per node holds only eight nodes, and upgrade surge needs addresses too. The long-term fix is Azure CNI Overlay, which spends VNet addresses only on nodes; the short-term fix is a new node pool on a new subnet.

**Q3. Explain the ndots:5 problem.**

The pod's resolv.conf has four search domains and ndots:5, so any name with fewer than five dots is tried with each search domain first. An external name like a SQL server's host name generates about eight failed queries (A and AAAA per suffix) before the real lookup, which loads CoreDNS and adds latency. Parallel A and AAAA queries over one UDP socket can also hit a conntrack race and stall for the resolver's 5-second timeout. Fixes are ndots 2 through dnsConfig, fully qualified names, connection reuse and a node-local DNS cache.

**Q4. Overlay or a pod subnet: how do you choose, and what about Cilium?**

Overlay by default: pods use a private CIDR, VNet addresses go only to nodes, the same pod CIDR can be reused in every cluster, and kubenet clusters migrate to it before kubenet retires on 2028-03-31. Choose a dynamic pod subnet only when something outside the cluster must reach pods by IP or see their IPs as sources, and that can't be solved with a Service or a dedicated node pool. On top of either, I'd run the Cilium dataplane on Linux pools for eBPF service routing and network policy, and add ACNS where FQDN egress rules or flow logs are needed, especially because with Overlay the firewall only ever sees node IPs. Tier 2 goes deeper in [Interview bank · Tier 2](#k8s-interview-tier2).

## Check your understanding

1. **Recall:** with flat Azure CNI and `maxPods: 30`, how many VNet addresses does one node cost, before any pod is scheduled?

<details><summary>Answer</summary>

31: one for the node and 30 pre-allocated for pods.

</details>

2. **What happens if** a pod is `ContainerCreating` with a `FailedCreatePodSandBox` event about IP allocation?

<details><summary>Answer</summary>

The pod has a node, but the CNI couldn't give it an address. Look at the pod subnet or the node's IP pool, not at scheduling.

</details>

3. **What happens if** you scale a gRPC service from 3 to 12 pods while its callers hold long-lived HTTP/2 connections?

<details><summary>Answer</summary>

Little changes. kube-proxy balances connections, so existing connections stay on the original pods. You need per-request balancing: client-side with a headless Service, connection recycling, or a gateway or mesh.

</details>

4. **Recall:** why does `sql-cloudcart-prod.database.windows.net` cost ten DNS queries under `ndots:5`?

<details><summary>Answer</summary>

It has three dots, fewer than five, so it's tried with all four search suffixes first (A and AAAA each, 8 failures), then as written (2 more).

</details>

5. **Which would you choose** for a new cluster that only needs inbound traffic through a gateway: flat Azure CNI, a dynamic pod subnet or Overlay?

<details><summary>Answer</summary>

Overlay, with the Cilium dataplane on Linux pools. Nothing outside needs pod IPs, so spending VNet addresses on pods buys nothing.

</details>

6. **What happens if** the service CIDR overlaps a partner network the pods call?

<details><summary>Answer</summary>

The node's Service rules capture the traffic, so calls to the partner time out with no useful error. The only fix is a cluster with a different service CIDR.

</details>

## Key takeaways

1. **The network model is four promises; the CNI keeps them.** On AKS, the CNI mode decides where pod addresses come from, and that decides your IP budget.
2. **Flat Azure CNI costs (nodes + surge) × (maxPods + 1) addresses.** A /24 holds eight nodes at the default. That's what put CloudCart's pods in `Pending`.
3. **Azure CNI Overlay is the default answer**: VNet addresses for nodes only, a reusable pod CIDR, and the migration target for kubenet before **2028-03-31**.
4. **Cilium replaces kube-proxy and Azure NPM** with eBPF; **ACNS** adds paid FQDN filtering, L7 policy and flow visibility.
5. **A Service is a rule, not a box.** ClusterIP is translated on the sender's node from EndpointSlices; kube-proxy balances connections, not requests.
6. **`ndots:5` multiplies DNS queries.** Lower it, fully qualify external names, reuse connections and cache on the node.
7. **Plan three kinds of range with the hub**: a node subnet that's routed, and pod and service CIDRs that are never routed but must never collide.
8. **Make egress explicit and inbound internal**: UDR to Azure Firewall or a NAT gateway out, an internal load balancer with a fixed IP in, and per-workload egress control inside the cluster.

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
