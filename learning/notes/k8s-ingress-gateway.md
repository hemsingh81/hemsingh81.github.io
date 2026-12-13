---
title: Chapter 5 · Ingress, Gateway API and TLS
track: Kubernetes and AKS
date: 2026-12-02
summary: Why CloudCart had to leave managed NGINX after its patches ended on 2026-11-30, how L7 routing by host and path really works inside a cluster, why the Ingress API plateaued, how Gateway API v1.5 splits the job between platform and app teams, how AKS app routing on Istio and Application Gateway for Containers implement it, where Front Door and the AGC WAF fit, how cert-manager and Key Vault stop certificates expiring, and a tested runbook for moving every Ingress to an HTTPRoute with canary weights.
---

## In short

Every request a customer makes to CloudCart arrives at one door. Behind that door sit thirty services in five namespaces, and something has to read each request and decide which service gets it. That something is the **layer 7 (L7) router**: a reverse proxy that looks at the host name, the path and the headers, terminates TLS, and forwards the request to the right pods.

For most of Kubernetes' life you described that routing with an **Ingress** object and ran an **ingress controller**, most often **ingress-nginx**, to obey it. Two facts end that era for CloudCart:

- **Upstream ingress-nginx is retired.** The Kubernetes project announced the retirement on 11 November 2025, and best-effort maintenance ended in March 2026. There have been no releases and no CVE fixes since.
- **The AKS app routing add-on's managed NGINX got patches only until 30 November 2026.** That date has now passed. If you still run it, you run an unpatched edge in front of your money.

The successor is **Gateway API**, now at **v1.5**. It replaces one overloaded object with a small family of role-shaped ones:

- a **GatewayClass** (which proxy implementation, owned by the infrastructure provider);
- a **Gateway** (which listeners, ports, host names and certificates, owned by the platform team);
- **HTTPRoutes** (which paths go to which services, owned by app teams);
- **ReferenceGrants** (explicit permission to point across namespaces);
- and, new to the Standard channel in v1.5, **ListenerSets**, which let app teams bring their own host names and certificates to a shared Gateway.

On AKS you have two managed ways to run it:

- **App routing with Gateway API on Istio**, plus **managed Gateway API CRDs**. Both went GA in AKS release v20260428. The proxy runs inside your cluster.
- **Application Gateway for Containers (AGC)**, an Azure-managed L7 load balancer outside your cluster that sends traffic straight to pod IPs. Its **WAF went GA in November 2025 with DRS 2.1**.

**Azure Front Door** can sit in front of either for global entry, caching and an edge WAF.

The second lesson of this chapter is about **TLS**. A certificate is a perishable good with a printed expiry date. CloudCart learned that on a Saturday morning. The cure is automation: **cert-manager** with Let's Encrypt or your own CA, or **Key Vault** certificates that renew themselves, delivered into the cluster without a human in the loop.

