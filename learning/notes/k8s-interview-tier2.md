---
title: Interview bank · Tier 2, CNI, Gateway API, Workload ID, KEDA and GitOps
track: Kubernetes and AKS
date: 2026-12-02
summary: Twenty-two practical AKS questions. They cover Azure CNI Overlay, Cilium, IP planning, kubenet retirement, kube-proxy modes, CoreDNS ndots, Gateway API, the ingress-nginx migration, AGC, cert-manager, Workload ID, Key Vault CSI, network policies, PSA, Entra RBAC, HPA, KEDA, VPA, NAP, PDBs, Flux, Argo CD, Kustomize, Helm and Gateway API canaries, each with a CloudCart answer and 3 a.m. follow-ups.
---

On a quiet evening, you lock every door that nobody needs. It's a good step, and everybody agrees. The next morning, somebody stands outside who should be in.

After these twenty-two questions, you can bring networking, identity, scaling and releases into production in small steps. And before each step, you can say who might stand outside.

## Learning objectives

After reading this page, you'll be able to:

- Choose a network plugin and plan IP addresses for AKS.
- Explain Gateway API, certificates and the move from ingress-nginx.
- Describe how pods get identity and secrets without stored passwords.
- Compare the scaling tools and avoid clashes between them.
- Explain GitOps releases, canaries and rollback.

## In short

This is part 2 of the Kubernetes and AKS interview questions: **Q17–Q38**. [Tier 1](#k8s-interview-tier1) asked "do you know what a pod, a probe and a limit really are?" Tier 2 asks a harder question: **can you run AKS in production for 40 engineers without being paged every night?** Here, people who have run clusters sound different from people who have only passed a certificate.

The questions cover:

- **pod networking**: Azure CNI vs Overlay vs Cilium, IP planning, the end of kubenet, kube-proxy modes, and CoreDNS with `ndots`;
- **ingress and TLS** (traffic coming in, and encryption): Ingress vs Gateway API, the end of ingress-nginx and the AKS migration path, Application Gateway for Containers, and cert-manager;
- **identity and secrets**: the Workload ID token exchange, and Key Vault CSI with rotation;
- **isolation and access**: network policies, Pod Security Admission, and Kubernetes RBAC with Microsoft Entra ID;
- **scaling**: HPA vs KEDA vs VPA, KEDA on Service Bus, the cluster autoscaler vs NAP, and PDBs during upgrades;
- **delivery**: Flux vs Argo CD, Kustomize vs Helm, secrets in a GitOps repository, and canary releases with Gateway API.

> **Aha!** In Tier 2, every good answer names **a limit** and **a migration**. The limit is the number that hurts at 2 a.m.: IPs in a subnet, DNS lookups per request, seconds until a new node is Ready. The migration is how you move CloudCart from where it was to where it should be **without** a weekend of downtime. "We use Overlay" scores little. This scores well: "Flat Azure CNI reserved 31 IPs per node from a /24, so the subnet limited the cluster to eight nodes. We moved to Overlay with Cilium in place, one pool at a time."

## How to use this tier

### How answers are scored

"Then we simply move to Cilium," says the candidate.

Ritu writes down the word "simply". "On which evening? And how do you get back?"

| What they score | What it sounds like when you get it right |
|---|---|
| **Mechanism** (how it works) | You can follow the packet, the token or the scaling decision step by step. |
| **Limits and numbers** | You do the IP maths, and you know which numbers are illustrative and which to check in the current docs. |
| **Migration thinking** | You move a live platform without one big risky weekend. |
| **Failure realism** | You describe the 3 a.m. symptom before the cause. |
| **Proportionality** (judgement) | You do not add a service mesh, ACNS or a second GitOps tool before the platform needs it. |

### The answer framework

Use the same five steps as Tier 1, with a limit and a migration at every step:

```mermaid
flowchart TB
  M["1 · Mechanism<br/>What really happens on the node and in Azure"]
  L["2 · Limit<br/>The number that bites, with arithmetic"]
  F["3 · Failure<br/>The 3 a.m. symptom and how you would spot it"]
  G["4 · Migration<br/>How to get there from today, safely"]
  C["5 · Cost and choice<br/>What you give up, and what ACA would do instead"]
  M --> L --> F --> G --> C
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#k8s-interview-tier1) | Q1–Q16 | Containers, pods, Services, probes, resources and the control plane |
| **Tier 2 (this page)** | Q17–Q38 | CNI, Gateway API, Workload ID, Key Vault CSI, policies, KEDA, NAP and GitOps |
| [Tier 3](#k8s-interview-tier3) | Q39–Q56 | Investigations, upgrades with no downtime, multi-cluster disaster recovery and AKS vs ACA |

```mermaid
timeline
  title CloudCart's Tier 2 crises, month by month
  Month 3 : Flat CNI exhausts a /24 : CoreDNS ndots latency
  Month 4 : Managed NGINX patches end : TLS certificate expires
  Month 5 : base64 Secret in Git : Move to Key Vault CSI
  Month 7 : Pen test finds flat network : cluster-admin for everyone
  Month 8 : Flash sale outruns HPA : KEDA and NAP
  Month 9 : kubectl from laptops : Flux, Kustomize and canaries
```

Keep the [AKS and kubectl cheat sheet](#k8s-cheatsheet) open, with its guides for choosing a CNI and a Gateway.

> **Try this yourself:** answer the follow-ups first, before you read the full answer. If you can handle the 3 a.m. version, you know the topic. If you cannot, the full answer shows which part you were missing.

---

## Pod networking

"A /24 has 256 addresses," says the candidate. "That's plenty for our nodes."

"For how many?" asks Ritu.

"Two hundred, perhaps?"

Ritu holds up eight fingers.

### Q17. Azure CNI vs Azure CNI Overlay vs Azure CNI Powered by Cilium: how do you choose?

> **The idea:** Two questions hide here. Where do pod addresses come from, and what moves the packets?

**Short answer:** A CNI is the plugin that gives pods their network.

- **Azure CNI (node subnet, "flat")** gives every pod a **real VNet IP**. Peered VNets and company data centres can reach pods directly. But it uses up VNet addresses fast.
- **Azure CNI Overlay** gives pods IPs from a **private overlay range** that is not part of the VNet. Nodes have VNet IPs. Pod traffic that leaves the cluster is SNATed (rewritten to the node's IP). So address space stops being a problem.
- **Azure CNI Powered by Cilium** is not a third IP model. It is an **eBPF data plane** (fast networking inside the Linux kernel). It runs on top of Overlay (or a pod subnet). It replaces kube-proxy's iptables rules and the network policy engine.

For new clusters the default answer is **Overlay with Cilium**, which is what AKS Automatic uses. Choose flat pod IPs only when something outside the cluster really must reach pods by their own IPs.

**Full answer:**

Think of a block of flats. Flat CNI gives every **flat its own street address**, so the postman delivers straight to the door, but the town runs out of addresses. Overlay gives flats **internal numbers** (Flat 3B) and one street address for the block.

Post goes through the porter at the door. Cilium replaces the porter's paper list (iptables) with a fast card index (eBPF maps).

```mermaid
flowchart LR
  subgraph Flat["Azure CNI node subnet"]
    VN1["Virtual Network<br/>10.40.0.0/16"] --> N1["Node 10.40.1.4"]
    VN1 --> PA["Pod 10.40.1.37<br/>a real VNet IP"]
  end
  subgraph Ov["Azure CNI Overlay with Cilium"]
    VN2["Virtual Network<br/>10.40.0.0/16"] --> N2["Node 10.40.0.4"]
    N2 --> PB["Pod 10.244.3.17<br/>overlay CIDR, not in the VNet"]
    N2 --> EB["eBPF data plane<br/>services and policy"]
  end
```

| | Azure CNI node subnet | Azure CNI pod subnet, dynamic allocation | **Azure CNI Overlay** | **+ Cilium data plane** |
|---|---|---|---|---|
| Pod IP from | VNet node subnet | A separate VNet pod subnet | Private overlay CIDR (address range) | Same as the IP model below it |
| VNet IPs used | Nodes plus every pod | Nodes plus every pod, in their own subnet | **Nodes only** | Same |
| Pods reachable from on-premises by IP | Yes | Yes | No; use a Service or Gateway | Same |
| Scale ceiling | Subnet size | Pod subnet size | Large; check the current docs | Same |
| Services and policy | kube-proxy plus a policy engine | kube-proxy plus a policy engine | kube-proxy plus a policy engine | **eBPF**, no kube-proxy |
| CloudCart verdict | The month-3 crisis | Better, still uses VNet space | The target | The target |

**CloudCart's month-3 crisis:** the cluster was created with **flat Azure CNI** in a **/24** subnet, `snet-aks` at `10.40.1.0/24`. The reason was "a /24 is 256 addresses and we'll only have a handful of nodes". With flat CNI, AKS **reserves** IPs on each node in advance, for its maximum number of pods.

At 02:07 on a Saturday, during the nightly price import, the autoscaler tried to add a node and could not. The subnet had no addresses left. Pods stayed `Pending`. Q18 shows the maths.

**The Cilium extras:** with Azure CNI Powered by Cilium (GA, generally available), you get eBPF service routing, Cilium network policy and better scale for large sets of policies. **ACNS** (Advanced Container Networking Services) is a **paid** add-on on top.

It gives views of traffic flow, **egress filtering by domain name (FQDN)** (Cilium only) and **L7 (HTTP level) policy**. Do not buy ACNS by default. Buy it when Sanjay needs a rule like "the `checkout` namespace may only call `api.payments.example` on 443".

> 🔗 **Deep dive:** [Chapter 4](#k8s-networking) follows every packet path. VNet design, hub-and-spoke and outgoing traffic through Azure Firewall are in [Azure: hub-and-spoke](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo).

**What great candidates add:**
- Overlay pod ranges in different clusters may **overlap**, because the VNet never routes them. This helps with many clusters. But it means **pod IPs are not unique** across clusters. So firewall rules and logs must use node IPs or identities.
- Overlay does not mean "slow". Azure routes it natively. It does not wrap every packet in VXLAN at every hop. Check the current docs for how data moves on your version.

**Red flags:**
- "Cilium is a third CNI like Overlay." (It is a data plane, not a way of giving IPs.)
- Choosing flat CNI "because pods need to talk to the database". Private Endpoints work fine from Overlay, through SNAT to the node IP.
- Buying ACNS before you have written one NetworkPolicy.

**Interviewer follow-up:** *At 3 a.m. an on-premises batch system can no longer reach `catalog-api` pods directly after the Overlay migration. The team wants to roll back. What do you say?*

**Answer:** Do not roll back the cluster. Fix the agreement between the two systems. The on-premises system used pod IPs, and these change at every reschedule anyway, so it was already fragile.

Tonight: expose `catalog-api` through an **internal LoadBalancer Service** or the internal Gateway, point the batch system at it, and allow that IP in the hub firewall. Later, make a platform rule: nobody outside the cluster calls pods directly. Overlay is designed to remove exactly that dependency.

**Interviewer follow-up:** *Why might egress from Overlay pods suddenly fail to reach a partner API that allow-lists IPs?*

**Answer:** In the end, outgoing pod traffic uses whatever public IP the **exit path** has. This can be the cluster's outbound load balancer, a NAT Gateway or, at CloudCart, the hub **Azure Firewall**. The path may have changed. Examples are a new outbound type, or more public IPs on a scaled-out firewall. Another is a new node pool with a different subnet and route.

Then the partner sees a new source IP. Fix the exit to a known set of public IPs on the firewall or NAT Gateway, and give the partner that list. Never give them node or pod IPs.

---

### Q18. How do you plan IP addresses for an AKS cluster? Do the arithmetic for CloudCart's /24.

> **The idea:** A cluster needs the most addresses during growth and upgrades. Count that peak, including what each node reserves.

**Short answer:** Plan for the **peak**, not for today. Add up:

- the maximum number of nodes across all pools;
- **plus surge nodes** (extra nodes during upgrades);
- plus IPs for internal load balancers and private endpoints;
- plus spare room.

With **flat Azure CNI**, each node uses **1 + max-pods** VNet IPs, reserved whether or not the pods exist. A /24 has 251 usable addresses after Azure keeps 5. With 30 max pods per node, only **8 nodes** fit.

With **Overlay**, each node uses one VNet IP and pods come from a separate overlay range. So the same /24 fits hundreds of nodes. Also choose the **service CIDR** and **pod CIDR** so they never overlap anything you will ever connect to.

**Full answer:**

**CloudCart's month-3 arithmetic** (flat Azure CNI, `--max-pods 30`):

| Item | Count |
|---|---|
| /24 subnet | 256 addresses |
| Azure reserves 5 per subnet | 251 usable |
| IPs per node (1 node + 30 pods) | 31 |
| Nodes that fit | 251 ÷ 31 = **8** |
| Nodes needed at peak (3 pools), plus surge during upgrades | 40 + 4 |
| IPs that peak needs | 44 × 31 = **1,364**, more than five /24s |
| Result | Pending pods, failed scale-out, **failed upgrades** |

In plain words: the subnet fits 8 nodes, but the peak needs 44. Raising `max-pods` made it worse, because more IPs were reserved on each node. Lowering it meant more nodes, and nodes also need IPs.

**The same cluster on Overlay:**

| Item | Value |
|---|---|
| Node subnet | `snet-aks-nodes` `10.40.16.0/22`, 1,019 usable, **1 IP per node** |
| Nodes that fit | About 1,000, minus load balancers, so the 44-node peak leaves years of spare room |
| Pod CIDR | `10.244.0.0/16` (the usual default), split into a block for each node |
| Pods per node | Up to the configured max-pods; check the current docs for the Overlay maximum |
| Service CIDR | `10.245.0.0/16`, DNS service IP `10.245.0.10`, never routed, must not overlap the VNet or peers |

```mermaid
flowchart TB
  subgraph VNet["Virtual Network vnet-cloudcart-prod-uks 10.40.0.0/16"]
    S1["snet-aks-nodes 10.40.16.0/22<br/>nodes only, Overlay"]
    S2["snet-aks-ilb 10.40.4.0/27<br/>internal load balancers"]
    S3["snet-agc 10.40.5.0/24<br/>AGC association, delegated"]
    S4["snet-pe 10.40.8.0/24<br/>Private Endpoint IPs"]
  end
  POD["Pod CIDR 10.244.0.0/16<br/>overlay, not in the VNet"]
  SVC["Service CIDR 10.245.0.0/16<br/>virtual, never routed"]
  S1 -.-> POD
  S1 -.-> SVC
```

**CloudCart's planning rules after month 3:**

1. Node subnets get at least a **/22** per cluster, even on Overlay. Nodes use few IPs, but NAP (automatic node creation) and surge upgrades add many nodes.
2. **Surge nodes count.** During an upgrade with `max-surge` of a few nodes per pool, you need those IPs **at the same time** as the old nodes.
3. Separate subnets for internal load balancers, AGC and private endpoints, so one user cannot take all the space from another.
4. Pod and service ranges come from a **reserved, never-routed** range, written down in the IPAM (IP address records). Then a later network connection never clashes.
5. Manoj owns the IPAM sheet. No cluster is created without an entry.

> 🔗 **Deep dive:** IPAM, hub-and-spoke and the "subnet with no addresses left" crisis are in [Azure: CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo). Recovering many AKS spokes with no addresses left is in [Azure Q50](#az-interview-tier3/h-q50-aethercorp-s-aks-spokes-have-run-out-of-ip-addresses-and-the-ranges-overlap-with-leeds-recover-without-a-rebuild-weekend).

**What great candidates add:**
- In most cases you **cannot resize a subnet** while AKS nodes use it. You add a new node pool on a new subnet and move the workloads. Plan big on day one.
- Overlay still limits pods per node. With very many pods per node, you hit kubelet, conntrack (connection table) and CPU limits before IP limits.

**Red flags:**
- "/24 is plenty for a small cluster" with flat CNI.
- Forgetting surge nodes during upgrades.
- A service CIDR that overlaps the hub or on-premises range.

**Interviewer follow-up:** *At 2 a.m. pods are Pending, the autoscaler logs say it can't add nodes, and the subnet is full. What do you do tonight, without a migration?*

**Answer:** Make room fast. Options, quickest first:

1. Scale down or delete idle pools that hold reserved IPs (a dev pool left in production, a batch pool that is idle at night).
2. Remove low-priority batch pods, so critical pods can use their places.
3. If the VNet has free space, **add a new node pool on a new subnet** and let the autoscaler use it.

Tomorrow, plan the move to Overlay (Q19 covers the in-place way).

**Interviewer follow-up:** *Why did CloudCart's node-image upgrade fail on the same night as the 2 a.m. incident?*

**Answer:** Surge. An upgrade adds new nodes **before** it drains the old ones. With flat CNI, each surge node needs 31 IPs, and the subnet had none free.

So the upgrade could not create its surge node, and it failed. A full subnet blocks scale-out **and** upgrades. That is why it is a risk to availability, not only to capacity.

---

### Q19. kubenet retires on 2028-03-31. How do you migrate a kubenet cluster, and why does it matter?

> **The idea:** kubenet needs a routing table to connect pods across nodes, and it has an end date. The move changes how the nodes' network works, so plan it.

**Short answer:** kubenet gives pods IPs from a private range. It uses **user-defined routes** in the node subnet's route table to reach pods on other nodes. This limits cluster size (the route table holds only so many entries), has no future for Azure network policy, and kubenet **retires on 2028-03-31**.

Move to **Azure CNI Overlay**. It keeps the same idea ("pods do not use VNet IPs") without the route table. AKS supports an **in-place upgrade** from kubenet to Overlay with `az aks update`.

This reimages (rebuilds) the nodes, so treat it like an upgrade: a maintenance window, PDBs in place and a practice run on a non-production cluster first. Add the Cilium data plane at the same time or as a second step.

**Full answer:**

```mermaid
flowchart LR
  subgraph K["kubenet"]
    KN["Nodes in the VNet"] --> RT["Route table<br/>one route per node pod range"]
    RT --> KP["Pods in 10.244.x.x"]
  end
  subgraph O["Azure CNI Overlay"]
    ON["Nodes in the VNet"] --> OV["Overlay routing<br/>no user-managed route table"]
    OV --> OP["Pods in 10.244.x.x"]
  end
  K -->|"az aks update<br/>network-plugin-mode overlay"| O
```

The migration commands (they show the shape only; check the current docs for the exact flags on your CLI version):

```bash
# 1. Check what you have
az aks show -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --query "networkProfile.{plugin:networkPlugin,mode:networkPluginMode,podCidr:podCidr,policy:networkPolicy}"

# 2. kubenet to Azure CNI Overlay, in place (reimages every node)
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --network-plugin azure --network-plugin-mode overlay --pod-cidr 10.244.0.0/16

# 3. Optional second step: the Cilium data plane
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --network-dataplane cilium
```

**CloudCart's plan for the two dev clusters still on kubenet:**

| Step | What | Why |
|---|---|---|
| 1 | List the network policies (Calico or none) | Cilium applies policy differently. Azure NPM on Linux retires 2028-09-30 |
| 2 | Check PDBs on every critical workload | The reimage drains every node |
| 3 | Practise on a copy of the cluster | Find surprises in dev, not production |
| 4 | Remove dependencies on the old route table | Firewall rules or UDRs that mention pod ranges |
| 5 | Run in a quiet window, watch pod restarts and errors | It is a rolling reimage, not instant |
| 6 | Add Cilium as a separate change | Change one thing at a time |

**What great candidates add:**
- Retirement is not the only reason to move. kubenet's route table limits cluster size and makes custom route tables in hub-and-spoke designs awkward.
- Azure **NPM** (the Azure network policy manager) on Linux also retires, on **2028-09-30**. Moving to Cilium solves both deadlines at once.
- For some clusters a **blue-green cluster swap** is simpler than in-place: build a new Overlay cluster, then move traffic with Front Door or DNS. This is very true if you also change the VNet. GitOps makes rebuilding a cluster cheap (Q35).

**Red flags:**
- "We'll do it in 2028."
- Running the in-place update in production first.
- Not knowing that it reimages nodes.

**Interviewer follow-up:** *At 3 a.m., half-way through the in-place migration, `basket-api` has only one ready pod out of six. What went wrong, and what do you do?*

**Answer:** The drain is moving faster than the workload can recover. Either there is no PDB (so several pods were removed at once), or new pods cannot become Ready on the migrated nodes. For example, a NetworkPolicy behaves differently on the new data plane, or a firewall rule for a pod range no longer matches.

`kubectl get pods -o wide` shows which nodes the failing pods are on. If new pods fail on migrated nodes, pause the rollout and fix the policy or rule. If only the drain is too fast, add a PDB and let it continue.

Then add PDB checks to the list of checks before the production run.

**Interviewer follow-up:** *What's the cheapest way to find everything that depends on kubenet's route table?*

**Answer:** Read the route table and the firewall. The route table that AKS manages lists one route for each node's pod range. Search the hub firewall rules, NSGs (firewall rules on subnets) and on-premises routing for those ranges.

Anything that matches was talking to pods directly, and Overlay does not allow that from outside. Then check VNet flow logs for traffic to pod ranges from outside the cluster. This finds the dependencies that nobody wrote down.

---

### Q20. What does kube-proxy actually do, and how do iptables, IPVS, nftables and eBPF modes differ?

> **The idea:** A Service address is not a real machine. Something on each node must swap it for a real pod address.

**Short answer:** kube-proxy runs on every node. It **watches Services and EndpointSlices** and sets up the node's kernel. Then traffic to a ClusterIP or NodePort is **DNAT-ed** (the destination address is rewritten) **to a ready pod IP**. kube-proxy does not carry packets itself. The modes are:

- **iptables:** writes chains of rules and picks a pod at random. The number of rules grows with Services × endpoints, so updates get slow on big clusters.
- **IPVS:** uses the kernel's own load balancer, with hash tables and real balancing methods.
- **nftables:** the newer replacement for iptables, with faster updates.
- **eBPF** (Cilium): replaces kube-proxy completely. eBPF programs do the lookup in hash maps, often before a packet is even built.

On AKS with Azure CNI Powered by Cilium, there is no kube-proxy. Check the current docs for which modes are GA and which are deprecated (being removed) in your Kubernetes version.

**Full answer:**

kube-proxy in iptables mode is like a **receptionist with a long printed list**. She reads from the top each time someone asks for a department. IPVS and nftables give her a **phone directory with tabs**. eBPF puts a **sat-nav in every car**, so visitors never stop at reception.

```mermaid
sequenceDiagram
  participant App as checkout-api pod
  participant K as Node kernel
  participant B as basket-api pod
  App->>K: connect to 10.0.142.9 port 80
  alt iptables or nftables mode
    K->>K: walk KUBE-SERVICES chain, pick an endpoint, DNAT
  else Cilium eBPF
    K->>K: socket-level hook looks up the service map, rewrites before sending
  end
  K->>B: packet to 10.244.5.4 port 8080
  B-->>App: reply, conntrack reverses the translation
```

| Mode | How it picks a backend | Scale behaviour | Notes |
|---|---|---|---|
| **iptables** | Random, using probability rules | Rule updates slow down with many Services and endpoints | The default for a long time |
| **IPVS** | Round robin, least connections and others | Hash-based, fast lookups | Check the current docs: the open-source project has signalled it will deprecate IPVS in favour of nftables |
| **nftables** | Like iptables, with sets and maps | Much faster updates | Check the current docs for GA status and AKS support |
| **eBPF (Cilium)** | Hash maps, Maglev (a consistent method) optional | Works for large clusters; no kube-proxy | AKS: Azure CNI Powered by Cilium |

**CloudCart's month-3 observation:** there were about 300 Services and a few thousand endpoints. Updating iptables rules on each node took so long that, during big rollouts, nodes sometimes sent traffic to pods that had already stopped.

This added to the rollout 502 errors (the full story is in [Tier 3](#k8s-interview-tier3)). Moving to Cilium made updates faster, and Cilium's own tools let you inspect the connection and service tables.

**What great candidates add:**
- **conntrack** (the kernel's connection table) is the hidden limit. Long-lived connections keep going to the old pod even after endpoints change. A full conntrack table drops new connections. Watch `nf_conntrack` use on busy nodes.
- **Session affinity** (`sessionAffinity: ClientIP`, always send one client to one pod) is done by the data plane. For a stateless API, needing it is a warning sign.
- Load balancing is **per connection**, not per request. HTTP/2 and gRPC clients with one long connection send everything to one pod. You need balancing in the client or an L7 proxy (a Gateway or mesh) to spread requests.

**Red flags:**
- "kube-proxy proxies all the traffic."
- Not knowing that Cilium can replace kube-proxy.
- Expecting even load across pods for gRPC through a ClusterIP.

**Interviewer follow-up:** *At 3 a.m., after scaling `catalog-api` from 4 to 20 pods, the 4 old pods still take almost all the traffic. Why?*

**Answer:** Connections are reused. Callers keep HTTP/1.1 keep-alive or HTTP/2 connections open. These were balanced once, when they connected, to the first 4 pods.

New pods only get **new** connections. Short term: restart the biggest callers, or set a maximum connection lifetime in their HTTP clients (for .NET, `SocketsHttpHandler.PooledConnectionLifetime`). Long term: balance per request through the Gateway or a mesh for gRPC, and set connection lifetimes on every client.

**Interviewer follow-up:** *How do you check what the data plane thinks a Service's backends are, on one node?*

**Answer:** On kube-proxy nodes, from a node debug shell: `iptables-save | grep <service-name>` (or `nft list ruleset`) shows the chains and endpoints. On Cilium nodes, run `cilium service list` and `cilium bpf lb list` in the Cilium agent pod on that node. Compare with `kubectl get endpointslices`. If they are different, the agent on that node is out of date or crashing. You would see that in its pod logs.

---

### Q21. Why is DNS slow in Kubernetes? Explain CoreDNS and `ndots:5`.

> **The idea:** A pod may try several wrong names before the right one. Each wrong try costs time and adds load.

**Short answer:** Every pod's `/etc/resolv.conf` points to **CoreDNS** (the cluster's DNS server). It lists **search domains** (`<ns>.svc.cluster.local`, `svc.cluster.local`, `cluster.local`, plus the node's own domain) with **`options ndots:5`**. A name with **fewer than five dots** is tried with **every search domain first**, and only then as written. So `login.microsoftonline.com` (two dots) causes several failed lookups. Each is often doubled, for A (IPv4) and AAAA (IPv6) records. At high request rates this multiplies the load on CoreDNS and adds milliseconds to every outgoing call. Lost UDP packets can also add 5-second delays.

The fixes:

- **trailing dots** or full names for outside hosts;
- a **lower `ndots`** through `dnsConfig`;
- **reusing connections** in clients;
- a **DNS cache on each node**;
- enough CoreDNS capacity.

**Full answer:**

```mermaid
sequenceDiagram
  participant P as basket-api pod in namespace basket
  participant D as CoreDNS
  participant U as Azure DNS upstream
  P->>D: login.microsoftonline.com.basket.svc.cluster.local
  D-->>P: NXDOMAIN
  P->>D: login.microsoftonline.com.svc.cluster.local
  D-->>P: NXDOMAIN
  P->>D: login.microsoftonline.com.cluster.local
  D-->>P: NXDOMAIN
  P->>D: login.microsoftonline.com.node search domain
  D->>U: forward
  U-->>D: NXDOMAIN
  D-->>P: NXDOMAIN
  P->>D: login.microsoftonline.com
  D->>U: forward
  U-->>P: answer, finally
```

That is five queries for one name. With IPv4 and IPv6 lookups at the same time, it is often ten. For example, a request that calls three outside services can start with thirty lookups.

**CloudCart's month-3 symptom:** CoreDNS was answering about 9,000 queries a second, mostly `NXDOMAIN` ("no such name"). The cluster served only about 1,200 requests a second. About 1 in 2,000 `catalog-api` requests took just over 5 seconds, all of it before the SQL connection opened. The causes:

- the `ndots:5` expansion;
- services that created a new `HttpClient` for every request (no reuse of connections or DNS results);
- sometimes a dropped UDP packet on a busy node, which the resolver retries only after **5 seconds**.

The CoreDNS pods were also CPU-throttled (slowed down).

The fixes, most valuable first:

```yaml
# 1. Lower ndots for pods that mostly call external hosts
spec:
  dnsConfig:
    options:
      - name: ndots
        value: "2"            # names with 2+ dots are tried as-is first
```

```csharp
// 2. Reuse connections and DNS: one long-lived client, rotated periodically
builder.Services.AddHttpClient("payments", c => c.BaseAddress = new("https://api.payments.example./")) // trailing dot: absolute name
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler {
        PooledConnectionLifetime = TimeSpan.FromMinutes(5) // picks up DNS changes without per-request lookups
    });
