---
title: Interview bank · Tier 2, CNI, Gateway API, Workload ID, KEDA and GitOps
track: Kubernetes and AKS
date: 2026-12-02
summary: Twenty-two applied AKS questions, from Azure CNI Overlay, Cilium, IP planning, kubenet retirement, kube-proxy modes and CoreDNS ndots to Gateway API, the ingress-nginx migration, AGC, cert-manager, Workload ID, Key Vault CSI, network policies, PSA, Entra RBAC, HPA, KEDA, VPA, NAP, PDBs, Flux, Argo CD, Kustomize, Helm and Gateway API canaries, each with a CloudCart answer and 3 a.m. follow-ups.
---

## In short

This is part 2 of the Kubernetes and AKS interview bank: **Q17–Q38**. [Tier 1](#k8s-interview-tier1) asked "do you know what a pod, a probe and a limit really are?" Tier 2 asks the harder question: **can you run AKS in production for 40 engineers without being paged every night?** These are the questions where people who've operated clusters sound different from people who've passed a certification.

The questions cover:

- **pod networking**: Azure CNI vs Overlay vs Cilium, IP planning, the kubenet retirement, kube-proxy modes, and CoreDNS with `ndots`;
- **ingress and TLS**: Ingress vs Gateway API, the ingress-nginx retirement and the AKS migration path, Application Gateway for Containers, and cert-manager;
- **identity and secrets**: the Workload ID token exchange, and Key Vault CSI with rotation;
- **isolation and access**: network policies, Pod Security Admission, and Kubernetes RBAC with Microsoft Entra ID;
- **scaling**: HPA vs KEDA vs VPA, KEDA on Service Bus, the cluster autoscaler vs NAP, and PDBs during upgrades;
- **delivery**: Flux vs Argo CD, Kustomize vs Helm, secrets in a GitOps repo, and canary releases with Gateway API.

> **Aha!** In Tier 2, every good answer names **a limit** and **a migration**. The limit is the number that bites at 2 a.m.: IPs in a subnet, DNS lookups per request, seconds until a new node is Ready. The migration is how you get from where CloudCart was to where it should be **without** a maintenance weekend. "We use Overlay" scores little. "Flat Azure CNI pre-allocated 31 IPs per node from a /24, so the subnet capped the cluster at eight nodes, and we moved to Overlay with Cilium in place, pool by pool" scores well.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Mechanism** | You can trace the packet, the token or the scaling decision hop by hop. |
| **Limits and numbers** | You do the IP arithmetic and know which numbers are illustrative and which to check in the current docs. |
| **Migration thinking** | You move a live platform without a big-bang weekend. |
| **Failure realism** | You describe the 3 a.m. symptom before the cause. |
| **Proportionality** | You don't add a service mesh, ACNS or a second GitOps tool when the platform doesn't need it yet. |

### The answer framework

Same five beats as Tier 1, with a limit and a migration on every step:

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
| [Tier 3](#k8s-interview-tier3) | Q39–Q56 | Forensics, zero-downtime upgrades, multi-cluster DR and AKS vs ACA |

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

Keep the [AKS and kubectl cheat sheet](#k8s-cheatsheet) open, with its CNI chooser and Gateway chooser.

> **Try this yourself:** answer the follow-ups first, before reading the full answer. If you can handle the 3 a.m. version, you own the topic. If you can't, the full answer tells you which mechanism you were missing.

---

## Pod networking

### Q17. Azure CNI vs Azure CNI Overlay vs Azure CNI Powered by Cilium: how do you choose?

**Short answer:** **Azure CNI (node subnet, "flat")** gives every pod a **real VNet IP**, so pods are directly routable from peered VNets and on-premises, but it burns VNet address space fast. **Azure CNI Overlay** gives pods IPs from a **private overlay CIDR** that isn't part of the VNet; nodes have VNet IPs, and pod traffic leaving the cluster is SNATed to the node IP, so address space stops being a problem. **Azure CNI Powered by Cilium** isn't a third IP model: it's an **eBPF data plane** that runs on top of Overlay (or a pod subnet), replacing kube-proxy's iptables rules and the network policy engine. For new clusters the default answer is **Overlay with Cilium**, which is what AKS Automatic uses. Choose flat pod IPs only when something outside the cluster genuinely must reach pods by their own IPs.

**Full answer:**

The analogy: flat CNI gives every **flat in a block its own street address**, so the postman can deliver straight to the door, but the town runs out of addresses. Overlay gives flats **internal numbers** (Flat 3B) and one street address for the block; mail goes through the porter. Cilium replaces the porter's paper ledger (iptables) with a fast card index (eBPF maps).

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
| Pod IP from | VNet node subnet | A separate VNet pod subnet | Private overlay CIDR | Same as the IP model below it |
| VNet IPs used | Nodes plus every pod | Nodes plus every pod, in their own subnet | **Nodes only** | Same |
| Pods reachable from on-premises by IP | Yes | Yes | No; use a Service or Gateway | Same |
| Scale ceiling | Subnet size | Pod subnet size | Large; check the current docs | Same |
| Services and policy | kube-proxy plus a policy engine | kube-proxy plus a policy engine | kube-proxy plus a policy engine | **eBPF**, no kube-proxy |
| CloudCart verdict | The month-3 crisis | Better, still uses VNet space | The target | The target |

**CloudCart's month-3 crisis:** the cluster was created on **flat Azure CNI** in a **/24** subnet, `snet-aks` at `10.40.1.0/24`, because "a /24 is 256 addresses and we'll only have a handful of nodes". With flat CNI, AKS **pre-allocates** IPs on each node for its maximum pod count. At 02:07 on a Saturday, during the nightly price import, the autoscaler tried to add a node and couldn't: the subnet had no addresses left. Pods stayed `Pending`. The arithmetic is in Q18.

**The Cilium extras:** with Azure CNI Powered by Cilium (GA), you get eBPF service routing, Cilium network policy enforcement and better scale for large policy sets. **ACNS** (Advanced Container Networking Services) is a **paid** add-on on top, giving flow observability, **FQDN-based egress filtering** (Cilium only) and **L7 policy**. You buy ACNS when Shekhar needs "the `checkout` namespace may only call `api.payments.example` on 443", not by default.

> 🔗 **Deep dive:** [Chapter 4](#k8s-networking) traces every packet path. VNet design, hub-and-spoke and egress through Azure Firewall belong to [Azure: hub-and-spoke](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo).

**What great candidates add:**
- Overlay pod CIDRs can **overlap** between clusters, because they're never routed in the VNet. That's a gift for multi-cluster estates, but it means **pod IPs aren't unique** across them, so firewall rules and logs must use node IPs or identities.
- Overlay doesn't mean "slow". The overlay is native Azure routing, not VXLAN encapsulation on every hop; check the current docs for the data path details on your version.

**Red flags:**
- "Cilium is a third CNI like Overlay." (It's a data plane, not an IP-assignment model.)
- Choosing flat CNI "because pods need to talk to the database", when Private Endpoints work fine from Overlay via SNAT to the node IP.
- Buying ACNS before you've written a single NetworkPolicy.

**Interviewer follow-up:** *At 3 a.m. an on-premises batch system can no longer reach `catalog-api` pods directly after the Overlay migration. The team wants to roll back. What do you say?*

**Answer:** Don't roll back the cluster; fix the contract. The on-premises system was relying on pod IPs, which change on every reschedule anyway, so it was fragile before. Tonight, expose `catalog-api` through an **internal LoadBalancer Service** or the internal Gateway, update the batch system's target, and allow that IP in the hub firewall. Afterwards, make "no one outside the cluster addresses pods directly" a platform rule. That's exactly the dependency Overlay was designed to remove.

**Interviewer follow-up:** *Why might egress from Overlay pods suddenly fail to reach a partner API that allow-lists IPs?*

**Answer:** Because pod egress is SNATed, finally, to whatever public IP the **egress path** uses: the cluster's outbound load balancer, a NAT Gateway or, at CloudCart, the hub **Azure Firewall**. If that path changed (a new outbound type, a firewall scale-out adding public IPs, a new node pool with a different subnet and route), the partner sees a new source IP. Pin egress to a known set of public IPs on the firewall or NAT Gateway and give the partner that list. Never give them node or pod IPs.

---

### Q18. How do you plan IP addresses for an AKS cluster? Do the arithmetic for CloudCart's /24.

**Short answer:** Plan for the **peak**, not today: maximum nodes across all pools, **plus upgrade surge nodes**, plus internal load balancer and private endpoint IPs, plus headroom. With **flat Azure CNI**, each node consumes **1 + max-pods** VNet IPs, pre-allocated whether or not the pods exist, so a /24 (251 usable after Azure's 5 reserved addresses) with 30 max pods per node fits only **8 nodes**. With **Overlay**, nodes consume one VNet IP each and pods come from a separate overlay CIDR, so the same /24 fits hundreds of nodes. Also size the **service CIDR** and **pod CIDR** so they don't overlap anything you'll ever peer with.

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

Raising `max-pods` made it worse: more IPs pre-allocated per node. Shrinking it meant more nodes, which also need IPs.

**The same cluster on Overlay:**

| Item | Value |
|---|---|
| Node subnet | `snet-aks-nodes` `10.40.16.0/22`, 1,019 usable, **1 IP per node** |
| Nodes that fit | About 1,000, minus load balancers, so the 44-node peak leaves years of headroom |
| Pod CIDR | `10.244.0.0/16` (the usual default), carved into a per-node block |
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

1. Node subnets get at least a **/22** per cluster, even on Overlay: nodes are cheap in IPs, but NAP and surge upgrades add many.
2. **Surge capacity counts**: an upgrade with `max-surge` of a few nodes per pool needs those IPs **at the same time** as the old nodes.
3. Separate subnets for internal load balancers, AGC and private endpoints, so one consumer can't starve another.
4. Pod and service CIDRs come from a **reserved, never-routed** range registered in the IPAM, so a future peering never collides.
5. Govind owns the IPAM sheet; no cluster is created without an entry.

> 🔗 **Deep dive:** IPAM, hub-and-spoke and the "subnet with no addresses left" crisis are in [Azure: CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo). Recovering a full estate of exhausted AKS spokes is [Azure Q50](#az-interview-tier3/h-q50-aethercorp-s-aks-spokes-have-run-out-of-ip-addresses-and-the-ranges-overlap-with-leeds-recover-without-a-rebuild-weekend).

**What great candidates add:**
- You **can't resize a subnet that's in use** by AKS nodes in most cases; you add a new node pool on a new subnet and migrate workloads. Plan big on day one.
- Overlay still has per-node pod limits. Very high pod density hits kubelet, conntrack and CPU limits before IP limits.

**Red flags:**
- "/24 is plenty for a small cluster" with flat CNI.
- Forgetting surge nodes during upgrades.
- A service CIDR that overlaps the hub or on-premises range.

**Interviewer follow-up:** *At 2 a.m. pods are Pending, the autoscaler logs say it can't add nodes, and the subnet is full. What do you do tonight, without a migration?*

**Answer:** Buy room fast. Options, quickest first: scale down or delete idle pools that hold pre-allocated IPs (a dev pool left in prod, a batch pool idle at night); evict low-priority batch pods so critical pods can use their slots; and if the VNet has free space, **add a new node pool on a new subnet** and let the autoscaler use it. Then tomorrow, plan the move to Overlay (Q19 covers the in-place path).

**Interviewer follow-up:** *Why did CloudCart's node-image upgrade fail on the same night as the 2 a.m. incident?*

**Answer:** Surge. An upgrade adds new nodes **before** draining old ones. With flat CNI, each surge node needs 31 IPs, and the subnet had none spare, so the upgrade couldn't create its surge node and failed. A full subnet blocks scale-out **and** upgrades, which is why it's an availability risk, not just a capacity one.

---

### Q19. kubenet retires on 2028-03-31. How do you migrate a kubenet cluster, and why does it matter?

**Short answer:** kubenet gives pods IPs from a private CIDR and relies on **user-defined routes** in the node subnet's route table to reach pods on other nodes. That has hard limits on cluster size (route table entries), no Azure-native network policy future, and it **retires on 2028-03-31**. The migration target is **Azure CNI Overlay**, which keeps the same "pods don't use VNet IPs" model without the route table. AKS supports an **in-place upgrade** from kubenet to Overlay with `az aks update`, which reimages nodes, so you run it like an upgrade: a maintenance window, PDBs in place and a rehearsal on a non-production cluster first. Add the Cilium data plane at the same time or as a second step.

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

The migration commands (shape only; check the current docs for the exact flags on your CLI version):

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
| 1 | Inventory network policies (Calico or none) | Cilium enforcement differs; Azure NPM on Linux retires 2028-09-30 |
| 2 | Check PDBs on every critical workload | The reimage drains every node |
| 3 | Rehearse on a copy of the cluster | Find surprises in dev, not prod |
| 4 | Remove dependencies on the old route table | Firewall rules or UDRs that mention pod ranges |
| 5 | Run during a quiet window, watch pod restarts and errors | It's a rolling reimage, not instant |
| 6 | Add Cilium as a separate change | One variable at a time |

**What great candidates add:**
- The retirement isn't the only reason to move: kubenet's route-table approach limits cluster size and makes custom route tables in hub-and-spoke designs fiddly.
- Azure **NPM** (the Azure network policy manager) on Linux also retires, on **2028-09-30**. Moving to Cilium solves both deadlines at once.
- For some clusters a **blue-green cluster swap** (build a new Overlay cluster, move traffic with Front Door or DNS) is simpler than in-place, especially if you're also changing the VNet. GitOps makes rebuilding a cluster cheap (Q35).

**Red flags:**
- "We'll do it in 2028."
- Running the in-place update in production first.
- Not knowing that it reimages nodes.

**Interviewer follow-up:** *At 3 a.m., half-way through the in-place migration, `basket-api` has only one ready pod out of six. What went wrong, and what do you do?*

**Answer:** The drain is outrunning the workload: either there's no PDB (so several pods were evicted at once) or the new pods can't become Ready on migrated nodes, for instance because a NetworkPolicy behaves differently under the new data plane or a pod CIDR rule in the firewall no longer matches. `kubectl get pods -o wide` shows which nodes the failing pods are on. If new pods are failing on migrated nodes, pause the rollout and fix the policy or rule; if it's only drain speed, add a PDB and let the operation continue. Then add PDB checks to the pre-flight list for the prod run.

**Interviewer follow-up:** *What's the cheapest way to find everything that depends on kubenet's route table?*

**Answer:** Read the route table and the firewall. The AKS-managed route table lists one route per node pod range; search hub firewall rules, NSGs and on-premises routing for those pod ranges. Anything that matches was talking to pods directly, which Overlay won't allow from outside. Then check VNet flow logs for traffic to pod CIDRs from outside the cluster, which catches the dependencies nobody wrote down.

---

### Q20. What does kube-proxy actually do, and how do iptables, IPVS, nftables and eBPF modes differ?

**Short answer:** kube-proxy runs on every node, **watches Services and EndpointSlices**, and programs the node's kernel so traffic to a ClusterIP or NodePort is **DNAT-ed to a ready pod IP**. It doesn't proxy packets itself. In **iptables** mode it writes chains of rules and picks a backend randomly; rule count grows with Services × endpoints, so updates slow down on big clusters. **IPVS** mode uses the kernel's in-kernel load balancer with hash tables and real algorithms. **nftables** mode is the modern successor to iptables with better update performance. **eBPF** (Cilium) replaces kube-proxy entirely, doing service translation in eBPF programs with hash-map lookups, often at the socket level before a packet is even built. On AKS with Azure CNI Powered by Cilium, there's no kube-proxy. Check the current docs for which modes are GA and which are deprecated in your Kubernetes version.

**Full answer:**

The analogy: kube-proxy in iptables mode is a **receptionist with a long printed list**, reading from the top every time someone asks for a department. IPVS and nftables give her a **phone directory with tabs**. eBPF puts a **sat-nav in every car**, so visitors never stop at reception at all.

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
| **iptables** | Random, via probability rules | Rule updates slow down with many Services and endpoints | Long-time default |
| **IPVS** | Round robin, least connections and others | Hash-based, fast lookups | Check the current docs: upstream has signalled its deprecation in favour of nftables |
| **nftables** | Like iptables, with sets and maps | Much faster updates | Check the current docs for GA status and AKS support |
| **eBPF (Cilium)** | Hash maps, Maglev optional | Scales to large clusters; no kube-proxy | AKS: Azure CNI Powered by Cilium |

**CloudCart's month-3 observation:** with about 300 Services and a few thousand endpoints, iptables rule sync on each node took long enough that, during big rollouts, nodes briefly routed to pods that had already terminated, adding to the rollout 502s (the full race is in [Tier 3](#k8s-interview-tier3)). Moving to Cilium cut sync time and made the conntrack and service maps inspectable with Cilium's own tools.

**What great candidates add:**
- **conntrack** is the hidden limit: long-lived connections keep going to the old backend even after endpoints change, and a full conntrack table drops new connections. Watch `nf_conntrack` usage on busy nodes.
- **Session affinity** (`sessionAffinity: ClientIP`) is implemented by the data plane, and it's a smell for stateless APIs.
- Load balancing is **per connection**, not per request. HTTP/2 and gRPC clients with one long connection all land on one pod. You need client-side balancing or an L7 proxy (a Gateway or mesh) for per-request spread.

**Red flags:**
- "kube-proxy proxies all the traffic."
- Not knowing that Cilium can replace kube-proxy.
- Expecting even load across pods for gRPC through a ClusterIP.

**Interviewer follow-up:** *At 3 a.m., after scaling `catalog-api` from 4 to 20 pods, the 4 old pods still take almost all the traffic. Why?*

**Answer:** Connection reuse. Callers hold persistent HTTP/1.1 keep-alive or HTTP/2 connections that were balanced once, at connect time, to the original 4 pods. New pods only get **new** connections. Short-term: restart the biggest callers, or set a max connection lifetime in their HTTP clients (for .NET, `SocketsHttpHandler.PooledConnectionLifetime`). Long-term: per-request balancing through the Gateway or a mesh for gRPC, and connection lifetimes on every client.

**Interviewer follow-up:** *How do you check what the data plane thinks a Service's backends are, on one node?*

**Answer:** On kube-proxy nodes, from a node debug shell: `iptables-save | grep <service-name>` (or `nft list ruleset`) to see the chains and endpoints. On Cilium nodes, run `cilium service list` and `cilium bpf lb list` in the Cilium agent pod on that node. Compare with `kubectl get endpointslices`. If they differ, the agent on that node is stale or crashing, which you'd see in its pod logs.

---

### Q21. Why is DNS slow in Kubernetes? Explain CoreDNS and `ndots:5`.

**Short answer:** Every pod's `/etc/resolv.conf` points at **CoreDNS** and lists **search domains** (`<ns>.svc.cluster.local`, `svc.cluster.local`, `cluster.local`, plus the node's own domain) with **`options ndots:5`**. Any name with **fewer than five dots** is tried against **every search domain first**, before being looked up as written. So `login.microsoftonline.com` (two dots) generates several failed lookups, each often doubled for A and AAAA records, before the real one. At high request rates that multiplies CoreDNS load and adds milliseconds to every outbound call, and UDP conntrack races can add 5-second timeouts. Fixes: **trailing dots** or full names for external hosts, a **lower `ndots`** through `dnsConfig`, **connection reuse** in clients, a **node-local DNS cache**, and correctly sized CoreDNS.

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

That's five queries for one name, and with IPv4 and IPv6 lookups in parallel, often ten.

**CloudCart's month-3 symptom:** CoreDNS was answering about 9,000 queries a second, mostly `NXDOMAIN`, for a cluster serving about 1,200 requests a second, and about 1 in 2,000 `catalog-api` requests took just over 5 seconds, all of it before the SQL connection opened. The causes: the `ndots:5` expansion, services that created a new `HttpClient` per request (no connection or DNS reuse), and occasional dropped UDP packets on busy nodes, which a resolver retries only after a **5-second** timeout. CoreDNS pods were also CPU-throttled.

The fixes, in order of value:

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

3. **Node-local DNS caching**: AKS offers a node-local DNS option; check the current docs for its name and status. It answers most queries on the node, avoiding conntrack races and the hop to CoreDNS.
4. **Scale and protect CoreDNS**: it runs on the `system` pool; AKS autoscales it proportionally, and you can tune that through the `coredns-custom` ConfigMap. Never let it be throttled or evicted (see [Tier 1, Q11](#k8s-interview-tier1)).

With `ndots: 2`, fully qualified external names and a node-local cache, CloudCart's CoreDNS load fell from about 9,000 to about 1,100 queries a second, and the 5-second stalls disappeared.

> 🔗 **Deep dive:** for Private Endpoints, CoreDNS forwards to Azure DNS (168.63.129.16) or your custom DNS servers, so the private zone links must be right. That's [Azure: private DNS zones and VNet links](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16).

**What great candidates add:**
- Lowering `ndots` breaks short names that **rely** on search domains, such as `basket-api.basket` (one dot) with `ndots:1`. Use `ndots:2` and full names for cross-namespace calls, or test carefully.
- Alpine (musl) resolvers behave differently from glibc for search domains and parallel A/AAAA queries; .NET chiseled images on Ubuntu use glibc.
- Custom forwarding (to on-premises DNS for `corp.cloudcart.example`) goes in the `coredns-custom` ConfigMap on AKS, not by editing the managed CoreDNS ConfigMap, which AKS overwrites.

**Red flags:**
- "DNS is cached, so it doesn't matter."
- Editing the main `coredns` ConfigMap on AKS.
- Setting `ndots:1` cluster-wide without testing in-cluster short names.

**Interviewer follow-up:** *At 3 a.m. every service suddenly fails to resolve anything, internal or external. Pods are fine. What do you check?*

**Answer:** CoreDNS itself: `kubectl get pods -n kube-system -l k8s-app=kube-dns -o wide` and their logs. Common causes: CoreDNS pods evicted or crash-looping (a bad `coredns-custom` change is the classic one: one syntax error and CoreDNS fails to load), all CoreDNS replicas on one failed node, a NetworkPolicy that blocks egress to `kube-system` on port 53 (very common right after a default-deny rollout, Q28), or the upstream (custom DNS servers in the VNet) being down. `kubectl run` a busybox pod and `nslookup kubernetes.default` versus `nslookup microsoft.com` splits internal from upstream.

**Interviewer follow-up:** *Why 5 seconds, specifically?*

**Answer:** It's the default resolver timeout in glibc. When a UDP DNS query is lost (historically through a conntrack race when A and AAAA queries leave the same socket at once), the resolver waits 5 seconds before retrying. So unexplained 5-second latency spikes are a DNS fingerprint. Node-local caching, `single-request-reopen` style resolver options, or TCP for DNS remove it.

---

## Ingress, Gateway API and TLS

### Q22. Ingress vs Gateway API: what's the difference, and why is the industry moving?

**Short answer:** **Ingress** is a single, minimal resource: host and path rules to Services, plus TLS. Everything else (timeouts, rewrites, header matching, canary weights, rate limits) lives in **controller-specific annotations**, so manifests aren't portable and one team's annotation can break another's routing. **Gateway API** splits the job by **role**: a **GatewayClass** (the implementation, owned by the platform provider), a **Gateway** (listeners, ports, certificates, owned by the platform team) and **HTTPRoute**, **GRPCRoute** and other routes (owned by app teams), attached across namespaces with explicit permission. Header matching, traffic **weights**, mirroring, redirects and rewrites are in the **standard** API. Gateway API is at **v1.5**. Ingress isn't removed from Kubernetes, but it's frozen, and on AKS the managed NGINX path has ended, so Gateway API is the target.

**Full answer:**

The analogy: Ingress is **one shared whiteboard** in the office lobby where every team writes its own directions, in its own shorthand, and occasionally rubs out someone else's. Gateway API is a **building directory with locked panels**: facilities owns the frame and the doors; each tenant owns its own panel, and can only put its name where facilities allowed.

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
| Cross-namespace references | Not modelled | Explicit, through `allowedRoutes` and `ReferenceGrant` |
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
- Gateway API's **status conditions** (`Accepted`, `ResolvedRefs`, `Programmed`) tell you exactly why a route isn't attached. With Ingress you read controller logs and guess.
- **GAMMA** extends Gateway API to east-west mesh traffic, with routes attached to Services instead of Gateways.
- The API has **channels**: Standard (stable) and Experimental. Stick to Standard for production unless you've a reason, and check which features your implementation supports with its conformance report.

**Red flags:**
- "Gateway API is just Ingress v2" (the role model is the point).
- Copying NGINX annotations into Gateway manifests and expecting them to work.
- Letting every namespace attach routes to the public Gateway.

**Interviewer follow-up:** *At 3 a.m. a new `HTTPRoute` for `/api/loyalty` returns 404, but the pods and Service are fine. Where do you look?*

**Answer:** The route's status: `kubectl get httproute loyalty -n loyalty -o yaml` and read `status.parents[].conditions`. `Accepted: False` with `NotAllowedByListeners` means the namespace isn't labelled for that Gateway's `allowedRoutes`. `ResolvedRefs: False` means the backend Service or port is wrong, or a cross-namespace backend lacks a `ReferenceGrant`. A hostname that doesn't match the listener's hostname also leaves the route unattached. The answer is almost always in those conditions, which is the operational win over Ingress.

**Interviewer follow-up:** *Two teams create HTTPRoutes for the same host and path. Who wins?*

**Answer:** Gateway API defines **conflict resolution**: more specific matches win, and for equal matches the **oldest** route by creation timestamp wins, then alphabetical order. That's deterministic, unlike many Ingress controllers. But the real fix is ownership: give each team its own hostname or path prefix, and enforce it with `allowedRoutes` and a policy check, so conflicts can't happen.

---

### Q23. ingress-nginx is retired and AKS managed NGINX patches ended on 2026-11-30. How do you migrate CloudCart?

**Short answer:** Treat it as a security deadline that has **already passed**. Upstream **ingress-nginx** stopped getting releases and CVE fixes after **March 2026**, and the AKS **app routing add-on's managed NGINX** was patched only until **2026-11-30**. The AKS successor is **app routing Gateway API on Istio** (`--enable-app-routing-istio`) with **managed Gateway API CRDs** (`--enable-gateway-api`), both GA since AKS release **v20260428**. Migrate in parallel, not in place: stand up the Gateway beside NGINX, translate Ingresses to HTTPRoutes (the `ingress2gateway` tool gives a first draft), replace annotations with standard features or implementation policies, test with a header or hostname, then shift traffic at the edge and remove NGINX.

**Full answer:**

**CloudCart's month-4 position:** 41 Ingress objects on the managed NGINX from the app routing add-on, 23 distinct annotations (rewrites, timeouts, body size, CORS, a canary weight, and raw `configuration-snippet` on six Ingresses), and Azure Front Door in front sending traffic to the NGINX internal load balancer.

```mermaid
flowchart LR
  AFD["Azure Front Door"] -->|"week 1, 100 percent"| NG["Managed NGINX<br/>Ingress, legacy"]
  AFD -->|"week 2 to 4, shifting"| GW["Gateway API on Istio<br/>app routing"]
  NG --> SV["Services basket-api,<br/>catalog-api, checkout-api"]
  GW --> SV
```

The plan Sarita ran:

| Week | Step | Detail |
|---|---|---|
| 1 | Enable the successor beside NGINX | `az aks update ... --enable-gateway-api --enable-app-routing-istio` (shape only; check the current docs for flags) |
| 1 | Inventory annotations | `kubectl get ingress -A -o json` and list every annotation in use |
| 2–4 | Translate | `ingress2gateway` for a first draft, then hand review: rewrites become `URLRewrite` filters, timeouts become `timeouts`, canary weights become `backendRefs` weights, CORS uses the v1.5 CORS filter where supported |
| 2 | Parallel Gateway | Its own internal LoadBalancer IP; NGINX keeps serving |
| 2 | Test | A Front Door rule sends traffic with a test header, or a test hostname, to the Gateway |
| 3 | Shift | Front Door origin weights: 10%, 50%, 100% per hostname, watching 5xx and latency |
| 5 | Remove | Delete Ingresses, disable NGINX in app routing, remove its load balancer |

```bash
# Draft translation, reviewed by a human before commit (check the current ingress2gateway version and flags)
ingress2gateway print --providers ingress-nginx --all-namespaces > gateway-draft.yaml

# Which annotations do we really use?
kubectl get ingress -A -o json \
  | jq -r '.items[].metadata.annotations // {} | keys[]' | sort | uniq -c | sort -rn
```

**Annotation gaps:** some NGINX annotations have no standard equivalent (custom snippets, rate limiting, some auth hooks). Each needs a decision: an Istio policy resource, moving the job to Front Door or APIM (WAF, rate limits, auth) where it arguably belonged, or dropping it. CloudCart found that the six Ingresses with `configuration-snippet` were the riskiest thing in the cluster: arbitrary NGINX config that any namespace could inject.

> 🔗 **Deep dive:** [Chapter 5](#k8s-ingress-gateway) has the full migration with YAML. The edge in front of the cluster (Front Door, WAF and how to stop people bypassing it) is [Azure Q48](#az-interview-tier3/h-q48-design-the-edge-for-aethercorp-s-customer-portal-azure-front-door-application-gateway-and-aks-where-does-the-waf-go-and-how-do-you-stop-people-bypassing-front-door).

**What great candidates add:**
- The cost of running unpatched NGINX isn't hypothetical: ingress-nginx has had serious CVEs (the 2025 "IngressNightmare" admission-controller issues are the famous ones). An unpatched edge component is the first thing a pen tester tries.
- Self-managing upstream NGINX via Helm doesn't solve it: upstream is retired too. Alternatives are Gateway API implementations (app routing on Istio, AGC, Envoy Gateway, Cilium's Gateway, others).

**Red flags:**
- "Ingress still works, so we'll leave it."
- A big-bang cut-over at the DNS level on a Friday.
- Translating annotations without reading them.

**Interviewer follow-up:** *At 3 a.m., after shifting 50% to the Gateway, uploads to `/api/catalog/images` fail with 413 on the new path only. What happened?*

**Answer:** A request body size limit. NGINX had `proxy-body-size: 20m` as an annotation; the new proxy has its own default limit, and the annotation wasn't translated because there's no standard field. Tonight, shift that hostname's weight back to NGINX in Front Door (seconds, no deploy). Then set the body-size limit through the implementation's policy resource for that route, retest with a real upload, and add "body size, timeouts, buffering" to the migration checklist for every route.

**Interviewer follow-up:** *The CTO asks why you can't just keep NGINX a few more months. What do you say?*

**Answer:** Mahesh gets a risk statement, not a lecture: "Our internet-facing proxy no longer gets security patches, upstream since March and on AKS since 30 November. Any new CVE stays open until we finish. The migration is five weeks with no downtime, because we run both paths and move traffic at Front Door. Until then, the compensating controls are the Front Door WAF in prevention mode and blocking direct access to the NGINX load balancer." That's a decision he can make, with the cost of delay stated.

---

### Q24. When would you choose Application Gateway for Containers over app routing Gateway API on Istio?

**Short answer:** **Application Gateway for Containers (AGC)** is an **Azure-managed L7 load balancer outside the cluster**, driven from Kubernetes by the **ALB Controller** through Gateway API (or Ingress). The data plane isn't in your nodes, it scales independently, supports traffic splitting and mTLS to backends, and its **WAF went GA in November 2025** (DRS 2.1). **App routing Gateway API on Istio** runs the proxy **inside the cluster** as an AKS-managed add-on. Choose AGC when you want an Azure-managed edge with WAF close to the cluster, no proxy pods to size and Azure-native operations. Choose app routing on Istio when you want the simplest in-cluster default, lower fixed cost and a path to Istio features. CloudCart chose app routing on Istio for `gw-public`, behind **Front Door Premium's WAF**, and for `gw-internal`, and AGC with its own WAF for `gw-partners`, the partner API that partners call directly without Front Door.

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
| Mesh features | A path to Istio (mTLS, policies) if you want it | None; it's an edge |
| Cost shape | Node capacity for proxy pods | An Azure resource with its own billing; check current pricing |
| CloudCart | Chosen for `gw-public` and `gw-internal` | Chosen for `gw-partners`, with the AGC WAF |

**How AGC learns about pods:** the ALB Controller watches Gateway API resources and EndpointSlices and pushes configuration to AGC, which sends traffic **straight to pod IPs**. That's one hop fewer than "Load Balancer, then proxy pods, then app pods", which also changes the termination race on rollouts (Tier 3).

**What great candidates add:**
- With either option, Front Door at the global edge stays valuable for multi-region failover and caching. Don't pay for two WAFs on the same path unless a compliance boundary needs it.
- AGC's WAF supports **DRS 2.1** and no HTTP DDoS ruleset at GA; check the current docs before promising rule parity with Front Door's WAF.
- The choice is reversible because both speak **Gateway API**: routes stay the same, only the `gatewayClassName` and Gateway change. That's the portability argument for Gateway API in one sentence.

**Red flags:**
- "AGC is just Application Gateway with a new name" (it's a different product with a different control model; the old Application Gateway Ingress Controller is the legacy path).
- Running both an in-cluster WAF and two Azure WAFs on one path "for safety".
- Choosing on the basis of feature lists without load-testing p99 latency.

**Interviewer follow-up:** *At 3 a.m. AGC returns 502 for `checkout` right after a rollout, while the in-cluster Gateway path doesn't. What's different?*

**Answer:** AGC targets pod IPs directly, so it depends on how fast the ALB Controller sees EndpointSlice changes and pushes them, and on the pods' shutdown behaviour. If old pods exit immediately on SIGTERM, AGC may still send to them for a few seconds. The fix is the same as the classic race: a `preStop` delay and readiness flipping to failing before shutdown, so the pod keeps serving while it's removed. Check the ALB Controller logs for configuration push delays, and the AGC backend health metrics.

**Interviewer follow-up:** *Shekhar wants a WAF in front of `checkout`. Front Door already has one. Do you add AGC's WAF?*

**Answer:** Only if something can reach `checkout` without going through Front Door, or a compliance zone requires a regional WAF. First, prove the bypass is closed: the origin accepts only Front Door's traffic (Private Link origin or the `X-Azure-FDID` header check plus service tags). If it's closed, one WAF in prevention mode with tuned rules is better than two with overlapping false positives.

---

### Q25. How does cert-manager work, and how do you make sure a certificate never expires in production again?

**Short answer:** **cert-manager** is a Kubernetes controller that **issues and renews certificates** and stores them as **TLS Secrets** that Gateways read. You declare an **Issuer** or **ClusterIssuer** (ACME such as Let's Encrypt, a private CA, or Key Vault through another integration) and a **Certificate** (names, duration, which Secret to write). For ACME, it proves domain control with an **HTTP-01** or **DNS-01** challenge; DNS-01 with **Azure DNS** and **Workload ID** supports wildcards and needs no inbound traffic. It renews automatically, by default when two-thirds of the lifetime has passed. Expiry outages now come from **renewal failing silently**, so you **alert on certificate expiry and on `Ready=False`**, not just trust automation.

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

**CloudCart's month-4 outage:** the `api.cloudcart.example` certificate had been bought by hand a year earlier by a contractor and uploaded as a TLS Secret for one Ingress. The renewal reminders went to the contractor's mailbox, disabled when they left. It expired at midnight going into a Saturday. The web shop, on a different auto-renewed certificate, kept working; the mobile apps failed with TLS errors. Indira was paged at 07:42, and mobile traffic recovered at 10:22 after a new certificate was bought and uploaded by hand: about 7.5 hours of partial outage, with an illustrative £60,000 of lost and delayed orders. No one was careless; the system depended on memory.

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
| Every public certificate is a `Certificate` object in Git | No hand-uploaded TLS Secrets |
| Alert on expiry under 14 days, from cert-manager metrics or an external probe | Catches silent renewal failure |
| Alert on any `Certificate` with `Ready=False` for over an hour | Catches DNS permission or rate-limit problems early |
| Synthetic check from outside that reads the served certificate's expiry | Catches the case where the Secret renewed but the proxy didn't reload |
| DNS-01 identity scoped to the one DNS zone, `DNS Zone Contributor` | Least privilege |
| A staging issuer for tests | Avoids ACME production rate limits |

**What great candidates add:**
- Certificate lifetimes across the public web are getting **shorter** over the next few years, so manual renewal goes from "risky" to "impossible". Check the current CA/Browser Forum schedule.
- If the certificate must live in **Key Vault** (shared with Front Door or other services), use Key Vault as the source of truth and sync it into the cluster with the CSI driver or Front Door's own managed certificates, rather than two systems issuing for one name.

**Red flags:**
- "Let's Encrypt renews automatically, so we don't monitor."
- One shared wildcard private key copied into every namespace and cluster.
- A DNS-01 identity with Contributor on the subscription.

**Interviewer follow-up:** *At 3 a.m. the site shows an expired certificate, but `kubectl get certificate` says `Ready=True` and the Secret holds a fresh one. Why?*

**Answer:** The serving proxy didn't pick up the new Secret, or traffic isn't reaching the proxy you think. Check what's really served with `openssl s_client -connect shop.cloudcart.example:443 -servername shop.cloudcart.example`, then compare its serial with the Secret's. Common causes: Front Door is serving its **own** copy of the certificate (uploaded by hand, or from Key Vault on a different rotation); a second, forgotten Gateway or load balancer still answers for that name; or the proxy needs a restart to reload. The synthetic external expiry check exists for exactly this case.

**Interviewer follow-up:** *A `Certificate` has been stuck with a pending challenge for three hours. What do you check?*

**Answer:** `kubectl describe certificaterequest`, `order` and `challenge` in that order; the challenge's status says what failed. For DNS-01: the cert-manager identity lacks permission on the zone, the federated credential's subject doesn't match cert-manager's service account, or the TXT record lands in the wrong zone (a delegated subdomain). For HTTP-01: the challenge path isn't routed through the Gateway. Also check ACME rate limits if someone has been retrying in a loop.

---

## Identity and secrets

### Q26. How does Workload ID work? Walk through the token exchange.

**Short answer:** **Microsoft Entra Workload ID** lets a pod get Entra tokens **without any secret**. The cluster runs an **OIDC issuer**. The kubelet projects a short-lived, **signed Kubernetes service account token** into the pod, with audience `api://AzureADTokenExchange`. A user-assigned managed identity (or app registration) has a **federated identity credential** that trusts exactly that issuer and that **subject**, `system:serviceaccount:<namespace>:<name>`. The Azure Identity SDK sends the projected token to Entra as a **client assertion**; Entra fetches the cluster's public keys from the issuer, verifies the signature, issuer, subject and audience, and returns an **Entra access token** for the identity. A mutating webhook wires it up: pods labelled `azure.workload.identity/use: "true"` get the env vars and the token volume. It's been GA since 2023 and replaces the deprecated pod-managed identity.

**Full answer:**

The analogy: the cluster is a **trusted employer** that issues staff badges. Entra is a **partner building** that has agreed, in writing, "we accept badges from this employer, for this named person, for this purpose". The badge never leaves the employer's control for long (it expires within the hour), and there's no master key anywhere to steal.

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

The set-up, end to end:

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

**Why this replaced pod-managed identity:** the old approach intercepted calls to **IMDS** from pods, which was fragile and meant pods could reach the node's IMDS at all. Pod-managed identity's open-source project was deprecated in 2022 and archived in 2023; migrate anything still using it. Workload ID uses no IMDS, which also lets you **block** IMDS from pods (Q28).

> 🔗 **Deep dive:** federation as a general mechanism is [Security: workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) and [Security Q31](#sec-interview-tier2/h-q31-what-is-workload-identity-federation-and-how-does-it-remove-secrets-from-github-actions-and-aks). The AKS-specific code is [Security: AKS Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod).

**What great candidates add:**
- The trust is **namespace + service account name**. Anyone who can create pods using `basket-api`'s service account in `basket` **is** `id-basket-api-prod`. Protect it with RBAC on pod creation, not just on the identity.
- One identity per workload, not one per cluster: a shared "aks-apps" identity with broad roles recreates the shared-secret problem with extra steps.
- Federated credentials per identity are limited (check the current docs for the number), which matters when one identity trusts many clusters; use one credential per cluster issuer.

**Red flags:**
- "The pod uses the node's managed identity" (the kubelet identity is for pulling images, not for apps).
- A client secret in a Kubernetes Secret "for the SDK".
- Thinking the projected token is an Entra token.

**Interviewer follow-up:** *At 3 a.m., after moving `basket-api` to a new namespace `basket-v2`, it gets `AADSTS70021: No matching federated identity record found`. Fix?*

**Answer:** The subject changed. The federated credential trusts `system:serviceaccount:basket:basket-api`; the pod now presents `system:serviceaccount:basket-v2:basket-api`. Add a federated credential for the new subject (or update the existing one) and the next token request succeeds within a minute or two. The same error appears after rebuilding a cluster, because the **issuer URL** changes. That's why the issuer and subject are outputs of the cluster's IaC, and the federated credentials are created by the same pipeline.

**Interviewer follow-up:** *Workload ID works in one pod but the same code fails in a Job in the same namespace. Why?*

**Answer:** The Job's pod template is missing the `azure.workload.identity/use: "true"` label or `serviceAccountName`, so the webhook didn't inject the env vars and token, and `DefaultAzureCredential` fell through to other credentials and failed. `kubectl get pod <job-pod> -o yaml` shows whether `AZURE_FEDERATED_TOKEN_FILE` is present. Fix the template, and in production code use `WorkloadIdentityCredential` (or a chain without developer credentials) so failures are explicit.

---

### Q27. How does the Key Vault CSI driver work, and what actually happens on rotation?

**Short answer:** The **Secrets Store CSI driver** with the **Azure Key Vault provider** (the `azure-keyvault-secrets-provider` add-on) mounts Key Vault secrets, keys and certificates as **files in a tmpfs volume** when the pod starts, authenticating with **Workload ID**. A **`SecretProviderClass`** says which objects to fetch. Optionally it also **syncs** them into a Kubernetes Secret (`secretObjects`), which you need for env vars or a Gateway's TLS reference. With `--enable-secret-rotation`, the driver **polls** Key Vault (default every **2 minutes**) and updates the **mounted files** and synced Secrets. It doesn't restart pods and can't change **env vars** in running containers, so the app must re-read files, or you restart on change.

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
| ≤ T+2 min | Driver's poll sees the new version, rewrites `/mnt/secrets/payment-provider-api-key` in every mounted pod, updates the synced Secret |
| Same | **Env vars in running containers: unchanged.** Apps that read the value once at startup: unchanged |
| Later | New pods start with the new value |

So a safe rotation needs **two valid credentials** for a while: create the new credential, let it propagate, restart or reload consumers, **then** disable the old one. CloudCart's month-5 rule: apps read secrets from files through a provider that reloads on change (.NET's `AddKeyPerFile` configuration with `reloadOnChange`), and SQL moves to Entra auth so no password rotation is needed at all.

> 🔗 **Deep dive:** [Chapter 6](#k8s-secrets-config) is the full move from base64 Secrets to Key Vault, and the Key Vault side (RBAC, purge protection) is [Security Q32](#sec-interview-tier2/h-q32-key-vault-azure-rbac-or-access-policies-what-changed-recently).

**What great candidates add:**
- The synced Kubernetes Secret exists **only while at least one pod mounts the volume**. Delete the last pod and the synced Secret goes too, which surprises people using it for TLS.
- If Key Vault is unreachable at pod start (Private Endpoint DNS wrong, firewall), the pod stays in `ContainerCreating` with a mount error. Secrets are a **startup dependency**, so Key Vault availability matters to your deploys.
- Alternatives: **External Secrets Operator** syncs Key Vault into Kubernetes Secrets without a volume; it suits tools that only read Secrets. Choose one pattern per platform.

**Red flags:**
- "Rotation is automatic, so we rotate in place and disable the old value straight away."
- Syncing everything to Kubernetes Secrets and then using env vars, which loses most of the benefit.
- One Key Vault identity shared by every workload.

**Interviewer follow-up:** *At 3 a.m. new `checkout-api` pods are stuck in `ContainerCreating` with "failed to mount secrets store objects". Old pods are fine. What happened?*

**Answer:** New pods must fetch at start; old ones already have files. `kubectl describe pod` gives the provider error. Common causes: the secret was **renamed or deleted** in Key Vault (the old pods hold a cached copy), the identity lost its role, Key Vault's network rules or Private Endpoint DNS changed, or Key Vault is throttling a mass restart. Fix the cause; meanwhile, don't restart the healthy old pods, because they'd hit the same failure.

**Interviewer follow-up:** *Rotation is on, but the Gateway still serves the old TLS certificate a day later. Why?*

**Answer:** The certificate reaches the Gateway through a **synced Kubernetes Secret**, and either nothing mounts the volume any more (so sync stopped), or the proxy doesn't hot-reload that Secret. Check the synced Secret's content against Key Vault's current version. Keep a small "sync" pod mounting the TLS objects, or let cert-manager or the Gateway implementation own TLS certificates directly.

---

## Isolation and access

### Q28. Network policies: what's the default, and how do you roll out default-deny without an outage?

**Short answer:** By default Kubernetes networking is **flat: every pod can reach every pod**, in every namespace, plus whatever the node can reach, including the **Instance Metadata Service (IMDS)** at 169.254.169.254. A **NetworkPolicy** selects pods and lists the ingress and egress traffic **allowed**; once any policy selects a pod for a direction, everything else in that direction is denied. Policies need an **enforcing engine**: on AKS, **Cilium** (with Azure CNI Powered by Cilium) or Calico; Azure NPM on Linux retires on **2028-09-30**. Roll out default-deny **namespace by namespace**: observe flows first, write allow rules (always including **DNS**), apply in a test namespace, then enforce.

**Full answer:**

**Shekhar's month-7 pen test:** the testers started with a shell in `image-resizer`, a `catalog` worker that parses untrusted supplier photos, as if a library bug had been exploited. From there they could reach `checkout-api`'s admin port, a Redis with no password in the `platform` namespace, and IMDS, which handed out a token for the kubelet identity. Nobody had made a mistake: the cluster was simply running with the defaults.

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

The baseline CloudCart applies to every app namespace:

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

Egress to Azure services (Private Endpoints in the VNet) uses `ipBlock` rules for the private endpoint subnet. With **ACNS** on Cilium, egress can use **FQDN** rules (`api.payments.example`) instead of IPs. IMDS stays **blocked**: Workload ID doesn't need it.

**The rollout without an outage:**

1. **Observe**: flow logs (Cilium Hubble through ACNS, or VNet flow logs) for two weeks to see who actually talks to whom.
2. **Write** allow policies from the observed flows, reviewed by each squad.
3. **Apply allows first**, then default-deny, in `loyalty` (lowest risk), watching drops.
4. **Namespace by namespace**, `checkout` last, with a rollback that deletes `default-deny` only.

> 🔗 **Deep dive:** segmentation as a Zero Trust control is [Security: NSGs, ASGs and segmentation](#sec-zero-trust/h-nsgs-asgs-and-segmentation), and the IMDS attack is [Security Q36](#sec-interview-tier2/h-q36-what-is-ssrf-and-why-is-the-azure-instance-metadata-service-the-classic-target).

**What great candidates add:**
- NetworkPolicies are **L3/L4** and **additive**: there's no "deny" rule in the core API, only "allow". Cilium's own policies and ACNS add L7 and FQDN rules.
- `namespaceSelector` and `podSelector` in the **same** `from` item mean AND; in **separate** items, OR. That one indentation mistake opens or closes whole namespaces.

**Red flags:**
- Writing policies without an enforcing engine and believing they work.
- Default-deny without a DNS allow.
- Policies by IP for in-cluster pods.

**Interviewer follow-up:** *At 3 a.m., just after default-deny went live in `checkout`, every request to the payment provider times out. Internal calls are fine. What's missing?*

**Answer:** Egress to the internet. The policies allow DNS and in-cluster traffic, but nothing permits egress to the payment provider (via the hub firewall). Tonight, apply an egress allow for the firewall's subnet on 443 from `checkout-api` (or with ACNS, an FQDN rule for the provider's host), or roll back the `default-deny` policy in that namespace only. Afterwards, check why observation missed it: the payment calls may be rare, such as nightly settlement, which is why two weeks of flows beats two days.

**Interviewer follow-up:** *How do you prove to Shekhar that `loyalty` can't reach `checkout-api`?*

**Answer:** Test it, don't argue it: run a throwaway pod in `loyalty` and `curl` `checkout-api.checkout:80`, which must time out; show the drop in flow logs. Then turn that into a **continuous test**: a scheduled job that attempts the forbidden connections and alerts if any succeed. Policies drift, and a test is evidence an auditor accepts.

---

### Q29. What is Pod Security Admission, and how do you move a cluster from privileged to restricted?

**Short answer:** **Pod Security Admission (PSA)** is the built-in admission controller (GA since 1.25) that checks pods against the **Pod Security Standards**: **privileged** (anything goes), **baseline** (blocks known privilege escalations: privileged containers, host namespaces, `hostPath`, dangerous capabilities) and **restricted** (baseline plus non-root, all capabilities dropped, no privilege escalation, a seccomp profile). You set it per **namespace** with labels, in three **modes**: `enforce` (reject), `audit` (log) and `warn` (tell the user). Migrate by turning on `warn` and `audit` at `restricted` everywhere first, fixing the workloads, then enforcing namespace by namespace. Azure Policy for AKS (Gatekeeper-based) adds rules PSA doesn't cover, such as allowed registries and required labels.

**Full answer:**

```mermaid
flowchart LR
  P["privileged<br/>no checks"] --> B["baseline<br/>no host access,<br/>no privileged"]
  B --> R["restricted<br/>non-root, drop ALL,<br/>seccomp, no escalation"]
```

| Level | What it allows | CloudCart namespaces |
|---|---|---|
| privileged | Everything | `platform` agents that genuinely need host access (and only those) |
| baseline | No privileged, no host namespaces, no `hostPath`, limited capabilities | Transitional |
| restricted | Non-root, `allowPrivilegeEscalation: false`, drop `ALL`, `seccompProfile: RuntimeDefault` | `basket`, `catalog`, `checkout`, `loyalty` |

**Shekhar's month-7 finding:** 23 of about 140 workloads ran as root, and 4 were privileged, among them a vendor log-shipper DaemonSet with the node's root filesystem mounted, a debug tool someone left behind, and a Node.js service that had `privileged: true` copied from a Stack Overflow answer about file permissions. Any privileged one was a route from the container to the node.

The restricted-ready `securityContext` every CloudCart chart now ships:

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

The server-side dry run prints a warning for every running pod that would violate the level, which is your fix list.

**What great candidates add:**
- PSA checks **pods**, so a Deployment is accepted and its pods are rejected; the error is on the ReplicaSet (see [Tier 1, Q16](#k8s-interview-tier1)). Use `warn` so developers see it on `kubectl apply`.
- Pin the version with `pod-security.kubernetes.io/enforce-version` if you need stable behaviour across upgrades; `latest` follows the cluster.
- PSA has no exceptions per pod. For the odd case, use a separate namespace with a lower level, or a policy engine with fine-grained exemptions.

**Red flags:**
- "We use PodSecurityPolicy" (removed in 1.25).
- Enforcing `restricted` cluster-wide on a Friday.
- Granting `privileged` to a namespace because one pod needs one capability.

**Interviewer follow-up:** *At 3 a.m. a GitOps sync deploys a new `loyalty` release, sync says healthy, but there are zero new pods. PSA went to `enforce` yesterday. What do you check?*

**Answer:** `kubectl describe rs -n loyalty` for the newest ReplicaSet: `FailedCreate` with "violates PodSecurity restricted" and the exact field (often `runAsNonRoot` because the new image's Dockerfile dropped its `USER` line, or a new init container without a `securityContext`). Tonight: roll back to the previous version in Git. Tomorrow: CI that runs a server-side dry-run of the rendered manifests against a restricted namespace, so this fails in the pull request, and a GitOps health check that waits for rollout completion.

**Interviewer follow-up:** *A vendor's agent needs `hostPath` and `NET_ADMIN`. How do you allow it without weakening everything?*

**Answer:** Its own namespace, `platform-agents`, at `privileged`, with tight RBAC so only the platform team can deploy there; a policy that only allows that vendor's signed image in that namespace; and a review of exactly which host paths it mounts. The app namespaces stay `restricted`. One exception, fenced in, documented and reviewed, rather than a lowered bar for all.

---

### Q30. How do you integrate Kubernetes RBAC with Microsoft Entra ID, and what did "everyone has cluster-admin" really mean?

**Short answer:** Enable **AKS-managed Entra integration**, so `kubectl` users sign in with Entra (via **kubelogin**), and **disable local accounts**, so the static admin kubeconfig from `az aks get-credentials --admin` stops working. Then choose how authorisation works: **Kubernetes RBAC with Entra groups** (Roles and RoleBindings that name Entra group object IDs) or **Azure RBAC for Kubernetes authorization** (Azure role assignments such as "Azure Kubernetes Service RBAC Writer" at cluster or namespace scope, managed like any other Azure permission). Either way: groups, not people; namespace-scoped roles for squads; **cluster-admin only through PIM**, just-in-time; and GitOps as the normal write path, so humans rarely need write access at all.

**Full answer:**

**Shekhar's month-7 finding:** the Entra group `sg-cloudcart-engineers`, all 40 engineers, was bound to `cluster-admin`, and local accounts were still enabled, so eleven laptops held a kubeconfig from `az aks get-credentials --admin`, which hands out the **local cluster-admin** certificate. That certificate isn't tied to a person, can't be revoked per user, doesn't show who did what in the audit logs (everyone is "clusterAdmin"), and kept working for people who had left the company.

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
| Custom fine-grained roles | Easy, any Kubernetes verbs and resources | Built-in roles, or Azure custom roles with Kubernetes data actions |
| Audit and access reviews | Cluster audit log | Azure activity, plus Entra access reviews |
| CloudCart | Namespace roles for squads | Cluster-level and break-glass through PIM |

CloudCart's model:

| Who | Access | How |
|---|---|---|
| Squad developers | Read in their namespace; `pods/log`, `pods/portforward` | Entra group bound to a namespaced Role |
| Squad leads | The above plus `rollout restart` | Separate group |
| Platform team | Cluster read; write through GitOps only | Entra group |
| On-call (Indira's rota) | Namespace admin, just-in-time for 4 hours | PIM-eligible group |
| Break-glass | Cluster admin | PIM with approval, alert on activation |
| CI and GitOps | Its own identity, scoped | Workload ID, never a human account |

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

> 🔗 **Deep dive:** Azure RBAC and PIM in general are [Azure: RBAC in one page](#az-governance-policy/h-rbac-in-one-page) and [Azure: PIM](#az-governance-policy/h-pim-owner-on-request-not-on-payroll). The full AKS security model is [Chapter 8](#k8s-security).

**What great candidates add:**
- Some permissions are **escalation paths**: `create pods` (mount any Secret, use any service account), `impersonate`, `bind` and `escalate` on roles, and `nodes/proxy`. Review them like admin rights.
- The built-in `view` role deliberately excludes Secrets; `edit` includes them. Know which you're binding.

**Red flags:**
- `--admin` credentials in CI pipelines.
- Binding individuals instead of groups.
- "We can't remove cluster-admin; developers need to debug." (They need logs, events and port-forward, which a namespaced role gives.)

**Interviewer follow-up:** *At 3 a.m. during an incident, Indira can't `exec` into a `checkout` pod: Forbidden. The incident is live. What's the right move?*

**Answer:** The designed path: activate her PIM-eligible on-call role for `checkout`, which takes a minute and is logged, and continue. If PIM itself is the broken thing (Entra outage), use the documented break-glass, which pages security on use. What you don't do is hand out `--admin` credentials or turn local accounts back on in a panic: that's how month 7's findings come back. Afterwards, check whether `exec` was even needed; ephemeral debug containers and logs often are enough.

**Interviewer follow-up:** *A developer left last week. How do you know they can't still reach the cluster?*

**Answer:** With Entra integration and local accounts disabled, access follows their Entra account: disabled account, no token, no access, and group removals apply on the next token. Check that no static credentials exist: no `--admin` kubeconfig (local accounts disabled), no long-lived service account tokens they created (search Secrets of type `kubernetes.io/service-account-token`), and no personal identity in CI. Before month 7, the honest answer was "we can't know", because the shared admin certificate couldn't be revoked without rotating the cluster's certificates.

---

## Scaling pods, nodes and events

### Q31. HPA vs KEDA vs VPA: what does each scale, and when do they fight?

**Short answer:** The **HPA** changes the **number of replicas** from metrics: CPU and memory utilisation against **requests**, or custom and external metrics. **KEDA** feeds the HPA **event-source metrics** (Service Bus queue length, Kafka lag, Prometheus queries, cron) and adds **scale to and from zero**; it creates and manages an HPA for you. The **VPA** changes **requests and limits** per pod from observed usage. They fight when **VPA and HPA act on the same CPU or memory signal**: VPA raises requests, utilisation drops, HPA scales in, usage per pod rises, VPA raises again. Use HPA or KEDA for replicas, and VPA in **recommendation mode** (or for workloads the HPA doesn't scale) to right-size requests. On AKS 1.37, the KEDA add-on is **2.20.2** and the VPA add-on is **1.7.1**.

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
| Best signal | CPU for CPU-bound APIs | Backlog for consumers | Long-run usage |
| Scale to zero | No | Yes | n/a |
| Reaction speed | Tens of seconds, plus pod start | Polling interval plus pod start | Slow by design |
| CloudCart | `catalog-api`, `basket-api` | `order-worker` on the `orders` queue | Recommendations for every service |

**CloudCart's month-8 flash sale, the Big Basket Weekend:** `order-worker` had no autoscaler at all, just ten fixed replicas waiting on slow payment calls, so the `orders` queue grew to 30,000 messages. An HPA on **CPU** wouldn't have saved it: the workers were waiting on I/O, so CPU stayed low. Customers got "order received" e-mails, then nothing for 47 minutes. The fix was to scale on **the thing that matters, the backlog**, with KEDA (Q32), and to tune the HPA's `behavior` for the APIs: fast scale-out, slow scale-in.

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

> 🔗 **Deep dive:** the golden rule for the HPA `behavior` block is in [System Design: AKS HPA behaviour](#sd-scaling/h-aks-the-hpa-behavior-block-is-where-the-golden-rule-lives); autoscaling theory is [System Design: autoscaling](#sd-scaling/h-autoscaling-a-thermostat-for-servers). [Chapter 9](#k8s-autoscaling) is the full flash-sale story.

**What great candidates add:**
- HPA utilisation is **usage ÷ request**. Wrong requests mean wrong scaling: an inflated request makes 30% look idle.
- VPA in `Auto` or `Recreate` mode restarts pods to apply new requests; with in-place resize (GA in 1.35) newer VPA versions can update without a restart. Check the current VPA docs for the mode names on your version.
- Pod scaling only works if there are **nodes** to put pods on: HPA and KEDA are half the story; Q33 is the other half.

**Red flags:**
- VPA `Auto` and HPA on CPU for the same Deployment.
- Scaling queue consumers on CPU.
- No `minReplicas` above 1 for a customer-facing API.

**Interviewer follow-up:** *At 3 a.m. `catalog-api` flaps between 6 and 30 replicas every few minutes. What's going on?*

**Answer:** A feedback loop, usually short stabilisation on scale-down plus a metric that reacts to the scaling itself: new pods start cold, are slow, and are counted at high CPU, then cool down and trigger scale-in. Check `kubectl describe hpa` for the events and the metric values over time. Fix: a 5-minute scale-down stabilisation window, a startup probe so cold pods don't take traffic early, and CPU requests set from real usage. If VPA is also active on CPU for that Deployment, switch it to recommendation-only.

**Interviewer follow-up:** *The HPA says `<unknown>` for its CPU target. Why?*

**Answer:** The HPA can't compute utilisation: either the metrics pipeline (metrics-server) isn't returning data for those pods, or a container in the pod has **no CPU request**, so utilisation can't be calculated. `kubectl describe hpa` shows the exact error. A sidecar without requests is the common culprit.

---

### Q32. Design KEDA scaling for CloudCart's `order-worker`: 0 to 500 pods on Service Bus queue depth.

**Short answer:** A **`ScaledObject`** targeting the `order-worker` Deployment with an **`azure-servicebus`** trigger on the `orders` queue, a `messageCount` target per replica, **`minReplicaCount: 0`** (or 1 for latency), **`maxReplicaCount: 500`**, and a **`TriggerAuthentication`** using **Workload ID** (`podIdentity.provider: azure-workload`), so KEDA reads the queue without a connection string. Then design for the **ceilings**: Service Bus throughput and concurrent connections, the **database** behind the workers, node capacity (NAP, Q33) and **graceful scale-in** so pods finish their messages.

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

**The arithmetic CloudCart did first** (illustrative numbers):

| Quantity | Value |
|---|---|
| One tuned worker processes (prefetch 20, 8 concurrent calls) | \~40 messages a second |
| Payment provider burst ceiling | \~20,000 calls a second |
| Workers the payment ceiling supports | 20,000 ÷ 40 = **500** |
| SQL connections per worker | 5 pooled |
| SQL connections at 500 workers | 2,500, inside the orders database's \~3,000 limit with headroom |

Those last lines set the real limit: CloudCart capped `maxReplicaCount` at **500**, derived from the payment and database ceilings, and wrote the sum next to the YAML. Any higher and the fastest autoscaler in the world just moves the bottleneck to the database. At the month-9 sale the queue peaked at 9,000 messages.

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

> 🔗 **Deep dive:** KEDA's model and its ceilings are in [Messaging: KEDA, a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) and [Messaging: KEDA on AKS with workload identity](#messaging-dapr-keda/h-9-keda-on-aks-with-workload-identity). Graceful scale-in is [Messaging: cold starts and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in).

**What great candidates add:**
- Scale-in kills workers mid-message. Use **peek-lock**, a `terminationGracePeriodSeconds` longer than the longest message, and stop receiving on SIGTERM. Or use a KEDA **ScaledJob** for long, independent tasks.
- Scale from zero adds the polling interval **plus** pod start **plus** maybe a new node. If the first order must be fast, `minReplicaCount: 1`.
- KEDA pod identity support was removed in 2.15; Workload ID is the supported Azure path.

**Red flags:**
- A Service Bus connection string with `Manage` rights in a Kubernetes Secret for KEDA.
- `maxReplicaCount` chosen without looking at the database.
- Scaling on CPU for a queue consumer.

**Interviewer follow-up:** *At 3 a.m. the `orders` queue has 20,000 messages and `order-worker` is still at 0 replicas. What do you check?*

**Answer:** `kubectl describe scaledobject order-worker -n checkout` and the KEDA operator logs. The usual causes: KEDA can't authenticate (the federated credential subject must match **KEDA's operator service account**, not the worker's, a classic mistake), the identity lacks the right Service Bus role, the queue or namespace name changed, or the ScaledObject is paused by an annotation. Tonight, `kubectl scale deploy/order-worker --replicas=20` drains the backlog while you fix KEDA (KEDA will take over again once healthy).

**Interviewer follow-up:** *Messages are being processed twice after big scale-ins. Why?*

**Answer:** Workers are killed after receiving but before completing messages, so the lock expires and Service Bus redelivers. Fix the shutdown (stop receiving on SIGTERM, finish in-flight work within the grace period) and make the handler **idempotent**, keyed on the order ID, because at-least-once delivery means duplicates will happen anyway.

---

### Q33. Cluster autoscaler vs Node Auto Provisioning: what's the difference?

**Short answer:** The **cluster autoscaler** scales **existing node pools** (VM scale sets) up and down between min and max counts when pods are Pending or nodes are underused; you pre-define every pool's VM size. **Node Auto Provisioning (NAP)**, GA since **2025-07-17** and based on **Karpenter**, looks at Pending pods' requirements (CPU, memory, architecture, zone, GPU, spot) and **creates right-sized nodes** from a set of allowed VM families, then **consolidates** by replacing under-used nodes with cheaper ones. NAP is the default in AKS Automatic. It doesn't support **Windows** node pools or **IPv6**. CloudCart uses NAP for `apps` and `batch` capacity and a fixed `system` pool.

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
| VM size | Fixed per pool | Picked per need, within allowed families |
| Bin-packing | Limited | Active consolidation |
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

**Speed:** a new node, from either scaler, takes minutes: VM create, boot, join, then image pulls. For the month-8 flash sale, CloudCart added **overprovisioning**: a low-priority placeholder Deployment that reserves spare capacity; real pods preempt it instantly and NAP backfills behind.

**What great candidates add:**
- **Consolidation is disruption**: NAP will drain nodes to save money, so PDBs (Q34) and disruption budgets matter even when nobody is upgrading.
- Set **limits** on NodePools; an autoscaler without a ceiling turns a bug (a crash-looping Job creating pods) into a bill.
- Check the current docs for running NAP alongside the cluster autoscaler on the same cluster; don't let two scalers manage the same nodes.

**Red flags:**
- "NAP makes nodes instantly."
- No CPU limit on NodePools.
- Running Windows workloads and planning on NAP for them.

**Interviewer follow-up:** *At 3 a.m. NAP keeps creating and removing nodes every few minutes, and pods keep restarting. What's wrong?*

**Answer:** Consolidation churn: NAP sees under-used nodes, consolidates, the moved pods land on fewer nodes, a scale-out creates nodes again. Often caused by requests far below usage (so nodes look empty) or by a flapping HPA. Tonight, set `consolidationPolicy: WhenEmpty` or widen the disruption budget's schedule so consolidation only runs off-peak. Then fix requests from VPA recommendations so the packing reflects reality.

**Interviewer follow-up:** *Pods are Pending, but neither the autoscaler nor NAP adds nodes. Why?*

**Answer:** Because a new node wouldn't help: the pod tolerates no taint any NodePool sets, requires a zone or SKU not allowed, needs a PVC bound to a zone with no capacity, the NodePool's CPU **limit** is reached, or the subnet or the subscription's VM quota is exhausted. `kubectl describe pod` and the NAP events (or autoscaler status ConfigMap) say which. Quota is the one people forget: check `az vm list-usage` for the region.

---

### Q34. How do PodDisruptionBudgets work during AKS upgrades, and how can they block one?

**Short answer:** A **PodDisruptionBudget (PDB)** limits **voluntary** disruptions (drains for upgrades, consolidation, `kubectl drain`) with `minAvailable` or `maxUnavailable` for the pods it selects. The **eviction API** refuses an eviction that would break the budget, so a drain waits. An AKS upgrade adds **surge** nodes, cordons and drains old nodes one batch at a time, and respects PDBs. Two failure modes: **no PDB**, so a drain evicts every replica on a node at once; and an **impossible PDB** (`minAvailable` equal to replicas, or a single-replica app with `minAvailable: 1`), so the drain can never finish and the upgrade fails after the **drain timeout**. PDBs don't protect against **involuntary** disruptions such as node crashes.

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
| No PDB | All replicas on one node evicted together; brief outage on every upgrade |
| `minAvailable: 100%` or equal to replicas | Drain can never progress; upgrade fails at the drain timeout |
| Single replica with `minAvailable: 1` | Same; run two replicas or accept the disruption |
| Selector matches nothing (Tier 1, Q7) | Protects nothing, silently |
| Crash-looping pods counted as unhealthy | Blocks drains, unless `AlwaysAllow` |

```bash
# Upgrade settings that matter (shape only; check the current docs for defaults and flags)
az aks nodepool update -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks -n apps \
  --max-surge 33% --drain-timeout 30 --node-soak-duration 5

# Before an upgrade: any PDB that allows zero disruptions?
kubectl get pdb -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,ALLOWED:.status.disruptionsAllowed
```

> 🔗 **Deep dive:** zero-downtime cluster upgrades, blue-green clusters and Fleet Manager update runs are Tier 3 topics in [Tier 3](#k8s-interview-tier3). Upgrade cadence is in [Chapter 2](#k8s-control-plane).

**What great candidates add:**
- `ALLOWED 0` in the pre-flight check is the warning sign: fix it **before** the window.
- Spread replicas with **topology spread constraints** across zones and nodes, or a PDB just slows down a drain that empties one node holding all replicas.
- Surge needs **IPs and quota** (Q18); `max-surge` is a trade between speed and spare capacity.

**Red flags:**
- "PDBs make us highly available" (not against node crashes).
- Deleting PDBs to force upgrades through, as standard practice.
- Single-replica production services.

**Interviewer follow-up:** *At 3 a.m. an AKS node pool upgrade has been "Upgrading" for 50 minutes on one node. What do you do?*

**Answer:** Find the blocker: `kubectl get pdb -A` for `ALLOWED 0`, and `kubectl get pods -A --field-selector spec.nodeName=<node>` to see what's still there. Usually one PDB whose pods can't become Ready elsewhere (no capacity, a zonal disk) or a single-replica app. Fix the real cause (add capacity, scale the app to two), or, as a conscious decision, temporarily relax that one PDB. Then let the upgrade continue; if it already failed, rerun it, since AKS resumes on the remaining nodes.

**Interviewer follow-up:** *Why `maxUnavailable: 1` rather than `minAvailable: 5` for six replicas?*

**Answer:** Because replica counts change. With HPA scaling from 6 to 3, `minAvailable: 5` becomes impossible and blocks every drain. `maxUnavailable: 1` stays valid at any count. Use percentages for large fleets.

---

## GitOps and delivery

### Q35. GitOps with Flux vs Argo CD: how do they work, and how do you choose?

**Short answer:** Both are **pull-based** controllers in the cluster that continuously **reconcile** the live state with what's declared in Git (or an OCI registry), revert drift, and report health. **Flux v2** is a set of small controllers (source, kustomize, helm, notification, image automation) configured by CRDs such as `GitRepository`, `OCIRepository`, `Kustomization` and `HelmRelease`; it's API-first with no built-in UI, and on AKS it's a GA **cluster extension** (`microsoft.flux`). **Argo CD** is centred on the **`Application`** and **`ApplicationSet`** resources, with a strong **web UI**, multi-cluster management from one instance, sync waves and hooks; an AKS extension for Argo CD exists, but check the current docs for its GA status. Choose Flux for AKS-native, lightweight, per-cluster automation; choose Argo CD when a UI and central multi-cluster views matter to your teams.

**Full answer:**

**CloudCart's month-9 crisis:** CI pipelines and engineers' laptops ran `kubectl apply`. Production drifted from Git in 41 objects: a ConfigMap edited live during the flash sale, a laptop apply from an old branch, a CronJob nobody could trace. Rollbacks meant guessing what "the last good state" was.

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
| Model | Composable controllers and CRDs | `Application` and `ApplicationSet`, one server |
| UI | None built in (third-party options exist) | Strong built-in UI |
| Multi-cluster | One Flux per cluster, typically | One Argo CD can manage many clusters |
| Helm | `HelmRelease`, real Helm releases | Renders Helm to manifests |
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
- GitOps changes the **access model**: humans lose write access to production; the GitOps controller's identity has it. That's the real security win, and it pairs with Q30.
- `prune: true` deletes what's no longer in Git, which is powerful and dangerous. Protect namespaces and PVCs from accidental pruning.
- "Synced" isn't "healthy": configure health checks so a sync waits for rollouts to complete (see [Tier 1, Q16](#k8s-interview-tier1)).

**Red flags:**
- Pipelines that `kubectl apply` **and** a GitOps controller on the same resources.
- "GitOps means we store YAML in Git" (the reconciliation loop is the point).
- Every developer able to push straight to `main` of the platform repo.

**Interviewer follow-up:** *At 3 a.m. Indira scales `checkout-api` to 20 replicas by hand for an incident, and a minute later it's back to 6. What happened, and what should the process be?*

**Answer:** Flux reverted the drift, which is it doing its job. If the HPA owns replicas, the manifest shouldn't set `replicas` at all; then a manual scale persists until the HPA changes it. For genuine emergencies, the runbook says: suspend that Kustomization (`flux suspend kustomization apps`), make the change, then commit it to Git and resume. Suspensions alert, so nobody forgets.

**Interviewer follow-up:** *Git is down at 3 a.m. Can you still deploy a fix?*

**Answer:** The cluster keeps running the last reconciled state; nothing breaks. To deploy, either use an OCI source (manifests pushed to ACR, which CloudCart mirrors), or suspend reconciliation and apply a reviewed manifest by hand as break-glass, then commit it when Git returns. Having a second source of manifests is why OCI artifacts are worth considering.

---

### Q36. Kustomize vs Helm: what's the difference, and when do you use each?

**Short answer:** **Helm** is a **package manager and templating engine**: a chart is Go templates plus `values.yaml`, installed as a versioned **release** with install, upgrade, rollback and hooks. It's ideal for **distributing** software with many options (cert-manager, KEDA, a vendor's agent). **Kustomize** is **template-free patching**: plain YAML **bases** plus **overlays** that patch them per environment, built into `kubectl -k`. It's ideal for **your own** services across dev, test and prod. CloudCart uses Helm for third-party components (through Flux `HelmRelease`) and Kustomize bases and overlays for its 30 services.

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
| What you read in review | Values; rendered output only if you render it | Real YAML and small patches |
| Release tracking and rollback | Yes, Helm releases | No; Git history is the rollback |
| Packaging and sharing | Charts in registries | Directories or OCI artifacts |
| Logic | Conditionals and loops | None, deliberately |
| Best for | Third-party software, many options | Your own services across environments |

**What great candidates add:**
- They combine: Kustomize can patch rendered Helm output, and Flux's `HelmRelease` supports post-render Kustomize patches for the field a chart doesn't expose.
- Review the **rendered** output in CI for both (`helm template`, `kustomize build`), and diff it against the cluster. Most outages from config tools come from not reading what they produced.
- Overlays per environment are fine; overlays per **cluster per region per tenant** become a maze. Use components or generate overlays once there are dozens.

**Red flags:**
- One giant in-house Helm chart with 400 values for every service.
- "Kustomize can't do environments."
- Mutable image tags in overlays.

**Interviewer follow-up:** *At 3 a.m. a values change to a shared in-house Helm chart takes down 12 services at once. How do you prevent a repeat?*

**Answer:** Blast radius: a shared chart change rolls out to every consumer in one sync. Pin chart **versions** per service, so a new chart version is adopted service by service; render and diff every consumer in CI on a chart change; and promote through dev and staging before prod. Tonight: revert the commit and let GitOps reconcile, which is the rollback.

**Interviewer follow-up:** *Why does CloudCart write image digests in overlays, not tags?*

**Answer:** So Git states **exactly** what runs, a rollback restores exactly the previous bits, and admission can verify the signature of that digest. Tags can move (Tier 1, Q3). CI writes the digest in a pull request, so even image bumps are reviewed and auditable.

---

### Q37. How do you handle secrets in a GitOps repository?

**Short answer:** Never commit plain or base64 Secrets. Three patterns: **reference, don't store** (Key Vault plus the CSI driver or External Secrets Operator: Git holds only the **name** of the secret; preferred at CloudCart); **encrypt in Git** (SOPS with Azure Key Vault keys, decrypted by Flux at apply time, or Sealed Secrets, decrypted by a controller in the cluster); or **remove the secret** with managed identity and Entra auth. Add **secret scanning and push protection** so a mistake is blocked before it lands, and treat any secret that reached Git as leaked: rotate first, clean history second.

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
| Key Vault reference (CSI or External Secrets) | Names and identities | In Key Vault; pods pick it up (Q27) | Key Vault becomes a startup dependency |
| SOPS with an Azure Key Vault key | Ciphertext | Re-encrypt and commit | Decryption key access must be tightly scoped |
| Sealed Secrets | Ciphertext for one cluster | Re-seal and commit | Cluster key backup and rotation |
| Managed identity, no secret | Nothing secret | Nothing to rotate | Not every dependency supports Entra auth |

**CloudCart's month-5 cleanup:** rotate all 27 leaked secrets, payment provider keys first; move `checkout` to Entra auth for SQL; put the remaining third-party API keys in Key Vault referenced by `SecretProviderClass`; turn on secret scanning with push protection for the platform repo; and add a CI check that fails on any `kind: Secret` with `data` in the GitOps tree.

> 🔗 **Deep dive:** secret scanning and push protection are in [Security: secret scanning and push protection](#sec-devsecops/h-secret-scanning-and-push-protection).

**What great candidates add:**
- Encrypted-in-Git secrets still need **rotation** and access reviews; ciphertext in Git is forever, so a leaked decryption key exposes every historical value.
- Separate secrets per environment with separate Key Vaults or keys; a dev engineer shouldn't be able to decrypt prod.
- Cleaning Git history is good hygiene, but forks, clones and CI caches keep the old copy. Rotation is the only real fix.

**Red flags:**
- "The repo is private, so it's fine."
- One SOPS key for every environment.
- Removing the file from Git and not rotating.

**Interviewer follow-up:** *At 3 a.m. push protection blocks an urgent hotfix because it detected a secret. The engineer asks you to bypass it. What do you do?*

**Answer:** Look at what it found. If it's a real secret, the block just saved you a rotation: move the value to Key Vault, reference it, and push again; that's minutes. If it's a false positive (a test fixture), a documented bypass with a reason is fine and is logged. What you don't do is disable push protection for the repo during an incident.

**Interviewer follow-up:** *Flux fails to apply after a SOPS key rotation. Why?*

**Answer:** Flux's identity can decrypt with the **new** key, but some files are still encrypted with the old one, or vice versa. Keep both keys valid during rotation, re-encrypt every file (`sops updatekeys`), then retire the old key. The Flux `Kustomization` status names the file that failed.

---

### Q38. How do you run a canary release with Gateway API, and roll back automatically?

**Short answer:** Run the new version as a **separate Deployment and Service** (`basket-api-canary`), and give the **HTTPRoute** two `backendRefs` with **weights** (say 95 and 5). Shift weights in steps (5, 25, 50, 100) while watching error rate and latency for the canary specifically, and set the canary's weight back to 0 if they breach thresholds. Do it **automatically** with a progressive-delivery controller: **Argo Rollouts** (with its Gateway API plugin) or **Flagger** (which pairs with Flux), driven by metric analysis. Weighted routing is in the Gateway API **standard** channel, so the same approach works on app routing Istio and AGC.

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

**CloudCart's month-9 pipeline:** CI builds and signs the image and opens a pull request with the new digest. Flux applies it. The progressive-delivery controller sees a new revision, creates the canary, shifts weights, and queries the monitoring stack for the canary's 5xx rate and p99. Any breach sets the weight to 0, keeps the stable version at 100% and marks the rollout failed. The rollback takes seconds and needs nobody awake.

> 🔗 **Deep dive:** canary concepts and automated rollback in general are [Services: canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) and [Services Q37](#services-interview-senior/h-q37-how-do-you-run-a-canary-release-with-automatic-rollback). [Chapter 10](#k8s-gitops) has the full Flux and rollout set-up.

**What great candidates add:**
- Weights are **per request**, but users with sessions may bounce between versions. Make versions compatible (database and API changes are expand-then-contract), or use header or cookie matching for sticky cohorts.
- 5% of low traffic is statistically meaningless at 3 a.m. Analysis needs a **minimum request count**, not just a time window.
- The canary must be measured **separately**: per-backend metrics from the Gateway, or a version label on application metrics. Blended metrics hide a bad canary.

**Red flags:**
- A canary by adding pods to the same Service (Tier 1, Q7), with no way to measure it apart.
- Manual weight changes by editing YAML in the cluster, fighting GitOps.
- Rollback criteria decided after the rollout starts.

**Interviewer follow-up:** *At 3 a.m. the canary is at 25% and the controller rolled it back, but customers still report errors. Why?*

**Answer:** Something outlived the route change. The canary may have written data in a new format that stable can't read (a schema or message contract change), or it published events with a new shape to the `orders` queue that `order-worker` now chokes on. Rolling back traffic doesn't roll back **data**. Check the stable version's errors for deserialisation failures; fix forward in the consumer or drain the bad messages to a dead-letter queue. The lesson: expand-then-contract for every contract change.

**Interviewer follow-up:** *Does GitOps fight the progressive-delivery controller over the HTTPRoute weights?*

**Answer:** It can, if both own the same fields. Let Git declare the route with the stable backend, and let the rollout controller own the weights (Argo Rollouts and Flagger manage the route or a generated one), and configure the GitOps tool to ignore those fields. Server-side apply's field ownership makes the split explicit.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Default CNI for a new AKS cluster? | Azure CNI Overlay with the Cilium data plane (the AKS Automatic default). |
| IPs per node with flat CNI? | 1 + max-pods, pre-allocated. |
| kubenet retires? | 2028-03-31; migrate to Azure CNI Overlay. |
| Azure NPM on Linux retires? | 2028-09-30. |
| ACNS gives? | Paid: flow observability, FQDN filtering (Cilium only), L7 policy. |
| Why `ndots:5` hurts? | Short external names try every search domain first. |
| Gateway API version? | v1.5 (ListenerSet, TLSRoute, CORS, ReferenceGrant in Standard). |
| Upstream ingress-nginx? | Retired; no releases since March 2026. |
| AKS managed NGINX patches ended? | 2026-11-30. |
| AKS successor? | App routing Gateway API on Istio plus managed Gateway API CRDs, GA in v20260428. |
| AGC WAF? | GA November 2025, DRS 2.1. |
| cert-manager renews when? | By default at two-thirds of the lifetime. |
| Workload ID audience? | `api://AzureADTokenExchange`. |
| Key Vault CSI rotation poll default? | 2 minutes, with `--enable-secret-rotation`. |
| Do env vars rotate? | Never, in a running container. |
| NetworkPolicy default? | Allow all until a policy selects the pod. |
| PSA levels and modes? | Privileged, baseline, restricted; enforce, audit, warn. |
| Kill the static admin kubeconfig? | `--disable-local-accounts`. |
| HPA and VPA on the same CPU metric? | Don't. |
| KEDA add-on on AKS 1.37? | 2.20.2. |
| NAP GA, and what it lacks? | 2025-07-17; no Windows, no IPv6. |
| PDB for any replica count? | `maxUnavailable: 1` plus `unhealthyPodEvictionPolicy: AlwaysAllow`. |
| Flux on AKS? | `microsoft.flux` extension, GA. |
| Helm or Kustomize for your own services? | Kustomize bases and overlays; Helm for third-party charts. |
| Canary in Gateway API? | Weighted `backendRefs`, automated by Argo Rollouts or Flagger. |

## Where to go next

- [Tier 1](#k8s-interview-tier1): containers, namespaces and cgroups, image layers, pods, controllers, Services, probes, resources, QoS, ConfigMaps and Secrets, debugging and the control plane.
- [Tier 3](#k8s-interview-tier3): forensics, zero-downtime upgrades, the rollout 502 race, multi-cluster DR and AKS vs ACA.
- [AKS and kubectl cheat sheet](#k8s-cheatsheet) and [the CloudCart story](#k8s-story).
- Chapters: [networking](#k8s-networking), [ingress, Gateway API and TLS](#k8s-ingress-gateway), [secrets and config](#k8s-secrets-config), [security](#k8s-security), [autoscaling](#k8s-autoscaling), [GitOps](#k8s-gitops), [AKS vs ACA](#k8s-aks-vs-aca).
- Related tracks: [Azure: hub-and-spoke and IP planning](#az-hub-spoke), [Azure: private endpoints and DNS](#az-private-endpoints-dns), [Azure: Bicep vs Terraform and secretless pipelines](#az-iac/h-secretless-ci-cd-with-workload-identity-federation), [Security: managed identities and Key Vault](#sec-managed-identity), [Security: Zero Trust](#sec-zero-trust), [Messaging: Dapr and KEDA](#messaging-dapr-keda), [Services: zero-downtime deployments](#services-deployments), [Services Q36: ACA vs AKS](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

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