> 🔗 **Deep dive:** the Azure Infrastructure track covers Front Door, Application Gateway and the WAF rule sets from the network side in [Global and regional load balancing](#az-load-balancing). This chapter stays inside the cluster boundary and links out when it reaches the edge.

## The cluster crisis

### Month 4, Monday 09:10: the calendar entry

Month 4 starts with a calendar reminder **Sarita Paranjape** set herself the week CloudCart's first cluster went live. It says one thing: *managed NGINX: patches end 30 November 2026*.

She reads it twice over her first coffee, then opens the cluster and types `kubectl get ingress -A | wc -l`. The answer, 42 including the header line, sits on her screen like a bill she'd forgotten to pay. Every shopper, every mobile checkout and every partner order passes through the software that reminder is about.

When the platform team moved CloudCart onto `aks-cloudcart-prod-uks`, they did the sensible thing at the time. They enabled the **app routing add-on**, which gave them a managed NGINX ingress controller, and every team wrote Ingress objects the way the blog posts showed. It worked. Nobody thought about the ingress layer again.

Sarita brings the reminder to the Monday platform review, and **you** ask the obvious question: how much do we have?

The answer takes Govind Thakkar most of the day to assemble:

- **41 Ingress objects** across the `basket`, `catalog`, `checkout`, `loyalty` and `platform` namespaces.
- **23 distinct `nginx.ingress.kubernetes.io/*` annotations** in use.
- **6 Ingresses with `configuration-snippet`**, which pastes raw NGINX configuration into the shared proxy.
- **3 different ways of doing redirects**, 2 of which conflict.
- **No owner field anywhere.** The annotations were copied from Stack Overflow answers and earlier services.

```mermaid
pie title The 41 Ingress objects, by how hard they are to move
  "Plain host and path, no annotations" : 14
  "Standard annotations with a Gateway API field" : 15
  "Rewrite or regex paths" : 6
  "configuration-snippet, raw NGINX" : 6
```

*Fourteen move in an afternoon. The six with raw NGINX snippets are where the migration's real work hides.*

Govind's summary to the room: "We don't have an ingress layer. We have forty-one tiny NGINX configs that happen to share a process."

### Month 4, Saturday 07:42: the certificate

Five days later, before the migration plan is even written, CloudCart's edge fails in a different way.

At 07:42 on Saturday, **Indira Bhagat**, the on-call SRE, gets paged. The mobile app's error rate has gone from nearly zero to nearly all requests. The web shop still works. Synthetic checks against `api.cloudcart.example` all fail with the same message: the certificate has expired.

```mermaid
timeline
  title Month 4, Saturday, the expired certificate
  section Morning
    00.00 : Certificate for api.cloudcart.example passes its notAfter time
    00.05 : Mobile apps with fresh TLS sessions start failing
    07.42 : Mobile error rate alert pages Indira
    07.55 : Synthetic check confirms an expired certificate
    08.20 : Nobody can find where the certificate came from
  section Late morning
    09.10 : Sarita finds a hand-made TLS Secret in the platform namespace
    09.35 : A new certificate is bought and uploaded by hand
    10.22 : Mobile traffic recovers
  section Monday
    10.00 : Blameless review, owner of the old certificate traced to a contractor who left
```

*Seven and a half hours of partial outage. The browser shop survived only because its host name used a different, auto-renewed certificate.*

Here is what the review found:

- **The `api` certificate was bought by hand a year earlier** by a contractor who set up the mobile API's custom domain. They uploaded it as a `kubernetes.io/tls` Secret with `kubectl create secret tls`, referenced it from one Ingress, and left the company eight months later.
- **The renewal reminders went to the contractor's mailbox**, which was disabled when they left.
- **Monitoring checked that the API answered**, not how long its certificate had left. A certificate with one day left looked identical to one with a year left.
- **The shop's certificate survived** because Sarita had set up a renewal script for that one domain early on. Two host names, two processes, one of them human.

Every mobile checkout failed. The mobile app accounts for about a third of CloudCart's weekend orders. The finance team's illustrative estimate of lost and delayed orders is about £60,000. Nobody blames the contractor. They did exactly what the platform allowed: there was no standard path for certificates, so they made one.

> **Aha!** A TLS certificate is milk, not furniture. It has a printed date, and nothing about its behaviour warns you before that date. Every certificate needs either an automated renewal path or a named owner with an alert at 30 days, and only the first one scales.

> **Mini-challenge:** CloudCart's monitoring on that Saturday was a synthetic check that called `https://api.cloudcart.example/healthz` every minute and alerted on failure. Why did it give no warning at all before 00:00, and what single extra measurement would have turned the outage into a Tuesday ticket?
>
> <details><summary>Answer</summary>
>
> The check asked "does it answer?", and until `notAfter` the answer was yes. It measured the symptom, not the cause. Measuring **days until expiry** (from the certificate itself, or from cert-manager's metrics) and alerting at 21 days would have fired three weeks earlier, with time to fix it calmly.
>
> </details>

### Month 4, Wednesday: the decision on the whiteboard

On Wednesday, Mahesh Ranganathan asks for one plan that fixes both problems. You write the constraints on the whiteboard:

1. **Leave NGINX** before the end-of-patches date becomes an unpatched-CVE incident.
2. **Don't rebuild the same problem.** No more raw proxy snippets in app manifests. The platform owns the listeners and certificates. Apps own their routes.
3. **No human ever touches a certificate again.** Every certificate is issued and renewed by automation, and expiry is monitored as a metric, not discovered by customers.
4. **Keep the edge story simple.** Front Door already serves static content and blocks bots. Don't add a second WAF that nobody tunes.
5. **Canary releases at the router.** Checkout's team wants to send 5% of traffic to a new version without a service mesh.

Then you lay out the choice CloudCart faces, which the rest of this chapter explains:

```mermaid
flowchart LR
  Users["Shoppers and mobile apps"] --> AFD["Azure Front Door"]
  subgraph opt1["Option 1: proxy in the cluster"]
    IstioGW["App routing Gateway API on Istio<br/>Envoy pods in the cluster"]
  end
  subgraph opt2["Option 2: proxy outside the cluster"]
    AGC["Application Gateway for Containers<br/>Azure-managed, direct to pod IPs"]
  end
  AFD --> IstioGW
  AFD --> AGC
  IstioGW --> Pods1["checkout-api pods"]
  AGC --> Pods2["checkout-api pods"]
  Old["Managed NGINX<br/>no patches after 2026-11-30"] -.->|"retire"| IstioGW
  Old -.->|"retire"| AGC
```

*Both options speak Gateway API. That is the point: the routes you write survive whichever proxy you pick.*

The outcome, which you will see justified section by section:

- **Public traffic** for the shop and the API goes Front Door Premium (with the edge WAF) to a public Gateway on **app routing Gateway API on Istio**. It's managed by AKS, in-cluster, and the same implementation the team runs everywhere else.
- **Internal traffic** (the back-office admin APIs and the order-ops tools reached over the private network) goes through a second app routing Istio Gateway on an internal load balancer.
- **The partner API**, which partners call directly without Front Door, goes through **AGC** with the **AGC WAF on DRS 2.1**. It's CloudCart's first AGC deployment, and the pattern the team will reuse if public load ever makes in-cluster proxies too expensive.
- **Every route** is an HTTPRoute. **Every certificate** is issued by cert-manager or comes from Key Vault, and expiry is a Prometheus metric with an alert.

## Under the hood

### L7 routing: the post room analogy

Picture CloudCart's head office post room. Letters arrive at one address. The post room clerk opens nothing, but reads the envelope: "Accounts, floor 3" goes to one tray, "Returns, floor 1" to another. If an envelope is sealed with a special stamp, the clerk checks the stamp before passing it on.

An L7 router is that clerk:

- **One address.** All traffic reaches one public IP (or a few). DNS points `shop.cloudcart.example` and `api.cloudcart.example` at it.
- **Read the envelope.** The router reads the **host name** (from the TLS SNI field and then the HTTP `Host` header), the **path**, the **method** and the **headers**.
- **Pick a tray.** A rule says `api.cloudcart.example/basket/*` goes to the `basket-api` Service, and `/checkout/*` goes to `checkout-api`.
- **Check the seal.** The router **terminates TLS**: it holds the certificate and private key, decrypts the request and, ideally, re-encrypts to the backend.

Layer 4 load balancers (the Azure Load Balancer, a Kubernetes `Service` of type `LoadBalancer`) can't do this. They see IPs and ports, not paths. That's why every cluster with more than one public HTTP service ends up with an L7 router somewhere.

**In plain English:** one public address receives every web request. A router behind it reads each request's host name and path, unlocks the encryption, and passes it to the service that owns that path.

Where the analogy breaks: a post room handles each letter once. An L7 router often keeps a connection open and handles hundreds of requests on it, so "which tray" is decided per request, not per connection, and a client can reach several services through one connection.

```mermaid
flowchart TB
  Client["Mobile app<br/>GET api.cloudcart.example/basket/items"] --> DNS["DNS<br/>api.cloudcart.example to frontend"]
  DNS --> L7["L7 router<br/>TLS termination, SNI, Host, path"]
  L7 -->|"host api, path /basket"| SvcB["basket-api endpoints"]
  L7 -->|"host api, path /checkout"| SvcC["checkout-api endpoints"]
  L7 -->|"host shop, path /"| SvcS["storefront endpoints"]
  L7 -->|"no rule matches"| NF["404 from the router"]
  SvcB --> PB["basket pods"]
  SvcC --> PC["checkout pods"]
  SvcS --> PS["storefront pods"]
```

*The router matches on host first, then the most specific path. Anything without a match never reaches a pod.*

#### Worked example: three requests at 10:00 on a Saturday

| Request | What the router reads | Where it goes |
|---|---|---|
| `GET https://api.cloudcart.example/basket/items` | SNI and Host `api`, path `/basket/items` | `basket-api` pods |
| `POST https://api.cloudcart.example/checkout/quote` | Host `api`, path `/checkout/quote` | `checkout-api` pods |
| `GET https://api.cloudcart.example/admin` | Host `api`, path `/admin`, no rule | A `404` from the router; no pod ever sees it |

The third row is a feature. Anything not explicitly routed is unreachable from outside, which is why a "temporary" catch-all `/` rule is a security decision, not a convenience.

> **Boundary check:** an L7 router only understands protocols it can parse. Raw TCP (a database), UDP or a protocol it doesn't speak needs a layer 4 path or a TCP route, with no path-based routing at all.

**Edge cases and exceptions:**

- **SNI and Host disagree.** A client can open TLS for `shop` and then send `Host: api`. Good proxies refuse the mismatch (often with `421 Misdirected Request`); check yours does, or one certificate can unlock another host's routes.
- **Connection reuse across hosts.** Browsers may reuse one HTTP/2 connection for two host names that share a certificate and IP. If those hosts route differently, test it, or give them separate certificates.

### How a request reaches a pod, hop by hop

Inside AKS, an in-cluster router is just pods. For the NGINX add-on and for app routing on Istio, the path looks like this:

1. **DNS** resolves `api.cloudcart.example` to the public IP of an **Azure Load Balancer** frontend.
2. The Load Balancer forwards the TCP connection to a **node**. Which node depends on the Service's `externalTrafficPolicy`. With `Cluster` (the default), any node accepts it and **kube-proxy** (iptables or IPVS rules) or **Cilium's eBPF programs** forward it to a router pod, possibly on another node, which costs an extra hop and hides the client IP behind SNAT. With `Local`, only nodes that run a router pod pass the Load Balancer's health probe, so the client IP survives and there's no second hop.
3. The **router pod** (NGINX, or Envoy for Istio) completes the TLS handshake, reads the HTTP request and matches it against its routing table.
4. The router picks a **backend pod IP** directly from the Service's **EndpointSlices**, not the Service's ClusterIP. That's important: the router does its own load balancing and retries, and it knows when an endpoint is removed.
5. The router opens (or reuses) a connection to the pod and forwards the request.

**The everyday analogy:** parcel delivery. The Azure Load Balancer is the regional depot that hands each parcel to a van (a node). With `externalTrafficPolicy: Cluster`, any van takes it and may drive it to another van across town (the extra hop), relabelling the parcel on the way (SNAT). With `Local`, only vans that carry a router take parcels at all, so the original label survives. Where the analogy breaks: the depot doesn't know how many routers each van carries, so `Local` with uneven router placement sends equal traffic to unequal capacity.

#### Worked example: two settings, one gateway

Illustrative: six nodes, three Envoy router pods on three of them.

| | `Cluster` | `Local` |
|---|---|---|
| Nodes passing the health probe | All six | The three with an Envoy pod |
| Client IP seen by Envoy | A node IP (after SNAT) | The real client IP |
| Extra hop between nodes | Often | Never |
| If an Envoy pod moves | Nothing changes at the Load Balancer | Probes fail on the old node, pass on the new one, after a few seconds |

CloudCart uses `Local` on `gw-public`, because rate limiting and audit logs need the client IP. Behind Front Door, the client IP comes from the `X-Forwarded-For` header anyway, so that's the field to trust there.

> **Boundary check:** none of this applies to AGC, which sends traffic to pod IPs directly. And `Local` is only as balanced as your router pods are spread, so pair it with a topology spread across nodes and zones.

**Edge case: draining a router node.** When a node with an Envoy pod drains, the Load Balancer keeps sending it new connections until its probe fails. A `preStop` delay on the gateway pods covers that window, exactly as it does for app pods.

AGC is different in one big way: it lives **outside** the cluster. Its data plane runs in Azure and sends traffic **directly to pod IPs** in your VNet. An in-cluster component, the **ALB Controller**, watches your Gateway API objects and EndpointSlices and pushes configuration to the AGC resource through Azure Resource Manager. No proxy pods compete with your application pods for CPU, and there's no `externalTrafficPolicy` hop to reason about. Direct-to-pod routing needs pod IPs that AGC can reach: check the current docs for which CNI modes (Azure CNI, CNI Overlay) your AGC deployment supports. CloudCart's move to CNI Overlay with Cilium in [Chapter 4](#k8s-networking) made that check part of the decision, and it's one reason the shop's public path stayed in-cluster for now.

```mermaid
sequenceDiagram
  participant C as Mobile app
  participant LB as Azure Load Balancer
  participant N as Node with kube-proxy or Cilium
  participant E as Envoy router pod
  participant K as kube-apiserver
  participant P as checkout-api pod
  K-->>E: watch stream, EndpointSlice for checkout-api changed
  C->>LB: TCP SYN to public IP port 443
  LB->>N: forward to a healthy node
  N->>E: DNAT to router pod IP
  C->>E: TLS ClientHello with SNI api.cloudcart.example
  E-->>C: ServerHello and certificate for api.cloudcart.example
  C->>E: GET /checkout/quote with Host api.cloudcart.example
  E->>E: match HTTPRoute rule, choose endpoint by weight
  E->>P: forward request to pod IP 10.244.3.17 port 8080
  P-->>E: 200 OK
  E-->>C: 200 OK
```

*The router learns endpoints from the API server, not from DNS. When a pod is removed from an EndpointSlice, the router stops sending it new requests within moments, which is half of the graceful-termination story in [Chapter 3](#k8s-pod-lifecycle).*

> **Watch out!** The router learning about a pod's removal and the pod receiving SIGTERM happen in parallel, not in sequence. If the app exits before the router has updated its endpoint list, in-flight and new requests get 502s. That race, and the `preStop` fix, is a classic interview question in [Tier 3](#k8s-interview-tier3), and the full termination sequence is in [Chapter 3](#k8s-pod-lifecycle).

### The controller pattern: how YAML becomes proxy configuration

Every ingress or gateway implementation is a **Kubernetes controller**: a loop that watches objects through the API server, compares desired state with actual state and acts.

- **NGINX** renders its routing table into an `nginx.conf` file. Some changes (adding a host, a certificate) need a **reload** of worker processes. Under heavy churn and with long-lived connections, reloads cost memory and can drop WebSocket connections. The controller works hard to avoid reloads for endpoint changes, but configuration changes still trigger them.
- **Envoy**, used by Istio and many other Gateway API implementations, receives configuration over the **xDS** gRPC APIs from a control plane (for app routing on Istio, that's **istiod**). Listeners, routes, clusters and endpoints update **in memory without a restart**.
- **AGC**'s ALB Controller turns objects into Azure resource updates, and the managed data plane applies them.

```mermaid
flowchart LR
  AppTeam["App team<br/>kubectl apply or GitOps"] --> API["kube-apiserver"]
  API --> ETCD["etcd<br/>HTTPRoute stored"]
  API -->|"watch events"| Ctl["Gateway controller<br/>istiod or ALB Controller"]
  Ctl -->|"read GatewayClass, Gateway,<br/>HTTPRoute, EndpointSlices, Secrets"| API
  Ctl -->|"xDS push"| Envoy["Envoy pods<br/>in the cluster"]
  Ctl -->|"ARM updates"| AGCDP["Application Gateway for Containers<br/>data plane"]
  Ctl -->|"status: Accepted, Programmed"| API
```

*Status flows back. Learn to read it: `kubectl describe httproute` tells you whether the controller accepted your route and why not.*

**In plain English:** you write what you want in YAML. A controller in the cluster reads it, translates it into the proxy's own configuration, pushes it to the proxy, and writes back a note saying whether it worked.

**The everyday analogy:** a theatre's stage manager turning the director's notes into cues. NGINX is a show where some script changes mean stopping the performance briefly to hand out new pages (a reload). Envoy is a show where cues arrive by headset mid-scene (xDS), and nobody on stage stops. Where the analogy breaks: a stage manager tells the director straight away when a note can't be done. Kubernetes only tells you if you read the status.

The controller writes **status conditions** back onto the objects. On a Gateway you look for `Accepted` and `Programmed`. On an HTTPRoute, each parent Gateway gets its own entry with `Accepted` and `ResolvedRefs`. A route with `ResolvedRefs: False` and reason `RefNotPermitted` is pointing at something in another namespace without a ReferenceGrant. A route with `Accepted: False` and reason `NotAllowedByListeners` is trying to attach to a listener that doesn't allow its namespace. Ingress never had this: a broken Ingress was silently ignored, and you found out from a 404.

> **Boundary check:** `Accepted: True` means the controller understood your route, not that traffic works. A route can be accepted and still send every request to a Service with no ready endpoints. Check `Programmed` on the Gateway and the EndpointSlices behind each `backendRef` too.

**Edge cases and exceptions:**

- **No status at all.** If a new route shows no status conditions, no controller has looked at it: a typo in `gatewayClassName`, or the controller is down. Silence is the symptom.
- **Two controllers, one class.** Two implementations that both claim the same GatewayClass will fight over the status and the proxy. One `controllerName` per class, always.

> **Mini-challenge:** the loyalty squad's route to `points-api` in `catalog` shows `Accepted: True` but `ResolvedRefs: False`, reason `RefNotPermitted`. Requests return `500`. What's missing, and who has to create it?
>
> <details><summary>Answer</summary>
>
> A ReferenceGrant in the `catalog` namespace allowing HTTPRoutes from `loyalty` to reference the `points-api` Service. The catalog team creates it, because the side being exposed is the side that consents (step 5 in the YAML below).
>
> </details>

### The Ingress resource, and why it plateaued

The **Ingress** API (`networking.k8s.io/v1`, stable since Kubernetes 1.19) is deliberately small. It gives you:

- an `ingressClassName` to pick a controller;
- a list of `rules`, each with a `host` and `paths`;
- each path with a `pathType` (`Exact`, `Prefix` or `ImplementationSpecific`) and a backend Service and port;
- a `tls` section listing host names and a Secret holding the certificate;
- a `defaultBackend`.

That's all. Everything else real traffic needs isn't in the spec:

| Need | In the Ingress spec? | What people did |
|---|---|---|
| Path rewrite | No | `nginx.ingress.kubernetes.io/rewrite-target` |
| Header-based routing | No | Controller-specific annotations or snippets |
| Weighted canary | No | `nginx.ingress.kubernetes.io/canary-weight` on a second Ingress |
| Redirect HTTP to HTTPS | No | `ssl-redirect` annotation |
| Timeouts | No | `proxy-read-timeout` annotation |
| Request or response headers | No | `configuration-snippet` with raw NGINX directives |
| CORS | No | `enable-cors` and five more annotations |
| Cross-namespace backends | No | Not possible without workarounds |
| TCP, UDP, gRPC as first-class | No | ConfigMaps and annotations |

So the real API of an Ingress became its **annotations**: untyped strings, different for every controller, unvalidated by the API server. Moving from one controller to another meant rewriting them all. A typo in an annotation was silently ignored.

Worse, Ingress has **one object for two jobs**. The same Ingress holds the TLS certificate reference (an infrastructure concern) and the path rules (an application concern). Either app teams get permission to manage certificates and edge behaviour, or the platform team becomes a ticket queue for every path change.

The Kubernetes project drew the conclusion: the Ingress documentation now says the API is **frozen**, and new features go into Gateway API. Ingress isn't deprecated or going away, but it won't grow.

**The everyday analogy:** a paper form with five boxes and a large "Other notes" box at the bottom. Within a year, all the important information is in "Other notes", in a different handwriting for each clerk. Annotations were the "Other notes" box, and every controller read it differently.

> **Boundary check:** "frozen" isn't "broken". A small cluster with a few simple host-and-path rules on a still-supported controller can run Ingress happily. The case for moving is about patches, roles and typed features, so judge it by those, not by fashion.

> **War story:** in March 2025, researchers disclosed a set of ingress-nginx vulnerabilities (widely reported as "IngressNightmare", including CVE-2025-1974) where the admission webhook could be abused, through crafted Ingress objects, to inject configuration and run code in the controller pod, which could read every Secret the controller could see (by default, all of them across the cluster). The Kubernetes project published guidance and fixes ([Kubernetes blog, March 2025](https://kubernetes.io/blog/2025/03/24/ingress-nginx-cve-2025-1974/)). The root design problem was the one in CloudCart's inventory: raw, user-supplied proxy configuration inside a shared, highly privileged component.

### Gateway API: one object per role

Gateway API (`gateway.networking.k8s.io`) splits the routing problem along the lines of **who owns what**. The analogy is a shopping centre:

- The **developer of the centre** decides what kind of building it is: covered mall, retail park. That's the **GatewayClass**: which implementation, owned by the infrastructure provider (Azure, or your platform team installing Istio).
- The **centre management** decides which entrances exist, their opening hours and the security guards on the doors. That's the **Gateway**: listeners on ports 80 and 443, host names, TLS certificates, and **which tenants may attach**. Owned by the platform team.
- Each **shop** decides its own layout and which counter handles which customers. That's the **HTTPRoute**: paths, headers and weights to Services. Owned by the app team, in its own namespace.
- A **lease agreement** lets one tenant use another's storeroom. That's the **ReferenceGrant**: a written permission, created by the owner of the target namespace, allowing a route or Gateway in another namespace to reference its Services or Secrets.

```mermaid
classDiagram
  class GatewayClass {
    controllerName
    parametersRef
    owner infrastructure provider
  }
  class Gateway {
    gatewayClassName
    listeners
    addresses
    owner platform team
  }
  class ListenerSet {
    parentRef
    listeners
    owner app team
  }
  class HTTPRoute {
    parentRefs
    hostnames
    rules
    owner app team
  }
  class ReferenceGrant {
    from
    to
    owner target namespace
  }
  class Service {
    ports
    selector
  }
  GatewayClass "1" --> "many" Gateway : implements
  Gateway "1" --> "many" ListenerSet : accepts
  Gateway "1" --> "many" HTTPRoute : allowedRoutes
  ListenerSet "1" --> "many" HTTPRoute : attaches
  HTTPRoute "many" --> "many" Service : backendRefs
  ReferenceGrant ..> Service : permits cross-namespace ref
```

*Four owners, four kinds of object. Each owner edits only its own layer, so RBAC can follow the same lines.*

**In plain English:** instead of one object that mixes the front door's settings with each team's paths, Gateway API gives each owner their own object, and makes any reach across team boundaries an explicit, written permission.

Where the analogy breaks: a shopping centre's tenants can't move the entrances. In Gateway API, a team with the right RBAC can create its own Gateway, so the shape only holds if RBAC says who may create Gateways and which namespaces the shared ones admit.

#### Worked example: the loyalty squad goes live

| Step | Object | Who | Why it's theirs |
|---|---|---|---|
| 1 | Label namespace `loyalty` with `cloudcart.io/public-gateway: "true"` | Platform team | Admission to the shared door |
| 2 | ReferenceGrant in `catalog` for `points-api` | Catalog squad | Consent to be called |
| 3 | HTTPRoute `/loyalty/*` on `gw-public`, listener `https-api` | Loyalty squad | Their paths, their timeouts |
| 4 | Nothing | Platform team | The certificate and listener already exist |

Step 4 is the point: a new service on an existing host name needs no platform ticket.

#### The Gateway and its listeners

A **Gateway** declares one or more **listeners**. Each listener has a name, a protocol (`HTTP`, `HTTPS`, `TLS`, `TCP`, `UDP`, depending on the implementation), a port, an optional `hostname`, a `tls` block with `certificateRefs`, and `allowedRoutes`.

`allowedRoutes.namespaces.from` is the most important line in the file:

- `Same`: only routes in the Gateway's own namespace may attach.
- `All`: any namespace may attach. Convenient, and the reason an unknown team can hijack `/checkout`.
- `Selector`: namespaces with a matching label may attach. CloudCart labels namespaces `cloudcart.io/public-gateway: "true"` and only the platform team can set labels on namespaces.

#### HTTPRoute: typed routing

An **HTTPRoute** attaches to one or more Gateways (or a specific listener, using `sectionName`) through `parentRefs`. It lists `hostnames` and `rules`. Each rule has:

- **`matches`**: path (`PathPrefix`, `Exact`, or `RegularExpression` where supported), headers, query parameters and method. Within one match, all conditions must be true; across matches in a rule, any match is enough.
- **`filters`**: typed, portable transformations. `RequestHeaderModifier`, `ResponseHeaderModifier`, `RequestRedirect` (for HTTP to HTTPS), `URLRewrite` (the replacement for `rewrite-target`), `RequestMirror`, and implementation-specific `ExtensionRef`. Gateway API v1.5 also moved a **CORS filter** to the Standard channel.
- **`backendRefs`**: Services with ports and **weights**. Weights are relative: 95 and 5 means about 5% of requests go to the second backend.
- **`timeouts`**: request and backend request timeouts, in Standard since earlier releases. Retries are a newer feature; check your implementation's support level.

The specification also defines **precedence** when several routes match: exact path beats prefix, longer prefix beats shorter, more header matches beat fewer, and then the oldest route wins. That's written down and conformance-tested, which Ingress controllers never agreed on.

#### ReferenceGrant: cross-namespace on purpose

By default, an HTTPRoute in namespace `checkout` can only point at Services in `checkout`, and a Gateway in `platform` can only use certificate Secrets in `platform`. To cross a namespace line, the **owner of the target namespace** creates a **ReferenceGrant** saying "routes from namespace X may reference Services here" or "Gateways from `platform` may read this Secret". The grant lives in the target's namespace, so the side being exposed is the side that consents. Gateway API v1.5 lists ReferenceGrant among the features moved to the Standard channel; check which API version your installed CRDs serve.

#### ListenerSet: shared Gateway, team-owned host names

Before v1.5, every new host name or certificate meant editing the shared Gateway, which put the platform team back in the ticket queue. **ListenerSet**, promoted to the Standard channel in **Gateway API v1.5**, lets a team define extra listeners (its own host name and its own certificate) in its own namespace and attach them to a shared Gateway that allows it. The Gateway owner still decides whether ListenerSets may attach and from which namespaces.

For CloudCart, that means the loyalty squad can add `rewards.cloudcart.example` with its own cert-manager certificate without a platform ticket, while the platform team still owns the port, the class and the policy.

> **Interview tip:** when asked "why Gateway API over Ingress?", don't start with features. Start with **roles**. "Ingress puts the certificate and the path in one object, so either app teams control edge security or the platform team becomes a bottleneck. Gateway API separates them, and makes cross-namespace access an explicit, consented grant." Then mention typed filters, weights and status conditions.

> **Boundary check:** the role split is only as strong as the RBAC and labels around it. If every squad can label its own namespace, `Selector` is `All` with extra steps.

**Edge cases and exceptions:**

- **Host names must overlap.** A route's `hostnames` must intersect the listener's `hostname`, or the route doesn't attach to that listener. A route for `rewards.cloudcart.example` on the `api` listener is accepted by nobody; the status says so.
- **Two routes, same path.** Precedence protects `/checkout` from a broad `/` route, but two routes claiming exactly `/checkout` are resolved by age and then name, so the older one wins and the newer one silently gets nothing. Only `allowedRoutes` stops the second one being written.

> **Mini-challenge:** `checkout` has a route for `PathPrefix /checkout`. A test route in a labelled namespace adds `PathPrefix /checkout/quote` with a header match `x-debug: 1`. Which route serves `POST /checkout/quote` with no `x-debug` header, and which serves it with the header?
>
> <details><summary>Answer</summary>
>
> Without the header, the test route's match fails, so `checkout`'s route serves it. With the header, both match, and the longer prefix wins, so the test route takes it. That's the precedence rules doing their job, and also why a debug route in a public listener deserves review.
>
> </details>

### Gateway API v1.5 and the release train

Gateway API ships as **CRDs** with two **channels**:

- **Standard**: stable, backwards-compatible resources and fields. GatewayClass, Gateway, HTTPRoute, GRPCRoute and, from v1.5, ListenerSet, TLSRoute, ReferenceGrant, the CORS filter and client certificate validation.
- **Experimental**: new resources and fields that may change.

**v1.5** was released on 27 February 2026, and the latest patch is **v1.5.1**. The project now runs on a **release train**: features ship when the train leaves, not when everything is ready. Anything after v1.5 is out of scope here; check the project's release notes.

Two practical consequences:

- **Who installs the CRDs matters.** If two components each install different CRD versions, one will overwrite the other. On AKS, **managed Gateway API CRDs** (GA in v20260428) means AKS installs and upgrades the Standard channel CRDs for you. Don't also install them from a Helm chart.
- **Your implementation's conformance level matters more than the spec version.** A field in the spec does nothing if your controller doesn't support it. Check each implementation's conformance report for the features you depend on.

**The everyday analogy:** a railway timetable. The train leaves at the advertised time with whichever carriages are coupled; a feature that isn't ready waits for the next one. Where the analogy breaks: you don't board the spec, you board your implementation, and it may still be running last year's carriages.

**Edge case: experimental CRDs on a managed cluster.** Installing the Experimental channel over AKS's managed Standard CRDs creates two owners for the same objects. If a squad needs an experimental feature, try it on a sandbox cluster, not by overwriting production's CRDs.

### On AKS: app routing with Gateway API on Istio

The **app routing add-on** is AKS's managed ingress. Its NGINX mode is the legacy you're leaving. Its successor mode is **Gateway API on Istio**, GA in AKS release **v20260428** together with **managed Gateway API CRDs**:

- **Managed CRDs** (`--enable-gateway-api`): AKS installs the Standard channel Gateway API CRDs and keeps them in step with the cluster version.
- **App routing Istio** (`--enable-app-routing-istio`): AKS runs an Istio control plane that implements Gateway API for north-south traffic. When you create a Gateway with the add-on's GatewayClass, istiod deploys Envoy pods and a Load Balancer Service for it, and programs them over xDS.

Two things to be clear about:

- **This is an ingress, not a mesh.** You're using Istio's Gateway API implementation for traffic entering the cluster. Your application pods don't get sidecars and you don't take on mesh operations. Check the docs for exactly which Istio features the add-on exposes, and don't assume the full Istio service mesh add-on's features are there.
- **The proxy runs on your nodes.** Envoy pods consume CPU and memory on your node pools, scale with an HPA you configure, and must be spread across zones. That's the cost of in-cluster. Put them on the `system` pool or a dedicated pool, never on `batch`.

From AKS 1.36, new **AKS Automatic** clusters default to Gateway API through app routing. CloudCart runs a Standard-tier cluster, so it turns the features on itself.

**The everyday analogy:** an in-house doorman. He's on your payroll and eats from your canteen (node CPU and memory), but you can see him, scale him and move him. The agency doorman outside the building, AGC, is the next section.

> **Boundary check:** "managed" here means AKS installs and upgrades istiod and the CRDs. Sizing, spreading and protecting the Envoy pods is still yours, and a node pool upgrade drains them like any other pod.

**Edge cases and exceptions:**

- **Upgrades drain the door.** Without a PodDisruptionBudget and at least two Envoy replicas across zones, a node pool upgrade can take every gateway pod at once.
- **Deleting a Gateway deletes its address.** The generated Load Balancer Service goes with it, and a recreated Gateway may get a new public IP. Front Door origins and DNS records pointing at the old IP break. Treat Gateways as long-lived platform objects.

### On AKS: Application Gateway for Containers

**Application Gateway for Containers (AGC)** is a separate Azure product, GA since 2024. It is not Application Gateway v2 with a new name. It was built for Kubernetes:

- **Data plane outside the cluster.** AGC is an Azure resource with **frontends** (public FQDNs) and an **association** to a delegated subnet in your VNet. It forwards straight to pod IPs.
- **The ALB Controller in the cluster** watches Gateway API objects (and Ingress, for migration) and updates AGC through ARM. It authenticates with **Workload Identity**.
- **Two deployment styles.** In the *managed* style, you create an `ApplicationLoadBalancer` custom resource and the ALB Controller creates the AGC resource for you. In the *bring your own* style, you create AGC in Bicep or Terraform and reference it from the Gateway with annotations. CloudCart's partner gateway uses bring your own, because the edge belongs in the same IaC as Front Door (see [the Azure Infrastructure IaC chapter](#az-iac)).
- **Fast configuration changes.** Route and endpoint changes apply in seconds, without the slow full-gateway updates that Application Gateway v2 users know.
- **Gateway API features:** weighted traffic splitting, header and URL rewrites, redirects, mTLS to frontends and backends, and health probe policies through AGC-specific policy resources. Check the docs for the current conformance list.

**The AGC WAF went GA in November 2025.** Two facts to remember:

- It supports **DRS 2.1 only**. Application Gateway v2 and Front Door support **DRS 2.2** (GA in 2026), so the same policy can't simply move between them.
- It has **no HTTP DDoS rule set**. Volumetric and L7 flood protection must come from somewhere else, usually Front Door at the edge.

You attach an Azure WAF policy to a Gateway, a listener or a route with a `WebApplicationFirewallPolicy` custom resource that points at the WAF policy's resource ID.

**In plain English:** AGC is a load balancer that Azure runs for you outside the cluster. A small controller inside the cluster tells it about your routes and pods, and it sends each request straight to a pod.

**The everyday analogy:** the agency doorman. He stands outside your building, the agency pays his wages and replaces him when he's ill, and you send him instructions by memo (the ALB Controller through ARM). Where the analogy breaks: he walks each visitor straight to the right desk, which only works if he can reach every desk, which is why pod IP reachability and CNI support matter.

> **Boundary check:** AGC removes proxy pods from your nodes, not configuration from your hands. Routes, certificates and WAF tuning are still yours, and it adds an Azure resource, a delegated subnet and an identity to manage.

**Edge case: the controller is the single source.** If the ALB Controller is down or loses its identity, AGC keeps serving its last configuration, but new routes and endpoint changes stop flowing. Pods that moved since then get traffic aimed at their old IPs. Alert on the controller's health, not just on AGC's.

> **Watch out!** Application Gateway **v1 retired on 28 April 2026**. If an old design doc says "Application Gateway Ingress Controller (AGIC) on App Gateway v1", that design is dead twice over. For new AKS work, AGIC on v2 is also legacy: AGC is the Kubernetes-native successor.

### Front Door in front of AGC, or of any gateway

**Azure Front Door** is a global L7 edge: DNS steers each user to a nearby point of presence. Putting it in front of AGC, or in front of an in-cluster Gateway, gives you:

- **Global entry and fast TLS** at points of presence near shoppers across the UK and EU.
- **Caching** of product images and static storefront assets.
- **The edge WAF on DRS 2.2**, with bot protection and rate limiting, tuned once at the edge.
- **A single host name** with failover between regions later.

Front Door to AGC is the reference design Microsoft documents for a fully managed edge: Azure runs both hops and nothing proxies on your nodes. The traps are the same whatever the origin, and the Azure Infrastructure track covers them in [chaining Front Door to Application Gateway](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste): two WAFs that nobody tunes, and an origin that attackers reach directly, bypassing the edge WAF.

CloudCart puts Front Door in front of its **app routing Istio** public Gateway, and keeps AGC for the partner API. The rules hold for either origin:

- **One WAF in the path of each request.** The shop and API get the Front Door WAF, and the gateway behind it runs **no WAF**. The partner API, which partners call directly on its own AGC frontend without Front Door, gets the **AGC WAF on DRS 2.1**.
- **Lock the origin to your Front Door.** Front Door adds an `X-Azure-FDID` header with your profile's ID. CloudCart's HTTPRoutes match on that header, so a request that reaches the gateway directly, without it, matches no rule and gets a 404. That's portable Gateway API, not a vendor feature, so it works the same on AGC. Check the current docs for whether a Private Link origin is available for your gateway type and region; if it is, prefer it.
- **Health probes** from Front Door hit a dedicated `/healthz/edge` route that the header rule allows.

Why not AGC for the shop too? Three reasons, all specific to CloudCart in month 4: the team wanted one Gateway implementation to learn under deadline pressure, the AGC support check for its new CNI Overlay setup was still open, and Front Door already supplied the WAF and caching. Sarita's note in the decision record says to revisit when a second region arrives.

```mermaid
flowchart LR
  Shopper["Shoppers"] --> AFD["Azure Front Door"]
  AFD -->|"WAF DRS 2.2, cache,<br/>adds X-Azure-FDID"| IGW["gw-public<br/>app routing Istio"]
  AFD -.->|"same rules if AGC is the origin"| AGC["Application Gateway for Containers"]
  Partner["Partner systems"] -->|"direct, AGC WAF DRS 2.1"| AGC
  Attacker["Direct request without header"] -.->|"no route match, 404"| IGW
  subgraph aks["aks-cloudcart-prod-uks"]
    ALB["ALB Controller"]
    Basket["basket-api pods"]
    Checkout["checkout-api pods"]
  end
  IGW --> Basket
  IGW --> Checkout
  ALB -->|"ARM config"| AGC
  AGC -->|"to pod IPs"| Checkout
  KV["Key Vault"] -.->|"edge certificate"| AFD
```

*One WAF per request path, and a header lock so the edge can't be bypassed.*

**In plain English:** Front Door is a network of Microsoft edge sites around the world. Shoppers connect to a nearby one, it filters bad traffic and serves cached files, and only then forwards requests to CloudCart's gateway in UK South.

> **Boundary check:** the `X-Azure-FDID` check stops casual direct requests, but a header is something a client can type. Anyone who learns the ID can add it to a direct request. Microsoft's guidance pairs the header check with a network restriction to Front Door's `AzureFrontDoor.Backend` service tag, or a Private Link origin where one is available, so a request must both come from Front Door's network and carry your ID.

**Edge cases and exceptions:**

- **The client IP moves.** Behind Front Door, the gateway sees Front Door's addresses. Rate limits and logs must read `X-Forwarded-For`, and only trust it when the request came through Front Door.
- **Probes need a door too.** Front Door's health probes go through the same header rule; if the `/healthz/edge` route is missing, every origin looks down and Front Door stops sending traffic.

### TLS: what the certificate actually does

During the TLS handshake, the client sends a **ClientHello** with the **SNI** (server name indication) field set to the host it wants. The router uses SNI to pick a certificate, and later uses the HTTP `Host` header to pick a route. The server presents its **certificate chain**: the leaf certificate for `api.cloudcart.example` and the intermediates that link it to a root the client trusts. The client checks the name, the chain, and that the current time is between `notBefore` and `notAfter`.

That last check has no grace period. One second after `notAfter`, every strict client refuses to talk. Mobile apps are the strictest, because they often **pin** certificates or use platform TLS stacks with no "continue anyway" button. That's why the web shop survived CloudCart's Saturday better than the mobile app.

Three forces make manual certificates indefensible now:

- **Lifetimes are shrinking.** The CA/Browser Forum has voted to reduce the maximum lifetime of public TLS certificates in steps, reaching 47 days by 2029. Let's Encrypt has also announced shorter certificate lifetimes. Check both schedules, but plan for renewals every few weeks, not every year.
- **Reminder emails are going away.** Let's Encrypt stopped sending expiry notification emails in 2025. Monitoring is your job.
- **Every certificate has a private key.** A key copied to a laptop to "upload it quickly" is a key you can't account for.

**In plain English:** a certificate is a signed card that says "this server really is `api.cloudcart.example`, until this date". The client checks the name, the signature chain and the date, and walks away if any of them is wrong.

**The everyday analogy:** a passport at border control. The officer checks your face matches the photo (the host name), that it was issued by a country they recognise (the chain), and that it's in date. An expired passport isn't "nearly valid"; you don't board. Where the analogy breaks: a border officer might wave through a passport that expired yesterday. TLS clients never do.

#### Worked example: what 47 days does to CloudCart

Illustrative. CloudCart has about 20 public certificates. At one-year lifetimes that's 20 renewals a year: a human with a calendar could cope, badly. At 47 days it's roughly eight renewals per certificate, about 160 a year, or three every week. No human process survives that; automation isn't an improvement any more, it's the only option.

> **Boundary check:** a valid certificate proves *who* the server is, not that it's safe or honest, and it says nothing about the hop behind the gateway unless you re-encrypt to the pods.

**Edge cases and exceptions:**

- **A missing intermediate.** Browsers often fetch a missing intermediate certificate for you; mobile apps and partner systems usually don't. Always serve the full chain, and test with `openssl s_client`, not just a browser.
- **Pinned apps.** A mobile app that pins a specific certificate or key breaks on *planned* renewals too. Pin to a CA or a backup key, agreed with the app team, or don't pin.

> 🔗 **Deep dive:** where to terminate TLS (at the edge, at the gateway, or end to end) is covered in [TLS at the balancer: termination, passthrough, re-encryption](#sd-load-balancing/h-tls-at-the-balancer-termination-passthrough-re-encryption) and [TLS from end to end](#az-load-balancing/h-tls-from-end-to-end). This chapter assumes you terminate at the gateway and re-encrypt to pods where data sensitivity demands it.

### cert-manager: a robot that renews certificates

**cert-manager** is a CNCF project that runs as a controller in your cluster. You describe the certificate you want, and it obtains, stores and renews it.

- An **Issuer** (namespaced) or **ClusterIssuer** (cluster-wide) describes *where* certificates come from: an ACME CA such as **Let's Encrypt**, a private CA, Vault, or a cloud CA.
- A **Certificate** describes *what* you want: DNS names, duration, renew-before window, key algorithm, and the Secret to store it in.
- cert-manager creates a `kubernetes.io/tls` Secret and **renews it automatically**. By default it renews when a third of the lifetime remains, so a 90-day certificate renews at about day 60.
- With Gateway API support enabled, cert-manager can also read an annotation on a **Gateway** and create Certificates for its HTTPS listeners automatically.

ACME needs proof that you control the domain. Two challenge types matter:

- **HTTP-01**: the CA fetches a token from `http://<domain>/.well-known/acme-challenge/...`. cert-manager creates a temporary HTTPRoute to serve it. It doesn't work for wildcards, and it needs port 80 reachable from the internet, which Front Door complicates.
- **DNS-01**: cert-manager writes a TXT record in your DNS zone. It works for wildcards and for internal-only host names, and doesn't care what's in front of the cluster. On Azure DNS, cert-manager authenticates with **Workload Identity**, so no DNS credentials are stored anywhere.

CloudCart uses **DNS-01 with Azure DNS and Workload Identity** for everything.

```mermaid
sequenceDiagram
  participant CM as cert-manager controller
  participant E as Microsoft Entra ID
  participant DNS as Azure DNS zone cloudcart.example
  participant LE as Let's Encrypt ACME
  participant K as kube-apiserver
  CM->>K: watch Certificate api-cloudcart-tls, renewal due
  CM->>LE: new order for api.cloudcart.example
  LE-->>CM: DNS-01 challenge token
  CM->>E: exchange projected service account token, workload identity
  E-->>CM: access token for Azure Resource Manager
  CM->>DNS: create TXT _acme-challenge.api with token digest
  LE->>DNS: query TXT record
  LE-->>CM: challenge valid
  CM->>LE: finalize with CSR, private key never leaves the cluster
  LE-->>CM: signed certificate chain
  CM->>K: update Secret api-cloudcart-tls
  CM->>DNS: delete TXT record
  K-->>CM: Gateway controller picks up the new Secret
```

*No human, no stored DNS key, no email. The gateway reloads the certificate from the Secret without a restart.*

```mermaid
stateDiagram-v2
  [*] --> Issuing: Certificate created
  Issuing --> Ready: CA signs, Secret written
  Issuing --> Failed: challenge fails
  Failed --> Issuing: backoff and retry
  Ready --> Renewing: renewBefore window reached
  Renewing --> Ready: new certificate written
  Renewing --> Failed: DNS permission removed
  Ready --> Expired: renewal failing for weeks, no alert
  Expired --> [*]: customers find out
```

*The dangerous path is Ready to Renewing to Failed, quietly, for weeks. Alert on the `Ready` condition and on days to expiry, not on the email you no longer get.*

**The everyday analogy:** a milk delivery on a standing order. You don't remember to buy milk; the milkman arrives before you run out. cert-manager is the standing order. Where the analogy breaks: if the milkman can't get through the gate (a removed DNS permission), he doesn't knock. He quietly tries again tomorrow, which is why you watch the fridge, not the doorstep.

#### Worked example: a permission removed on day 55

Illustrative. `api-cloudcart-tls` is a 90-day certificate issued on day 0. On day 55, a well-meaning tidy-up removes `DNS Zone Contributor` from `id-cert-manager-prod`. On day 60, renewal starts and fails at the DNS-01 step, then retries with backoff. `CertificateNotReady` fires 30 minutes later as a ticket. If nobody acts, `CertificateExpiresSoon` pages on day 69, with three weeks left. Two alarms, three weeks apart, and still no customer impact.

> **Boundary check:** cert-manager renews certificates it knows about. A TLS Secret created by hand, or a certificate on Front Door, is invisible to it; policy has to stop the first and Key Vault alerts have to cover the second.

**Edge cases and exceptions:**

- **CA rate limits.** Public CAs limit how many certificates you can request for one domain in a period. A loop that deletes and recreates Certificates can lock you out for days; use Let's Encrypt's staging endpoint while you experiment.
- **CAA records.** If the `cloudcart.example` zone has a CAA record that doesn't name your CA, issuance fails with an error that looks like a DNS problem. Check CAA first.

### Key Vault certificates: when the certificate must live in Azure

cert-manager isn't the only answer. Some certificates belong in **Key Vault**:

- **Certificates from a commercial CA** (extended validation, or a contract that requires a specific CA). Key Vault can **auto-renew** from integrated CAs at a set percentage of lifetime.
- **Certificates shared with Azure services**, such as the same host name on Front Door, which can use Key Vault certificates directly.
- **Central audit**: the security team wants one inventory with expiry dates and Event Grid near-expiry events.

To get a Key Vault certificate into a Gateway listener, sync it into a `kubernetes.io/tls` Secret with the **Secrets Store CSI driver** (fetch the certificate as a secret object, so you get the key and chain), which [Chapter 6](#k8s-secrets-config) covers. The add-on's Key Vault integration differs between modes, so check the current app routing docs for your Gateway API mode.

CloudCart's rule: **Let's Encrypt through cert-manager** for every `*.cloudcart.example` host name on gateways; **Key Vault** for the Front Door edge certificate and the partner mTLS CA; **never** `kubectl create secret tls` by hand.

> **Boundary check:** Key Vault auto-renewal renews the certificate *in Key Vault*. Every copy elsewhere (a synced Secret, a gateway listener) must pick up the new version, so test the whole chain once, end to end, before you trust it in a year's time.

### Canary weights in HTTPRoute

A canary sends a small share of real traffic to a new version and watches it before sending more. The concept is in the Services track ([canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting)). Here's the Kubernetes mechanism.

With plain Deployments, the only lever is **replica ratio**: 1 new pod out of 10 gets about 10% of traffic. It's coarse, and scaling changes the ratio. With an HTTPRoute, you run **two Services** (`checkout-api-stable` and `checkout-api-canary`, each selecting its own Deployment) and set **weights** on the `backendRefs`. The router splits requests by weight regardless of pod counts. A 95/5 split stays 95/5 whether the canary has 1 pod or 10.

You can also route **by header first**: a rule matching `x-cloudcart-canary: true` sends internal testers to the canary 100% of the time, and a second rule splits everyone else by weight. Rules are evaluated by precedence, so the header match wins for testers.

**The everyday analogy:** a restaurant trying a new dish. Replica ratio is "one chef in ten cooks the new recipe": hire more chefs and the share changes. Weights are "one plate in twenty gets the new recipe", whoever's cooking. The header rule is the staff table that always gets it first.

#### Worked example: replica ratio versus weights

Illustrative: `checkout-api` stable at 18 pods, canary at 2.

| Lunchtime event | Replica ratio, one Service | HTTPRoute weights 95/5 |
|---|---|---|
| Start | 2 of 20 pods, about 10% of traffic | 5% |
| HPA scales stable to 38 pods | Canary drops to 5% by accident | Still 5% |
| Canary crashes to 0 ready pods | Its share falls to 0 | 5% of requests fail until the weight is set to 0 |

The last row is the catch: weights don't follow health. The router sends 5% to the canary Service whatever is behind it, so the rollback lever (weight to 0) must be quick, or automated as in Chapter 10.

```mermaid
stateDiagram-v2
  [*] --> Testers: header rule only, 0 percent public
  Testers --> W5: weights 95 and 5
  W5 --> W25: error rate and p99 within budget for 30 minutes
  W25 --> W50: still healthy
  W50 --> Promoted: stable Deployment updated to the new image
  W5 --> RolledBack: errors above threshold
  W25 --> RolledBack: errors above threshold
  W50 --> RolledBack: errors above threshold
  RolledBack --> [*]: canary weight 0, investigate
  Promoted --> [*]: canary weight 0, canary scaled down
```

*Every arrow is a one-line weight change in Git. In [Chapter 10](#k8s-gitops), Argo Rollouts automates these steps and the analysis between them.*

Three cautions:

- **Weights split requests, not users.** One shopper's basket calls can hit both versions. If the versions aren't compatible (a changed response shape, a new cookie), use header or cookie matching for stickiness, or make the versions compatible.
- **The database doesn't canary.** Both versions talk to the same data. Schema changes need expand-and-contract, covered in [the database section of the Services deployments chapter](#services-deployments/h-the-database-where-zero-downtime-goes-to-die).
- **Long-lived connections split once.** Weights are applied per request for HTTP, but a WebSocket or a long gRPC stream is pinned to whichever version it started on. Expect the real share to lag the weight for those clients.

> **Mini-challenge:** the checkout squad sets weights to `stable: 100, canary: 0` to roll back, but leaves the tester header rule in place. Who can still reach the canary?
>
> <details><summary>Answer</summary>
>
> Anyone whose request carries `x-cloudcart-canary: true` through Front Door, and that isn't only testers. Rule 2's header removal applies only to requests that matched rule 2, so a curious shopper who sets the header lands on rule 1 and the broken version. Strip the header at Front Door for traffic from outside CloudCart's own network (a rules engine action; check the current docs), and remove the tester rule or scale the canary to zero once you've rolled back.
>
> </details>

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Gateway API for every new HTTP route on AKS.** It's the standard, it's typed, and it's portable between app routing Istio, AGC and other implementations.
- **AGC** when you want the L7 data plane managed by Azure and outside your nodes, need fast config changes at high route churn, want an Azure WAF close to the pods, or run large public traffic where proxy pods would compete with app pods.
- **App routing Gateway API on Istio** for internal gateways, smaller clusters, non-production, and when you want everything in-cluster with no extra Azure resource.
- **Front Door in front** when you serve users across regions, need caching or a global WAF, or plan multi-region failover.
- **cert-manager with DNS-01** for every certificate whose host name you control in Azure DNS.
- **ListenerSet** once you have several teams who each need their own host names on a shared Gateway.

### When NOT to use it

- **Don't start new work on the NGINX add-on or upstream ingress-nginx.** It's unpatched.
- **Don't run a service mesh just to get canary weights.** HTTPRoute weights do that at the edge. Consider a mesh for east-west mTLS and policy, and decide that separately ([Zero Trust: when mTLS is worth it](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill)).
- **Don't put two WAFs in one request path** unless you've a documented reason and an owner tuning both.
- **Don't use `allowedRoutes: All`** on a shared public Gateway.
- **Don't route internal service-to-service calls through the public gateway.** Use Services and cluster DNS, or a mesh.
- **Don't use HTTP-01** behind Front Door unless you've tested that the challenge path reaches the cluster.

### Hard boundaries and costs

| Boundary | Detail |
|---|---|
| NGINX add-on patches | Ended **2026-11-30**. Upstream ingress-nginx: no releases since March 2026. |
| Gateway API version | **v1.5** (patch v1.5.1). Features beyond that: check the release notes. |
| Managed CRDs and app routing Istio | GA in AKS release **v20260428**. Don't also install the CRDs yourself. |
| AGC WAF | **DRS 2.1 only**, no HTTP DDoS rule set. Front Door and App Gateway v2 have DRS 2.2. |
| AGC subnet | A delegated subnet for the association. Check the minimum size in the docs before Govind carves the VNet. |
| AGC and CNI mode | Direct-to-pod routing. Check supported CNI modes for your setup. |
| In-cluster proxy cost | Envoy pods use node CPU and memory. Budget requests and limits, an HPA and a PodDisruptionBudget. |
| AGC cost | Billed as an Azure resource, by components such as frontends, associations and capacity units. Check the pricing page. |
| Certificate lifetimes | Shrinking toward 47 days by 2029. Manual renewal stops being possible. |
| Ingress API | Frozen. Still supported, but it won't gain features. |

```mermaid
quadrantChart
  title Ingress options on AKS, operational burden vs control
  x-axis Low operational burden --> High operational burden
  y-axis Less control --> More control
  quadrant-1 Powerful but heavy
  quadrant-2 Sweet spot
  quadrant-3 Simple and limited
  quadrant-4 Avoid
  AGC with Front Door: [0.3, 0.7]
  AGC alone: [0.25, 0.55]
  App routing Istio Gateway: [0.4, 0.62]
  Self-managed Envoy Gateway: [0.75, 0.85]
  Managed NGINX add-on: [0.55, 0.35]
  Upstream ingress-nginx: [0.85, 0.4]
  ACA built-in ingress: [0.1, 0.2]
```

*The two NGINX options moved into "avoid" when their patches stopped. Nothing about their features changed.*

## AKS vs Azure Container Apps lens

Azure Container Apps (ACA) gives every app a **built-in, Envoy-based ingress**. You set `ingress.external`, a target port and, optionally, a custom domain. ACA handles the rest:

| Concern | AKS with Gateway API | Azure Container Apps |
|---|---|---|
| Who runs the proxy | You (app routing Istio) or Azure (AGC) | Azure, invisible to you |
| Routing model | HTTPRoute: host, path, headers, weights across many Services | Per app: one app per host name; path routing across apps needs Front Door, App Gateway or APIM in front |
| Canary weights | `backendRefs` weights, header rules | Revision traffic weights and revision labels |
| Certificates | cert-manager or Key Vault, you automate | **Free managed certificates** for custom domains, or bring your own from Key Vault |
| WAF | Front Door, or AGC WAF on DRS 2.1 | Front Door or Application Gateway in front |
| Cross-team sharing | Shared Gateway, ListenerSet, ReferenceGrant | Each app owns its ingress; the environment is the shared boundary |
| Escape hatches | Typed filters, implementation policies | Few: IP restrictions, CORS, session affinity, client certificates |

What ACA abstracts is exactly what bit CloudCart in month 4: **the proxy's patch level and the certificate's renewal**. It's a hotel with a front desk you never staff. Both are Azure's problem on ACA. What you lose is the routing model: one host name fronting thirty services by path is a Gateway API strength and an ACA weak spot. Malini's loyalty squad, which has three apps on one sub-domain, notes this for the debate in [Chapter 11](#k8s-aks-vs-aca). The service-level comparison is in [Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) and [Q36 of the Services interview bank](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

> **Mini-challenge:** the loyalty squad wants `rewards.cloudcart.example/points`, `/offers` and `/history` served by three separate container apps on ACA. What do they need in front, and what do they not need to think about?
>
> <details><summary>Answer</summary>
>
> ACA gives each app its own ingress and host name, so path routing across three apps needs something in front: Front Door (which CloudCart already runs), Application Gateway or API Management. They don't need to think about the proxy's patches or certificate renewal if they use ACA's managed certificates.
>
> </details>

## Production YAML and commands

Everything below is what CloudCart runs on `aks-cloudcart-prod-uks`. Fields marked "shape only" are AKS- or AGC-specific names that change between releases; check the current docs before you copy them.

### 1. Turn on managed Gateway API CRDs and app routing Istio

```bash
RG=rg-cloudcart-prod-uks
AKS=aks-cloudcart-prod-uks

# Managed Gateway API CRDs (Standard channel), GA in AKS release v20260428.
az aks update -g $RG -n $AKS --enable-gateway-api

# App routing with Gateway API on Istio, for the internal gateway.
# Shape only: check `az aks approuting --help` for the current command form.
az aks approuting enable -g $RG -n $AKS --enable-app-routing-istio

# What did we get?
kubectl get crd | grep gateway.networking.k8s.io
kubectl get gatewayclass
# Note the GatewayClass name the add-on installed; it is used below.

# Workload identity is needed by the ALB Controller and cert-manager.
az aks update -g $RG -n $AKS --enable-oidc-issuer --enable-workload-identity
```

### 2. The internal Gateway (app routing Istio)

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: gw-internal
  namespace: platform
  annotations:
    # cert-manager reads this and creates a Certificate per HTTPS listener.
    cert-manager.io/cluster-issuer: letsencrypt-dns
    # Keep the Load Balancer private. Shape only: check how the add-on
    # passes Service annotations to the generated Load Balancer.
    service.beta.kubernetes.io/azure-load-balancer-internal: "true"
spec:
  gatewayClassName: approuting-istio      # shape only: use the name kubectl get gatewayclass shows
  listeners:
    - name: https-ops
      protocol: HTTPS
      port: 443
      hostname: ops.internal.cloudcart.example
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: ops-internal-tls        # written and renewed by cert-manager
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels:
              cloudcart.io/internal-gateway: "true"
```

Give the Envoy deployment the same care as any workload: a PodDisruptionBudget, zone spread, and requests and limits sized from load tests. Check the add-on docs for how to set replica counts and resources on the generated deployment.

### 3. The public Gateway (app routing Istio, behind Front Door)

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: gw-public
  namespace: platform
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-dns
spec:
  gatewayClassName: approuting-istio      # shape only: use the name kubectl get gatewayclass shows
  listeners:
    - name: http
      protocol: HTTP
      port: 80
      allowedRoutes:
        namespaces:
          from: Same                    # only the redirect route in platform
    - name: https-api
      protocol: HTTPS
      port: 443
      hostname: api.cloudcart.example
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: api-cloudcart-tls
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels:
              cloudcart.io/public-gateway: "true"
    - name: https-shop
      protocol: HTTPS
      port: 443
      hostname: shop.cloudcart.example
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: shop-cloudcart-tls
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels:
              cloudcart.io/public-gateway: "true"
---
# One redirect for every host: HTTP to HTTPS, owned by the platform team.
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: http-to-https
  namespace: platform
spec:
  parentRefs:
    - name: gw-public
      sectionName: http
  rules:
    - filters:
        - type: RequestRedirect
          requestRedirect:
            scheme: https
            statusCode: 301
```

### 4. The checkout route: Front Door lock, header canary, weights

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: checkout-api
  namespace: checkout
  labels:
    cloudcart.io/owner: checkout-squad
spec:
  parentRefs:
    - name: gw-public
      namespace: platform
      sectionName: https-api
  hostnames:
    - api.cloudcart.example
  rules:
    # Rule 1: internal testers always get the canary.
    - matches:
        - path:
            type: PathPrefix
            value: /checkout
          headers:
            - name: X-Azure-FDID          # only traffic that came through our Front Door
              value: 3f2a0c9e-0000-4000-8000-00000000fd01
            - name: x-cloudcart-canary
              value: "true"
      backendRefs:
        - name: checkout-api-canary
          port: 8080
    # Rule 2: everyone else, split by weight.
    - matches:
        - path:
            type: PathPrefix
            value: /checkout
          headers:
            - name: X-Azure-FDID
              value: 3f2a0c9e-0000-4000-8000-00000000fd01
      timeouts:
        request: 10s
      filters:
        - type: RequestHeaderModifier
          requestHeaderModifier:
            remove:
              - x-cloudcart-canary        # never trust it past this point
      backendRefs:
        - name: checkout-api-stable
          port: 8080
          weight: 95
        - name: checkout-api-canary
          port: 8080
          weight: 5
```

The Front Door ID above is illustrative. It's not a secret (it's sent on every request), but it is configuration, so keep it in one Kustomize component, not copied into 30 routes.

The canary Deployment, complete. The stable one is identical except for its name, label and image tag.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: checkout-api-canary
  namespace: checkout
spec:
  selector:
    app: checkout-api
    track: canary
  ports:
    - name: http
      port: 8080
      targetPort: http
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: checkout-api-canary
  namespace: checkout
spec:
  replicas: 2
  revisionHistoryLimit: 3
  selector:
    matchLabels:
      app: checkout-api
      track: canary
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  template:
    metadata:
      labels:
        app: checkout-api
        track: canary
    spec:
      automountServiceAccountToken: false
      terminationGracePeriodSeconds: 45
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels: { app: checkout-api, track: canary }
      securityContext:
        runAsNonRoot: true
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: api
          image: crcloudcart.azurecr.io/checkout-api:2.14.0
          ports:
            - name: http
              containerPort: 8080
          resources:
            requests: { cpu: 250m, memory: 384Mi }
            limits: { memory: 384Mi }          # no CPU limit, see Chapter 3
          readinessProbe:
            httpGet: { path: /healthz/ready, port: http }
            periodSeconds: 5
            failureThreshold: 2
          livenessProbe:
            httpGet: { path: /healthz/live, port: http }   # process only, never the database
            periodSeconds: 10
            failureThreshold: 3
          lifecycle:
            preStop:
              sleep: { seconds: 10 }   # let the gateway drop this endpoint before SIGTERM
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
```

The `preStop` sleep uses the native sleep action; on older clusters use a `sleep` binary, which chiseled images don't have. [Chapter 3](#k8s-pod-lifecycle) explains why the gap is needed.

### 5. ReferenceGrant: a route in one namespace, a Service in another

The loyalty squad's route sends `/loyalty/points` to a shared `points-api` Service in `catalog`. The catalog team consents:

```yaml
apiVersion: gateway.networking.k8s.io/v1beta1   # check which version your CRDs serve
kind: ReferenceGrant
metadata:
  name: allow-loyalty-routes
  namespace: catalog            # lives with the thing being exposed
spec:
  from:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      namespace: loyalty
  to:
    - group: ""
      kind: Service
      name: points-api          # one Service, not the whole namespace
```

### 6. cert-manager with Azure DNS and Workload Identity

```bash
# Identity for cert-manager, with DNS Zone Contributor on one zone only.
az identity create -g $RG -n id-cert-manager-prod
CLIENT_ID=$(az identity show -g $RG -n id-cert-manager-prod --query clientId -o tsv)
PRINCIPAL_ID=$(az identity show -g $RG -n id-cert-manager-prod --query principalId -o tsv)
ZONE_ID=$(az network dns zone show -g rg-dns -n cloudcart.example --query id -o tsv)
az role assignment create --assignee-object-id $PRINCIPAL_ID --assignee-principal-type ServicePrincipal \
  --role "DNS Zone Contributor" --scope $ZONE_ID

ISSUER=$(az aks show -g $RG -n $AKS --query oidcIssuerProfile.issuerUrl -o tsv)
az identity federated-credential create -g $RG --identity-name id-cert-manager-prod \
  --name aks-cert-manager --issuer "$ISSUER" \
  --subject system:serviceaccount:cert-manager:cert-manager \
  --audiences api://AzureADTokenExchange

# Values are shape only; check the chart's current keys.
helm upgrade --install cert-manager jetstack/cert-manager -n cert-manager --create-namespace \
  --set crds.enabled=true \
  --set config.enableGatewayAPI=true \
  --set-string podLabels."azure\.workload\.identity/use"=true \
  --set-string serviceAccount.labels."azure\.workload\.identity/use"=true \
  --set serviceAccount.annotations."azure\.workload\.identity/client-id"=$CLIENT_ID
```

```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-dns
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: platform-certs@cloudcart.example     # a team list, never a person
    privateKeySecretRef:
      name: letsencrypt-dns-account
    solvers:
      - dns01:
          azureDNS:
            subscriptionID: <sub>
            resourceGroupName: rg-dns
            hostedZoneName: cloudcart.example
            environment: AzurePublicCloud
            managedIdentity:
              clientID: <client-id of id-cert-manager-prod>
```

And the alert that would have turned CloudCart's Saturday into a Tuesday ticket, using cert-manager's own metrics (the alerting pipeline itself belongs to the [Observability and SRE track](#sre-story)):

```yaml
groups:
  - name: certificates
    rules:
      - alert: CertificateExpiresSoon
        expr: (certmanager_certificate_expiration_timestamp_seconds - time()) < 21 * 24 * 3600
        for: 1h
        labels: { severity: page }
        annotations:
          summary: "{{ $labels.namespace }}/{{ $labels.name }} expires in under 21 days"
      - alert: CertificateNotReady
        expr: certmanager_certificate_ready_status{condition="False"} == 1
        for: 30m
        labels: { severity: ticket }
```

For certificates that live outside cert-manager (Front Door's, a partner CA), alert on Key Vault's near-expiry events instead, as in [the rotation Function pattern](#sec-managed-identity/h-5-near-expiry-events-to-a-rotation-function).

### 7. The partner Gateway on AGC, with its WAF

```bash
# AGC itself lives in IaC with Front Door; the CLI shows the shape. Shape only: the alb CLI extension.
az extension add --name alb
az network alb create -g $RG -n agc-cloudcart-prod
az network alb frontend create -g $RG --alb-name agc-cloudcart-prod -n fe-partners
# Association to a delegated subnet Govind created for AGC.
az network alb association create -g $RG --alb-name agc-cloudcart-prod -n assoc-uks \
  --subnet /subscriptions/<sub>/resourceGroups/rg-net-prod-uks/providers/Microsoft.Network/virtualNetworks/vnet-cloudcart-prod-uks/subnets/snet-agc
```

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: gw-partners
  namespace: platform
  annotations:
    # Shape only: AGC bring-your-own annotations.
    alb.networking.azure.io/alb-id: /subscriptions/<sub>/resourceGroups/rg-cloudcart-prod-uks/providers/Microsoft.ServiceNetworking/trafficControllers/agc-cloudcart-prod
    cert-manager.io/cluster-issuer: letsencrypt-dns
spec:
  gatewayClassName: azure-alb-external
  addresses:
    - type: alb.networking.azure.io/alb-frontend   # shape only
      value: fe-partners
  listeners:
    - name: https-partners
      protocol: HTTPS
      port: 443
      hostname: partners.cloudcart.example
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: partners-cloudcart-tls
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels:
              cloudcart.io/partner-gateway: "true"
```

The ALB Controller itself is installed with Helm and authenticates with Workload Identity; follow the AGC quickstart for the identity and role assignments it needs.

```yaml
# Shape only: AGC WAF custom resource. The policy itself (DRS 2.1, custom rules)
# lives in Bicep with the rest of the edge.
apiVersion: alb.networking.azure.io/v1
kind: WebApplicationFirewallPolicy
metadata:
  name: waf-partners
  namespace: platform
spec:
  targetRef:
    group: gateway.networking.k8s.io
    kind: Gateway
    name: gw-partners
    namespace: platform
    sectionNames: ["https-partners"]
  webApplicationFirewall:
    id: /subscriptions/<sub>/resourceGroups/rg-edge/providers/Microsoft.Network/ApplicationGatewayWebApplicationFirewallPolicies/waf-agc-partners
```

Start in **Detection** mode for two weeks, tune exclusions with the partner team, then switch to **Prevention**. The tuning method is in [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score); remember AGC's policy must stay on **DRS 2.1**.

### 8. Debugging commands

```bash
kubectl get gateway -A
kubectl describe gateway gw-public -n platform        # Accepted, Programmed, per-listener attachedRoutes
kubectl get httproute -A
kubectl describe httproute checkout-api -n checkout   # per-parent Accepted and ResolvedRefs, with reasons
kubectl get referencegrant -A
kubectl get certificate -A                            # READY column
kubectl describe certificate api-cloudcart-tls -n platform
kubectl get certificaterequest,order,challenge -A     # where an ACME issuance is stuck
kubectl get endpointslices -n checkout -l kubernetes.io/service-name=checkout-api-canary

# What the client sees: the certificate's dates and chain.
openssl s_client -connect api.cloudcart.example:443 -servername api.cloudcart.example </dev/null 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates

# Is anything still on NGINX?
kubectl get ingress -A
kubectl get ingressclass
```

### 9. Runbook: migrating an Ingress to an HTTPRoute

CloudCart moved 41 Ingresses in five weeks without a customer-visible change. The steps:

1. **Inventory.** List every Ingress, its annotations and its owner. `kubectl get ingress -A -o json | jq` into a spreadsheet, one row per annotation per Ingress.
2. **Classify** each annotation: has a Gateway API field, has an implementation policy, or needs a code or design change. Snippets are always the last kind.
3. **Generate drafts.** The Kubernetes SIG project **ingress2gateway** converts Ingress objects (and some provider annotations) to Gateway API. Treat its output as a draft: check annotation coverage for your provider and review every file.
4. **Stand up the Gateway in parallel** on a new IP. The old NGINX keeps serving.
5. **Test with the new IP** using `curl --resolve api.cloudcart.example:443:<new-ip>`, and run the route's contract tests.
6. **Shift traffic at the edge.** In Front Door, add the new gateway as an origin in the origin group with a low weight, then raise it. No DNS change, and rollback is a weight.
7. **Watch for one full business cycle** (CloudCart used a week including a Saturday peak).
8. **Remove the old origin**, delete the Ingress, and finally disable the NGINX add-on mode.

```mermaid
mindmap
  root((Ingress annotations to Gateway API))
    Typed fields
      rewrite-target becomes URLRewrite filter
      ssl-redirect becomes RequestRedirect route
      canary-weight becomes backendRefs weight
      proxy-read-timeout becomes timeouts
      custom headers become header modifier filters
    Policies
      rate limiting
      session affinity
      backend TLS
      health checks
    Redesign
      configuration-snippet
      server-snippet
      regex captures
      auth-url calls
```

*Typed fields move mechanically. Policies depend on your implementation. Snippets are a conversation with the owning team.*

Side by side, the basket service's Ingress and its replacement:

```yaml
# BEFORE: Ingress on managed NGINX (unpatched after 2026-11-30)
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: basket-api
  namespace: basket
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /$2
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/proxy-read-timeout: "15"
    nginx.ingress.kubernetes.io/configuration-snippet: |
      more_set_headers "X-Served-By: basket";
spec:
  ingressClassName: webapprouting.kubernetes.azure.com
  tls:
    - hosts: [api.cloudcart.example]
      secretName: api-cloudcart-tls        # the hand-made Secret that expired
  rules:
    - host: api.cloudcart.example
      http:
        paths:
          - path: /basket(/|$)(.*)
            pathType: ImplementationSpecific
            backend:
              service:
                name: basket-api
                port: { number: 8080 }
```

```yaml
# AFTER: HTTPRoute on the shared gw-public Gateway
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: basket-api
  namespace: basket
  labels:
    cloudcart.io/owner: basket-squad
spec:
  parentRefs:
    - name: gw-public             # TLS and redirect now belong to the Gateway
      namespace: platform
      sectionName: https-api
  hostnames: [api.cloudcart.example]
  rules:
    - matches:
        - path: { type: PathPrefix, value: /basket }
          headers:
            - name: X-Azure-FDID
              value: 3f2a0c9e-0000-4000-8000-00000000fd01
      timeouts:
        request: 15s                       # was proxy-read-timeout
      filters:
        - type: URLRewrite                 # was rewrite-target with a regex
          urlRewrite:
            path:
              type: ReplacePrefixMatch
              replacePrefixMatch: /
        - type: ResponseHeaderModifier     # was a raw NGINX snippet
          responseHeaderModifier:
            set:
              - name: X-Served-By
                value: basket
      backendRefs:
        - name: basket-api
          port: 8080
```

| Ingress line | Where it went | Who owns it now |
|---|---|---|
| `tls.secretName` | Gateway listener `certificateRefs`, issued by cert-manager | Platform team |
| `ssl-redirect` | The single `http-to-https` route | Platform team |
| `rewrite-target` with regex | `URLRewrite` with `ReplacePrefixMatch` | Basket squad |
| `proxy-read-timeout` | `timeouts.request` | Basket squad |
| `configuration-snippet` | `ResponseHeaderModifier` | Basket squad |
| `ingressClassName` | `parentRefs` to a named Gateway and listener | Basket squad, within what the Gateway allows |

Note one behaviour change to test: the old regex `/basket(/|$)(.*)` also matched `/basketball`. `PathPrefix` matches whole path segments, so `/basketball` no longer goes to the basket service. That's a fix, but test for it.

> **Mini-challenge:** during week 3, Front Door sends 50% of traffic to the new gateway. A partner reports that `GET /basket/` (with a trailing slash) returns different results from each gateway. What's the likely difference, and how do you check?
>
> <details><summary>Answer</summary>
>
> The rewrite. NGINX's `/$2` turned `/basket/` into `/`, and `ReplacePrefixMatch: /` should too, but implementations have differed on slash handling at segment boundaries. Call both gateways with `curl --resolve` for `/basket`, `/basket/` and `/basket/items`, and compare what the pod receives in its access log. Pin the behaviour in the route's contract tests.
>
> </details>

```mermaid
timeline
  title CloudCart's ingress migration, month 4 to month 5
  section Week 1
    Inventory : 41 Ingresses, 23 annotations, owners assigned
    Platform : managed CRDs on, gw-public and gw-internal created
  section Week 2
    Certificates : cert-manager with DNS-01, every listener issued
    First moves : 14 plain Ingresses converted and tested by IP
  section Week 3
    Edge : Front Door origin weights 10, 50, 100 to the new gateway
    Annotations : 15 annotation Ingresses converted
  section Week 4
    Hard cases : 6 rewrite and 6 snippet Ingresses redesigned
  section Week 5
    Retire : NGINX origin removed, Ingress objects deleted, add-on NGINX mode off
```

*Edge weights in Front Door made every step reversible in seconds.*

### Production checklist

- [ ] No Ingress objects remain; the NGINX mode of app routing is disabled; upstream ingress-nginx isn't installed anywhere.
- [ ] Gateway API CRDs come from exactly one source (AKS managed CRDs).
- [ ] Every Gateway uses `allowedRoutes` with `Same` or a `Selector`, never `All`.
- [ ] Namespace labels that grant Gateway attachment can be set only by the platform team.
- [ ] Every HTTPRoute has an owner label and reports `Accepted` and `ResolvedRefs` as `True`.
- [ ] Cross-namespace references exist only through ReferenceGrants scoped to named Services.
- [ ] Public routes match the `X-Azure-FDID` header (or use a Private Link origin), so the edge WAF can't be bypassed.
- [ ] Exactly one WAF in each request path; AGC WAF policies on DRS 2.1, Front Door on DRS 2.2.
- [ ] Every certificate comes from cert-manager or Key Vault; nobody runs `kubectl create secret tls`.
- [ ] Alerts fire at 21 days to expiry and on any Certificate not Ready for 30 minutes.
- [ ] In-cluster gateway pods have requests, limits, an HPA, a PodDisruptionBudget and zone spread.
- [ ] Backends have readiness probes and a `preStop` delay so endpoint removal beats SIGTERM.
- [ ] Canary changes are weight changes in Git, with a documented rollback (weight to 0).

## War stories

> **War story:** the Saturday certificate. CloudCart's expired `api` certificate is this chapter's crisis, and its lesson is general: **the outage wasn't caused by the expiry, but by the absence of a process**. The fix wasn't "set a reminder"; it was removing the human from issuance and renewal, and alerting on a metric. Six weeks later, cert-manager renewed 19 certificates during a bank holiday weekend and nobody noticed, which is the point.

> **War story:** the route that stole `/checkout`. During week 3, a test HTTPRoute in the `loyalty` namespace, written to try a new rewards banner, listed `hostnames: [api.cloudcart.example]` and a `PathPrefix` of `/`. On the old NGINX, a broad rule like that from any namespace would have quietly merged in. On the new Gateway, it was rejected: `loyalty` didn't yet carry the `cloudcart.io/public-gateway` label, and `kubectl describe` showed `NotAllowedByListeners`. The control that protected checkout was one line of `allowedRoutes`. Before you relax it, remember that Gateway API's precedence rules (longest prefix wins) would have protected `/checkout` from a `/` route, but not from a second `/checkout` route.

> **War story:** the double WAF. A month after go-live, the partner team reported intermittent 403s on large order uploads. The partner API had been temporarily routed through Front Door *and* still had the AGC WAF attached. Front Door's DRS 2.2 policy had an exclusion for the upload body; AGC's DRS 2.1 policy didn't, and nobody looked at AGC's logs because "the WAF is at the edge". The fix was the rule from the start: one WAF per path, with an owner. Removing the AGC policy from that route took a minute; finding it took two days.

## Interview corner

**Q: Ingress or Gateway API for a new AKS platform today, and why?**
Gateway API. Upstream ingress-nginx is retired and the AKS managed NGINX lost patches on 2026-11-30, but the deeper reason is the role split: Gateway owns listeners and certificates, HTTPRoute owns paths, ReferenceGrant makes cross-namespace access explicit. You get typed filters, weights and status conditions instead of vendor annotations. See [Tier 2](#k8s-interview-tier2).

**Q: App routing on Istio or Application Gateway for Containers?**
AGC when you want Azure to run the L7 data plane outside your nodes, need fast route churn, direct-to-pod routing or an Azure WAF near the pods (DRS 2.1). App routing Istio when you want everything in-cluster, for internal gateways, and when an extra Azure resource isn't justified. Both speak Gateway API, so the routes are portable. Mention node cost of in-cluster proxies and CNI support for AGC.

**Q: How do you stop people bypassing Front Door to reach your AKS gateway?**
Private Link origin where supported; otherwise match the `X-Azure-FDID` header in every route (or a WAF custom rule) so direct requests get 404s, and restrict network paths where the product allows it. Then one WAF per path. The full edge design is [Q48 in the Azure Infrastructure Tier 3 bank](#az-interview-tier3/h-q48-design-the-edge-for-aethercorp-s-customer-portal-azure-front-door-application-gateway-and-aks-where-does-the-waf-go-and-how-do-you-stop-people-bypassing-front-door).

**Q: A rolling deployment causes a burst of 502s behind the gateway, even with readiness probes passing. Where do you look?**
The termination race: the endpoint removal propagating to the router and SIGTERM reaching the container happen in parallel. Add a `preStop` delay, handle SIGTERM gracefully, and set `terminationGracePeriodSeconds` longer than both. The exact walkthrough is in [Tier 3](#k8s-interview-tier3).

**Q: How do you guarantee a certificate never expires in production again?**
Remove humans from issuance: cert-manager with DNS-01 and workload identity, or Key Vault auto-renewal; alert on days-to-expiry and on not-Ready status; no hand-made TLS Secrets, enforced by policy. Lifetimes are heading to 47 days, so manual renewal won't survive anyway.

## Check your understanding

1. **Recall:** in Gateway API, which object does the platform team own, and which does an app team own?

<details><summary>Answer</summary>

The platform team owns the Gateway (listeners, ports, host names, certificates, which namespaces may attach). App teams own HTTPRoutes in their own namespaces. The infrastructure provider owns the GatewayClass.

</details>

2. **What happens if** an HTTPRoute points at a Service in another namespace with no ReferenceGrant?

<details><summary>Answer</summary>

The route reports `ResolvedRefs: False` with reason `RefNotPermitted`, and that backend gets no traffic. The fix is a ReferenceGrant created by the target namespace's owner.

</details>

3. **What happens if** cert-manager loses its DNS permission on day 55 of a 90-day certificate?

<details><summary>Answer</summary>

Renewal fails from day 60 and retries quietly. With CloudCart's alerts, a not-Ready ticket fires within the hour and the 21-day expiry page on day 69. Without them, customers find out on day 90.

</details>

4. **Which would you choose** for a partner API that partners call directly, needs a WAF, and must not add proxy load to the nodes: app routing Istio or AGC?

<details><summary>Answer</summary>

AGC with its WAF on DRS 2.1: Azure runs the data plane outside the nodes and the WAF sits close to the pods. That's CloudCart's choice for the partner gateway.

</details>

5. **Which would you choose** to stop direct requests bypassing Front Door: an `X-Azure-FDID` header match alone, or the header match plus a network restriction or Private Link origin?

<details><summary>Answer</summary>

Both together. A header can be forged by anyone who learns the ID; the network restriction makes sure the request also came from Front Door.

</details>

## Key takeaways

- **Ingress is frozen; ingress-nginx is retired; the AKS managed NGINX lost patches on 2026-11-30.** Treat NGINX as legacy you migrate away from.
- **Gateway API v1.5** splits routing by role: GatewayClass, Gateway, HTTPRoute, ReferenceGrant, and now ListenerSet in Standard.
- **On AKS**, use managed Gateway API CRDs and app routing on Istio for in-cluster gateways, or **AGC** for an Azure-managed data plane that routes straight to pod IPs.
- **AGC's WAF is DRS 2.1 only**; Front Door and Application Gateway v2 have DRS 2.2. One WAF per request path.
- **Lock origins to your Front Door**, or the edge WAF is optional for attackers.
- **Certificates are perishable.** cert-manager with DNS-01 and workload identity, or Key Vault auto-renewal, plus an expiry alert. Never a hand-made TLS Secret.
- **Canaries are weights in an HTTPRoute**, with header rules for testers and a weight of 0 as rollback.
- **Migrate with parallel gateways and edge weights**, so every step is reversible.

## Sources

- Kubernetes blog: [Ingress NGINX retirement](https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/) and [Ingress-nginx CVE-2025-1974](https://kubernetes.io/blog/2025/03/24/ingress-nginx-cve-2025-1974/)
- AKS engineering blog: [Ingress NGINX update for AKS](https://blog.aks.azure.com/2025/11/13/ingress-nginx-update)
- Microsoft Learn: [App routing with Gateway API on AKS](https://learn.microsoft.com/azure/aks/app-routing-gateway-api)
- Kubernetes docs: [Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/) and [Gateway API](https://kubernetes.io/docs/concepts/services-networking/gateway/)
- Kubernetes blog: [Gateway API v1.5](https://kubernetes.io/blog/2026/04/21/gateway-api-v1-5/)
- Gateway API project: [gateway-api.sigs.k8s.io](https://gateway-api.sigs.k8s.io/) and [ingress2gateway](https://github.com/kubernetes-sigs/ingress2gateway)
- Microsoft Learn: [Application Gateway for Containers overview](https://learn.microsoft.com/azure/application-gateway/for-containers/overview) and [AGC Web Application Firewall](https://learn.microsoft.com/azure/application-gateway/for-containers/web-application-firewall)
- Microsoft Learn: [WAF rule set support policy](https://learn.microsoft.com/azure/web-application-firewall/ruleset-support-policy) and [Application Gateway v1 retirement](https://learn.microsoft.com/azure/application-gateway/v1-retirement)
- Microsoft Learn: [Azure Front Door documentation](https://learn.microsoft.com/azure/frontdoor/)
- cert-manager: [documentation](https://cert-manager.io/docs/), including the Azure DNS solver and Gateway API support
- Let's Encrypt: [letsencrypt.org/docs](https://letsencrypt.org/docs/)
- CA/Browser Forum: [cabforum.org](https://cabforum.org/)
- Microsoft Learn: [Supported Kubernetes versions in AKS](https://learn.microsoft.com/azure/aks/supported-kubernetes-versions)
- Microsoft Learn: [Azure Container Apps ingress](https://learn.microsoft.com/azure/container-apps/ingress-overview) and [custom domains and managed certificates](https://learn.microsoft.com/azure/container-apps/custom-domains-managed-certificates)