```

3. **A DNS cache on each node**: AKS offers a node-local DNS option; check the current docs for its name and status. It answers most queries on the node. This avoids conntrack problems and the trip to CoreDNS.
4. **Scale and protect CoreDNS**: it runs on the `system` pool. AKS scales it with the cluster size, and you can tune this through the `coredns-custom` ConfigMap. Never let it be throttled or evicted (see [Tier 1, Q11](#k8s-interview-tier1)).

CloudCart set `ndots: 2`, used full outside names and added a node-local cache. CoreDNS load fell from about 9,000 to about 1,100 queries a second, and the 5-second delays disappeared.

> 🔗 **Deep dive:** for Private Endpoints, CoreDNS forwards to Azure DNS (168.63.129.16) or your own DNS servers. So the private zone links must be correct. See [Azure: private DNS zones and VNet links](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16).

**What great candidates add:**
- A lower `ndots` breaks short names that **need** search domains, such as `basket-api.basket` (one dot) with `ndots:1`. Use `ndots:2` and full names for calls between namespaces, or test carefully.
- Alpine (musl) resolvers handle search domains and parallel A/AAAA queries differently from glibc (another C library). .NET chiseled images on Ubuntu use glibc.
- Forwarding to your own DNS servers (on-premises DNS for `corp.cloudcart.example`) goes in the `coredns-custom` ConfigMap on AKS. Do not edit the managed CoreDNS ConfigMap, because AKS overwrites it.

**Red flags:**
- "DNS is cached, so it doesn't matter."
- Editing the main `coredns` ConfigMap on AKS.
- Setting `ndots:1` for the whole cluster without testing short names inside the cluster.

**Interviewer follow-up:** *At 3 a.m. every service suddenly fails to resolve anything, internal or external. Pods are fine. What do you check?*

**Answer:** CoreDNS itself: `kubectl get pods -n kube-system -l k8s-app=kube-dns -o wide` and their logs. Common causes:

- CoreDNS pods evicted or crash-looping (a bad `coredns-custom` change is typical: one syntax error and CoreDNS does not load);
- all CoreDNS copies on one failed node;
- a NetworkPolicy that blocks outgoing traffic to `kube-system` on port 53 (very common right after a default-deny rollout, Q28);
- the upstream DNS (custom DNS servers in the VNet) being down.

Start a busybox pod with `kubectl run`. Compare `nslookup kubernetes.default` with `nslookup microsoft.com`. This tells you whether the problem is inside or upstream.

**Interviewer follow-up:** *Why 5 seconds, specifically?*

**Answer:** It is the default wait time of the glibc resolver. When a UDP DNS query is lost, the resolver waits 5 seconds before it tries again. In the past this often happened through a conntrack race, when A and AAAA queries left the same socket at once.

So unexplained 5-second delays point to DNS. A node-local cache, resolver options such as `single-request-reopen`, or TCP for DNS remove the problem.

---

## Ingress, Gateway API and TLS

"The old proxy still works," says the candidate. "Why should we touch it?"

"Somebody finds a hole in it tomorrow," says Sanjay. "Who repairs it?"

"Nobody, any more."

"So it works until tomorrow."

### Q22. Ingress vs Gateway API: what's the difference, and why is the industry moving?

> **The idea:** Ingress describes very little, so each product added its own extras. Gateway API builds more into the standard and splits it by owner.

**Short answer:** **Ingress** is one very small resource: host and path rules that point to Services, plus TLS (encryption). Everything else (timeouts, rewrites, header matching, canary weights, rate limits) sits in **annotations that only one controller understands**. So manifests do not move between controllers, and one team's annotation can break another team's routing.

**Gateway API** splits the work by **role**:

- a **GatewayClass**: the implementation, owned by the platform provider;
- a **Gateway**: listeners, ports and certificates, owned by the platform team;
- **HTTPRoute**, **GRPCRoute** and other routes: owned by app teams, attached across namespaces only with clear permission.

Header matching, traffic **weights**, mirroring (copying traffic), redirects and rewrites are in the **standard** API. Gateway API is at **v1.5**. Ingress is not removed from Kubernetes, but it is frozen (no new features). On AKS the managed NGINX path has ended, so Gateway API is the target.

**Full answer:**

Ingress is **one shared whiteboard** in an office lobby. Every team writes its own directions in its own short form, and sometimes rubs out someone else's. Gateway API is a **building directory with locked panels**.

The building managers own the frame and the doors. Each tenant owns its own panel, and can only add its name where the managers allow. For example, the loyalty squad can change its own route, but not the certificate of the whole shop.

```mermaid
flowchart TB
  GC["GatewayClass<br/>implementation, cluster scoped"]
  GW["Gateway gw-public<br/>namespace platform<br/>listeners 443, TLS certificates"]
  R1["HTTPRoute basket<br/>namespace basket"]
  R2["HTTPRoute checkout<br/>namespace checkout"]
  R3["HTTPRoute loyalty<br/>namespace loyalty"]
  S1["Service basket-api"]
  S2["Service checkout-api"]
  S3["Service loyalty-api"]
  GC --> GW
  R1 -->|"parentRef"| GW
  R2 -->|"parentRef"| GW
  R3 -->|"parentRef"| GW
  R1 --> S1
  R2 --> S2
  R3 --> S3
