---
title: Chapter 5 · Ingress, Gateway API and TLS
track: Kubernetes and AKS
date: 2026-12-02
summary: Why CloudCart had to leave managed NGINX after its patches stopped on 2026-11-30, how L7 routing by host and path works inside a cluster, why the Ingress API stopped growing, how Gateway API v1.5 splits the job between platform and app teams, how AKS app routing on Istio and Application Gateway for Containers use it, where Front Door and the AGC WAF fit, how cert-manager and Key Vault stop certificates expiring, and a tested step-by-step guide to move every Ingress to an HTTPRoute with canary weights.
---

On a Monday morning, Ritu's calendar shows one short line that she wrote to herself months ago. By the evening, nobody in the room calls it a small thing. After this chapter, you can send each request to the right service and replace the front door of a cluster while customers walk through it. And no certificate will end on a day that surprises you.

## Learning objectives

After reading this page, you'll be able to:

- Explain what an L7 router does with a request.
- Compare the Ingress API with Gateway API.
- Choose between app routing, Application Gateway for Containers and Front Door.
- Keep TLS certificates renewed and watched.
- Move from Ingress to Gateway API with a way back.

## In short

Every customer request to CloudCart comes in through one entry point. Behind it are thirty services in five namespaces (separate areas inside a cluster). Something must read each request and choose the service for it.

That something is the **layer 7 (L7) router**. It is a reverse proxy (a server that receives requests for other servers). It reads the host name, the path and the headers. It terminates TLS (ends the encryption) and sends the request to the right pods.

For most of Kubernetes' life, you described this routing with an **Ingress** object. You ran an **ingress controller** (a program that follows that object), usually **ingress-nginx**. Two facts end this for CloudCart:

- **Upstream ingress-nginx is retired.** The Kubernetes project announced this on 11 November 2025. Basic maintenance ended in March 2026. There have been no releases and no CVE fixes (fixes for known security holes) since then.
- **The AKS app routing add-on's managed NGINX got patches only until 30 November 2026.** That date has now passed. If you still run it, your public entry point has no security patches. Your money goes through that entry point.

The replacement is **Gateway API**, now at **v1.5**. Ingress used one object for too many jobs. Gateway API uses a few smaller objects, one for each role:

- a **GatewayClass** (which proxy product to use; the infrastructure provider owns it);
- a **Gateway** (which ports, host names and certificates to listen on; the platform team owns it);
- **HTTPRoutes** (which paths go to which services; app teams own them);
- **ReferenceGrants** (clear permission to point at something in another namespace);
- and **ListenerSets**, new to the Standard channel in v1.5. They let app teams add their own host names and certificates to a shared Gateway.

On AKS you have two managed ways to run it:

- **App routing with Gateway API on Istio**, plus **managed Gateway API CRDs** (custom object types that AKS installs for you). Both went GA (generally available, fully supported) in AKS release v20260428. The proxy runs inside your cluster.
- **Application Gateway for Containers (AGC)**. Azure manages this L7 load balancer outside your cluster. It sends traffic straight to pod IPs. Its **WAF** (web application firewall, a filter that blocks attacks) **went GA in November 2025 with DRS 2.1** (a set of firewall rules).

**Azure Front Door** can sit in front of either one. It gives one global entry point, caching and a WAF at the edge (close to users).

This chapter's second lesson is about **TLS**. A certificate has a fixed expiry date. CloudCart learned this on a Saturday morning.

The fix is automation. Use **cert-manager** with Let's Encrypt or your own CA (certificate authority, who signs certificates). Or use **Key Vault** certificates that renew themselves.

Either way, no person has to move them into the cluster.