```

| | Ingress | Gateway API |
|---|---|---|
| Resources | One: `Ingress` | `GatewayClass`, `Gateway`, `HTTPRoute`, `GRPCRoute`, `TLSRoute`, `ReferenceGrant`, `ListenerSet` and more |
| Who owns what | Everyone edits Ingresses; the controller is shared | Platform owns Gateways, apps own Routes |
| Header and query matching | Annotations | Standard |
| Traffic weights for canaries | Annotations | Standard `backendRefs[].weight` |
| Cross-namespace references | Not supported | Clear, through `allowedRoutes` and `ReferenceGrant` |
| Protocols | HTTP and HTTPS | HTTP, gRPC, TLS passthrough and more |
| Portability | Low | High for core features |
| Status | Stable, frozen | Active, **v1.5** with ListenerSet, TLSRoute, CORS and ReferenceGrant in the Standard channel |

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: gw-public
  namespace: platform
spec:
  gatewayClassName: approuting-istio          # app routing Gateway API on Istio; check the current class name
  listeners:
    - name: https
      protocol: HTTPS
      port: 443
      hostname: "*.cloudcart.example"
      tls:
        mode: Terminate
        certificateRefs:
          - name: wildcard-cloudcart-tls       # issued by cert-manager, Q25
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels:
              cloudcart.io/public-gateway: "true"   # only labelled namespaces may attach
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: basket
  namespace: basket
spec:
  parentRefs:
    - name: gw-public
      namespace: platform
  hostnames: ["shop.cloudcart.example"]
  rules:
    - matches:
        - path: { type: PathPrefix, value: /api/basket }
      timeouts:
        request: 10s
      backendRefs:
        - name: basket-api
          port: 80
```

**What great candidates add:**
- Gateway API's **status conditions** (`Accepted`, `ResolvedRefs`, `Programmed`) tell you exactly why a route is not attached. With Ingress you read controller logs and guess.
- **GAMMA** extends Gateway API to traffic between services inside a mesh. Routes attach to Services instead of Gateways.
- The API has two **channels**: Standard (stable) and Experimental. Use Standard in production unless you have a good reason. Check which features your implementation supports in its conformance report (test results).

**Red flags:**
- "Gateway API is just Ingress v2." (The split by role is the main point.)
- Copying NGINX annotations into Gateway manifests and expecting them to work.
- Letting every namespace attach routes to the public Gateway.

**Interviewer follow-up:** *At 3 a.m. a new `HTTPRoute` for `/api/loyalty` returns 404, but the pods and Service are fine. Where do you look?*

**Answer:** At the route's status. Run `kubectl get httproute loyalty -n loyalty -o yaml` and read `status.parents[].conditions`.

- `Accepted: False` with `NotAllowedByListeners` means the namespace does not have the label that the Gateway's `allowedRoutes` needs.
- `ResolvedRefs: False` means the backend Service or port is wrong, or a backend in another namespace has no `ReferenceGrant` (permission).
- A hostname that does not match the listener's hostname also leaves the route unattached.

The answer is almost always in these conditions. This is the big practical advantage over Ingress.

**Interviewer follow-up:** *Two teams create HTTPRoutes for the same host and path. Who wins?*

**Answer:** Gateway API has rules for **conflicts**. A more exact match wins. For equal matches, the **oldest** route (by creation time) wins, then alphabetical order.

So the result is always predictable, unlike many Ingress controllers. But the real fix is clear ownership. Give each team its own hostname or path prefix.

Enforce it with `allowedRoutes` and a policy check, so conflicts cannot happen.

---

### Q23. ingress-nginx is retired and AKS managed NGINX patches ended on 2026-11-30. How do you migrate CloudCart?

> **The idea:** Your public entry point needs security fixes. Build the new path beside the old one, then move traffic in steps you can undo.

**Short answer:** Treat it as a security deadline that has **already passed**. The open-source **ingress-nginx** project stopped releases and CVE (security flaw) fixes after **March 2026**. The AKS **app routing add-on's managed NGINX** got patches only until **2026-11-30**.

The AKS replacement is **app routing Gateway API on Istio** (`--enable-app-routing-istio`) with **managed Gateway API CRDs** (`--enable-gateway-api`). Both are GA since AKS release **v20260428**.

Migrate side by side, not in place:

1. Set up the Gateway next to NGINX.
2. Turn Ingresses into HTTPRoutes (the `ingress2gateway` tool gives a first draft).
3. Replace annotations with standard features or implementation policies.
4. Test with a test header or hostname.
5. Move traffic at the edge and remove NGINX.

**Full answer:**

**CloudCart's month-4 position:** there were 41 Ingress objects on the managed NGINX from the app routing add-on. They had 23 different annotations: rewrites, timeouts, body size, CORS, a canary weight, and raw `configuration-snippet` on six Ingresses. Azure Front Door sat in front and sent traffic to the NGINX internal load balancer.

```mermaid
flowchart LR
  AFD["Azure Front Door"] -->|"week 1, 100 percent"| NG["Managed NGINX<br/>Ingress, legacy"]
  AFD -->|"week 2 to 4, shifting"| GW["Gateway API on Istio<br/>app routing"]
  NG --> SV["Services basket-api,<br/>catalog-api, checkout-api"]
  GW --> SV
```

The plan that Ritu ran:

| Week | Step | Detail |
|---|---|---|
| 1 | Turn on the replacement next to NGINX | `az aks update ... --enable-gateway-api --enable-app-routing-istio` (shape only; check the current docs for flags) |
| 1 | List all annotations | `kubectl get ingress -A -o json` and list every annotation in use |
| 2–4 | Translate | `ingress2gateway` for a first draft, then check by hand: rewrites become `URLRewrite` filters, timeouts become `timeouts`, canary weights become `backendRefs` weights, CORS uses the v1.5 CORS filter where supported |
| 2 | Parallel Gateway | It gets its own internal LoadBalancer IP; NGINX keeps serving |
| 2 | Test | A Front Door rule sends traffic with a test header, or a test hostname, to the Gateway |
| 3 | Shift | Front Door origin weights: 10%, 50%, 100% for each hostname, watching 5xx errors and latency |
| 5 | Remove | Delete Ingresses, turn off NGINX in app routing, remove its load balancer |

```bash
# Draft translation, reviewed by a human before commit (check the current ingress2gateway version and flags)
ingress2gateway print --providers ingress-nginx --all-namespaces > gateway-draft.yaml

# Which annotations do we really use?
kubectl get ingress -A -o json \
  | jq -r '.items[].metadata.annotations // {} | keys[]' | sort | uniq -c | sort -rn
```

**Annotation gaps:** some NGINX annotations have no standard equal (custom snippets, rate limiting, some authentication hooks). Each one needs a decision:

- use an Istio policy resource;
- move the job to Front Door or APIM (WAF, rate limits, authentication), where it probably belonged;
- or drop it.

CloudCart found that the six Ingresses with `configuration-snippet` were the biggest risk in the cluster. Any namespace could add any NGINX config it liked.

> 🔗 **Deep dive:** [Chapter 5](#k8s-ingress-gateway) has the full migration with YAML. The edge in front of the cluster (Front Door, WAF and how to stop people going around it) is [Azure Q48](#az-interview-tier3/h-q48-design-the-edge-for-aethercorp-s-customer-portal-azure-front-door-application-gateway-and-aks-where-does-the-waf-go-and-how-do-you-stop-people-bypassing-front-door).

**What great candidates add:**
- The risk of unpatched NGINX is real. ingress-nginx has had serious CVEs (the 2025 "IngressNightmare" admission controller flaws are the well-known ones). An unpatched edge part is the first thing a security tester tries.
- Running the open-source NGINX yourself with Helm does not solve it, because that project is retired too. The other choices are Gateway API implementations (app routing on Istio, AGC, Envoy Gateway, Cilium's Gateway, others).

**Red flags:**
- "Ingress still works, so we'll leave it."
- Switching everything at once at the DNS level on a Friday.
- Translating annotations without reading them.

**Interviewer follow-up:** *At 3 a.m., after shifting 50% to the Gateway, uploads to `/api/catalog/images` fail with 413 on the new path only. What happened?*

**Answer:** There is a limit on the request body size (413 means "too large"). NGINX had `proxy-body-size: 20m` as an annotation. The new proxy has its own default limit. The annotation was not translated because there is no standard field for it.

Tonight, move that hostname's weight back to NGINX in Front Door (seconds, no deploy). Then set the body size limit for that route with the implementation's policy resource. Test again with a real upload. Add "body size, timeouts, buffering" to the migration checklist for every route.

**Interviewer follow-up:** *The CTO asks why you can't just keep NGINX a few more months. What do you say?*

**Answer:** Vikram gets a clear statement of risk, not a lecture: "Our internet-facing proxy no longer gets security patches. The open-source project stopped in March, and AKS stopped on 30 November. Any new CVE stays open until we finish. The migration takes five weeks with no downtime, because we run both paths and move traffic at Front Door. Until then, we protect ourselves with the Front Door WAF in prevention mode. We also block direct access to the NGINX load balancer." He can decide with this, because the cost of waiting is stated.

---

### Q24. When would you choose Application Gateway for Containers over app routing Gateway API on Istio?

> **The idea:** The main difference is where the proxy runs. One sits outside your nodes and Azure manages it; the other runs inside the cluster.

**Short answer:** **Application Gateway for Containers (AGC)** is an **L7 (HTTP level) load balancer outside the cluster that Azure manages**. The **ALB Controller** controls it from Kubernetes through Gateway API (or Ingress). Its traffic-handling part is not on your nodes and scales on its own.

It supports traffic splitting and mTLS (two-way TLS) to backends, and its **WAF (web firewall) went GA in November 2025** (DRS 2.1).

**App routing Gateway API on Istio** runs the proxy **inside the cluster** as an add-on that AKS manages.

- Choose AGC when you want an edge with a WAF that Azure manages near the cluster, no proxy pods to size, and Azure-style operations.
- Choose app routing on Istio when you want the simplest in-cluster default, lower fixed cost and a path to Istio features.

CloudCart chose app routing on Istio for `gw-public` (behind **Front Door Premium's WAF**) and for `gw-internal`. It chose AGC with its own WAF for `gw-partners`, the partner API that partners call directly, without Front Door.

**Full answer:**

```mermaid
flowchart LR
  subgraph A["Option A, app routing on Istio"]
    FD1["Azure Front Door<br/>global WAF"] --> LB1["Load Balancer<br/>internal"]
    LB1 --> IG["Istio gateway pods<br/>on your nodes"]
    IG --> P1["basket-api pods"]
  end
  subgraph B["Option B, AGC"]
    FD2["Azure Front Door"] --> AGC["Application Gateway for Containers<br/>managed, outside the cluster"]
    AGC --> P2["basket-api pods"]
    ALB["ALB Controller in cluster<br/>reads Gateway API"] -.-> AGC
  end
```

| Dimension | App routing Gateway API on Istio | Application Gateway for Containers |
|---|---|---|
| Where the proxy runs | Pods on your nodes | Azure-managed, outside the cluster |
| Who scales it | You size pods and HPA; AKS manages the add-on | Azure |
| WAF | Not built in; use Front Door's | AGC WAF, GA since Nov 2025 with DRS 2.1 only |
| Configured through | Gateway API, managed CRDs | Gateway API or Ingress, through the ALB Controller |
| Network | Behind an Azure Load Balancer | Needs a delegated subnet association, or a managed one |
| Mesh features | A path to Istio (mTLS, policies) if you want it | None; it is an edge |
| Cost shape | Node capacity for proxy pods | An Azure resource with its own bill; check current pricing |
| CloudCart | Chosen for `gw-public` and `gw-internal` | Chosen for `gw-partners`, with the AGC WAF |

**How AGC learns about pods:** the ALB Controller watches Gateway API resources and EndpointSlices and sends the settings to AGC. AGC then sends traffic **straight to pod IPs**. That is one step fewer than "Load Balancer, then proxy pods, then app pods". It also changes the timing problem when pods stop during rollouts (Tier 3).

**What great candidates add:**
- With either choice, Front Door at the global edge is still useful for failover between regions and caching. Do not pay for two WAFs on one path unless a compliance rule needs it.
- AGC's WAF supports **DRS 2.1** (a rule set) and had no HTTP DDoS rule set at GA. Check the current docs before you promise the same rules as Front Door's WAF.
- You can change your mind, because both use **Gateway API**. Routes stay the same. Only the `gatewayClassName` and Gateway change. That is the portability argument for Gateway API in one sentence.

**Red flags:**
- "AGC is just Application Gateway with a new name." (It is a different product with a different control model. The old Application Gateway Ingress Controller is the legacy way.)
- Running an in-cluster WAF and two Azure WAFs on one path "for safety".
- Choosing from feature lists without load testing p99 latency.

**Interviewer follow-up:** *At 3 a.m. AGC returns 502 for `checkout` right after a rollout, while the in-cluster Gateway path doesn't. What's different?*

**Answer:** AGC sends to pod IPs directly. So it depends on how fast the ALB Controller sees EndpointSlice changes and passes them on, and on how pods shut down. If old pods exit at once on SIGTERM, AGC may still send requests to them for a few seconds.

The fix is the usual one for this timing race: a `preStop` delay, and readiness that starts failing before shutdown. Then the pod keeps serving while it is being removed. Check the ALB Controller logs for delays in sending settings, and the AGC backend health metrics.

**Interviewer follow-up:** *Sanjay wants a WAF in front of `checkout`. Front Door already has one. Do you add AGC's WAF?*

**Answer:** Only if something can reach `checkout` without going through Front Door, or a compliance area needs a WAF in the region. First, prove the bypass is closed: the origin accepts only Front Door's traffic (a Private Link origin, or a check of the `X-Azure-FDID` header plus service tags).

If it is closed, one WAF in prevention mode with tuned rules is better than two that both block good requests by mistake.

---

### Q25. How does cert-manager work, and how do you make sure a certificate never expires in production again?

> **The idea:** Certificates expire on a known date. You need automatic renewal, and also a warning for when renewal fails.

**Short answer:** **cert-manager** is a Kubernetes controller that **issues and renews certificates**. It stores them as **TLS Secrets** that Gateways read. You declare two things:

- an **Issuer** or **ClusterIssuer** (who signs: ACME such as Let's Encrypt, a private CA, or Key Vault through another integration);
- a **Certificate** (names, lifetime, which Secret to write).

For ACME (the automatic certificate protocol), you prove you control the domain with an **HTTP-01** or **DNS-01** challenge. DNS-01 with **Azure DNS** and **Workload ID** supports wildcard certificates and needs no incoming traffic. cert-manager renews automatically, by default after two-thirds of the lifetime.

Outages now come from **renewal that fails silently**. So **alert on certificate expiry and on `Ready=False`**. Do not just trust the automation.

**Full answer:**

```mermaid
sequenceDiagram
  participant CM as cert-manager
  participant LE as ACME CA
  participant DNS as Azure DNS
  participant K as Kubernetes API
  participant GW as Gateway
  CM->>LE: new order for *.cloudcart.example
  LE-->>CM: DNS-01 challenge token
  CM->>DNS: create TXT _acme-challenge record using Workload ID
  LE->>DNS: query TXT record
  DNS-->>LE: token matches
  CM->>LE: send CSR and finalise
  LE-->>CM: signed certificate
  CM->>K: write Secret wildcard-cloudcart-tls
  K-->>GW: Secret updated, new certificate served
  Note over CM: renew again at two thirds of the lifetime
```

**CloudCart's month-4 outage:** a contractor had bought the `api.cloudcart.example` certificate by hand a year earlier and uploaded it as a TLS Secret for one Ingress. The renewal reminders went to the contractor's mailbox, which was turned off when they left.

The certificate expired at midnight going into a Saturday. The web shop used a different certificate that renewed itself, so it kept working. The mobile apps failed with TLS errors.

Kiran was paged at 07:42. Mobile traffic recovered at 10:22, after someone bought and uploaded a new certificate by hand. That was more than ten hours of partial outage, with an illustrative £60,000 of lost and delayed orders. Nobody was careless. The system depended on someone remembering.

The fix:

```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-dns
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: platform-alerts@cloudcart.example
    privateKeySecretRef:
      name: letsencrypt-account-key
    solvers:
      - dns01:
          azureDNS:
            subscriptionID: <sub-id>
            resourceGroupName: rg-dns
            hostedZoneName: cloudcart.example
            environment: AzurePublicCloud
            managedIdentity:
              clientID: <cert-manager-uami-client-id>   # Workload ID, no secret (Q26); shape only, check the current docs
---
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: wildcard-cloudcart
  namespace: platform
spec:
  secretName: wildcard-cloudcart-tls        # the Gateway's certificateRefs points here
  dnsNames: ["*.cloudcart.example", "cloudcart.example"]
  issuerRef: { name: letsencrypt-dns, kind: ClusterIssuer }
  privateKey:
    rotationPolicy: Always                  # new key on every renewal
```

**The "never again" controls:**

| Control | Why |
|---|---|
| Every public certificate is a `Certificate` object in Git | No TLS Secrets uploaded by hand |
| Alert when expiry is under 14 days, from cert-manager metrics or an outside check | Catches silent renewal failure |
| Alert on any `Certificate` with `Ready=False` for over an hour | Catches DNS permission or rate limit problems early |
| A test from outside that reads the expiry date of the served certificate | Catches the case where the Secret renewed but the proxy did not reload |
| DNS-01 identity limited to the one DNS zone, with `DNS Zone Contributor` | Least privilege |
| A staging issuer for tests | Avoids the rate limits of the real ACME service |

**What great candidates add:**
- Certificates on the public web will get **shorter lifetimes** over the next few years. So renewing by hand goes from "risky" to "impossible". Check the current CA/Browser Forum schedule.
- The certificate may need to live in **Key Vault** (shared with Front Door or other services). Then make Key Vault the one true source. Copy it into the cluster with the CSI driver, or use Front Door's own managed certificates. Do not let two systems issue certificates for one name.

**Red flags:**
- "Let's Encrypt renews automatically, so we don't monitor."
- One shared wildcard private key copied into every namespace and cluster.
- A DNS-01 identity with Contributor on the whole subscription.

**Interviewer follow-up:** *At 3 a.m. the site shows an expired certificate, but `kubectl get certificate` says `Ready=True` and the Secret holds a fresh one. Why?*

**Answer:** The proxy did not load the new Secret, or traffic does not reach the proxy you think it does. Check what is really served with `openssl s_client -connect shop.cloudcart.example:443 -servername shop.cloudcart.example`, then compare its serial number with the Secret's. Common causes:

- Front Door serves its **own** copy of the certificate (uploaded by hand, or from Key Vault on a different rotation);
- a second, forgotten Gateway or load balancer still answers for that name;
- the proxy needs a restart to reload.

The outside expiry test exists for exactly this case.

**Interviewer follow-up:** *A `Certificate` has been stuck with a pending challenge for three hours. What do you check?*

**Answer:** Run `kubectl describe` on `certificaterequest`, then `order`, then `challenge`. The challenge's status says what failed.

For DNS-01, check three things. The cert-manager identity may have no permission on the zone. The federated credential's subject may not match cert-manager's service account. Or the TXT record goes to the wrong zone (a delegated subdomain).

For HTTP-01: the challenge path is not routed through the Gateway.

Also check ACME rate limits if someone has been retrying again and again.

---

## Identity and secrets

"Where does the pod keep its password?" asks Sanjay.

"In Key Vault," says the candidate.

"And what does it show at the door of Key Vault?"

"Another password?" The candidate starts to smile. "Then I need another vault."

### Q26. How does Workload ID work? Walk through the token exchange.

> **The idea:** The pod has no password. It shows a short-lived signed token, and Entra ID trusts it because of a rule you set.

**Short answer:** **Microsoft Entra Workload ID** lets a pod get Entra tokens **without any secret**. The steps are:

1. The cluster runs an **OIDC issuer** (a service that publishes the keys used to check its tokens).
2. The kubelet puts a short-lived, **signed Kubernetes service account token** into the pod, meant for `api://AzureADTokenExchange` (the audience).
3. A user-assigned managed identity (or app registration) has a **federated identity credential**. It trusts exactly that issuer and that **subject**, `system:serviceaccount:<namespace>:<name>`.
4. The Azure Identity SDK sends the pod's token to Entra as a **client assertion** (proof of who it is).
5. Entra fetches the cluster's public keys from the issuer. It checks the signature, issuer, subject and audience.
6. Entra returns an **Entra access token** for the identity.

A mutating webhook sets this up: pods with the label `azure.workload.identity/use: "true"` get the env vars and the token file. It has been GA since 2023 and replaces the deprecated pod-managed identity.

**Full answer:**

The cluster is like a **trusted employer** that gives out staff badges. Entra is a **partner building** that has agreed in writing: "we accept badges from this employer, for this named person, for this purpose". The badge expires within the hour, and there is no master key anywhere to steal.

```mermaid
sequenceDiagram
  participant K as kubelet
  participant P as basket-api pod
  participant SDK as Azure Identity SDK
  participant E as Microsoft Entra ID
  participant I as AKS OIDC issuer
  participant KV as Key Vault
  K->>P: project SA token to /var/run/secrets/azure/tokens, aud AzureADTokenExchange
  P->>SDK: WorkloadIdentityCredential reads env vars and the token file
  SDK->>E: POST token, client_id, client_assertion is the SA token, scope vault
  E->>I: fetch discovery document and signing keys
  I-->>E: public keys
  E->>E: verify signature, issuer, subject basket basket-api, audience
  E-->>SDK: Entra access token for the managed identity
  SDK->>KV: GET secret with bearer token
  KV-->>P: secret value
  Note over K,P: kubelet refreshes the SA token before it expires
```

The full setup:

```bash
RG=rg-cloudcart-prod-uks; AKS=aks-cloudcart-prod-uks
# 1. OIDC issuer and the Workload ID webhook on the cluster
az aks update -g $RG -n $AKS --enable-oidc-issuer --enable-workload-identity
ISSUER=$(az aks show -g $RG -n $AKS --query oidcIssuerProfile.issuerUrl -o tsv)

# 2. A user-assigned identity per workload, and its data-plane role
az identity create -g $RG -n id-basket-api-prod
az role assignment create --assignee $(az identity show -g $RG -n id-basket-api-prod --query principalId -o tsv) \
  --role "Key Vault Secrets User" --scope <key-vault-resource-id>

# 3. The federated credential: trust exactly one service account in one namespace
az identity federated-credential create -g $RG --identity-name id-basket-api-prod -n aks-basket-api \
  --issuer $ISSUER --subject system:serviceaccount:basket:basket-api \
  --audiences api://AzureADTokenExchange
```

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: basket-api
  namespace: basket
  annotations:
    azure.workload.identity/client-id: <id-basket-api-prod-client-id>
---
# In the Deployment's pod template
metadata:
  labels:
    azure.workload.identity/use: "true"     # the webhook injects AZURE_CLIENT_ID, AZURE_TENANT_ID,
                                            # AZURE_FEDERATED_TOKEN_FILE, AZURE_AUTHORITY_HOST and the volume
spec:
  serviceAccountName: basket-api
```

**Why this replaced pod-managed identity:** the old method caught calls from pods to **IMDS** (the VM's identity service). It was fragile, and it meant pods could reach the node's IMDS at all. The open-source project for pod-managed identity was deprecated in 2022 and archived in 2023.

Move anything that still uses it. Workload ID does not use IMDS, so you can also **block** pods from reaching IMDS (Q28).

> 🔗 **Deep dive:** federation in general is [Security: workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) and [Security Q31](#sec-interview-tier2/h-q31-what-is-workload-identity-federation-and-how-does-it-remove-secrets-from-github-actions-and-aks). The code for AKS is in [Security: AKS Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod).

**What great candidates add:**
- Trust is based on **namespace + service account name**. Anyone who can create pods that use `basket-api`'s service account in `basket` **is** `id-basket-api-prod`. So protect pod creation with RBAC, not only the identity.
- Use one identity for each workload, not one for the whole cluster. A shared "aks-apps" identity with wide roles brings back the shared-secret problem, with more steps.
- Each identity can have only a limited number of federated credentials (check the current docs for the number). This matters when one identity trusts many clusters. Use one credential for each cluster issuer.

**Red flags:**
- "The pod uses the node's managed identity." (The kubelet identity is for downloading images, not for apps.)
- A client secret in a Kubernetes Secret "for the SDK".
- Thinking the pod's service account token is an Entra token.

**Interviewer follow-up:** *At 3 a.m., after moving `basket-api` to a new namespace `basket-v2`, it gets `AADSTS70021: No matching federated identity record found`. Fix?*

**Answer:** The subject changed. The federated credential trusts `system:serviceaccount:basket:basket-api`, but the pod now shows `system:serviceaccount:basket-v2:basket-api`. Add a federated credential for the new subject (or change the old one).

The next token request works within a minute or two. You see the same error after rebuilding a cluster, because the **issuer URL** changes. So take the issuer and subject from the cluster's IaC output, and create the federated credentials in the same pipeline.

**Interviewer follow-up:** *Workload ID works in one pod but the same code fails in a Job in the same namespace. Why?*

**Answer:** The Job's pod template is missing the `azure.workload.identity/use: "true"` label or `serviceAccountName`. So the webhook did not add the env vars and token. `DefaultAzureCredential` then tried other login methods and failed. `kubectl get pod <job-pod> -o yaml` shows whether `AZURE_FEDERATED_TOKEN_FILE` exists. Fix the template. In production code, use `WorkloadIdentityCredential` (or a list without developer logins), so failures are clear.

---

### Q27. How does the Key Vault CSI driver work, and what actually happens on rotation?

> **The idea:** The driver brings secrets into the pod as files. A new value in the file helps only if the app reads it again.

**Short answer:** Use the **Secrets Store CSI driver** with the **Azure Key Vault provider** (the `azure-keyvault-secrets-provider` add-on). It mounts Key Vault secrets, keys and certificates as **files in memory (tmpfs)** when the pod starts. It signs in with **Workload ID**.

A **`SecretProviderClass`** says which items to fetch. It can also **copy** them into a Kubernetes Secret (`secretObjects`). You need that for env vars or a Gateway's TLS reference.

With `--enable-secret-rotation`, the driver **checks** Key Vault regularly (by default every **2 minutes**). It updates the **mounted files** and copied Secrets. It does not restart pods and cannot change **env vars** in running containers. So the app must read the files again, or you restart it after a change.

**Full answer:**

```mermaid
flowchart LR
  KV["Key Vault<br/>kv-checkout-prod"] -->|"Workload ID token"| PR["Key Vault provider<br/>DaemonSet on each node"]
  PR --> DR["Secrets Store CSI driver"]
  DR --> F["tmpfs volume in pod<br/>/mnt/secrets/payment-provider-api-key"]
  DR -.->|"optional sync"| KS["Kubernetes Secret<br/>for env vars or TLS"]
  RT["Rotation poll<br/>every 2 minutes"] -.-> DR
```

```yaml
apiVersion: secrets-store.csi.x-k8s.io/v1
kind: SecretProviderClass
metadata:
  name: checkout-kv
  namespace: checkout
spec:
  provider: azure
  parameters:
    clientID: <id-checkout-prod-client-id>      # Workload ID identity
    keyvaultName: kv-checkout-prod
    tenantId: <tenant-id>
    objects: |
      array:
        - |
          objectName: payment-provider-api-key
          objectType: secret
---
# In the pod spec
volumes:
  - name: kv
    csi:
      driver: secrets-store.csi.k8s.io
      readOnly: true
      volumeAttributes:
        secretProviderClass: checkout-kv
containers:
  - name: checkout-api
    volumeMounts:
      - { name: kv, mountPath: /mnt/secrets, readOnly: true }
```

```bash
az aks enable-addons -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --addons azure-keyvault-secrets-provider
az aks addon update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --addon azure-keyvault-secrets-provider \
  --enable-secret-rotation --rotation-poll-interval 2m
```

**What rotation really does, step by step:**

| Time | Event |
|---|---|
| T+0 | New version of `payment-provider-api-key` created in Key Vault |
| ≤ T+2 min | The driver's check sees the new version, rewrites `/mnt/secrets/payment-provider-api-key` in every pod that mounts it, updates the copied Secret |
| Same | **Env vars in running containers: unchanged.** Apps that read the value once at startup: unchanged |
| Later | New pods start with the new value |

So safe rotation needs **two valid passwords or keys** for a while:

1. Create the new one.
2. Let it reach the pods.
3. Restart or reload the apps that use it.
4. **Only then** turn off the old one.

CloudCart's month-5 rule: apps read secrets from files with a tool that reloads on change (.NET's `AddKeyPerFile` configuration with `reloadOnChange`). SQL moves to Entra authentication, so no password rotation is needed at all.

> 🔗 **Deep dive:** [Chapter 6](#k8s-secrets-config) is the full move from base64 Secrets to Key Vault. The Key Vault side (RBAC, purge protection) is in [Security Q32](#sec-interview-tier2/h-q32-key-vault-azure-rbac-or-access-policies-what-changed-recently).

**What great candidates add:**
- The copied Kubernetes Secret exists **only while at least one pod mounts the volume**. Delete the last pod and the Secret goes too. This surprises people who use it for TLS.
- If Key Vault cannot be reached when a pod starts (wrong Private Endpoint DNS, firewall), the pod stays in `ContainerCreating` with a mount error. Secrets are needed **at startup**, so your deploys depend on Key Vault being available.
- Another choice: **External Secrets Operator** copies Key Vault into Kubernetes Secrets without a volume. It suits tools that only read Secrets. Choose one pattern for the whole platform.

**Red flags:**
- "Rotation is automatic, so we rotate in place and disable the old value straight away."
- Copying everything to Kubernetes Secrets and then using env vars. This loses most of the benefit.
- One Key Vault identity shared by every workload.

**Interviewer follow-up:** *At 3 a.m. new `checkout-api` pods are stuck in `ContainerCreating` with "failed to mount secrets store objects". Old pods are fine. What happened?*

**Answer:** New pods must fetch secrets when they start. Old pods already have the files. `kubectl describe pod` shows the error. Common causes:

- the secret was **renamed or deleted** in Key Vault (old pods still hold a copy);
- the identity lost its role;
- Key Vault's network rules or Private Endpoint DNS changed;
- Key Vault is throttling (limiting) requests during a mass restart.

Fix the cause. Meanwhile, do not restart the healthy old pods, because they would fail the same way.

**Interviewer follow-up:** *Rotation is on, but the Gateway still serves the old TLS certificate a day later. Why?*

**Answer:** The certificate reaches the Gateway through a **copied Kubernetes Secret**. Either nothing mounts the volume any more (so copying stopped), or the proxy does not reload that Secret by itself. Compare the copied Secret with Key Vault's current version.

Keep a small "sync" pod that mounts the TLS items. Or let cert-manager or the Gateway implementation own the TLS certificates directly.

---

## Isolation and access

"I'd block everything tonight," says the candidate.

"Very safe," says Sanjay. "And how does checkout look up an address tomorrow morning?"

### Q28. Network policies: what's the default, and how do you roll out default-deny without an outage?

> **The idea:** At first every pod can talk to every pod. Learn the real traffic before you block the rest.

**Short answer:** By default, Kubernetes networking is **flat: every pod can reach every pod**, in every namespace. It can also reach whatever the node can reach, including the **Instance Metadata Service (IMDS)** at 169.254.169.254. A **NetworkPolicy** selects pods and lists the incoming (ingress) and outgoing (egress) traffic that is **allowed**.

Once a policy selects a pod for one direction, everything else in that direction is blocked. Policies need an **engine that enforces them**. On AKS this is **Cilium** (with Azure CNI Powered by Cilium) or Calico. Azure NPM on Linux retires on **2028-09-30**.

Roll out default-deny (block everything) **one namespace at a time**:

1. Watch the traffic first.
2. Write allow rules (always including **DNS**).
3. Apply in a test namespace.
4. Then enforce.

**Full answer:**

**Sanjay's month-7 security test:** `image-resizer` is a `catalog` worker that reads supplier photos it cannot trust. The testers started with a shell (command line) in it, as if a library bug had been exploited. From there they could reach `checkout-api`'s admin port and a Redis with no password in the `platform` namespace. They could also reach IMDS, which gave them a token for the kubelet identity.

Nobody had made a mistake. The cluster was simply running with the default settings.

```mermaid
flowchart TB
  subgraph Before["Month 7, before"]
    L1["image-resizer pod, compromised"] --> C1["checkout-api admin port"]
    L1 --> R1["Redis in platform, no password"]
    L1 --> IM["IMDS 169.254.169.254"]
  end
  subgraph After["Month 8, after"]
    GWP["Gateway pods, platform"] -->|"allowed 8080"| C2["checkout-api"]
    B2["basket-api"] -->|"allowed 8080"| C2
    C2 -->|"allowed 53"| DNS2["CoreDNS"]
    L2["image-resizer pod"] -.->|"denied"| C2
  end
```

This is the basic set of rules CloudCart applies to every app namespace:

```yaml
# 1. Default deny, both directions
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny, namespace: checkout }
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]
---
# 2. DNS for everyone, or nothing resolves
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: allow-dns, namespace: checkout }
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
    - to:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }
          podSelector: { matchLabels: { k8s-app: kube-dns } }
      ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]