> 🔗 **Deep dive:** the Azure Infrastructure track covers Front Door, Application Gateway and the WAF rule sets from the network side in [Global and regional load balancing](#az-load-balancing). This chapter stays inside the cluster. It links out when it reaches the edge.

## Words you need

| Word | Simple meaning |
|---|---|
| Layer 7 (L7) router | A proxy that chooses a service by reading the web request |
| TLS | The encryption used by HTTPS |
| Certificate | A signed file that proves a server's name, until a set date |
| Ingress | The older Kubernetes object for web routing |
| Gateway API | The newer set of Kubernetes objects for routing |
| Gateway | The object that says where and how to listen |
| HTTPRoute | The object that says which paths go to which service |
| Controller | A program that watches objects and makes them real |
| Annotation | A free text setting added to an object |
| WAF | A firewall that blocks web attacks |
| SNI | The host name a client sends when it starts TLS |
| Canary | A new version that gets a small part of the traffic first |
| Edge | The first place where internet traffic arrives |
| Front Door | Azure's global entry service |

## The cluster crisis

### Month 4, Monday 09:10: the calendar entry

In month 4, a calendar reminder appears. **Ritu** set it for herself in the week CloudCart's first cluster went live. It says one thing: *managed NGINX: patches end 30 November 2026*.

She reads it twice. Then she opens the cluster and types `kubectl get ingress -A | wc -l`. The answer is 42, including the header line. That is a lot of work nobody has planned. Every shopper, every mobile checkout and every partner order goes through this software.

The platform team moved CloudCart to `aks-cloudcart-prod-uks`. At that time they made a sensible choice. They turned on the **app routing add-on**, which gave them a managed NGINX ingress controller. Every team wrote Ingress objects the way the blog posts showed. It worked. After that, nobody thought about the ingress layer.

Ritu brings the reminder to the Monday platform review. **You** ask the obvious question: how much do we have?

Manoj needs most of the day to collect the answer:

- **41 Ingress objects** across the `basket`, `catalog`, `checkout`, `loyalty` and `platform` namespaces.
- **23 distinct `nginx.ingress.kubernetes.io/*` annotations** (different settings) in use.
- **6 Ingresses with `configuration-snippet`**. This puts raw NGINX configuration into the shared proxy.
- **3 different ways of doing redirects**. 2 of them conflict.
- **No owner field anywhere.** People copied the annotations from Stack Overflow answers and older services.

```mermaid
pie title The 41 Ingress objects, by how hard they are to move
  "Plain host and path, no annotations" : 14
  "Standard annotations with a Gateway API field" : 15
  "Rewrite or regex paths" : 6
  "configuration-snippet, raw NGINX" : 6
```

*You can move fourteen in one afternoon. The real work is in the six with raw NGINX snippets.*

Manoj tells the room: "We don't have an ingress layer. We have forty-one small NGINX configs that share one process."

### Month 4, Saturday 07:42: the certificate

Five days later, CloudCart's entry point fails in a different way. The migration plan is not even written yet.

At 07:42 on Saturday, the alert system calls **Kiran**, the on-call SRE (the person who keeps the site running). The mobile app's error rate has jumped from almost zero to almost every request. The web shop still works. Test checks against `api.cloudcart.example` all fail with the same message: the certificate has expired.

```mermaid
timeline
  title Month 4, Saturday, the expired certificate
  section Morning
    00.00 : Certificate for api.cloudcart.example passes its notAfter time
    00.05 : Mobile apps with fresh TLS sessions start failing
    07.42 : Mobile error rate alert pages Kiran
    07.55 : Synthetic check confirms an expired certificate
    08.20 : Nobody can find where the certificate came from
  section Late morning
    09.10 : Ritu finds a hand-made TLS Secret in the platform namespace
    09.35 : A new certificate is bought and uploaded by hand
    10.22 : Mobile traffic recovers
  section Monday
    10.00 : Blameless review, owner of the old certificate traced to a contractor who left
```

*Part of the site was down for more than ten hours, and for the first seven and a half nobody knew. The browser shop kept working only because its host name used a different certificate that renewed automatically.*

The review found this:

- **A contractor bought the `api` certificate by hand a year earlier.** They set up the mobile API's own domain. They uploaded the certificate as a `kubernetes.io/tls` Secret with `kubectl create secret tls`. One Ingress used it. The contractor left the company eight months later.
- **The renewal reminders went to the contractor's mailbox.** The company closed that mailbox when they left.
- **Monitoring checked that the API answered.** It did not check how much time the certificate had left. A certificate with one day left looked the same as one with a year left.
- **The shop's certificate kept working** because Ritu had set up a renewal script for that one domain early on. There were two host names and two processes. One process depended on a person.

Every mobile checkout failed. The mobile app brings about a third of CloudCart's weekend orders. The finance team estimates about £60,000 in lost and late orders (illustrative). Nobody blames the contractor. The platform allowed exactly what they did. There was no standard way to get certificates, so they made their own.

> **Aha!** A TLS certificate has a fixed expiry date. It works normally until that date, so you get no warning. Every certificate needs either automatic renewal or a named owner with an alert at 30 days. Only automatic renewal still works when you have many certificates.

> **Mini-challenge:** CloudCart's monitoring on that Saturday was a test check. It called `https://api.cloudcart.example/healthz` every minute and raised an alert on failure. Why did it give no warning before 00:00? What one extra measurement would have changed the outage into a normal Tuesday ticket?
>
> <details><summary>Answer</summary>
>
> The check asked "does it answer?". Until `notAfter` (the expiry time), the answer was yes. It measured the result, not the cause. You should measure **days until expiry**, from the certificate or from cert-manager's metrics. An alert at 21 days would have fired three weeks earlier. The team could then fix it calmly.
>
> </details>

### Month 4, Wednesday: the decision on the whiteboard

On Wednesday, Vikram asks for one plan that fixes both problems.

"Can't we keep NGINX for some quiet months?" he asks.

"After 30 November, nobody repairs it," Ritu says. "It stays quiet until somebody finds the next hole."

You write these rules on the whiteboard:

1. **Leave NGINX** before the missing patches turn into a security incident.
2. **Don't create the same problem again.** No more raw proxy snippets in app files. The platform team owns the listeners and certificates. App teams own their routes.
3. **No person ever handles a certificate again.** Automation issues and renews every certificate. You watch expiry as a metric. Customers must not be the ones who find it.
4. **Keep the edge simple.** Front Door already serves static files and blocks bots. Don't add a second WAF that nobody tunes.
5. **Canary releases at the router.** The checkout team wants to send 5% of traffic to a new version without a service mesh (an extra network layer between services).

Then you draw CloudCart's choice. Look for the two places where the proxy can live:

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

*Both options use Gateway API. This matters: the routes you write keep working whichever proxy you choose.*

This is the result. Later sections explain each choice:

- **Public traffic** for the shop and the API goes through Front Door Premium (with the edge WAF). Then it goes to a public Gateway on **app routing Gateway API on Istio**. AKS manages it. It runs inside the cluster, and the team uses the same product everywhere else.
- **Internal traffic** goes through a second app routing Istio Gateway on an internal load balancer. This covers the back-office admin APIs and the order tools on the private network.
- **The partner API** goes through **AGC** with the **AGC WAF on DRS 2.1**. Partners call it directly, without Front Door. It is CloudCart's first AGC setup. The team will reuse this pattern if proxies inside the cluster ever cost too much under public load.
- **Every route** is an HTTPRoute. **Every certificate** comes from cert-manager or Key Vault. Expiry is a Prometheus metric with an alert.

## Under the hood

First follow one request from the internet to a pod. After that, each product has an easy question to answer: which part of the way does it look after?

**TLS** is the encryption that protects a connection. A **certificate** proves the server is who it says it is.

### L7 routing: the post room analogy

Think of the post room in CloudCart's head office. All letters arrive at one address. The clerk does not open them, but reads the envelope. "Accounts, floor 3" goes to one tray. "Returns, floor 1" goes to another. If an envelope has a special seal, the clerk checks the seal before passing it on.

An L7 router is that clerk:

- **One address.** All traffic reaches one public IP (or a few). DNS (the internet's name lookup) points `shop.cloudcart.example` and `api.cloudcart.example` at it.
- **Read the envelope.** The router reads the **host name**, the **path**, the **method** and the **headers**. It gets the host name first from the TLS SNI field, then from the HTTP `Host` header.
- **Pick a tray.** A rule says `api.cloudcart.example/basket/*` goes to the `basket-api` Service. `/checkout/*` goes to `checkout-api`.
- **Check the seal.** The router **terminates TLS**. It holds the certificate and private key and decrypts the request. Ideally, it encrypts it again on the way to the backend.

Layer 4 load balancers can't do this. Examples are the Azure Load Balancer and a Kubernetes `Service` of type `LoadBalancer`. They see only IPs and ports, not paths. So a cluster with more than one public HTTP service needs an L7 router somewhere.

**In plain English:** one public address receives every web request. A router behind it reads the host name and path. It removes the encryption and passes the request to the service that owns that path.

But a post room handles each letter once. An L7 router often keeps a connection open and handles hundreds of requests on it. So it chooses the "tray" for each request, not for each connection. One client can reach several services through one connection.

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

*The router matches the host first, then the most specific path. A request with no match never reaches a pod.*

#### Worked example: three requests at 10:00 on a Saturday

| Request | What the router reads | Where it goes |
|---|---|---|
| `GET https://api.cloudcart.example/basket/items` | SNI and Host `api`, path `/basket/items` | `basket-api` pods |
| `POST https://api.cloudcart.example/checkout/quote` | Host `api`, path `/checkout/quote` | `checkout-api` pods |
| `GET https://api.cloudcart.example/admin` | Host `api`, path `/admin`, no rule | A `404` from the router; no pod ever sees it |

The third row is useful. Nobody outside can reach anything you did not route. So a "temporary" catch-all `/` rule is a security decision, not just a shortcut.

> **Boundary check:** an L7 router only understands protocols it can read. Raw TCP (for example a database), UDP, or an unknown protocol needs a layer 4 path or a TCP route. These have no routing by path.

**Edge cases and exceptions:**

- **SNI and Host disagree.** A client can open TLS for `shop` and then send `Host: api`. Good proxies refuse this, often with `421 Misdirected Request`. Check that yours does. If not, one certificate can open another host's routes.
- **Connection reuse across hosts.** Browsers may use one HTTP/2 connection for two host names that share a certificate and IP. If those hosts route differently, test it, or give them separate certificates.

### How a request reaches a pod, hop by hop

Inside AKS, a router that runs in the cluster is just a set of pods. For the NGINX add-on and for app routing on Istio, the path is:

1. **DNS** turns `api.cloudcart.example` into the public IP of an **Azure Load Balancer**.
2. The Load Balancer sends the TCP connection to a **node** (a server in the cluster). The Service setting `externalTrafficPolicy` decides which node.
   - With `Cluster` (the default), any node accepts it. **kube-proxy** (iptables or IPVS rules) or **Cilium's eBPF programs** then send it to a router pod. That pod may be on another node. This adds a network hop and hides the client IP behind SNAT (the source address is rewritten).
   - With `Local`, only nodes with a router pod pass the Load Balancer's health probe. So the client IP stays and there is no second hop.
3. The **router pod** (NGINX, or Envoy for Istio) completes the TLS handshake. It reads the HTTP request and finds a matching rule.
4. The router picks a **backend pod IP** directly from the Service's **EndpointSlices** (lists of ready pod addresses), not the Service's ClusterIP. This matters: the router balances load and retries by itself. It also knows when a pod is removed from the list.
5. The router opens (or reuses) a connection to the pod and sends the request.

**The everyday analogy:** parcel delivery. The Azure Load Balancer is the regional depot. It gives each parcel to a van (a node).

- With `externalTrafficPolicy: Cluster`, any van takes it. It may drive it to another van across town (the extra hop) and change the label on the way (SNAT).
- With `Local`, only vans that carry a router take parcels, so the original label stays.

But the depot does not know how many routers each van carries. So with `Local`, uneven router placement sends equal traffic to unequal capacity.

#### Worked example: two settings, one gateway

Illustrative: six nodes, three Envoy router pods on three of them.

| | `Cluster` | `Local` |
|---|---|---|
| Nodes passing the health probe | All six | The three with an Envoy pod |
| Client IP seen by Envoy | A node IP (after SNAT) | The real client IP |
| Extra hop between nodes | Often | Never |
| If an Envoy pod moves | Nothing changes at the Load Balancer | Probes fail on the old node, pass on the new one, after a few seconds |

"Our logs say that every shopper lives inside our own cluster," Sanjay says.

"That's `Cluster`," Manoj says. "The label was changed on the way. With `Local`, you see the real address."

CloudCart uses `Local` on `gw-public`, because rate limits and audit logs need the client IP. Behind Front Door, the client IP comes from the `X-Forwarded-For` header anyway, so trust that field there.

> **Boundary check:** none of this applies to AGC, which sends traffic straight to pod IPs. Also, `Local` is only as balanced as the spread of your router pods. So spread them across nodes and zones.

**Edge case: draining a router node.** You drain a node before you remove or upgrade it. The Load Balancer keeps sending new connections to that node until its probe fails. A `preStop` delay (a short wait before the pod stops) on the gateway pods covers this time. App pods use the same method.

AGC is very different in one way: it lives **outside** the cluster.

- Its data plane (the part that carries traffic) runs in Azure. It sends traffic **directly to pod IPs** in your VNet (your private Azure network).
- The **ALB Controller** runs in the cluster. It watches your Gateway API objects and EndpointSlices. It sends the configuration to the AGC resource through Azure Resource Manager.
- No proxy pods take CPU from your application pods. There is no `externalTrafficPolicy` hop to think about.

Sending straight to pods needs pod IPs that AGC can reach. Check the current docs for which CNI modes (network plugin modes: Azure CNI, CNI Overlay) your AGC setup supports. CloudCart moved to CNI Overlay with Cilium in [Chapter 4](#k8s-networking), so this check became part of the decision.

It is one reason the shop's public path stayed inside the cluster for now.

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

*The router learns pod addresses from the API server, not from DNS. When a pod is removed from an EndpointSlice, the router soon stops sending it new requests. This is half of the safe shutdown story in [Chapter 3](#k8s-pod-lifecycle).*

> **Watch out!** Two things happen at the same time, not one after the other. The router learns that a pod is removed, and the pod receives SIGTERM (the stop signal). The app may exit before the router updates its list. Then current and new requests get 502 errors. This race and the `preStop` fix are a classic interview question in [Tier 3](#k8s-interview-tier3). The full shutdown steps are in [Chapter 3](#k8s-pod-lifecycle).

### The controller pattern: how YAML becomes proxy configuration

Every ingress or gateway product is a **Kubernetes controller**. It is a loop that watches objects through the API server. It compares what you want with what exists, and then acts.

- **NGINX** writes its routing table into an `nginx.conf` file. Some changes (a new host, a certificate) need a **reload** of the worker processes. With many changes and long connections, reloads use memory and can drop WebSocket connections. The controller tries hard not to reload when only pod addresses change. Configuration changes still cause reloads.
- **Envoy** is used by Istio and many other Gateway API products. It gets configuration over the **xDS** gRPC APIs from a control plane (for app routing on Istio, that is **istiod**). Listeners, routes, clusters and endpoints change **in memory without a restart**.
- **AGC**'s ALB Controller turns objects into Azure resource updates. The managed data plane applies them.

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

*Status also comes back. Learn to read it: `kubectl describe httproute` shows whether the controller accepted your route, and why not.*

**In plain English:** you write what you want in YAML. A controller in the cluster reads it and turns it into the proxy's own settings. It sends them to the proxy. Then it writes back a note that says if it worked.

**The everyday analogy:** a theatre stage manager who turns the director's notes into instructions for the show. With NGINX, some script changes stop the show for a moment to hand out new pages (a reload). With Envoy, new instructions arrive by headset during a scene (xDS), and nobody stops. But a stage manager tells the director at once when a note can't be done. Kubernetes tells you only if you read the status.

"I applied my route, and it says `created`," a developer from the checkout team says. "So it works?"

"So it's stored," Ritu says. "Now read the status. That's where the controller answers."

The controller writes **status conditions** back onto the objects.

- On a Gateway, look for `Accepted` and `Programmed`.
- On an HTTPRoute, each parent Gateway has its own entry with `Accepted` and `ResolvedRefs`.
- `ResolvedRefs: False` with reason `RefNotPermitted` means the route points at another namespace without a ReferenceGrant.
- `Accepted: False` with reason `NotAllowedByListeners` means the route tries to join a listener that does not allow its namespace.

Ingress never had this. A broken Ingress was ignored without any message, and you learnt about it from a 404.

> **Boundary check:** `Accepted: True` means the controller understood your route. It does not mean traffic works. An accepted route can still send every request to a Service with no ready pods. Also check `Programmed` on the Gateway and the EndpointSlices behind each `backendRef`.

**Edge cases and exceptions:**

- **No status at all.** If a new route shows no status conditions, no controller has looked at it. Maybe `gatewayClassName` has a typing mistake, or the controller is down. The only sign is that nothing happens.
- **Two controllers, one class.** If two products both claim the same GatewayClass, they fight over the status and the proxy. Always use one `controllerName` per class.

> **Mini-challenge:** the loyalty team's route to `points-api` in `catalog` shows `Accepted: True` but `ResolvedRefs: False`, reason `RefNotPermitted`. Requests return `500`. What is missing, and who must create it?
>
> <details><summary>Answer</summary>
>
> A ReferenceGrant in the `catalog` namespace is missing. It must allow HTTPRoutes from `loyalty` to use the `points-api` Service. The catalog team creates it, because the owner of the target gives permission (step 5 in the YAML below).
>
> </details>

### The Ingress resource, and why it plateaued

The **Ingress** API (`networking.k8s.io/v1`, stable since Kubernetes 1.19) is small on purpose. It gives you:

- an `ingressClassName` to pick a controller;
- a list of `rules`, each with a `host` and `paths`;
- each path with a `pathType` (`Exact`, `Prefix` or `ImplementationSpecific`) and a backend Service and port;
- a `tls` section listing host names and a Secret holding the certificate;
- a `defaultBackend`.

That is all. The specification does not cover the other things real traffic needs:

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

So the real settings of an Ingress moved into its **annotations**. These are plain text strings, different for every controller, and the API server does not check them. To change controllers, you had to rewrite them all. A typing mistake in an annotation was ignored without any message.

Also, Ingress has **one object for two jobs**. One Ingress holds both the TLS certificate reference (an infrastructure job) and the path rules (an application job). So either app teams get rights to manage certificates and edge behaviour, or every path change becomes a ticket for the platform team.

The Kubernetes project decided what to do. The Ingress documentation now says the API is **frozen**, and new features go into Gateway API. Ingress is not deprecated and is not going away, but it will not grow.

**The everyday analogy:** a paper form with five boxes and a large "Other notes" box at the bottom. Within a year, all important information is in "Other notes", and each clerk writes it differently. Annotations were the "Other notes" box, and every controller read it differently.

> **Boundary check:** "frozen" does not mean "broken". A small cluster with a few simple host and path rules on a supported controller can keep using Ingress. The reasons to move are patches, clear roles and typed (checked) features. Judge by these, not by what is popular.

> **War story:** in March 2025, researchers reported a group of ingress-nginx security holes (widely called "IngressNightmare", including CVE-2025-1974). An attacker could send crafted Ingress objects to the admission webhook (the part that checks new objects). This injected configuration and ran code in the controller pod. That pod could read every Secret the controller could see (by default, all Secrets in the cluster). The Kubernetes project published advice and fixes ([Kubernetes blog, March 2025](https://kubernetes.io/blog/2025/03/24/ingress-nginx-cve-2025-1974/)). The main design problem was the same as in CloudCart's list: users could put raw proxy configuration into a shared component with very high rights.

### Gateway API: one object per role

Gateway API (`gateway.networking.k8s.io`) splits routing by **who owns what**. Think of a shopping centre:

- The **developer of the centre** decides what kind of building it is: a covered mall or a retail park. That is the **GatewayClass**: which product to use. The infrastructure provider owns it (Azure, or your platform team that installs Istio).
- The **centre management** decides which entrances exist, their opening hours and the guards on the doors. That is the **Gateway**: listeners on ports 80 and 443, host names, TLS certificates, and **which tenants may attach**. The platform team owns it.
- Each **shop** decides its own layout and which counter serves which customers. That is the **HTTPRoute**: paths, headers and weights to Services. The app team owns it, in its own namespace.
- A **lease agreement** lets one tenant use another tenant's storeroom. That is the **ReferenceGrant**: a written permission. The owner of the target namespace creates it. It lets a route or Gateway in another namespace use its Services or Secrets.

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

*Four owners and four kinds of object. Each owner edits only their own layer, so RBAC (role based access rules) can follow the same lines.*

**In plain English:** one object no longer mixes the front door settings with each team's paths. Gateway API gives each owner their own object. Any access across teams needs a clear, written permission.

But shops in a centre can't move the entrances. In Gateway API, a team with the right RBAC can create its own Gateway. So RBAC must say who may create Gateways, and which namespaces the shared ones accept.

#### Worked example: the loyalty squad goes live

| Step | Object | Who | Why it's theirs |
|---|---|---|---|
| 1 | Label namespace `loyalty` with `cloudcart.io/public-gateway: "true"` | Platform team | Admission to the shared door |
| 2 | ReferenceGrant in `catalog` for `points-api` | Catalog squad | Consent to be called |
| 3 | HTTPRoute `/loyalty/*` on `gw-public`, listener `https-api` | Loyalty squad | Their paths, their timeouts |
| 4 | Nothing | Platform team | The certificate and listener already exist |

Step 4 is the important one: a new service on an existing host name needs no platform ticket.

#### The Gateway and its listeners

A **Gateway** defines one or more **listeners** (places where it waits for traffic). Each listener has:

- a name, a port and a protocol (`HTTP`, `HTTPS`, `TLS`, `TCP`, `UDP`, depending on the product);
- an optional `hostname`;
- a `tls` block with `certificateRefs`;
- `allowedRoutes`.

`allowedRoutes.namespaces.from` is the most important line in the file:

- `Same`: only routes in the Gateway's own namespace may attach.
- `All`: any namespace may attach. It is easy, but it lets an unknown team take over `/checkout`.
- `Selector`: namespaces with a matching label may attach. CloudCart labels namespaces `cloudcart.io/public-gateway: "true"`, and only the platform team can set labels on namespaces.

#### HTTPRoute: typed routing

An **HTTPRoute** attaches to one or more Gateways through `parentRefs`. It can also pick one listener with `sectionName`. It lists `hostnames` and `rules`. Each rule has:

- **`matches`**: path (`PathPrefix`, `Exact`, or `RegularExpression` where supported), headers, query parameters and method. Inside one match, all conditions must be true. With several matches in a rule, one is enough.
- **`filters`**: typed changes that work on any product. They are `RequestHeaderModifier`, `ResponseHeaderModifier`, `RequestRedirect` (HTTP to HTTPS), `URLRewrite` (replaces `rewrite-target`), `RequestMirror`, and the product-specific `ExtensionRef`. Gateway API v1.5 also moved a **CORS filter** to the Standard channel.
- **`backendRefs`**: Services with ports and **weights**. Weights are relative: 95 and 5 means about 5% of requests go to the second one.
- **`timeouts`**: request and backend request time limits, in Standard since earlier releases. Retries are newer. Check what level your product supports.

The specification also says which route wins when several match (**precedence**):

1. An exact path wins over a prefix.
2. A longer prefix wins over a shorter one.
3. More header matches win over fewer.
4. Then the oldest route wins.

This is written down and tested for every product. Ingress controllers never agreed on it.

#### ReferenceGrant: cross-namespace on purpose

By default, an HTTPRoute in namespace `checkout` can only point at Services in `checkout`. A Gateway in `platform` can only use certificate Secrets in `platform`. To cross a namespace line, the **owner of the target namespace** creates a **ReferenceGrant**.

It says, for example, "routes from namespace X may use Services here" or "Gateways from `platform` may read this Secret". The grant lives in the target's namespace, so the owner of the thing gives the permission.

Gateway API v1.5 lists ReferenceGrant among the features moved to the Standard channel. Check which API version your installed CRDs serve.

#### ListenerSet: shared Gateway, team-owned host names

Before v1.5, every new host name or certificate needed an edit to the shared Gateway. So teams had to wait for the platform team again. **ListenerSet** moved to the Standard channel in **Gateway API v1.5**.

It lets a team define extra listeners, with its own host name and certificate, in its own namespace. It attaches them to a shared Gateway that allows it. The Gateway owner still decides whether ListenerSets may attach, and from which namespaces.

For CloudCart, the loyalty team can add `rewards.cloudcart.example` with its own cert-manager certificate and no platform ticket. The platform team still owns the port, the class and the policy.

> **Interview tip:** you may get the question "why Gateway API over Ingress?". Don't start with features. Start with **roles**. "Ingress puts the certificate and the path in one object. So either app teams control edge security, or the platform team blocks everyone. Gateway API separates them. Access across namespaces needs a clear permission." Then mention typed filters, weights and status conditions.

> **Boundary check:** splitting roles only works if the RBAC and labels around it are strict. If every team can label its own namespace, `Selector` has the same effect as `All`.

**Edge cases and exceptions:**

- **Host names must overlap.** A route's `hostnames` must match part of the listener's `hostname`, or the route does not attach to that listener. A route for `rewards.cloudcart.example` on the `api` listener is accepted by nobody. The status says so.
- **Two routes, same path.** Precedence protects `/checkout` from a wide `/` route. But two routes can both claim exactly `/checkout`. Then age decides, and after that name. The older one wins, and the newer one gets nothing, without any error. Only `allowedRoutes` stops someone writing the second one.

> **Mini-challenge:** `checkout` has a route for `PathPrefix /checkout`. A test route in a labelled namespace adds `PathPrefix /checkout/quote` with a header match `x-debug: 1`. Which route serves `POST /checkout/quote` without the `x-debug` header, and which serves it with the header?
>
> <details><summary>Answer</summary>
>
> Without the header, the test route does not match, so `checkout`'s route serves it. With the header, both match. The longer prefix wins, so the test route takes it. These are the precedence rules at work. It is also why you should review any debug route on a public listener.
>
> </details>

### Gateway API v1.5 and the release train

Gateway API is delivered as **CRDs** in two **channels**:

- **Standard**: stable resources and fields that stay compatible. It has GatewayClass, Gateway, HTTPRoute and GRPCRoute. From v1.5 it also has ListenerSet, TLSRoute, ReferenceGrant, the CORS filter and client certificate validation.
- **Experimental**: new resources and fields that may change.

**v1.5** came out on 27 February 2026, and the latest patch is **v1.5.1**. The project now releases on a fixed schedule (a "release train"). A release ships on its date with the features that are ready. Anything after v1.5 is not covered here. Check the project's release notes.

This has two practical results:

- **Who installs the CRDs matters.** If two tools install different CRD versions, one overwrites the other. On AKS, **managed Gateway API CRDs** (GA in v20260428) means AKS installs and upgrades the Standard channel CRDs for you. Don't also install them from a Helm chart.
- **What your product supports matters more than the spec version.** A field in the spec does nothing if your controller does not support it. For example, you add a new field to the `checkout` route, and traffic flows exactly as before. Check each product's conformance report (its test results) for the features you need.

**The everyday analogy:** a train timetable. The train leaves on time with the carriages that are ready. A feature that is not ready waits for the next train. But you don't travel with the spec itself. You use your product, and it may still be on last year's carriages.

**Edge case: experimental CRDs on a managed cluster.** If you install the Experimental channel over AKS's managed Standard CRDs, the same objects get two owners. If a team needs an experimental feature, try it on a test cluster. Don't overwrite production's CRDs.

### On AKS: app routing with Gateway API on Istio

The **app routing add-on** is AKS's managed ingress. Its NGINX mode is the old system you are leaving. Its new mode is **Gateway API on Istio**, GA in AKS release **v20260428** together with **managed Gateway API CRDs**:

- **Managed CRDs** (`--enable-gateway-api`): AKS installs the Standard channel Gateway API CRDs and keeps them matched to the cluster version.
- **App routing Istio** (`--enable-app-routing-istio`): AKS runs an Istio control plane for Gateway API, for traffic coming into the cluster. You create a Gateway with the add-on's GatewayClass. Then istiod creates Envoy pods and a Load Balancer Service for it, and configures them over xDS.

"So now we have a service mesh?" Vikram asks.

"No," Ritu says. "We have a doorman. He stands at the entrance, and he never walks through the rooms."

Be clear about two things:

- **This is an ingress, not a mesh.** You use Istio's Gateway API support only for traffic entering the cluster. Your application pods get no sidecars (helper containers), and you don't run a mesh. Check the docs for exactly which Istio features the add-on offers. Don't assume it has all the features of the full Istio service mesh add-on.
- **The proxy runs on your nodes.** Envoy pods use CPU and memory on your node pools. They scale with an HPA (automatic pod scaling) that you set up, and must be spread across zones. This is the cost of running inside the cluster. Put them on the `system` pool or their own pool, never on `batch`.

From AKS 1.36, new **AKS Automatic** clusters use Gateway API through app routing by default. CloudCart runs a Standard-tier cluster, so it turns these features on itself.

**The everyday analogy:** your own doorman. You pay him and feed him (node CPU and memory), but you can see him, add more and move him. The agency doorman outside the building is AGC, in the next section.

> **Boundary check:** "managed" here means AKS installs and upgrades istiod and the CRDs. You still size, spread and protect the Envoy pods. A node pool upgrade drains them like any other pod.

**Edge cases and exceptions:**

- **Upgrades can close the entry point.** You need a PodDisruptionBudget (a rule that keeps a minimum number of pods running). You also need at least two Envoy copies across zones. Without them, a node pool upgrade can stop every gateway pod at once. For example, both Envoy pods sit on the same node, and that node is the next one.
- **Deleting a Gateway deletes its address.** Its Load Balancer Service is deleted with it. A new Gateway may get a new public IP. Then Front Door origins and DNS records that use the old IP stop working. Treat Gateways as long-life platform objects.

### On AKS: Application Gateway for Containers

**Application Gateway for Containers (AGC)** is a separate Azure product, GA since 2024. It is not just Application Gateway v2 with a new name. It was built for Kubernetes:

- **Data plane outside the cluster.** AGC is an Azure resource. It has **frontends** (public FQDNs, full domain names) and an **association** (a link) to a delegated subnet in your VNet. It sends traffic straight to pod IPs.
- **The ALB Controller in the cluster** watches Gateway API objects (and Ingress, to help you migrate). It updates AGC through ARM (Azure Resource Manager). It signs in with **Workload Identity** (no stored password).
- **Two ways to set it up.** In the *managed* style, you create an `ApplicationLoadBalancer` custom resource, and the ALB Controller creates the AGC resource for you. In the *bring your own* style, you create AGC in Bicep or Terraform and point to it from the Gateway with annotations. CloudCart's partner gateway uses bring your own. The edge belongs in the same IaC (infrastructure as code) as Front Door (see [the Azure Infrastructure IaC chapter](#az-iac)).
- **Fast configuration changes.** Route and pod changes apply in seconds. Application Gateway v2 users know slow updates of the whole gateway; AGC avoids them.
- **Gateway API features:** weighted traffic splitting, header and URL rewrites and redirects. Also mTLS (both sides show certificates) to frontends and backends. Also health probe policies through AGC's own policy resources. Check the docs for the current list.

**The AGC WAF went GA in November 2025.** Remember two facts:

- It supports **DRS 2.1 only**. Application Gateway v2 and Front Door support **DRS 2.2** (GA in 2026). So you can't just move the same policy between them.
- It has **no HTTP DDoS rule set** (rules against traffic floods). Protection against floods must come from somewhere else, usually Front Door at the edge.

You attach an Azure WAF policy to a Gateway, a listener or a route. You use a `WebApplicationFirewallPolicy` custom resource that points to the WAF policy's resource ID.

**In plain English:** AGC is a load balancer that Azure runs for you outside the cluster. A small controller inside the cluster tells it about your routes and pods. It sends each request straight to a pod.

**The everyday analogy:** the agency doorman. He stands outside your building. The agency pays him and replaces him when he is ill. You send him instructions by note (the ALB Controller through ARM). He takes each visitor straight to the right desk. But that works only if he can reach every desk. So it matters that AGC can reach pod IPs and supports your CNI.

> **Boundary check:** AGC removes proxy pods from your nodes. It does not remove your configuration work. Routes, certificates and WAF tuning are still yours. It also adds an Azure resource, a delegated subnet and an identity to manage.

**Edge case: only the controller updates AGC.** If the ALB Controller is down or loses its identity, AGC keeps using its last configuration. New routes and pod changes stop arriving. If pods have moved since then, traffic goes to their old IPs. Alert on the controller's health, not only on AGC's.

> **Watch out!** Application Gateway **v1 retired on 28 April 2026**. An old design document may say "Application Gateway Ingress Controller (AGIC) on App Gateway v1". That design is now out of date in two ways. For new AKS work, AGIC on v2 is also old: AGC is its replacement, built for Kubernetes.

### Front Door in front of AGC, or of any gateway

**Azure Front Door** is a global L7 edge. DNS sends each user to a point of presence (a Microsoft site) near them. If you put it in front of AGC, or in front of a Gateway inside the cluster, you get:

- **One global entry and fast TLS** at sites near shoppers in the UK and EU.
- **Caching** of product images and static shop files.
- **The edge WAF on DRS 2.2**, with bot protection and rate limits, tuned once at the edge.
- **One host name** that can later switch between regions when one fails.

Microsoft documents Front Door to AGC as its standard design for a fully managed edge. Azure runs both steps, and nothing proxies on your nodes. The traps are the same for any origin (the server behind Front Door).

The Azure Infrastructure track covers them in [chaining Front Door to Application Gateway](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste). The result is two WAFs that nobody tunes. Attackers can also reach the origin directly, around the edge WAF.

CloudCart puts Front Door in front of its **app routing Istio** public Gateway. It keeps AGC for the partner API.

> **Why Front Door, and not Application Gateway, for the shop?** Shoppers sit in the UK and the EU. Front Door answers near them, caches product images and stays up when one region fails. Application Gateway also reads paths and has a firewall, but it lives in one region and fails with it. **I'd change when** the site is only for staff in the private network, like the back-office tools. [Duel in detail](#why-network/h-front-door-or-application-gateway)

"One WAF is good," a developer from the checkout team says. "Aren't two better?"

"If you read both logs every day," Sanjay says. "Do you?"

These rules apply to either origin:

- **One WAF in the path of each request.** The shop and API use the Front Door WAF, and the gateway behind it runs **no WAF**. Partners call the partner API directly on its own AGC frontend, without Front Door. So it gets the **AGC WAF on DRS 2.1**.
- **Let only your Front Door reach the origin.** Front Door adds an `X-Azure-FDID` header with your profile's ID. CloudCart's HTTPRoutes match on that header. A direct request without it matches no rule and gets a 404. This is standard Gateway API, not a vendor feature, so it works the same on AGC. Check the current docs for a Private Link origin (a private network link) for your gateway type and region. If there is one, prefer it.
- **Health probes** from Front Door call a special `/healthz/edge` route that the header rule allows.

Why not use AGC for the shop too? There are three reasons, all about CloudCart in month 4:

- The team wanted to learn only one Gateway product while working to a deadline.
- The check that AGC supports the new CNI Overlay setup was not finished.
- Front Door already gave them the WAF and caching.

Ritu's note in the decision record says to look at this again when a second region arrives.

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

*One WAF for each request path, and a header check so nobody can go around the edge.*

**In plain English:** Front Door is a network of Microsoft sites around the world. Shoppers connect to a nearby one. It blocks bad traffic and serves cached files. Only then does it send requests to CloudCart's gateway in UK South.

> **Boundary check:** the `X-Azure-FDID` check stops simple direct requests. But a client can type any header. Anyone who learns the ID can add it to a direct request. Microsoft advises two checks together. The first is the header. The second is a network limit to Front Door's `AzureFrontDoor.Backend` service tag, or a Private Link origin where available. Then a request must come from Front Door's network and also carry your ID.

**Edge cases and exceptions:**

- **The client IP changes.** Behind Front Door, the gateway sees Front Door's addresses. Rate limits and logs must read `X-Forwarded-For`. Trust it only when the request came through Front Door.
- **Probes need a way in too.** Front Door's health probes follow the same header rule. If the `/healthz/edge` route is missing, every origin looks down, and Front Door stops sending traffic.

### TLS: what the certificate actually does

During the TLS handshake (the opening steps of an encrypted connection):

1. The client sends a **ClientHello** with the **SNI** (server name indication) field set to the host it wants.
2. The router uses SNI to choose a certificate. Later it uses the HTTP `Host` header to choose a route.
3. The server sends its **certificate chain**: the certificate for `api.cloudcart.example`, plus middle (intermediate) certificates that link it to a root the client trusts.
4. The client checks the name, the chain, and that the time now is between `notBefore` and `notAfter`.

The date check allows no extra time. One second after `notAfter`, every strict client refuses to connect. Mobile apps are the strictest. They often **pin** certificates (accept only one known certificate or key), or have no "continue anyway" button. So on CloudCart's Saturday, the web shop did better than the mobile app.

Three things now make manual certificates a bad choice:

- **Lifetimes are getting shorter.** The CA/Browser Forum has voted to cut the maximum life of public TLS certificates in steps, down to 47 days by 2029. Let's Encrypt has also announced shorter lifetimes. Check both timetables, and plan to renew every few weeks, not every year.
- **Reminder emails are stopping.** Let's Encrypt stopped sending expiry emails in 2025. You must do the monitoring.
- **Every certificate has a private key.** If someone copies a key to a laptop to "upload it quickly", you can no longer track that key.

**In plain English:** a certificate is a signed card. It says "this server really is `api.cloudcart.example`, until this date". The client checks the name, the signatures and the date. If any one is wrong, it leaves.

**The everyday analogy:** a passport at border control. The officer checks that your face matches the photo (the host name), that a known country issued it (the chain), and that it is in date. An expired passport is not "almost valid"; you don't board. But a border officer might accept a passport that expired yesterday. TLS clients never do.

#### Worked example: what 47 days does to CloudCart

Illustrative. CloudCart has about 20 public certificates. With one-year lifetimes, that is 20 renewals a year. A person with a calendar could manage, but badly.

At 47 days:

- each certificate needs about eight renewals a year;
- in total that is about 160 a year, or three every week.

No manual process can keep up with this. Automation is now the only option.

> **Boundary check:** a valid certificate proves *who* the server is. It does not prove the server is safe or honest. It also says nothing about the step behind the gateway, unless you encrypt again to the pods.

**Edge cases and exceptions:**

- **A missing intermediate.** Browsers often fetch a missing middle certificate for you. Mobile apps and partner systems usually don't. Always send the full chain. Test with `openssl s_client`, not only with a browser.
- **Pinned apps.** A mobile app that pins one certificate or key also breaks on *planned* renewals. Pin to a CA or a backup key, agreed with the app team, or don't pin.

> 🔗 **Deep dive:** you can end TLS at the edge, at the gateway, or go all the way. This is covered in [TLS at the balancer: termination, passthrough, re-encryption](#sd-load-balancing/h-tls-at-the-balancer-termination-passthrough-re-encryption) and [TLS from end to end](#az-load-balancing/h-tls-from-end-to-end). This chapter assumes you end TLS at the gateway and encrypt again to pods where the data is sensitive.

### cert-manager: a robot that renews certificates

**cert-manager** is a CNCF project (from the Cloud Native Computing Foundation). It runs as a controller in your cluster. You describe the certificate you want. It gets it, stores it and renews it.

- An **Issuer** (for one namespace) or **ClusterIssuer** (for the whole cluster) says *where* certificates come from. It can be an ACME CA (one that issues automatically) such as **Let's Encrypt**. It can also be a private CA, Vault, or a cloud CA.
- A **Certificate** says *what* you want: DNS names, lifetime, how early to renew, key type, and the Secret to store it in.
- cert-manager creates a `kubernetes.io/tls` Secret and **renews it automatically**. By default it renews when one third of the lifetime is left. So a 90-day certificate renews at about day 60.
- With Gateway API support turned on, cert-manager can also read an annotation on a **Gateway** and create Certificates for its HTTPS listeners automatically.

ACME needs proof that you control the domain. There are two important kinds of test (challenge):

- **HTTP-01**: the CA reads a secret value from `http://<domain>/.well-known/acme-challenge/...`. cert-manager creates a temporary HTTPRoute to serve it. It does not work for wildcard names. It needs port 80 open to the internet, and Front Door makes that harder.
- **DNS-01**: cert-manager writes a TXT record in your DNS zone. It works for wildcard names and for internal host names. It does not care what is in front of the cluster. On Azure DNS, cert-manager signs in with **Workload Identity**, so no DNS password is stored anywhere.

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

*No person, no stored DNS key, no email. The gateway loads the new certificate from the Secret without a restart.*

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

*The dangerous path goes from Ready to Renewing to Failed, with no message, for weeks. Alert on the `Ready` condition and on days until expiry. Do not wait for the email, because it no longer comes.*

**The everyday analogy:** a regular milk delivery. You don't need to remember to buy milk, because it arrives before you run out. cert-manager is that regular order. But if this delivery person can't get through the gate (a removed DNS permission), they don't knock. They try again tomorrow without telling you.

"Who tells me when the robot fails?" Kiran asks.

"Not the robot," Ritu says. "It only tries again. The alert on the end date tells you."

#### Worked example: a permission removed on day 55

Illustrative:

- Day 0: the 90-day certificate `api-cloudcart-tls` is issued.
- Day 55: someone tidying up removes `DNS Zone Contributor` from `id-cert-manager-prod`.
- Day 60: renewal starts and fails at the DNS-01 step. It retries, waiting longer each time.
- 30 minutes later: `CertificateNotReady` creates a ticket.
- Day 69: if nobody acts, `CertificateExpiresSoon` calls the on-call person, with three weeks left.

That is two alarms, more than a week apart, and customers still see no problem.

> **Boundary check:** cert-manager renews only the certificates it knows about. It cannot see a TLS Secret made by hand, or a certificate on Front Door. A policy must stop the first. Key Vault alerts must cover the second.

**Edge cases and exceptions:**

- **CA rate limits.** Public CAs limit how many certificates you can ask for one domain in a period. A loop that deletes and recreates Certificates can block you for days. Use Let's Encrypt's test (staging) address while you experiment.
- **CAA records.** A CAA record lists which CAs may issue for a domain. If the `cloudcart.example` zone has one without your CA, issuing fails. The error looks like a DNS problem. Check CAA first.

### Key Vault certificates: when the certificate must live in Azure

cert-manager is not the only answer. Some certificates belong in **Key Vault** (Azure's store for secrets and certificates):

- **Certificates from a commercial CA** (extended validation, or a contract that requires one CA). Key Vault can **auto-renew** from supported CAs at a set point in the lifetime.
- **Certificates shared with Azure services**, such as the same host name on Front Door, which can use Key Vault certificates directly.
- **One central list**: the security team wants all certificates with expiry dates, and Event Grid events when expiry is near.

To use a Key Vault certificate on a Gateway listener, copy it into a `kubernetes.io/tls` Secret with the **Secrets Store CSI driver**. Fetch the certificate as a secret object, so you get the key and the chain.

[Chapter 6](#k8s-secrets-config) covers this. The add-on's Key Vault support differs between modes, so check the current app routing docs for Gateway API mode.

CloudCart's rules are:

- **Let's Encrypt through cert-manager** for every `*.cloudcart.example` host name on gateways.
- **Key Vault** for the Front Door edge certificate and the partner mTLS CA.
- **Never** `kubectl create secret tls` by hand.

> **Boundary check:** Key Vault auto-renewal renews the certificate *in Key Vault*. Every copy elsewhere (a synced Secret, a gateway listener) must also pick up the new version. For example, the vault holds the new certificate, and the gateway still shows the old one. Test the whole chain once, from start to end. Don't just trust it for next year.

### Canary weights in HTTPRoute

A canary sends a small part of real traffic to a new version. You watch it before you send more. The Services track explains the idea ([canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting)). Here is how Kubernetes does it.

With plain Deployments, you can only change the **ratio of copies**. If 1 pod out of 10 is new, it gets about 10% of traffic. This is rough, and scaling changes the ratio.

With an HTTPRoute, you run **two Services**: `checkout-api-stable` and `checkout-api-canary`, each with its own Deployment. You set **weights** on the `backendRefs`. The router splits requests by weight, not by pod count. A 95/5 split stays 95/5 with 1 canary pod or 10.

You can also route **by header first**. One rule matches `x-cloudcart-canary: true` and always sends internal testers to the canary. A second rule splits everyone else by weight. Precedence decides between rules, so the header rule wins for testers.

**The everyday analogy:** a restaurant trying a new dish. Ratio of copies means "one chef in ten cooks the new recipe". Hire more chefs and the share changes. Weights mean "one plate in twenty gets the new recipe", whoever is cooking. The header rule is the staff table that always gets it first.

#### Worked example: replica ratio versus weights

Illustrative: `checkout-api` stable at 18 pods, canary at 2.

| Lunchtime event | Replica ratio, one Service | HTTPRoute weights 95/5 |
|---|---|---|
| Start | 2 of 20 pods, about 10% of traffic | 5% |
| HPA scales stable to 38 pods | Canary drops to 5% by accident | Still 5% |
| Canary crashes to 0 ready pods | Its share falls to 0 | 5% of requests fail until the weight is set to 0 |

The last row is the problem: weights don't check health. The router sends 5% to the canary Service even if nothing healthy is behind it. So rollback (set the weight to 0) must be fast, or automatic as in Chapter 10.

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

*Every arrow is a one-line weight change in Git. In [Chapter 10](#k8s-gitops), Argo Rollouts does these steps automatically, and checks the results between them.*

Be careful about three things:

- **Weights split requests, not users.** One shopper's basket calls can reach both versions. For example, somebody adds bread through the new version and opens the basket through the old one. The versions may not work together (a changed response format, a new cookie). Then match on a header or cookie to keep a user on one version, or make the versions compatible.
- **The database has no canary.** Both versions use the same data. Schema changes need expand-and-contract (add the new first, remove the old later). See [the database section of the Services deployments chapter](#services-deployments/h-the-database-where-zero-downtime-goes-to-die).
- **Long connections are split only once.** For HTTP, weights apply to each request. A WebSocket or long gRPC stream stays on the version where it started. So for those clients, the real share changes later than the weight.

> **Mini-challenge:** the checkout team sets weights to `stable: 100, canary: 0` to roll back, but keeps the tester header rule. Who can still reach the canary?
>
> <details><summary>Answer</summary>
>
> Anyone whose request carries `x-cloudcart-canary: true` through Front Door, not only testers. Rule 2 removes the header only from requests that matched rule 2. So a curious shopper who sets the header matches rule 1 and reaches the broken version. Remove the header at Front Door for traffic from outside CloudCart's network (a rules engine action; check the current docs). After rollback, also remove the tester rule or scale the canary to zero.
>
> </details>

## Boundaries, trade-offs and anti-patterns

Every product here can bring a request to a pod. So ask a second question: who looks after it at night?

**Think of it like this:** two guards who check every visitor with different rules cause confusion. One clear check is easier to fix.

> [!WARNING]
> Don't start new work on NGINX ingress. The managed NGINX got no patches after 2026-11-30.

### When to use it

- **Gateway API for every new HTTP route on AKS.** It is the standard and it is typed. It moves easily between app routing Istio, AGC and other products.
- **AGC** when you want Azure to manage the L7 data plane outside your nodes. Also when routes change very often, you want an Azure WAF close to the pods, or heavy public traffic would make proxy pods compete with app pods.
- **App routing Gateway API on Istio** for internal gateways, smaller clusters and non-production. Also when you want everything in the cluster, with no extra Azure resource.
- **Front Door in front** when users are in several regions, you need caching or a global WAF, or you plan to fail over between regions.
- **cert-manager with DNS-01** for every certificate whose host name you control in Azure DNS.
- **ListenerSet** when several teams each need their own host names on a shared Gateway.

### When NOT to use it

- **Don't start new work on the NGINX add-on or upstream ingress-nginx.** It gets no patches.
- **Don't run a service mesh only to get canary weights.** HTTPRoute weights do that at the edge. Think about a mesh for mTLS and rules between services, and decide that separately ([Zero Trust: when mTLS is worth it](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill)).
- **Don't put two WAFs in one request path** unless you have a written reason and an owner who tunes both.
- **Don't use `allowedRoutes: All`** on a shared public Gateway.
- **Don't send calls between internal services through the public gateway.** For example, `checkout-api` needs `basket-api` next door, so its call shouldn't go out to the street first. Use Services and cluster DNS, or a mesh.
- **Don't use HTTP-01** behind Front Door unless you have tested that the challenge path reaches the cluster.

### Hard boundaries and costs

| Boundary | Detail |
|---|---|
| NGINX add-on patches | Ended **2026-11-30**. Upstream ingress-nginx: no releases since March 2026. |
| Gateway API version | **v1.5** (patch v1.5.1). For newer features, check the release notes. |
| Managed CRDs and app routing Istio | GA in AKS release **v20260428**. Don't also install the CRDs yourself. |
| AGC WAF | **DRS 2.1 only**. No HTTP DDoS rule set. Front Door and App Gateway v2 have DRS 2.2. |
| AGC subnet | Needs a delegated subnet for the association. Check the minimum size in the docs before Manoj divides the VNet. |
| AGC and CNI mode | It sends straight to pods. Check which CNI modes your setup supports. |
| In-cluster proxy cost | Envoy pods use node CPU and memory. Plan requests and limits, an HPA and a PodDisruptionBudget. |
| AGC cost | Billed as an Azure resource, by parts such as frontends, associations and capacity units. Check the pricing page. |
| Certificate lifetimes | Getting shorter, towards 47 days by 2029. Manual renewal stops being possible. |
| Ingress API | Frozen. Still supported, but gets no new features. |

"Which one is cheaper, Istio or AGC?" Vikram asks.

"One stands on the Azure bill, and the other one eats from our nodes," you say. "We pay for both. The second one is only harder to see."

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

*The two NGINX options moved into "avoid" when their patches stopped. Their features did not change at all.*

## AKS vs Azure Container Apps lens

Azure Container Apps (ACA) gives every app a **built-in ingress, based on Envoy**. You set `ingress.external`, a target port and, if you want, your own domain. ACA does the rest:

| Concern | AKS with Gateway API | Azure Container Apps |
|---|---|---|
| Who runs the proxy | You (app routing Istio) or Azure (AGC) | Azure. You don't see it. |
| Routing model | HTTPRoute: host, path, headers and weights across many Services | Per app: one app per host name. Routing by path across apps needs Front Door, App Gateway or APIM in front. |
| Canary weights | `backendRefs` weights, header rules | Revision traffic weights and revision labels |
| Certificates | cert-manager or Key Vault. You automate it. | **Free managed certificates** for custom domains, or your own from Key Vault |
| WAF | Front Door, or AGC WAF on DRS 2.1 | Front Door or Application Gateway in front |
| Cross-team sharing | Shared Gateway, ListenerSet, ReferenceGrant | Each app owns its ingress. Apps share the environment. |
| Escape hatches | Typed filters, product policies | Few: IP limits, CORS, session affinity (keeping a user on one copy), client certificates |

ACA hides exactly the two things that hurt CloudCart in month 4: **patching the proxy and renewing the certificate**. On ACA, both are Azure's job. It is like a hotel where you never staff the front desk.

"Patches and certificates, both gone?" Divya asks. "Where do I sign?"

"First tell me how many apps share your address," you say.

What you lose is the routing model. One host name in front of thirty services, split by path, is easy with Gateway API and hard on ACA. Divya's loyalty team has three apps on one sub-domain, so they note this for the debate in [Chapter 11](#k8s-aks-vs-aca).

The comparison of the services is in [Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) and [Q36 of the Services interview bank](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

> **Mini-challenge:** the loyalty team wants three separate container apps on ACA to serve `rewards.cloudcart.example/points`, `/offers` and `/history`. What do they need in front, and what do they not need to think about?
>
> <details><summary>Answer</summary>
>
> ACA gives each app its own ingress and host name. So routing by path across three apps needs something in front: Front Door (which CloudCart already runs), Application Gateway or API Management. With ACA's managed certificates, they don't need to think about proxy patches or certificate renewal.
>
> </details>

## Production YAML and commands

CloudCart runs everything below on `aks-cloudcart-prod-uks`. "Shape only" marks names specific to AKS or AGC that change between releases. Check the current docs before you copy them.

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

Care for the Envoy deployment like any other workload: a PodDisruptionBudget, spread across zones, and requests and limits sized from load tests. Check the add-on docs for how to set the number of copies and resources on the generated deployment.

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

The Front Door ID above is illustrative. It is not a secret, because it travels on every request. But it is configuration, so keep it in one Kustomize component. Don't copy it into 30 routes.

This is the full canary Deployment. The stable one is the same except for its name, label and image tag.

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

The `preStop` sleep uses the built-in sleep action. On older clusters you need a `sleep` program, and chiseled images (very small images) don't have one. [Chapter 3](#k8s-pod-lifecycle) explains why the wait is needed.

### 5. ReferenceGrant: a route in one namespace, a Service in another

The loyalty team's route sends `/loyalty/points` to a shared `points-api` Service in `catalog`. The catalog team gives permission:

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

Next is the alert that would have changed CloudCart's Saturday into a Tuesday ticket. It uses cert-manager's own metrics. The alerting system itself belongs to the [Observability and SRE track](#sre-story):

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

Some certificates live outside cert-manager (Front Door's, a partner CA). For these, alert on Key Vault's near-expiry events, as in [the rotation Function pattern](#sec-managed-identity/h-5-near-expiry-events-to-a-rotation-function).

### 7. The partner Gateway on AGC, with its WAF

```bash
# AGC itself lives in IaC with Front Door; the CLI shows the shape. Shape only: the alb CLI extension.
az extension add --name alb
az network alb create -g $RG -n agc-cloudcart-prod
az network alb frontend create -g $RG --alb-name agc-cloudcart-prod -n fe-partners
# Association to a delegated subnet Manoj created for AGC.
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

You install the ALB Controller itself with Helm, and it signs in with Workload Identity. Follow the AGC quickstart for the identity and role assignments it needs.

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

Start in **Detection** mode (log only) for two weeks. Tune the exceptions with the partner team. Then switch to **Prevention** (block). The tuning method is in [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score). Remember that AGC's policy must stay on **DRS 2.1**.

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

CloudCart moved 41 Ingresses in five weeks, and customers saw no change. These were the steps:

1. **List everything.** Write down every Ingress, its annotations and its owner. Send `kubectl get ingress -A -o json | jq` into a spreadsheet, with one row for each annotation on each Ingress.
2. **Sort** each annotation into one of three groups: it has a Gateway API field, it has a product policy, or it needs a code or design change. Snippets are always in the last group.
3. **Create drafts.** The Kubernetes SIG (special interest group) tool **ingress2gateway** converts Ingress objects (and some provider annotations) to Gateway API. Treat the output as a draft. Check which of your annotations it covers, and review every file.
4. **Run the new Gateway next to the old one** on a new IP. The old NGINX keeps serving.
5. **Test with the new IP** using `curl --resolve api.cloudcart.example:443:<new-ip>`, and run the route's contract tests (tests of request and response behaviour).
6. **Move traffic at the edge.** In Front Door, add the new gateway as an origin in the origin group with a low weight, then raise it. You change no DNS, and rollback is just a weight.
7. **Watch for one full business cycle** (CloudCart used one week that included a busy Saturday).
8. **Remove the old origin**, delete the Ingress, and at the end turn off the NGINX add-on mode.

"And if my basket breaks on the new way?" Amit asks.

"Then we set one number back," Manoj says. "The old way is still open."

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

*Typed fields convert directly. Policies depend on your product. Snippets need a talk with the team that owns them.*

Here are the basket service's old Ingress and its replacement:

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

Note one change in behaviour to test. The old regex `/basket(/|$)(.*)` also matched `/basketball`. `PathPrefix` matches whole path parts only, so `/basketball` no longer goes to the basket service. That is a fix, but test for it.

> **Mini-challenge:** in week 3, Front Door sends 50% of traffic to the new gateway. A partner reports that `GET /basket/` (with a slash at the end) gives different results from each gateway. What is the likely difference, and how do you check?
>
> <details><summary>Answer</summary>
>
> The rewrite. NGINX's `/$2` changed `/basket/` into `/`, and `ReplacePrefixMatch: /` should do the same. But products have differed in how they handle slashes. Call both gateways with `curl --resolve` for `/basket`, `/basket/` and `/basket/items`. Compare what the pod receives in its access log. Fix the expected behaviour in the route's contract tests.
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

*Because traffic moved by weights in Front Door, every step could be undone in seconds.*

### Production checklist

- [ ] No Ingress objects are left. The NGINX mode of app routing is off. Upstream ingress-nginx is not installed anywhere.
- [ ] Gateway API CRDs come from only one source (AKS managed CRDs).
- [ ] Every Gateway uses `allowedRoutes` with `Same` or a `Selector`, never `All`.
- [ ] Only the platform team can set the namespace labels that allow attaching to a Gateway.
- [ ] Every HTTPRoute has an owner label and shows `Accepted` and `ResolvedRefs` as `True`.
- [ ] Access across namespaces happens only through ReferenceGrants limited to named Services.
- [ ] Public routes match the `X-Azure-FDID` header (or use a Private Link origin), so nobody can go around the edge WAF.
- [ ] There is exactly one WAF in each request path. AGC WAF policies use DRS 2.1, and Front Door uses DRS 2.2.
- [ ] Every certificate comes from cert-manager or Key Vault. Nobody runs `kubectl create secret tls`.
- [ ] Alerts fire 21 days before expiry, and when any Certificate is not Ready for 30 minutes.
- [ ] Gateway pods in the cluster have requests, limits, an HPA, a PodDisruptionBudget and zone spread.
- [ ] Backends have readiness probes and a `preStop` delay, so the pod is removed from routing before SIGTERM takes effect.
- [ ] Canary changes are weight changes in Git, with a written rollback step (weight to 0).

## War stories

Three stories from these months. Customers felt the first, partners felt the third, and nobody outside ever heard of the second.

> [!IMPORTANT]
> Set an alert for certificates that will expire soon. Automatic renewal can fail without anyone noticing.

> **War story:** the Saturday certificate. CloudCart's expired `api` certificate is this chapter's crisis. The lesson applies everywhere: **the real cause was not the expiry, but the missing process**. The fix was not "set a reminder". The fix was to stop people doing issuing and renewal, and to alert on a metric. Six weeks later, cert-manager renewed 19 certificates during a holiday weekend and nobody noticed. That is the goal.

> **War story:** the route that almost took `/checkout`. In week 3, someone wrote a test HTTPRoute in the `loyalty` namespace to try a new rewards banner. It listed `hostnames: [api.cloudcart.example]` and a `PathPrefix` of `/`. On the old NGINX, a wide rule like that from any namespace was merged in without warning. The new Gateway rejected it. `loyalty` did not yet have the `cloudcart.io/public-gateway` label, and `kubectl describe` showed `NotAllowedByListeners`. One line of `allowedRoutes` protected checkout. Think about this before you relax it. Precedence (longest prefix wins) would have protected `/checkout` from a `/` route, but not from a second `/checkout` route.

> **War story:** the double WAF. A month after launch, the partner team reported 403 errors from time to time on large order uploads. The partner API had been sent through Front Door for a while, *and* the AGC WAF was still attached. Front Door's DRS 2.2 policy had an exception for the upload body. AGC's DRS 2.1 policy did not. Nobody read AGC's logs because "the WAF is at the edge". The fix was the rule from the start: one WAF per path, with an owner. Removing the AGC policy from that route took a minute. Finding the problem took two days.

## Interview corner

In every answer, give your reason, not only the product name. The next question is always "why?".

**Q: Ingress or Gateway API for a new AKS platform today, and why?**
Gateway API. Upstream ingress-nginx is retired, and the AKS managed NGINX got no patches after 2026-11-30. The bigger reason is the split of roles. Gateway owns listeners and certificates. HTTPRoute owns paths. ReferenceGrant gives clear access across namespaces. You get typed filters, weights and status conditions instead of vendor annotations. See [Tier 2](#k8s-interview-tier2).

**Q: App routing on Istio or Application Gateway for Containers?**
Choose AGC when you want Azure to run the L7 data plane outside your nodes. Also choose it for fast route changes, sending straight to pods, or an Azure WAF near the pods (DRS 2.1). Choose app routing Istio when you want everything in the cluster, for internal gateways, and when an extra Azure resource is not worth it. Both use Gateway API, so the routes move between them. Mention the node cost of proxies in the cluster, and CNI support for AGC.

**Q: How do you stop people bypassing Front Door to reach your AKS gateway?**
Use a Private Link origin where it is supported. If not, match the `X-Azure-FDID` header in every route (or in a WAF custom rule), so direct requests get 404. Also limit network access where the product allows it. Then use one WAF per path. The full edge design is [Q48 in the Azure Infrastructure Tier 3 bank](#az-interview-tier3/h-q48-design-the-edge-for-aethercorp-s-customer-portal-azure-front-door-application-gateway-and-aks-where-does-the-waf-go-and-how-do-you-stop-people-bypassing-front-door).

**Q: A rolling deployment causes a burst of 502s behind the gateway, even with readiness probes passing. Where do you look?**
The shutdown race. The router learns that the pod is gone at the same time as the container gets SIGTERM. Add a `preStop` delay, handle SIGTERM properly, and set `terminationGracePeriodSeconds` longer than both together. The full explanation is in [Tier 3](#k8s-interview-tier3).

**Q: How do you guarantee a certificate never expires in production again?**
Stop people doing the issuing: use cert-manager with DNS-01 and workload identity, or Key Vault auto-renewal. Alert on days until expiry and on not-Ready status. Allow no hand-made TLS Secrets, and enforce this with policy. Lifetimes are moving to 47 days, so manual renewal will stop working anyway.

## Check your understanding

1. **Recall:** in Gateway API, which object does the platform team own, and which does an app team own?

<details><summary>Answer</summary>

The platform team owns the Gateway (listeners, ports, host names, certificates, and which namespaces may attach). App teams own HTTPRoutes in their own namespaces. The infrastructure provider owns the GatewayClass.

</details>

2. **What happens if** an HTTPRoute points at a Service in another namespace with no ReferenceGrant?

<details><summary>Answer</summary>

The route shows `ResolvedRefs: False` with reason `RefNotPermitted`, and that backend gets no traffic. The fix is a ReferenceGrant created by the owner of the target namespace.

</details>

3. **What happens if** cert-manager loses its DNS permission on day 55 of a 90-day certificate?

<details><summary>Answer</summary>

Renewal fails from day 60 and keeps retrying without noise. With CloudCart's alerts, a not-Ready ticket appears within the hour, and the 21-day expiry call comes on day 69. Without them, customers find out on day 90.

</details>

4. **Which would you choose**, app routing Istio or AGC, for a partner API? Partners call it directly, it needs a WAF, and it must not add proxy load to the nodes.

<details><summary>Answer</summary>

AGC with its WAF on DRS 2.1. Azure runs the data plane outside the nodes, and the WAF is close to the pods. This is CloudCart's choice for the partner gateway.

</details>

5. **Which would you choose** to stop direct requests bypassing Front Door: an `X-Azure-FDID` header match alone, or the header match plus a network restriction or Private Link origin?

<details><summary>Answer</summary>

Use both together. Anyone who learns the ID can fake the header. The network limit makes sure the request also came from Front Door.

</details>

## Key takeaways

- **Ingress is frozen. ingress-nginx is retired. The AKS managed NGINX got no patches after 2026-11-30.** Treat NGINX as an old system to move away from.
- **Gateway API v1.5** splits routing by role: GatewayClass, Gateway, HTTPRoute, ReferenceGrant, and now ListenerSet in Standard.
- **On AKS**, use managed Gateway API CRDs and app routing on Istio for gateways in the cluster. Or use **AGC** for a data plane that Azure manages and that sends straight to pod IPs.
- **AGC's WAF is DRS 2.1 only.** Front Door and Application Gateway v2 have DRS 2.2. Use one WAF per request path.
- **Let only your Front Door reach the origins.** If not, attackers can skip the edge WAF.
- **Certificates expire.** Use cert-manager with DNS-01 and workload identity, or Key Vault auto-renewal, plus an expiry alert. Never make a TLS Secret by hand.
- **Canaries are weights in an HTTPRoute**, with header rules for testers, and weight 0 to roll back.
- **Migrate with two gateways side by side and edge weights**, so you can undo every step.

## Next steps

- [Chapter 6 · ConfigMaps, Secrets and Key Vault](#k8s-secrets-config)
- [Chapter 8 · Zero Trust AKS security and identity](#k8s-security)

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