---
# 3. Who may call checkout-api
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: checkout-api-ingress, namespace: checkout }
spec:
  podSelector: { matchLabels: { app.kubernetes.io/name: checkout-api } }
  policyTypes: [Ingress]
  ingress:
    - from:
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: platform } }
          podSelector: { matchLabels: { app: cloudcart-gateway } }
        - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: basket } }
      ports: [{ protocol: TCP, port: 8080 }]
```

Outgoing traffic to Azure services (Private Endpoints in the VNet) uses `ipBlock` (address range) rules for the private endpoint subnet. With **ACNS** on Cilium, outgoing rules can use **domain names** (FQDN, such as `api.payments.example`) instead of IPs. IMDS stays **blocked**, because Workload ID does not need it.

**The rollout without an outage:**

1. **Observe:** collect flow logs (Cilium Hubble through ACNS, or VNet flow logs) for two weeks to see who really talks to whom.
2. **Write** allow policies from what you saw. Each squad reviews them.
3. **Apply the allow rules first**, then default-deny, in `loyalty` (lowest risk). Watch for dropped traffic.
4. Go **namespace by namespace**, with `checkout` last. The rollback deletes `default-deny` only.

> 🔗 **Deep dive:** splitting the network as a Zero Trust control is in [Security: NSGs, ASGs and segmentation](#sec-zero-trust/h-nsgs-asgs-and-segmentation). The IMDS attack is in [Security Q36](#sec-interview-tier2/h-q36-what-is-ssrf-and-why-is-the-azure-instance-metadata-service-the-classic-target).

**What great candidates add:**
- NetworkPolicies work at **L3/L4** (IP and port) and **add up**. The core API has no "deny" rule, only "allow". For example, one policy lets the Gateway in, and a second one lets `basket` in. Then both may come in. Cilium's own policies and ACNS add L7 and domain name rules.
- `namespaceSelector` and `podSelector` in the **same** `from` item mean AND. In **separate** items, they mean OR. One indentation mistake opens or closes whole namespaces.

**Red flags:**
- Writing policies with no enforcing engine and believing they work.
- Default-deny without allowing DNS.
- Policies by IP address for pods inside the cluster.

**Interviewer follow-up:** *At 3 a.m., just after default-deny went live in `checkout`, every request to the payment provider times out. Internal calls are fine. What's missing?*

**Answer:** Outgoing traffic to the internet. The policies allow DNS and traffic inside the cluster, but nothing allows traffic to the payment provider (through the hub firewall). Tonight, add an egress allow rule from `checkout-api` to the firewall's subnet on 443 (or with ACNS, a domain name rule for the provider's host).

Or roll back the `default-deny` policy in that namespace only. Afterwards, check why watching the traffic missed it. Payment calls such as nightly settlement may be rare.

This is why two weeks of logs is better than two days.

**Interviewer follow-up:** *How do you prove to Sanjay that `loyalty` can't reach `checkout-api`?*

**Answer:** Test it, do not argue about it. Run a temporary pod in `loyalty` and `curl` `checkout-api.checkout:80`. It must time out.

Show the dropped traffic in the flow logs. Then turn this into a **continuous test**: a scheduled job that tries the forbidden connections and alerts if any succeed. Policies change over time, and a test is evidence that an auditor accepts.

---

### Q29. What is Pod Security Admission, and how do you move a cluster from privileged to restricted?

> **The idea:** Kubernetes can check new pods against safety levels. You can warn first and enforce later, so nothing breaks by surprise.

**Short answer:** **Pod Security Admission (PSA)** is the built-in check (GA since 1.25) that compares new pods with the **Pod Security Standards**:

- **privileged:** anything is allowed;
- **baseline:** blocks known ways to gain extra rights (privileged containers, host namespaces, `hostPath`, dangerous capabilities);
- **restricted:** baseline plus non-root, all capabilities removed, no gaining of extra rights, and a seccomp profile.

You set it per **namespace** with labels, in three **modes**: `enforce` (reject), `audit` (log) and `warn` (tell the user). To migrate, first turn on `warn` and `audit` at `restricted` everywhere. Then fix the workloads, then enforce one namespace at a time.

Azure Policy for AKS (based on Gatekeeper) adds rules that PSA does not have, such as allowed registries and required labels.

**Full answer:**

```mermaid
flowchart LR
  P["privileged<br/>no checks"] --> B["baseline<br/>no host access,<br/>no privileged"]
  B --> R["restricted<br/>non-root, drop ALL,<br/>seccomp, no escalation"]
```

| Level | What it allows | CloudCart namespaces |
|---|---|---|
| privileged | Everything | `platform` agents that really need host access (and only those) |
| baseline | No privileged, no host namespaces, no `hostPath`, limited capabilities | A temporary step |
| restricted | Non-root, `allowPrivilegeEscalation: false`, drop `ALL`, `seccompProfile: RuntimeDefault` | `basket`, `catalog`, `checkout`, `loyalty` |

**Sanjay's month-7 finding:** 23 of about 140 workloads ran as root, and 4 were privileged. The 4 included:

- a vendor log sender DaemonSet with the node's root filesystem mounted;
- a debug tool someone had left behind;
- a Node.js service with `privileged: true`, copied from a Stack Overflow answer about file permissions.

Any privileged one was a way from the container to the node.

This is the `securityContext` (security settings) that every CloudCart chart now ships, ready for restricted:

```yaml
spec:
  securityContext:
    runAsNonRoot: true
    seccompProfile: { type: RuntimeDefault }
  containers:
    - name: basket-api
      securityContext:
        allowPrivilegeEscalation: false
        readOnlyRootFilesystem: true          # not required by restricted, but CloudCart's standard
        capabilities: { drop: ["ALL"] }
```

The migration:

```bash
# Phase 1: see what would break, everywhere, without breaking anything
kubectl label ns basket catalog checkout loyalty \
  pod-security.kubernetes.io/warn=restricted pod-security.kubernetes.io/audit=restricted --overwrite

# Dry-run enforcement against the running pods
kubectl label --dry-run=server --overwrite ns checkout pod-security.kubernetes.io/enforce=restricted

# Phase 2: enforce, one namespace at a time, after fixes ship
kubectl label ns loyalty pod-security.kubernetes.io/enforce=restricted --overwrite
```

The server-side dry run (a test that saves nothing) prints a warning for every running pod that would break the level. This is your list of things to fix.

**What great candidates add:**
- PSA checks **pods**. So a Deployment is accepted and its pods are rejected. The error is on the ReplicaSet (see [Tier 1, Q16](#k8s-interview-tier1)). Use `warn` so developers see it at `kubectl apply`.
- Fix the version with `pod-security.kubernetes.io/enforce-version` if you need the same behaviour across upgrades. `latest` follows the cluster.
- PSA has no exceptions for single pods. For a special case, use a separate namespace with a lower level, or a policy engine with detailed exceptions.

**Red flags:**
- "We use PodSecurityPolicy." (It was removed in 1.25.)
- Enforcing `restricted` across the whole cluster on a Friday.
- Giving `privileged` to a namespace because one pod needs one capability.

**Interviewer follow-up:** *At 3 a.m. a GitOps sync deploys a new `loyalty` release, sync says healthy, but there are zero new pods. PSA went to `enforce` yesterday. What do you check?*

**Answer:** `kubectl describe rs -n loyalty` for the newest ReplicaSet. It shows `FailedCreate` with "violates PodSecurity restricted" and the exact field. Often it is `runAsNonRoot`, because the new image's Dockerfile lost its `USER` line, or a new init container has no `securityContext`.

Tonight: go back to the previous version in Git. Tomorrow: add a CI step that does a server-side dry run of the final manifests against a restricted namespace, so this fails in the pull request.

Also add a GitOps health check that waits for the rollout to finish.

**Interviewer follow-up:** *A vendor's agent needs `hostPath` and `NET_ADMIN`. How do you allow it without weakening everything?*

**Answer:** Give it its own namespace, `platform-agents`, at `privileged`. Use strict RBAC so only the platform team can deploy there. Add a policy that allows only that vendor's signed image in that namespace.

Review exactly which host paths it mounts. The app namespaces stay `restricted`. You have one exception that is fenced in, written down and reviewed, not a lower standard for everyone.

---

### Q30. How do you integrate Kubernetes RBAC with Microsoft Entra ID, and what did "everyone has cluster-admin" really mean?

> **The idea:** Separate who you are from what you may do. A shared admin file skips both, so nobody can tell who did what.

**Short answer:** Turn on **AKS-managed Entra integration**, so `kubectl` users sign in with Entra (through **kubelogin**). Then **disable local accounts**, so the fixed admin kubeconfig from `az aks get-credentials --admin` stops working. Then choose how permissions work:

- **Kubernetes RBAC with Entra groups:** Roles and RoleBindings name Entra group IDs.
- **Azure RBAC for Kubernetes authorization:** Azure role assignments, such as "Azure Kubernetes Service RBAC Writer", at cluster or namespace level, managed like other Azure permissions.

Either way:

- give rights to groups, not people;
- give squads roles limited to their namespace;
- give **cluster-admin only through PIM** (temporary, on request);
- make GitOps the normal way to change things, so people rarely need write access.

**Full answer:**

**Sanjay's month-7 finding:** the Entra group `sg-cloudcart-engineers` (all 40 engineers) had `cluster-admin`, and local accounts were still on. So eleven laptops had a kubeconfig from `az aks get-credentials --admin`, which gives the **local cluster-admin** certificate. This certificate:

- is not tied to a person;
- cannot be removed for one user;
- does not show who did what in the audit logs (everyone is "clusterAdmin");
- kept working for people who had left the company.

```mermaid
sequenceDiagram
  participant Dev as Developer laptop
  participant KL as kubelogin
  participant E as Microsoft Entra ID
  participant A as kube-apiserver
  Dev->>KL: kubectl get pods -n basket
  KL->>E: sign in with MFA and Conditional Access
  E-->>KL: token with oid and group claims
  KL-->>Dev: exec credential
  Dev->>A: request with bearer token
  A->>A: authenticate the Entra token
  A->>A: authorise with Kubernetes RBAC or Azure RBAC
  A-->>Dev: pods, or 403 Forbidden
```

| | Kubernetes RBAC with Entra groups | Azure RBAC for Kubernetes authorization |
|---|---|---|
| Where permissions live | Role and RoleBinding objects in the cluster | Azure role assignments |
| Managed by | GitOps, like other manifests | Bicep or Terraform, PIM, Azure Policy |
| Custom detailed roles | Easy, any Kubernetes verbs and resources | Built-in roles, or Azure custom roles with Kubernetes data actions |
| Audit and access reviews | Cluster audit log | Azure activity, plus Entra access reviews |
| CloudCart | Namespace roles for squads | Cluster-level and break-glass through PIM |

CloudCart's model:

| Who | Access | How |
|---|---|---|
| Squad developers | Read in their namespace; `pods/log`, `pods/portforward` | Entra group bound to a namespace Role |
| Squad leads | The above plus `rollout restart` | Separate group |
| Platform team | Read on the cluster; write through GitOps only | Entra group |
| On-call (Kiran's rota) | Namespace admin, on request for 4 hours | PIM-eligible group |
| Break-glass (emergency) | Cluster admin | PIM with approval, alert when turned on |
| CI and GitOps | Its own limited identity | Workload ID, never a human account |

```bash
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --enable-aad --aad-admin-group-object-ids <platform-breakglass-group-id> \
  --disable-local-accounts            # kills the static admin kubeconfig
# Optional: Azure RBAC for Kubernetes authorization
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --enable-azure-rbac
```

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: { name: basket-developers, namespace: basket }
subjects:
  - kind: Group
    name: "<entra-group-object-id-basket-devs>"     # group object ID, not display name
    apiGroup: rbac.authorization.k8s.io
roleRef:
  kind: ClusterRole
  name: view                                       # built-in read role, bound per namespace
  apiGroup: rbac.authorization.k8s.io
```

> 🔗 **Deep dive:** Azure RBAC and PIM in general are in [Azure: RBAC in one page](#az-governance-policy/h-rbac-in-one-page) and [Azure: PIM](#az-governance-policy/h-pim-owner-on-request-not-on-payroll). The full AKS security model is in [Chapter 8](#k8s-security).

**What great candidates add:**
- Some permissions are **ways to gain more rights**. These include `create pods` (you can mount any Secret and use any service account) and `impersonate` (act as someone else). They also include `bind` and `escalate` on roles, and `nodes/proxy`. Review them like admin rights.
- The built-in `view` role does not include Secrets, on purpose. `edit` includes them. Know which one you are giving.

**Red flags:**
- `--admin` credentials in CI pipelines.
- Giving rights to single people instead of groups.
- "We can't remove cluster-admin; developers need to debug." (They need logs, events and port-forward, which a namespace role gives.)

**Interviewer follow-up:** *At 3 a.m. during an incident, Kiran can't `exec` into a `checkout` pod: Forbidden. The incident is live. What's the right move?*

**Answer:** Use the planned path. She turns on her PIM-eligible on-call role for `checkout`. This takes a minute, is logged, and she carries on.

If PIM itself is broken (an Entra outage), use the written break-glass process, which alerts security when used. Do not hand out `--admin` credentials or turn local accounts back on in a panic. That is how the month 7 problems come back.

Afterwards, check whether `exec` was even needed. Temporary debug containers and logs are often enough.

**Interviewer follow-up:** *A developer left last week. How do you know they can't still reach the cluster?*

**Answer:** With Entra integration on and local accounts off, access follows their Entra account. A disabled account gets no token and no access. Group removals apply at the next token.

Check that no fixed credentials exist. There should be no `--admin` kubeconfig (local accounts disabled). There should be no long-lived service account tokens they created (search Secrets of type `kubernetes.io/service-account-token`). There should be no personal identity in CI. Before month 7, the honest answer was "we cannot know".

The shared admin certificate could not be cancelled without rotating the cluster's certificates.

---

## Scaling pods, nodes and events

"The CPU is low," says the candidate. "So we have enough pods."

"Yesterday I stood in a long queue at the post office," says Vikram. "Nobody in it was busy, either."

### Q31. HPA vs KEDA vs VPA: what does each scale, and when do they fight?

> **The idea:** One changes the number of pods and another changes their size. Trouble starts when two tools react to the same signal.

**Short answer:**

- The **HPA** (Horizontal Pod Autoscaler) changes the **number of replicas** from metrics: CPU and memory use compared with **requests**, or custom and outside metrics.
- **KEDA** gives the HPA **metrics from event sources** (Service Bus queue length, Kafka lag, Prometheus queries, time schedules) and adds **scaling to and from zero**. It creates and manages an HPA for you.
- The **VPA** (Vertical Pod Autoscaler) changes **requests and limits** of each pod based on measured use.

They fight when **VPA and HPA both act on the same CPU or memory signal**. VPA raises requests, the use percentage drops, HPA removes pods, use per pod rises, VPA raises requests again. Use HPA or KEDA for the number of replicas.

Use VPA in **recommendation mode** (or for workloads that HPA does not scale) to set good requests. On AKS 1.37, the KEDA add-on is **2.20.2** and the VPA add-on is **1.7.1**.

**Full answer:**

```mermaid
flowchart LR
  subgraph Signals["Signals"]
    CPU["CPU and memory<br/>against requests"]
    EV["Events<br/>queue length, lag, cron"]
    USE["Usage history"]
  end
  CPU --> HPA["HPA<br/>replica count"]
  EV --> KEDA["KEDA<br/>external metrics, zero to one"]
  KEDA --> HPA
  USE --> VPA["VPA<br/>requests and limits"]
  HPA --> D["Deployment replicas"]
  VPA --> PS["Pod resources"]
```

| | HPA | KEDA | VPA |
|---|---|---|---|
| Scales | Replicas | Replicas, through an HPA, and 0 to 1 | Requests and limits |
| Best signal | CPU for CPU-heavy APIs | Waiting messages for consumers | Long-term usage |
| Scale to zero | No | Yes | n/a |
| Reaction speed | Tens of seconds, plus pod start | Check interval plus pod start | Slow on purpose |
| CloudCart | `catalog-api`, `basket-api` | `order-worker` on the `orders` queue | Recommendations for every service |

**CloudCart's month-8 flash sale, the Big Basket Weekend:** `order-worker` had no autoscaler at all, only ten fixed replicas waiting on slow payment calls. So the `orders` queue grew to 30,000 messages. An HPA on **CPU** would not have helped.

The workers were waiting for replies (I/O), so CPU stayed low. Customers got "order received" e-mails, then nothing for 47 minutes. The fix was to scale on **what really matters, the waiting messages**, with KEDA (Q32).

The team also tuned the HPA's `behavior` for the APIs: scale out fast, scale in slowly.

```yaml
# HPA behaviour for catalog-api: react fast, calm down slowly
behavior:
  scaleUp:
    stabilizationWindowSeconds: 0
    policies: [{ type: Percent, value: 100, periodSeconds: 30 }]   # double every 30 s if needed
  scaleDown:
    stabilizationWindowSeconds: 300
    policies: [{ type: Percent, value: 20, periodSeconds: 60 }]
```

> 🔗 **Deep dive:** the main rule for the HPA `behavior` block is in [System Design: AKS HPA behaviour](#sd-scaling/h-aks-the-hpa-behavior-block-is-where-the-golden-rule-lives). Autoscaling theory is in [System Design: autoscaling](#sd-scaling/h-autoscaling-a-thermostat-for-servers). [Chapter 9](#k8s-autoscaling) is the full flash sale story.

**What great candidates add:**
- HPA's use percentage is **use ÷ request**. Wrong requests give wrong scaling. A request that is too high makes 30% look idle. For example, a pod uses 300m and asks for 1000m, so the HPA sees 30%. With a request of 400m, the same pod is at 75%.
- VPA in `Auto` or `Recreate` mode restarts pods to apply new requests. With in-place resize (GA in 1.35), newer VPA versions can update without a restart. Check the current VPA docs for the mode names on your version.
- Pod scaling only works if there are **nodes** for the pods. HPA and KEDA are half the story. Q33 is the other half.

**Red flags:**
- VPA `Auto` and HPA on CPU for the same Deployment.
- Scaling queue consumers on CPU.
- A customer-facing API with `minReplicas` not above 1.

**Interviewer follow-up:** *At 3 a.m. `catalog-api` flaps between 6 and 30 replicas every few minutes. What's going on?*

**Answer:** A feedback loop. Usually the wait before scaling down is short, and the metric reacts to the scaling itself. New pods start cold, are slow and show high CPU.

Then they cool down and cause scale-in. Check `kubectl describe hpa` for events and the metric values over time. Fix: wait 5 minutes before scaling down (stabilisation window). Add a startup probe so cold pods do not take traffic too early. Set CPU requests from real use.

If VPA also acts on CPU for this Deployment, change it to recommendation only.

**Interviewer follow-up:** *The HPA says `<unknown>` for its CPU target. Why?*

**Answer:** The HPA cannot calculate the use percentage. Either the metrics service (metrics-server) returns no data for those pods, or a container in the pod has **no CPU request**. `kubectl describe hpa` shows the exact error. Usually a sidecar with no requests is the cause.

---

### Q32. Design KEDA scaling for CloudCart's `order-worker`: 0 to 500 pods on Service Bus queue depth.

> **The idea:** For a queue worker, waiting messages are a better signal than CPU. The design must also protect what the workers write to.

**Short answer:** Use these parts:

- a **`ScaledObject`** that targets the `order-worker` Deployment;
- an **`azure-servicebus`** trigger on the `orders` queue;
- a `messageCount` target per replica;
- **`minReplicaCount: 0`** (or 1 if speed matters);
- **`maxReplicaCount: 500`**;
- a **`TriggerAuthentication`** with **Workload ID** (`podIdentity.provider: azure-workload`), so KEDA reads the queue without a connection string.

Then design for the **limits**. These are Service Bus speed and number of connections, the **database** behind the workers and node capacity (NAP, Q33). Also plan a **clean scale-in** so pods finish their messages.

**Full answer:**

```yaml
apiVersion: keda.sh/v1alpha1
kind: TriggerAuthentication
metadata: { name: sb-workload-identity, namespace: checkout }
spec:
  podIdentity:
    provider: azure-workload
    identityId: <id-keda-cloudcart-prod-client-id>     # identity with "Azure Service Bus Data Receiver" or the rights KEDA needs to read counts; check the current docs
---
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata: { name: order-worker, namespace: checkout }
spec:
  scaleTargetRef: { name: order-worker }
  minReplicaCount: 0            # zero overnight; first message wakes it within a polling interval
  maxReplicaCount: 500          # the ceiling is the database, not KEDA
  pollingInterval: 15
  cooldownPeriod: 300
  triggers:
    - type: azure-servicebus
      metadata:
        namespace: sb-cloudcart-prod-uks
        queueName: orders
        messageCount: "50"      # target backlog per replica: 50,000 queued means 500 pods
      authenticationRef: { name: sb-workload-identity }
```

**The maths CloudCart did first** (illustrative numbers):

| Quantity | Value |
|---|---|
| One tuned worker processes (prefetch 20, 8 concurrent calls) | \~40 messages a second |
| Payment provider burst ceiling | \~20,000 calls a second |
| Workers the payment ceiling supports | 20,000 ÷ 40 = **500** |
| SQL connections per worker | 5 pooled |
| SQL connections at 500 workers | 2,500, inside the orders database's \~3,000 limit with headroom |

The last lines set the real limit. CloudCart capped `maxReplicaCount` at **500**, worked out from the payment and database limits, and wrote the sum next to the YAML. A higher number would only move the slow point to the database, however fast the autoscaler is. At the month-9 sale the queue peaked at 9,000 messages.

```mermaid
sequenceDiagram
  participant SB as Service Bus queue orders
  participant KO as KEDA operator
  participant H as HPA
  participant NP as NAP
  participant W as order-worker pods
  KO->>SB: read active message count with Workload ID
  SB-->>KO: 9000 messages at the month-9 peak
  KO->>H: external metric, desired 180 replicas at 50 each
  H->>W: scale 0 to 180
  W-->>NP: many pods Pending
  NP->>NP: provision right sized nodes
  W->>SB: receive and complete messages
  KO->>SB: backlog falling
  KO->>H: lower metric, scale in after cooldown
```

> 🔗 **Deep dive:** KEDA's model and limits are in [Messaging: KEDA, a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) and [Messaging: KEDA on AKS with workload identity](#messaging-dapr-keda/h-9-keda-on-aks-with-workload-identity). Clean scale-in is in [Messaging: cold starts and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in).

**What great candidates add:**
- Scale-in can kill a worker in the middle of a message. Use **peek-lock** (the message stays locked until the worker confirms it). Set `terminationGracePeriodSeconds` longer than the longest message. Stop receiving on SIGTERM. Or use a KEDA **ScaledJob** for long, separate tasks.
- Scaling from zero adds the check interval **plus** pod start **plus** maybe a new node. If the first order must be fast, use `minReplicaCount: 1`.
- KEDA pod identity support was removed in 2.15. Workload ID is the supported way on Azure.

**Red flags:**
- A Service Bus connection string with `Manage` rights in a Kubernetes Secret for KEDA.
- Choosing `maxReplicaCount` without looking at the database.
- Scaling a queue consumer on CPU.

**Interviewer follow-up:** *At 3 a.m. the `orders` queue has 20,000 messages and `order-worker` is still at 0 replicas. What do you check?*

**Answer:** `kubectl describe scaledobject order-worker -n checkout` and the KEDA operator logs. The usual causes:

- KEDA cannot sign in (the federated credential's subject must match **KEDA's operator service account**, not the worker's; this is a common mistake);
- the identity does not have the right Service Bus role;
- the queue or namespace name changed;
- an annotation has paused the ScaledObject.

Tonight, `kubectl scale deploy/order-worker --replicas=20` processes the waiting messages while you fix KEDA. KEDA takes over again when it is healthy.

**Interviewer follow-up:** *Messages are being processed twice after big scale-ins. Why?*

**Answer:** Workers are killed after they receive a message but before they confirm it. The lock ends and Service Bus sends the message again. Fix the shutdown: stop receiving on SIGTERM and finish current work within the grace period.

Also make the handler **idempotent** (safe to repeat), using the order ID as the key. Delivery is "at least once", so copies will happen anyway.

---

### Q33. Cluster autoscaler vs Node Auto Provisioning: what's the difference?

> **The idea:** One adds copies of machines you chose earlier. The other picks a machine to fit the pods that are waiting.

**Short answer:** The **cluster autoscaler** grows and shrinks **existing node pools** (VM scale sets) between a minimum and maximum, when pods are Pending or nodes are under-used. You choose every pool's VM size in advance.

**Node Auto Provisioning (NAP)** is GA since **2025-07-17** and based on **Karpenter**. It looks at what the Pending pods need (CPU, memory, CPU type, zone, GPU, spot) and **creates nodes of the right size** from the VM families you allow.

It then **consolidates**: it replaces under-used nodes with cheaper ones. NAP is the default in AKS Automatic. It does not support **Windows** node pools or **IPv6**.

CloudCart uses NAP for `apps` and `batch` and a fixed `system` pool.

**Full answer:**

```mermaid
flowchart TB
  P["Pending pods"] --> Q{"Which node scaler?"}
  Q -->|"cluster autoscaler"| CA["Pick a pre-defined pool<br/>add a node of its fixed size"]
  Q -->|"NAP, Karpenter"| NAPN["Read pod requirements<br/>choose VM size, zone, spot"]
  CA --> N1["Node in pool apps<br/>Standard_D8s, fixed"]
  NAPN --> N2["New right sized node<br/>from allowed families"]
  NAPN --> CONS["Consolidation<br/>replace or remove idle nodes"]
```

| | Cluster autoscaler | NAP |
|---|---|---|
| Unit | Node pools you define | Nodes it chooses, from `NodePool` and `AKSNodeClass` rules |
| VM size | Fixed per pool | Chosen for each need, within allowed families |
| Bin-packing (fitting pods on few nodes) | Limited | Active consolidation |
| Spot and mixed sizes | One pool each | Mixed in one NodePool |
| Windows, IPv6 | Supported | Not supported |
| CloudCart | `system` pool (fixed, small) | `apps` and `batch` capacity |

```yaml
# Shape only: check the current NAP docs for API versions and field names
apiVersion: karpenter.sh/v1
kind: NodePool
metadata: { name: batch }
spec:
  template:
    spec:
      requirements:
        - { key: karpenter.sh/capacity-type, operator: In, values: ["spot", "on-demand"] }
        - { key: karpenter.azure.com/sku-family, operator: In, values: ["D", "E"] }
      taints:
        - { key: workload, value: batch, effect: NoSchedule }
  disruption:
    consolidationPolicy: WhenEmptyOrUnderutilized
    budgets:
      - nodes: "10%"            # never disrupt more than 10% of these nodes at once
  limits:
    cpu: "400"                  # cost ceiling for this pool
```

**Speed:** with either tool, a new node takes minutes: create the VM, boot, join the cluster, then download images. For the month-8 flash sale, CloudCart added **overprovisioning**: a low-priority placeholder Deployment holds spare space. Real pods push it out at once, and NAP adds a node behind it.

**What great candidates add:**
- **Consolidation causes disruption.** NAP drains nodes to save money. So PDBs (Q34) and disruption budgets matter even when nobody is upgrading.
- Set **limits** on NodePools. An autoscaler with no maximum turns a bug (a crash-looping Job that keeps creating pods) into a big bill.
- Check the current docs before running NAP with the cluster autoscaler on the same cluster. Do not let two scalers manage the same nodes.

**Red flags:**
- "NAP makes nodes instantly."
- No CPU limit on NodePools.
- Running Windows workloads and planning to use NAP for them.

**Interviewer follow-up:** *At 3 a.m. NAP keeps creating and removing nodes every few minutes, and pods keep restarting. What's wrong?*

**Answer:** Consolidation churn (constant change). NAP sees under-used nodes and merges them. The moved pods land on fewer nodes.

Then a scale-out creates nodes again. The cause is often requests far below real use (so nodes look empty), or an HPA that goes up and down. Tonight, set `consolidationPolicy: WhenEmpty`, or change the disruption budget's schedule so consolidation runs only outside busy hours.

Then set requests from VPA recommendations, so the packing matches reality.

**Interviewer follow-up:** *Pods are Pending, but neither the autoscaler nor NAP adds nodes. Why?*

**Answer:** Because a new node would not help. Possible reasons:

- no NodePool sets a taint that the pod accepts;
- the pod needs a zone or VM size that is not allowed;
- it needs a PVC tied to a zone with no capacity;
- the NodePool's CPU **limit** is reached;
- the subnet or the subscription's VM quota is used up.

`kubectl describe pod` and the NAP events (or the autoscaler status ConfigMap) tell you which. People often forget quota: check `az vm list-usage` for the region.

---

### Q34. How do PodDisruptionBudgets work during AKS upgrades, and how can they block one?

> **The idea:** A budget says how many pods may be taken away on purpose. If it allows none, the upgrade has to wait.

**Short answer:** A **PodDisruptionBudget (PDB)** limits **planned** disruptions (drains for upgrades, consolidation, `kubectl drain`). It sets `minAvailable` or `maxUnavailable` for the pods it selects. The **eviction API** refuses to remove a pod if that would break the budget, so the drain waits.

An AKS upgrade adds **surge** (extra) nodes, then cordons and drains old nodes in groups, and respects PDBs. There are two ways it fails:

- **No PDB:** a drain removes every replica on a node at once.
- **An impossible PDB** (`minAvailable` equal to the number of replicas, or a one-replica app with `minAvailable: 1`). The drain can never finish, and the upgrade fails after the **drain timeout**.

PDBs do not protect against **unplanned** disruptions such as node crashes.

**Full answer:**

```mermaid
sequenceDiagram
  participant AKS as AKS upgrade
  participant N as Old node
  participant E as Eviction API
  participant PDB as PDB checkout-api maxUnavailable 1
  AKS->>AKS: add surge node with the new version
  AKS->>N: cordon
  AKS->>E: evict checkout-api pod A
  E->>PDB: would this break the budget
  PDB-->>E: no, 1 of 6 may be down
  E-->>AKS: evicted, pod A rescheduled
  AKS->>E: evict checkout-api pod B
  E->>PDB: A not Ready yet
  PDB-->>E: yes, budget exhausted
  E-->>AKS: 429, retry later
  Note over AKS,PDB: retries until A is Ready, or the drain timeout fails the upgrade
```

CloudCart's PDB standard:

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: checkout-api, namespace: checkout }
spec:
  maxUnavailable: 1                          # works at any replica count, unlike a fixed minAvailable
  unhealthyPodEvictionPolicy: AlwaysAllow    # crash-looping pods don't block drains
  selector:
    matchLabels: { app.kubernetes.io/name: checkout-api }
```

| Mistake | Effect |
|---|---|
| No PDB | All replicas on one node removed together; short outage at every upgrade |
| `minAvailable: 100%` or equal to replicas | Drain can never move on; upgrade fails at the drain timeout |
| Single replica with `minAvailable: 1` | Same; run two replicas or accept the disruption |
| Selector matches nothing (Tier 1, Q7) | Protects nothing, with no warning |
| Crash-looping pods counted as unhealthy | Blocks drains, unless `AlwaysAllow` |

```bash
# Upgrade settings that matter (shape only; check the current docs for defaults and flags)
az aks nodepool update -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks -n apps \
  --max-surge 33% --drain-timeout 30 --node-soak-duration 5

# Before an upgrade: any PDB that allows zero disruptions?
kubectl get pdb -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,ALLOWED:.status.disruptionsAllowed
```

> 🔗 **Deep dive:** cluster upgrades with no downtime, blue-green clusters and Fleet Manager update runs are Tier 3 topics in [Tier 3](#k8s-interview-tier3). How often to upgrade is in [Chapter 2](#k8s-control-plane).

**What great candidates add:**
- `ALLOWED 0` in the check before the upgrade is a warning. Fix it **before** the maintenance window.
- Spread replicas across zones and nodes with **topology spread constraints**. If one node holds all replicas, a PDB only makes the drain slower.
- Surge needs **IPs and quota** (Q18). `max-surge` is a balance between speed and spare capacity.

**Red flags:**
- "PDBs make us highly available." (Not against node crashes.)
- Deleting PDBs to force upgrades through, as a normal practice.
- Production services with one replica.

**Interviewer follow-up:** *At 3 a.m. an AKS node pool upgrade has been "Upgrading" for 50 minutes on one node. What do you do?*

**Answer:** Find what is blocking. `kubectl get pdb -A` shows `ALLOWED 0`. `kubectl get pods -A --field-selector spec.nodeName=<node>` shows what is still on the node. Usually it is one PDB whose pods cannot become Ready elsewhere (no capacity, a disk tied to a zone) or a one-replica app. Fix the real cause (add capacity, scale the app to two). Or make a clear decision to relax that one PDB for a while. Then let the upgrade continue. If it already failed, run it again, because AKS continues with the remaining nodes.

**Interviewer follow-up:** *Why `maxUnavailable: 1` rather than `minAvailable: 5` for six replicas?*

**Answer:** Because replica counts change. If HPA scales from 6 to 3, `minAvailable: 5` becomes impossible and blocks every drain. `maxUnavailable: 1` works with any count. Use percentages for large fleets.

---

## GitOps and delivery

"I repaired it at night, with one command," says the candidate. "A minute later, it was broken again."

"Good," says Ritu. "And who repaired your repair?"

### Q35. GitOps with Flux vs Argo CD: how do they work, and how do you choose?

> **The idea:** Both tools keep the cluster matching Git from inside the cluster. They differ mostly in how you work with them.

**Short answer:** GitOps means Git holds the wanted setup, and a tool applies it. Both Flux and Argo CD are **pull-based** controllers inside the cluster. They keep **reconciling** (making equal) the real state with what Git (or an OCI registry) declares. They undo drift (manual changes) and report health.

- **Flux v2** is a set of small controllers (source, kustomize, helm, notification, image automation), set up with CRDs such as `GitRepository`, `OCIRepository`, `Kustomization` and `HelmRelease`. You use it through the API. It has no built-in screen. On AKS it is a GA **cluster extension** (`microsoft.flux`).
- **Argo CD** is built around the **`Application`** and **`ApplicationSet`** resources. It has a strong **web UI**, manages many clusters from one place, and has sync waves and hooks (ordering steps). An AKS extension for Argo CD exists; check the current docs for its GA status.

Choose Flux for light, AKS-native automation on each cluster. Choose Argo CD when your teams need a UI and one central view of many clusters.

**Full answer:**

**CloudCart's month-9 crisis:** CI pipelines and engineers' laptops ran `kubectl apply`. Production differed from Git in 41 objects. There was a ConfigMap edited live during the flash sale, an apply from a laptop with an old branch, and a CronJob nobody could trace.

To roll back, people had to guess what "the last good state" was.

```mermaid
flowchart LR
  DEV["Developer pull request"] --> GIT["Git repo platform-config<br/>reviewed, merged"]
  CI["CI builds and signs image<br/>pushes to crcloudcart"] --> GIT
  GIT -->|"pull, every minute"| FLUX["Flux controllers<br/>in aks-cloudcart-prod-uks"]
  FLUX --> K8S["Live cluster state"]
  K8S -.->|"drift detected"| FLUX
  FLUX -->|"alerts"| NOTIF["Notification to on-call channel"]
```

| | Flux v2 | Argo CD |
|---|---|---|
| Model | Small controllers and CRDs that you combine | `Application` and `ApplicationSet`, one server |
| UI | None built in (other tools exist) | Strong built-in UI |
| Multi-cluster | Usually one Flux per cluster | One Argo CD can manage many clusters |
| Helm | `HelmRelease`, real Helm releases | Turns Helm into manifests |
| Image automation | Built-in controllers | Separate Image Updater |
| Progressive delivery | Flagger | Argo Rollouts |
| AKS | `microsoft.flux` extension, GA | Extension available; GA date: check the current docs |
| CloudCart | Chosen | Considered |

```bash
az k8s-configuration flux create -g rg-cloudcart-prod-uks -c aks-cloudcart-prod-uks -t managedClusters \
  -n platform-config --namespace flux-system --scope cluster \
  -u https://github.com/cloudcart/platform-config --branch main \
  --kustomization name=apps path=./apps/overlays/production prune=true
```

**What great candidates add:**
- GitOps changes **who has access**. People lose write access to production, and the GitOps controller's identity gets it. That is the real security gain, and it fits with Q30.
- `prune: true` deletes anything that is no longer in Git. This is powerful and dangerous. Protect namespaces and PVCs from being pruned by mistake.
- "Synced" does not mean "healthy". Set health checks, so a sync waits for rollouts to finish (see [Tier 1, Q16](#k8s-interview-tier1)).

**Red flags:**
- Pipelines that run `kubectl apply` **and** a GitOps controller on the same resources.
- "GitOps means we store YAML in Git." (The loop that applies it is the point.)
- Every developer able to push straight to `main` of the platform repository.

**Interviewer follow-up:** *At 3 a.m. Kiran scales `checkout-api` to 20 replicas by hand for an incident, and a minute later it's back to 6. What happened, and what should the process be?*

**Answer:** Flux undid the manual change. That is its job. If the HPA owns the replica count, the manifest should not set `replicas` at all.

Then a manual scale stays until the HPA changes it. For real emergencies, the runbook says: pause that Kustomization (`flux suspend kustomization apps`), make the change, then commit it to Git and resume. A pause raises an alert, so nobody forgets.

**Interviewer follow-up:** *Git is down at 3 a.m. Can you still deploy a fix?*

**Answer:** The cluster keeps running the last applied state, and nothing breaks. To deploy, use an OCI source (manifests pushed to ACR, which CloudCart keeps as a copy). Or pause reconciliation and apply a reviewed manifest by hand as an emergency action, then commit it when Git is back.

A second source of manifests is why OCI packages are worth considering.

---

### Q36. Kustomize vs Helm: what's the difference, and when do you use each?

> **The idea:** One fills in templates and ships a package. The other changes plain YAML with small patches.

**Short answer:** **Helm** is a **package manager and template tool**. A chart is Go templates plus `values.yaml`, installed as a versioned **release** with install, upgrade, rollback and hooks. It is very good for **sharing** software with many options (cert-manager, KEDA, a vendor's agent).

**Kustomize** **patches YAML without templates**: plain YAML **bases** plus **overlays** that change them for each environment. It is built into `kubectl -k`. It is very good for **your own** services across dev, test and prod.

CloudCart uses Helm for outside software (through Flux `HelmRelease`) and Kustomize bases and overlays for its 30 services.

**Full answer:**

```mermaid
flowchart TB
  subgraph KZ["Kustomize, CloudCart's own services"]
    BASE["base/basket-api<br/>Deployment, Service, HPA, PDB"]
    DEVO["overlays/dev<br/>1 replica, small requests"]
    PRODO["overlays/prod<br/>6 replicas, image digest, PDB"]
    BASE --> DEVO
    BASE --> PRODO
  end
  subgraph HM["Helm, third party"]
    CH["cert-manager chart"] --> VAL["values-prod.yaml"]
    VAL --> REL["HelmRelease in Flux"]
  end
```

```yaml
# overlays/prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources: [../../base/basket-api]
namespace: basket
images:
  - name: crcloudcart.azurecr.io/basket-api
    digest: sha256:4bd1...                      # written by CI, reviewed in the pull request
patches:
  - target: { kind: Deployment, name: basket-api }
    patch: |
      - op: replace
        path: /spec/template/spec/containers/0/resources/requests/memory
        value: 1Gi
configMapGenerator:
  - name: basket-config
    literals: [LOG_LEVEL=Information]           # hashed name: a change triggers a rollout
```

| | Helm | Kustomize |
|---|---|---|
| Approach | Templates and values | Bases and patches |
| What you read in review | Values; the final output only if you render it | Real YAML and small patches |
| Release tracking and rollback | Yes, Helm releases | No; Git history is the rollback |
| Packaging and sharing | Charts in registries | Folders or OCI packages |
| Logic | Conditions and loops | None, on purpose |
| Best for | Outside software with many options | Your own services across environments |

**What great candidates add:**
- You can use both. Kustomize can patch the output of Helm. Flux's `HelmRelease` can run Kustomize patches after rendering, for a field the chart does not offer.
- Check the **final** output in CI for both (`helm template`, `kustomize build`) and compare it with the cluster. Most outages from config tools happen because nobody read what they produced.
- Overlays per environment are fine. Overlays per **cluster per region per customer** become a maze. Use components, or generate overlays, once there are dozens.

**Red flags:**
- One giant in-house Helm chart with 400 values for every service.
- "Kustomize can't do environments."
- Image tags that can change in overlays.

**Interviewer follow-up:** *At 3 a.m. a values change to a shared in-house Helm chart takes down 12 services at once. How do you prevent a repeat?*

**Answer:** The damage spread because one change to a shared chart reaches every service that uses it in one sync. So fix the chart **version** for each service, and adopt a new chart version one service at a time.

In CI, on a chart change, render every user of the chart and compare. Move the change through dev and staging before prod. Tonight: undo the commit and let GitOps apply it. That is the rollback.

**Interviewer follow-up:** *Why does CloudCart write image digests in overlays, not tags?*

**Answer:** So Git says **exactly** what runs, a rollback brings back exactly the old content, and admission can check the signature of that digest. Tags can move (Tier 1, Q3). CI writes the digest in a pull request, so even image updates are reviewed and recorded.

---

### Q37. How do you handle secrets in a GitOps repository?

> **The idea:** Git should describe secrets without holding them in readable form. Better still, remove the secret altogether.

**Short answer:** Never commit plain or base64 Secrets. There are three patterns:

- **Point to it, do not store it:** Key Vault plus the CSI driver or External Secrets Operator. Git holds only the **name** of the secret. CloudCart prefers this.
- **Encrypt it in Git:** SOPS with Azure Key Vault keys (Flux decrypts when it applies), or Sealed Secrets (a controller in the cluster decrypts).
- **Remove the secret:** use managed identity and Entra authentication.

Also add **secret scanning and push protection**, so a mistake is blocked before it arrives. Treat any secret that reached Git as leaked: change it first, clean the history second.

**Full answer:**

```mermaid
flowchart LR
  subgraph Ref["Reference, preferred"]
    G1["Git: SecretProviderClass<br/>names only"] --> CSI["CSI driver with Workload ID"] --> KV1["Key Vault"]
  end
  subgraph Enc["Encrypt in Git"]
    G2["Git: SOPS encrypted YAML"] --> FL["Flux decrypts with<br/>a Key Vault key"]
  end
  subgraph None["No secret at all"]
    G3["Git: ServiceAccount<br/>with Workload ID"] --> SQL["Azure SQL with<br/>Entra auth"]
  end
```

| Pattern | Git contains | Rotation | Risk |
|---|---|---|---|
| Key Vault reference (CSI or External Secrets) | Names and identities | In Key Vault; pods pick it up (Q27) | Pods need Key Vault to start |
| SOPS with an Azure Key Vault key | Encrypted text | Encrypt again and commit | Access to the decryption key must be very limited |
| Sealed Secrets | Encrypted text for one cluster | Seal again and commit | The cluster key needs backup and rotation |
| Managed identity, no secret | Nothing secret | Nothing to rotate | Not every dependency supports Entra authentication |

**CloudCart's month-5 clean-up:**

1. Rotate (change) all 27 leaked secrets, payment provider keys first.
2. Move `checkout` to Entra authentication for SQL.
3. Put the remaining third-party API keys in Key Vault, referenced by `SecretProviderClass`.
4. Turn on secret scanning with push protection for the platform repository.
5. Add a CI check that fails on any `kind: Secret` with `data` in the GitOps folders.

> 🔗 **Deep dive:** secret scanning and push protection are in [Security: secret scanning and push protection](#sec-devsecops/h-secret-scanning-and-push-protection).

**What great candidates add:**
- Secrets encrypted in Git still need **rotation** and access reviews. The encrypted text stays in Git for ever. So one leaked decryption key opens every old value.
- Use separate Key Vaults or keys for each environment. A dev engineer should not be able to decrypt prod.
- Cleaning Git history is good practice. But forks, clones and CI caches keep the old copy. Only rotation really fixes it.

**Red flags:**
- "The repo is private, so it's fine."
- One SOPS key for every environment.
- Removing the file from Git and not rotating.

**Interviewer follow-up:** *At 3 a.m. push protection blocks an urgent hotfix because it detected a secret. The engineer asks you to bypass it. What do you do?*

**Answer:** Look at what it found. If it is a real secret, the block just saved you from a rotation. Move the value to Key Vault, point to it, and push again.

That takes minutes. If it is a false alarm (test data), a bypass with a written reason is fine and is logged. Do not turn off push protection for the repository during an incident.

**Interviewer follow-up:** *Flux fails to apply after a SOPS key rotation. Why?*

**Answer:** Flux's identity can decrypt with the **new** key, but some files are still encrypted with the old one, or the other way round. Keep both keys valid during rotation, encrypt every file again (`sops updatekeys`), then retire the old key. The status of the Flux `Kustomization` names the file that failed.

---

"Five percent of the customers get the new version," says the candidate. "If it's bad, we'll see it."

"At three in the morning?" asks Vikram. "How many customers is that?"

### Q38. How do you run a canary release with Gateway API, and roll back automatically?

> **The idea:** Send a little real traffic to the new version and watch it. Weights in the route let you go forward or back quickly.

**Short answer:** A canary release sends a small share of traffic to the new version first. Run the new version as a **separate Deployment and Service** (`basket-api-canary`). Give the **HTTPRoute** two `backendRefs` with **weights** (for example 95 and 5).

Raise the weight in steps (5, 25, 50, 100) while you watch the canary's own error rate and latency. If they pass a limit, set the canary's weight back to 0. To do this **automatically**, use a progressive delivery controller: **Argo Rollouts** (with its Gateway API plugin) or **Flagger** (which works with Flux), driven by metric analysis.

Weighted routing is in the Gateway API **standard** channel. So the same method works on app routing Istio and AGC.

**Full answer:**

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: basket, namespace: basket }
spec:
  parentRefs: [{ name: gw-public, namespace: platform }]
  hostnames: ["shop.cloudcart.example"]
  rules:
    - matches: [{ path: { type: PathPrefix, value: /api/basket } }]
      backendRefs:
        - { name: basket-api-stable, port: 80, weight: 95 }
        - { name: basket-api-canary, port: 80, weight: 5 }
    - matches:                                   # testers can force the canary with a header
        - path: { type: PathPrefix, value: /api/basket }
          headers: [{ name: x-cloudcart-canary, value: "always" }]
      backendRefs:
        - { name: basket-api-canary, port: 80 }
```

```mermaid
stateDiagram-v2
  [*] --> Weight5
  Weight5 --> Weight25 : analysis passes for 10 minutes
  Weight25 --> Weight50 : analysis passes
  Weight50 --> Promoted : analysis passes
  Weight5 --> RolledBack : error rate or p99 above threshold
  Weight25 --> RolledBack : threshold breached
  Weight50 --> RolledBack : threshold breached
  Promoted --> [*]
  RolledBack --> [*]
```

**CloudCart's month-9 pipeline:**

1. CI builds and signs the image and opens a pull request with the new digest.
2. Flux applies it.
3. The progressive delivery controller sees a new version, creates the canary and shifts weights.
4. It asks the monitoring tools for the canary's 5xx rate and p99.
5. If a limit is passed, it sets the weight to 0, keeps the stable version at 100% and marks the rollout as failed.

The rollback takes seconds, and nobody needs to be awake.

> 🔗 **Deep dive:** canary ideas and automatic rollback in general are in [Services: canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) and [Services Q37](#services-interview-senior/h-q37-how-do-you-run-a-canary-release-with-automatic-rollback). [Chapter 10](#k8s-gitops) has the full Flux and rollout setup.

**What great candidates add:**
- Weights apply **per request**. A user with a session may jump between versions. Make versions work together (change the database and API by expanding first and removing later), or use header or cookie matching to keep a user on one version.
- 5% of low traffic at 3 a.m. proves nothing statistically. For example, of 40 requests, the canary gets two. The analysis needs a **minimum number of requests**, not only a time window.
- Measure the canary **separately**: metrics per backend from the Gateway, or a version label on app metrics. Mixed metrics hide a bad canary.

**Red flags:**
- A canary made by adding pods to the same Service (Tier 1, Q7), with no way to measure it apart.
- Changing weights by editing YAML in the cluster by hand, which fights GitOps.
- Deciding the rollback rules after the rollout starts.

**Interviewer follow-up:** *At 3 a.m. the canary is at 25% and the controller rolled it back, but customers still report errors. Why?*

**Answer:** Something stayed after the traffic moved back. The canary may have written data in a new format that the stable version cannot read (a change to the data or message format). Or it sent events with a new shape to the `orders` queue, and now `order-worker` fails on them.

Moving traffic back does not move **data** back. Check the stable version's errors for failures to read the data. Fix the reader, or move the bad messages to a dead-letter queue (a queue for failed messages).

The lesson: for every format change, add the new form first and remove the old one later.

**Interviewer follow-up:** *Does GitOps fight the progressive-delivery controller over the HTTPRoute weights?*

**Answer:** It can, if both own the same fields. Let Git declare the route with the stable backend. Let the rollout controller own the weights (Argo Rollouts and Flagger manage the route or one they create).

Tell the GitOps tool to ignore those fields. Server-side apply records who owns each field, so the split is clear.

---

## Rapid-fire round

"NAP, NPM, PDB, PSA," says the candidate. "Do I need all these letters?"

"Tell me what the thing does," says Ritu. "Then I'll tell you the letters."

"One adds nodes. One is a network policy engine that retires. One stops a drain that takes too many pods. And one checks new pods."

| Question | One-line answer |
|---|---|
| Default CNI for a new AKS cluster? | Azure CNI Overlay with the Cilium data plane (the AKS Automatic default). |
| IPs per node with flat CNI? | 1 + max-pods, reserved in advance. |
| kubenet retires? | 2028-03-31; move to Azure CNI Overlay. |
| Azure NPM on Linux retires? | 2028-09-30. |
| ACNS gives? | Paid: views of traffic flow, domain name (FQDN) filtering (Cilium only), L7 policy. |
| Why `ndots:5` hurts? | Short outside names try every search domain first. |
| Gateway API version? | v1.5 (ListenerSet, TLSRoute, CORS, ReferenceGrant in Standard). |
| Upstream ingress-nginx? | Retired; no releases since March 2026. |
| AKS managed NGINX patches ended? | 2026-11-30. |
| AKS successor? | App routing Gateway API on Istio plus managed Gateway API CRDs, GA in v20260428. |
| AGC WAF? | GA November 2025, DRS 2.1. |
| cert-manager renews when? | By default at two-thirds of the lifetime. |
| Workload ID audience? | `api://AzureADTokenExchange`. |
| Key Vault CSI rotation poll default? | 2 minutes, with `--enable-secret-rotation`. |
| Do env vars rotate? | Never, in a running container. |
| NetworkPolicy default? | All traffic allowed until a policy selects the pod. |
| PSA levels and modes? | Privileged, baseline, restricted; enforce, audit, warn. |
| Kill the static admin kubeconfig? | `--disable-local-accounts`. |
| HPA and VPA on the same CPU metric? | Don't. |
| KEDA add-on on AKS 1.37? | 2.20.2. |
| NAP GA, and what it lacks? | 2025-07-17; no Windows, no IPv6. |
| PDB for any replica count? | `maxUnavailable: 1` plus `unhealthyPodEvictionPolicy: AlwaysAllow`. |
| Flux on AKS? | `microsoft.flux` extension, GA. |
| Helm or Kustomize for your own services? | Kustomize bases and overlays; Helm for outside charts. |
| Canary in Gateway API? | Weighted `backendRefs`, automated by Argo Rollouts or Flagger. |

## Where to go next

- [Tier 1](#k8s-interview-tier1): containers, namespaces and cgroups, image layers, pods, controllers, Services, probes, resources, QoS, ConfigMaps and Secrets, debugging and the control plane.
- [Tier 3](#k8s-interview-tier3): investigations, upgrades with no downtime, the rollout 502 race, multi-cluster disaster recovery and AKS vs ACA.
- [AKS and kubectl cheat sheet](#k8s-cheatsheet) and [the CloudCart story](#k8s-story).
- Chapters: [networking](#k8s-networking), [ingress, Gateway API and TLS](#k8s-ingress-gateway), [secrets and config](#k8s-secrets-config), [security](#k8s-security), [autoscaling](#k8s-autoscaling), [GitOps](#k8s-gitops), [AKS vs ACA](#k8s-aks-vs-aca).
- Related tracks: [Azure: hub-and-spoke and IP planning](#az-hub-spoke) and [Azure: private endpoints and DNS](#az-private-endpoints-dns). Also [Azure: Bicep vs Terraform and secretless pipelines](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) and [Security: managed identities and Key Vault](#sec-managed-identity). Also [Security: Zero Trust](#sec-zero-trust) and [Messaging: Dapr and KEDA](#messaging-dapr-keda). Also [Services: zero-downtime deployments](#services-deployments) and [Services Q36: ACA vs AKS](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

## Summary

- Azure CNI Overlay saves VNet addresses; plan IPs for the peak, including surge nodes.
- Gateway API splits routing by role and replaces the ageing Ingress approach.
- Workload ID and Key Vault remove most stored passwords.
- Roll out default-deny and stricter pod rules in steps, not all at once.
- Match the scaling tool to the signal, and check that disruption budgets allow upgrades.
- In GitOps, Git holds the wanted state, and rollback is a change in Git.

## Sources

- AKS supported Kubernetes versions and add-on versions: https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions
- AKS CNI overview and legacy CNI (kubenet retirement): https://learn.microsoft.com/azure/aks/concepts-network-cni-overview and https://learn.microsoft.com/en-us/azure/aks/concepts-network-legacy-cni
- Azure CNI Overlay and migration: https://learn.microsoft.com/azure/aks/azure-cni-overlay
- Azure CNI Powered by Cilium: https://learn.microsoft.com/azure/aks/azure-cni-powered-by-cilium
- Advanced Container Networking Services: https://learn.microsoft.com/azure/aks/advanced-container-networking-services-overview
- Kubernetes Services, kube-proxy modes and virtual IPs: https://kubernetes.io/docs/reference/networking/virtual-ips/
- DNS for Services and Pods: https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/
- AKS CoreDNS customisation: https://learn.microsoft.com/azure/aks/coredns-custom
- Gateway API: https://gateway-api.sigs.k8s.io/ and the v1.5 release: https://kubernetes.io/blog/2026/04/21/gateway-api-v1-5/
- Ingress-nginx retirement: https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/ and the AKS update: https://blog.aks.azure.com/2025/11/13/ingress-nginx-update
- AKS app routing Gateway API: https://learn.microsoft.com/azure/aks/app-routing-gateway-api
- ingress2gateway: https://github.com/kubernetes-sigs/ingress2gateway
- Application Gateway for Containers and its WAF: https://learn.microsoft.com/azure/application-gateway/for-containers/overview and https://learn.microsoft.com/azure/application-gateway/for-containers/web-application-firewall
- cert-manager: https://cert-manager.io/docs/ and the Azure DNS solver: https://cert-manager.io/docs/configuration/acme/dns01/azuredns/
- Microsoft Entra Workload ID on AKS: https://learn.microsoft.com/azure/aks/workload-identity-overview and migration from pod identity: https://learn.microsoft.com/azure/aks/workload-identity-migrate-from-pod-identity
- Secrets Store CSI driver with Key Vault: https://learn.microsoft.com/azure/aks/csi-secrets-store-driver
- Network policies: https://kubernetes.io/docs/concepts/services-networking/network-policies/ and AKS: https://learn.microsoft.com/azure/aks/use-network-policies
- Pod Security Admission and Standards: https://kubernetes.io/docs/concepts/security/pod-security-admission/ and https://kubernetes.io/docs/concepts/security/pod-security-standards/
- AKS-managed Entra integration and Azure RBAC for Kubernetes: https://learn.microsoft.com/azure/aks/enable-authentication-microsoft-entra-id and https://learn.microsoft.com/azure/aks/manage-azure-rbac
- Horizontal Pod Autoscaling: https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/
- KEDA: https://keda.sh/docs/ and the Azure Service Bus scaler: https://keda.sh/docs/latest/scalers/azure-service-bus/
- Vertical Pod Autoscaler on AKS: https://learn.microsoft.com/azure/aks/vertical-pod-autoscaler
- Node Auto Provisioning: https://learn.microsoft.com/azure/aks/node-auto-provisioning and Karpenter: https://karpenter.sh/
- Cluster autoscaler on AKS: https://learn.microsoft.com/azure/aks/cluster-autoscaler
- Disruptions and PodDisruptionBudgets: https://kubernetes.io/docs/concepts/workloads/pods/disruptions/
- AKS upgrade options (surge, drain timeout, soak): https://learn.microsoft.com/azure/aks/upgrade-aks-cluster
- Flux on AKS: https://learn.microsoft.com/azure/azure-arc/kubernetes/conceptual-gitops-flux2 and https://fluxcd.io/
- Argo CD extension: https://learn.microsoft.com/azure/azure-arc/kubernetes/tutorial-use-gitops-argocd and https://argo-cd.readthedocs.io/
- Argo Rollouts: https://argoproj.github.io/rollouts/ and Flagger: https://flagger.app/
- Kustomize and Helm: https://kubectl.docs.kubernetes.io/references/kustomize/ and https://helm.sh/docs/
- SOPS: https://getsops.io/
- Ingress-nginx CVE-2025-1974 advisory (general reference): https://kubernetes.io/blog/2025/03/24/ingress-nginx-cve-2025-1974/
