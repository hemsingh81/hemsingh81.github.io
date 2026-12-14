---
title: Chapter 7 · API gateway, BFF, aggregation and offloading
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce turned an 11-call mobile screen, nine home-made JWT checks and two expiring certificates into one edge, using Gateway Routing, Gateway Aggregation, Gateway Offloading and Backends for Frontends, each with hard boundaries.
---

## In short

The edge of a distributed system is where four separate patterns meet, and most teams blur them into one box labelled "API gateway". **Gateway Routing** gives clients one address and hides where services live. **Gateway Aggregation** turns many client round trips into one. **Gateway Offloading** does shared, boring work once: TLS, token checks, rate limits. **Backends for Frontends** give each client experience its own thin, client-owned backend. Each pattern has a boundary, and the most expensive mistake on this page is letting the gateway grow business logic until it becomes a god service.

> **Related tracks:** [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration); [LLMOps and AI Evaluation: Ch 9 · AI FinOps, latency engineering and semantic caching](#llmops-finops).

## The architectural crisis

**Year 2. NexusCommerce has done the hard part.** Orders, Credit and Payments run as a saga ([Chapter 3](#dp-saga)). Supplier analytics read from their own read models ([Chapter 4](#dp-cqrs-event-sourcing)). Product images come straight from Blob Storage ([Chapter 5](#dp-sharding-index-static)), and invoicing talks to LedgerPro only through an anti-corruption layer ([Chapter 6](#dp-strangler-acl)). Nine services, each with a clear owner.

Then the clients arrive.

**Monday, 07:40.** Trisha's chain has rolled the new **NexusCommerce Buyer** mobile app out to its store managers. The idea is simple: a manager walks the paint aisle, opens the **Reorder** screen, adjusts quantities and taps "Place order". The reality is that stockrooms are concrete boxes with one bar of 4G.

To draw that one screen, the app makes **11 calls**:

| # | Call | Service | Why the screen needs it |
|---|---|---|---|
| 1 | `GET /me` | Identity profile | Which buyer organisation and store am I? |
| 2 | `GET /permissions` | Identity profile | Can this manager order above the store limit? |
| 3 | `GET /reorder-lists/weekly` | Orders | The saved list of SKUs |
| 4 | `GET /orders?last=1` | Orders | What did we order last time? |
| 5 | `GET /products?skus=…` | Catalog | Names, pack sizes, image URLs |
| 6 | `GET /prices?skus=…` | Pricing | Trisha's contract prices |
| 7 | `GET /tiers?skus=…` | Pricing | Volume tiers ("buy 40, save 6%") |
| 8 | `GET /promotions/active` | Pricing | This week's promotions |
| 9 | `GET /stock?skus=…` | Inventory | Is it in the regional warehouse? |
| 10 | `GET /credit/headroom` | Credit | Will this order fit the credit limit? |
| 11 | `GET /delivery-slots` | Fulfilment | When could it arrive? |

Calls 1–3 must finish before calls 4–11 can start, because the app needs the organisation and the SKU list first. So the phone pays for **three waves** of round trips, each with its own TLS handshake on a fresh connection, over a radio link where one round trip can take hundreds of milliseconds. The p95 load time in stockrooms is **7.4 seconds**. On office Wi-Fi it's 1.3 seconds, which is why nobody in head office noticed.

Worse, the app downloads **410 KB of JSON** to draw a screen that uses **38 KB**. The Catalog API returns full product descriptions, all twelve image renditions and the supplier's compliance documents, because the web catalogue needs them.

**Monday, 11:15.** Lavanya forwards a message from Trisha:

> "My managers have stopped using the app. They phone our sales rep instead, and the rep keys the order in by hand. That's not why we signed."

**Tuesday, 02:13.** Charu's phone goes off. Every mobile app call fails with a generic network error. The cause takes 25 minutes to find: the TLS certificate for `api.nexuscommerce.example` has expired. It was a PFX file uploaded by hand to the Orders service's custom domain a year ago, before anyone had heard of a certificate inventory. Charu renews it, uploads it, and goes back to bed at 02:51.

**Nine days later, 06:05.** The *same* certificate expires again, this time on the Application Gateway in front of the supplier portal. Someone had uploaded a second copy there. Prerna opens the portal to check this week's paint orders and gets a browser security warning. Two copies, two expiry dates, one on-call engineer who didn't know about the second.

**Wednesday.** A security review for Trisha's renewal asks a simple question: "How do your APIs validate access tokens?" The honest answer, collected by Ritesh over two days, is a table nobody wants to present:

| Service | Language | How it validates the JWT | Problem |
|---|---|---|---|
| Orders, Credit | C# | Microsoft.Identity.Web | Fine |
| Pricing | C# | Hand-rolled; signing keys fetched **once at start-up** | Breaks when Entra rotates keys |
| Catalog | C# | Validates signature and expiry, **not audience** | Accepts tokens minted for other APIs |
| Inventory | Python | A JWT library with 10 minutes of clock-skew tolerance | Expired tokens live 10 minutes longer |
| Fulfilment | Node | Accepts tokens from the buyer **and** staff tenants | A staff token works on buyer endpoints |
| Supplier Onboarding | Node | Checks a shared API key, no JWT at all | The key is in the portal's JavaScript bundle |
| Invoicing | C# | Behind the ACL; validates properly | Fine |
| Payments | C# | Validates properly | Fine |

**Thursday, 16:40.** A supplier in Lyon opens their browser's developer tools on the supplier portal and emails Lavanya a screenshot. The portal calls the same `GET /orders/{id}` endpoint the buyer web app uses. The portal's UI shows only that supplier's lines, but the **JSON** contains every line on the order, including a competitor's products and **Trisha's negotiated contract prices for them**. The UI hid the data. The API sent it anyway.

**Friday, 10:00. The architecture review.** Vaibhav, Lavanya, Darshan, Charu, Ritesh and Himani are in the room, and you're at the whiteboard.

Darshan goes first. "Orders has become a JSON tailoring shop. I have three client teams and fourteen open requests against my API: a mobile-shaped list, a supplier-shaped list, a lighter detail view. None of them are about orders."

Charu: "I have certificates in two places, JWT logic in nine places and rate limiting in zero places."

Himani: "We hired two temps to key in phone orders. Can someone tell me why a mobile app costs us *people*?"

Ritesh, keen: "API Management can call backends from a policy. What if we build the whole Reorder screen in APIM? Fetch the prices, check the credit, even apply the volume tiers there. One place for everything."

Vaibhav looks at you. He hates big rewrites, and he hates single points of everything even more.

"That's four different problems wearing one coat," you say. "Routing, aggregation, offloading and client shaping. They're four patterns, they live in different places, and each has a line you mustn't cross. Ritesh's idea crosses all four lines at once. Let me show you where the lines are."

Here's the week in one picture:

```mermaid
flowchart LR
  app["Mobile app<br/>11 calls in 3 waves<br/>7.4 s p95 on 4G"]
  portal["Supplier portal<br/>gets full orders,<br/>hides lines in the UI"]
  subgraph svc["Nine services, nine front doors"]
    ord["Orders<br/>certificate copy 1"]
    pri["Pricing<br/>keys cached at start-up"]
    cat["Catalog<br/>no audience check"]
    inv["Inventory<br/>10 min clock skew"]
    ful["Fulfilment<br/>accepts staff tokens"]
    cre["Credit"]
  end
  agw["Application Gateway<br/>certificate copy 2"]
  app -->|"3 calls"| ord
  app -->|"3 calls"| pri
  app -->|"1 call"| cat
  app -->|"1 call"| inv
  app -->|"1 call"| ful
  app -->|"1 call"| cre
  portal --> agw --> ord
```

And here's what a store manager's morning felt like:

```mermaid
journey
  title A store manager reorders paint in the stockroom
  section Open the app
    Sign in on the shop floor: 4: Store manager
    Walk into the stockroom: 3: Store manager
  section Reorder screen
    Wait for the screen to load: 1: Store manager
    Prices appear before stock levels: 2: Store manager
    Credit banner flickers and vanishes: 1: Store manager
  section Give up
    Phone the sales rep instead: 2: Store manager
    Rep keys the order by hand: 1: Sales rep
```

### The numbers before you start

| Metric | Value |
|---|---|
| Calls per Reorder screen | 11, in 3 dependent waves |
| p95 screen load, stockroom 4G | 7.4 s |
| JSON downloaded vs used | 410 KB vs 38 KB |
| Places that validate JWTs | 9, in 3 languages, 5 different ways |
| Places holding the public TLS certificate | 2, both uploaded by hand |
| Rate limits on public APIs | None |
| Client teams with open change requests to Orders | 3 (14 requests) |

> **Aha!** Notice that none of these problems is a *service* problem. Every service does its job. The pain lives **between the clients and the services**: in the shape of the conversation, not in its content. That's exactly the territory of the four edge patterns.

> 🔗 **Deep dive:** The basics of gateways, BFFs and API Management (the hotel-reception tour, APIM tiers, YARP set-up, token propagation and API versioning) are already covered in [Services · Ch 7 · Gateways, APIs and discovery](#services-gateways). This chapter doesn't repeat them. It treats each edge pattern as a separate design decision, with its own triggers, boundaries and failure modes.

## Pattern: Gateway Routing

### The core mechanics

**Gateway Routing** puts one reverse proxy in front of many services and routes each request to the right one using layer-7 information: the host name, the path, a header or a query value. Clients learn **one address**. Behind it, services can move, split, merge and change version without any client noticing.

> **Aha!** Think of an office building's **mailroom**. Letters arrive at one street address: "NexusCommerce, Floor ?, Department ?". The mailroom reads the department name and sends each letter up to the right floor. When Pricing moves from floor 3 to floor 7, nobody outside the building updates their address book. The mailroom updates one line in its directory.

That analogy also hints at the boundary. The mailroom reads the **envelope**, not the **letter**. The moment the mailroom starts opening letters to decide where they go ("if the order total is over 10,000, send it to the credit team"), it has stopped being a mailroom.

**The algorithm in plain English:**

1. The client sends every request to one public host, for example `api.nexuscommerce.example`.
2. The gateway matches the request against an ordered routing table using only the envelope: host, path prefix, method, a version header or a tenant claim.
3. It picks a backend for the match. A backend can be a single service, a pool of replicas, a specific revision (for a canary) or a specific deployment stamp ([Chapter 11](#dp-geode-stamps)).
4. It rewrites the path if needed (`/v2/prices/…` becomes `/api/prices/…`) and adds forwarding headers so the backend knows the original host and scheme.
5. It forwards the request, streams the response back and records which route was used.
6. If nothing matches, it returns `404` at the edge. Unknown paths never reach a service.

```mermaid
flowchart LR
  client["Mobile app"] --> edge["Azure API Management<br/>one public host"]
  edge -->|"path /v2/catalog"| cat["Catalog<br/>Container Apps"]
  edge -->|"path /v2/prices"| pri["Pricing<br/>Container Apps"]
  edge -->|"path /v2/orders"| ord["Orders<br/>Container Apps"]
  edge -->|"path /v1/invoices"| acl["Invoicing ACL<br/>fronts LedgerPro"]
  edge -->|"header api-version 3"| ord3["Orders v3 revision<br/>canary, 10 percent"]
  edge -.->|"no route matched"| nf["404 at the edge"]
```

Routing comes in several flavours, and you'll use most of them:

| Routing key | Example | What it buys you |
|---|---|---|
| **Path prefix** | `/v2/orders/*` → Orders | One host for many services |
| **Host name** | `suppliers.nexuscommerce.example` → supplier BFF | Separate experiences with separate certificates and policies |
| **Version** | `api-version: 3` → Orders v3 | Breaking changes alongside old clients |
| **Weight** | 10% → new revision | Canary releases ([Services · Ch 9](#services-deployments)) |
| **Tenant claim** | `buyer_org = trisha-chain` → dedicated stamp | Noisy-neighbour isolation ([Chapter 11](#dp-geode-stamps)) |
| **Migration state** | `/v1/invoices` → ACL, `/v2/invoices` → new Invoicing | The strangler fig façade ([Chapter 6](#dp-strangler-acl)) |

> **Aha!** **Gateway Routing is the strangler fig's steering wheel.** In [Chapter 6](#dp-strangler-acl), every slice you strangled out of LedgerPro was "released" by changing one route. Routing is what makes migration a configuration change instead of a client release.

### Pattern boundaries

**When to use it:**

- You have **more than one deployable** behind a public surface, and clients shouldn't know the internal topology.
- You expect services to **split, merge or move** (strangler migrations, extractions from a modular monolith, region moves).
- You need **versioned** or **weighted** traffic: v1 and v2 side by side, canaries, blue-green.
- You need to route **tenants** to different stamps or regions while giving them one URL.

**When NOT to use it:**

- **One deployable.** A modular monolith ([Chapter 2](#dp-modular-monolith-ddd)) already has a router: ASP.NET Core endpoint routing. Putting API Management in front of a single app "for the future" buys you a hop, a bill and a second place to configure CORS.
- **East-west traffic.** Services calling services should not hairpin out through the public gateway and back in. That adds latency, couples internal calls to an edge component, and makes the gateway's rate limits throttle your own back end. Use platform discovery or a sidecar ([Chapter 8](#dp-sidecar-ambassador)).
- **Routing on the body.** "Send orders over 10,000 to the premium cluster" is a business rule. If you need it, the owning service decides, or you route on a **claim** the identity provider already put in the token.

**Hard boundaries and trade-offs:**

| Concern | What actually happens | Mitigation |
|---|---|---|
| **The extra hop** | Every request pays one more proxy hop. Inside a region it's usually a few milliseconds; across regions it can be far more | Keep gateway and back ends in the same region; measure p99, not averages |
| **Single point of failure** | Gateway down means everything is down | Zone redundancy, multiple units, multi-region gateway ([Chapter 11](#dp-geode-stamps)) |
| **Route explosion** | Hundreds of hand-written routes drift from what services expose | Generate routes from each service's OpenAPI; own them in Git (APIOps) |
| **Bypass** | A service that's also reachable directly ignores everything the gateway enforces | Internal ingress only; lock the origin (see Offloading below) |
| **Path rewriting side effects** | Redirects, absolute links and `Location` headers point at internal paths | Forwarded headers and a path base in every service |
| **Central bottleneck** | Every route change waits for one platform team | Federated ownership: teams own their API definitions; the platform owns shared policy |

- Routing is **stateless** and should stay that way. If a route decision needs a database lookup, you've built a service and called it a gateway.
- A gateway route table is **production code**. It needs review, tests and a rollback story.

> **Boundary check:** Gateway Routing reads the envelope (host, path, headers, claims), never the letter. The moment a route depends on the request body or a database lookup, it's business logic in the wrong place.

### Monolith vs distributed

| | Inside one process | Across network boundaries |
|---|---|---|
| **Who routes** | ASP.NET Core endpoint routing maps `/orders` to a handler | A reverse proxy maps `/orders` to a service |
| **Cost of a route** | A dictionary lookup, nanoseconds | A network hop, milliseconds |
| **Moving a feature** | Refactor the code; the URL stays | Change one route; the URL stays |
| **Versioning** | Two handlers in one app | Two services or two revisions |
| **Failure** | Route bug = 404 | Route bug = 404, or traffic sent to the wrong service, region or tenant |

> **Watch out!** Teams extracting services from a modular monolith often forget that **the monolith's router was doing Gateway Routing all along**. When the first module leaves the process, its URLs must keep working. Put the gateway in **before** the first extraction, routing 100% of traffic to the monolith, so the extraction itself is just a route change.

### Azure and C# implementation

**The algorithm in plain English:**

1. Put **Azure Front Door** at the global edge, with two routes: `/assets/*` to Blob Storage (static content, [Chapter 5](#dp-sharding-index-static)) and everything else to API Management over Private Link.
2. In **Azure API Management**, create one API per bounded context (`catalog`, `pricing`, `orders`, `invoicing`), each with a **backend** entity pointing at the service's internal Container Apps address.
3. Use `set-backend-service` with a `backend-id` for normal routing, and a `choose` block for version or tenant routing.
4. Make every service honour forwarded headers, so redirects and links use the public host.
5. Generate the API definitions from each service's OpenAPI document in CI, and fail the build if a public route has no backend.

First, the APIM backend, declared once so policies refer to it by name. This is Bicep, shape only; check property names against the current `Microsoft.ApiManagement` API version:

```bicep
// apim-backends.bicep (shape only)
resource ordersBackend 'Microsoft.ApiManagement/service/backends@2024-05-01' = {
  parent: apim
  name: 'orders-backend'
  properties: {
    protocol: 'http'
    url: 'https://orders.internal.${acaEnvDefaultDomain}'
    tls: { validateCertificateChain: true, validateCertificateName: true }
    // APIM backends can also carry a circuit breaker and form load-balanced pools;
    // check the current backend schema before relying on either.
  }
}

resource ordersV3Backend 'Microsoft.ApiManagement/service/backends@2024-05-01' = {
  parent: apim
  name: 'orders-v3-backend'
  properties: {
    protocol: 'http'
    url: 'https://orders--v3.internal.${acaEnvDefaultDomain}'   // a revision label on Container Apps
  }
}
```

Then the routing policy on the Orders API. Version routing happens on a header, tenant routing on a validated claim. Neither looks at the body:

```xml
<!-- Orders API, API scope: routing only. Shape only; check against the policy reference. -->
<policies>
  <inbound>
    <base />  <!-- global scope runs offloading first: Front Door check, validate-jwt -->
    <choose>
      <!-- Version routing: an explicit opt-in header -->
      <when condition="@(context.Request.Headers.GetValueOrDefault("api-version", "2") == "3")">
        <set-backend-service backend-id="orders-v3-backend" />
      </when>
      <!-- Tenant routing: the claim was validated by validate-jwt at global scope -->
      <when condition="@(context.Variables.GetValueOrDefault<string>("buyerOrg", "") == "trisha-chain")">
        <set-backend-service backend-id="orders-stamp-dedicated" />
      </when>
      <otherwise>
        <set-backend-service backend-id="orders-backend" />
      </otherwise>
    </choose>
  </inbound>
  <backend><base /></backend>
  <outbound><base /></outbound>
  <on-error><base /></on-error>
</policies>
```

> **Watch out!** The tenant route reads `buyerOrg` from a **context variable set after JWT validation**, never from a client-supplied header. A route keyed on `x-buyer-org` sent by the client lets anyone route themselves onto Trisha's dedicated stamp.

Now the service side. Once a gateway rewrites paths and terminates TLS, the service sees `http://orders.internal/api/orders/42`, not `https://api.nexuscommerce.example/v2/orders/42`. Any `Location` header or HATEOAS link it builds will point at the wrong place. Every NexusCommerce service gets the same few lines from the shared service-defaults package:

```csharp
// Nexus.ServiceDefaults/EdgeAwareExtensions.cs
using Microsoft.AspNetCore.HttpOverrides;

namespace Nexus.ServiceDefaults;

public static class EdgeAwareExtensions
{
    extension(WebApplicationBuilder builder)
    {
        /// Trust X-Forwarded-* only from the gateway's network, never from the internet.
        public WebApplicationBuilder AddEdgeAwareness()
        {
            builder.Services.Configure<ForwardedHeadersOptions>(o =>
            {
                o.ForwardedHeaders = ForwardedHeaders.XForwardedFor
                                   | ForwardedHeaders.XForwardedProto
                                   | ForwardedHeaders.XForwardedHost;
                o.ForwardLimit = 2;  // Front Door + API Management
                // Only the APIM subnet may claim to be a proxy (check your address ranges).
                o.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(
                    builder.Configuration["Edge:ApimSubnet"]!));
                o.AllowedHosts = ["api.nexuscommerce.example", "suppliers.nexuscommerce.example"];
            });
            return builder;
        }
    }

    extension(WebApplication app)
    {
        public WebApplication UseEdgeAwareness()
        {
            app.UseForwardedHeaders();
            // The gateway strips "/v2/orders"; the service needs it back to build public links.
            if (app.Configuration["Edge:PublicPathBase"] is { Length: > 0 } pathBase)
                app.UsePathBase(pathBase);
            return app;
        }
    }
}
```

C# 14's **extension members** (the `extension(...)` blocks) let the package add methods to `WebApplicationBuilder` and `WebApplication` without the old `this` parameter ceremony. The property names on `ForwardedHeadersOptions` have shifted between .NET versions (`KnownNetworks` vs `KnownIPNetworks`), so check the docs for your target framework.

Finally, a routing contract test. It runs in CI against the exported APIM configuration and each service's OpenAPI document, so a route can't silently point at nothing:

```csharp
// tests/Edge.Contracts/RouteCoverageTests.cs
public sealed class RouteCoverageTests
{
    [Theory]
    [MemberData(nameof(PublicOperations))]
    public void Every_public_operation_maps_to_an_operation_the_service_exposes(
        string api, string method, string publicPath)
    {
        var backend = ApimExport.Load("apim-export").BackendFor(api);
        var serviceSpec = OpenApiSpecs.Load(backend.Service);

        var internalPath = backend.Rewrite(publicPath);   // e.g. /v2/orders/{id} -> /api/orders/{id}

        Assert.True(serviceSpec.HasOperation(method, internalPath),
            $"{method} {publicPath} routes to {backend.Service}{internalPath}, which the service does not expose.");
    }

    public static TheoryData<string, string, string> PublicOperations() =>
        ApimExport.Load("apim-export").AllOperations();
}
```

`ApimExport` and `OpenApiSpecs` are small helpers in the test project that read the files your APIOps pipeline already produces. The point is the shape of the check, not the library.

> 🔗 **Deep dive:** Choosing between Front Door, Application Gateway and Traffic Manager is covered in [Services · Ch 7 · Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins). How services find each other *behind* the gateway is in [Services · Ch 7 · Service discovery on each Azure platform](#services-gateways/h-service-discovery-on-each-azure-platform). A YARP reverse proxy with active health checks is built in [System Design · Ch 2 · Code: YARP as a reverse proxy with health checks](#sd-load-balancing/h-code-yarp-as-a-reverse-proxy-with-health-checks).

## Pattern: Gateway Aggregation

### The core mechanics

**Gateway Aggregation** accepts one client request, fans it out to several back-end services, gathers the answers and returns one composed response. The client pays for **one** round trip over its slow network. The many round trips happen **inside the data centre**, where they're fast and cheap.

> **Aha!** Picture a **food court** versus a **waiter**. In the food court you queue at the noodle stall, then the drinks counter, then the dessert kiosk, carrying a tray between them. With a waiter, you place one order and the waiter visits the kitchens for you. The kitchens are just as busy. What changed is that **you** only made one trip, and the waiter walks short corridors instead of you crossing a crowded hall.

That's the whole trick, and it's why the pattern only pays off when the client's network is the expensive part. A server in the same region calling 11 services directly doesn't need a waiter.

**The algorithm in plain English:**

1. Receive one request, for example `GET /mobile/v3/reorder-screen?list=weekly`, and validate it.
2. Build a **fan-out plan**: which back-end calls are needed, which depend on each other (waves), and which are **critical** versus **optional**.
3. Start a **deadline** for the whole request, for example 1,200 ms. Every back-end call gets a slice of it, never more than what's left.
4. Fire every call in the current wave **in parallel**.
5. As each part returns, record its outcome: success, timeout, failure, or served from a fallback (a cache or a default).
6. If a **critical** part fails, fail the whole response with a clear error. If an **optional** part fails, carry on without it.
7. Compose the response, trimming each part to the fields the client actually needs.
8. Attach **metadata** saying which parts are missing or stale, so the client can render honestly ("Delivery slots unavailable, try again").
9. Return one response, and log one trace that shows every part's outcome and timing.

Here's the Reorder screen through an aggregator. Notice the two waves: the SKU list must arrive before prices can be asked for.

```mermaid
sequenceDiagram
  participant App as Mobile app
  participant Agg as Aggregator
  participant Ord as Orders
  participant Cre as Credit
  participant Cat as Catalog
  participant Pri as Pricing
  participant Inv as Inventory
  App->>Agg: GET reorder-screen, one round trip over 4G
  Note over Agg: Deadline starts, 1200 ms budget
  par Wave 1
    Agg->>Ord: Saved list and last order
  and Credit in parallel
    Agg->>Cre: Credit headroom
  end
  Ord-->>Agg: 24 SKUs and last quantities, 90 ms
  Cre-->>Agg: Headroom, 60 ms
  par Wave 2 uses the SKUs
    Agg->>Cat: Names, pack sizes, thumbnails
  and Pricing in parallel
    Agg->>Pri: Contract prices and tiers
  and Inventory in parallel
    Agg->>Inv: Regional stock
  end
  Cat-->>Agg: 24 products, 110 ms
  Pri-->>Agg: 24 prices, 140 ms
  Inv--xAgg: Timed out at its 300 ms slice
  Agg->>Agg: Stock is optional, mark it missing
  Agg-->>App: One 38 KB response, partial, stock missing
```

### The maths that makes it worth it

Why does one round trip matter so much? Because on a mobile network the **round-trip time** (RTT), the time for a packet to go to the server and back, dominates everything. Here's a napkin comparison for the stockroom, assuming a poor 4G link with a 250 ms RTT and fast services:

| | Direct calls, 3 waves | One aggregated call |
|---|---|---|
| New connections and TLS handshakes | Several, one per host and pool | 1 |
| Network waves paid by the phone | 3 waves × (RTT + server time) | 1 × (RTT + server time) |
| Server time per wave | \~150 ms | \~300 ms for both internal waves |
| Rough total | 3 × (250 + 150) ms + handshakes ≈ 1.5–2.5 s, far worse on a weak cell | 250 + 300 ms + one handshake ≈ 0.7–0.9 s |
| Bytes over the radio | 410 KB | 38 KB |

The bytes matter as much as the waves. A weak cell might move only a few hundred kilobits per second, so 410 KB of JSON alone can take seconds to download. Trimming to 38 KB is the quiet half of the win.

> 🔗 **Deep dive:** Why handshakes and round trips dominate on mobile networks is covered in [System Design · Ch 1 · TLS 1.3: the secure handshake](#sd-networking/h-tls-1-3-the-secure-handshake) and [System Design · Ch 1 · Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling).

### Partial responses and the fan-out failure problem

Aggregation has a dark side, and it's arithmetic. If a response needs **all** of its parts, its availability is the **product** of theirs. Five parts at 99.9% each give you about 99.5%. Eleven parts give you about 98.9%. You've built a screen that's **less** reliable than any service behind it.

> 🔗 **Deep dive:** The availability maths of a chain of dependencies is worked through in [Services · Ch 6 · The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain).

The same thing happens to latency. The aggregated response is as slow as its **slowest** part, so the aggregator's p99 is roughly the worst of all the parts' p99s, a pattern called **tail-latency amplification**. Fan out to 11 services and you're almost guaranteed that one of them is having a slow moment on any given request.

The cure is to stop treating every part as equal. For each part, decide up front:

| Part | Critical? | Budget | If it fails or is late |
|---|---|---|---|
| Saved list (Orders) | **Yes** | 300 ms | Fail the screen with a retry button: nothing to show without SKUs |
| Product details (Catalog) | **Yes** | 400 ms | Fail: names and pack sizes are needed to order |
| Contract prices (Pricing) | **Yes** | 400 ms | Fail: **never show a guessed price** in B2B |
| Volume tiers (Pricing) | No | 400 ms | Hide the "buy 40, save 6%" hints |
| Regional stock (Inventory) | No | 300 ms | Show "stock unknown", allow ordering |
| Credit headroom (Credit) | No | 300 ms | Hide the banner; the saga checks credit at order time anyway ([Chapter 3](#dp-saga)) |
| Delivery slots (Fulfilment) | No | 300 ms | Show "slots load at checkout" |
| Promotions (Pricing) | No | 300 ms | Serve the last cached list, marked stale |

> **Watch out!** "Optional" is a **product decision**, not an engineering one. Lavanya, not Darshan, decides that a missing stock level is acceptable but a missing contract price is not. Write the table down with her, and put it in the code.

Each part moves through a tiny lifecycle. Drawing it makes the "what happens when" conversation with product much shorter:

```mermaid
stateDiagram-v2
  [*] --> Pending: part requested
  Pending --> Succeeded: answer within its budget
  Pending --> TimedOut: budget slice used up
  Pending --> Failed: error from the service or breaker open
  TimedOut --> Fallback: optional and a cached copy exists
  Failed --> Fallback: optional and a cached copy exists
  TimedOut --> Missing: optional, no fallback
  Failed --> Missing: optional, no fallback
  TimedOut --> Fatal: critical part
  Failed --> Fatal: critical part
  Succeeded --> [*]
  Fallback --> [*]: composed and marked stale
  Missing --> [*]: composed and listed as missing
  Fatal --> [*]: whole response fails
```

How do you tell the client which parts are missing? Use **200 OK** with an explicit metadata block. Don't reach for `206 Partial Content`: that status belongs to HTTP range requests (byte ranges of a file), and caches and clients treat it that way.

```json
{
  "lines": [
    { "sku": "PNT-ALB-10L", "name": "Albatross matt white 10 L", "packSize": 2,
      "price": { "unit": 41.80, "currency": "EUR" }, "lastQty": 12, "stock": null }
  ],
  "creditHeadroom": { "available": 18250.00, "currency": "EUR" },
  "deliverySlots": null,
  "meta": {
    "partial": true,
    "missing": ["stock", "deliverySlots"],
    "stale": ["promotions"],
    "generatedAt": "2026-12-02T07:41:09Z",
    "traceId": "4bf92f3577b34da6a3ce929d0e0e4736"
  }
}
```

> **Aha!** `null` alone is ambiguous: does it mean "no stock" or "we don't know"? In wholesale that difference is real money. The `meta.missing` list turns an ambiguous `null` into an honest "unknown", and the app can show a grey "stock unknown" badge instead of a red "out of stock".

### Pattern boundaries

**When to use it:**

- A client on a **slow or metered network** (mobile, satellite, a far region) needs data from **several services** to draw one view.
- The client makes **dependent waves** of calls (call A to learn what to ask B).
- Clients over-fetch because services return generic shapes.
- You can name, per part, what's critical and what's optional.

**When NOT to use it:**

- **Writes that span services.** "Place order" touches Orders, Credit, Inventory and Payments. An aggregator that calls them in sequence is a saga with no compensation and no state. That's [Chapter 3](#dp-saga)'s job, not the edge's.
- **Joins, filters or sorts across large datasets.** "All open orders for every supplier whose stock is under 10%" needs a read model built ahead of time ([Chapter 4](#dp-cqrs-event-sourcing)), not a fan-out of thousands of calls at request time.
- **Server-to-server clients in the same region.** A partner's back end in the same Azure region gains little from aggregation and loses the ability to cache parts independently.
- **When one service already owns all the data.** Aggregating one service's three endpoints is a sign that the service's API is badly shaped. Fix the API.
- **N+1 fan-outs.** If the plan loops over a list and calls a service **per item** (24 SKUs → 24 calls), you need a **batch** endpoint (`GET /prices?skus=a,b,c`), not a faster loop.

**Hard boundaries and trade-offs:**

| Trade-off | Why it bites | What to do |
|---|---|---|
| **Availability multiplies** | All-required parts make the screen less reliable than any one service | Classify parts; fail only on critical ones |
| **Tail latency amplifies** | The slowest part sets the pace | Per-part budgets inside one deadline; hedged requests for idempotent reads |
| **Retry multiplication** | Client retries × aggregator retries × service retries | Retry in **one** layer only, with a budget |
| **Caching gets harder** | The composed response mixes data with different lifetimes (catalogue: hours; prices: minutes; stock: seconds) | Cache **parts**, not the whole response |
| **Error semantics** | Clients must handle partial data | A documented `meta` block and UI states for "unknown" |
| **Coupling at the aggregator** | It knows about many services and changes when any of them changes | Keep it thin; generated clients; contract tests |
| **Load amplification** | One client request becomes N back-end requests | Rate-limit at the edge **per client request**, and watch back-end fan-out ratios |

- An aggregator that holds state between requests (sessions, carts) is no longer an aggregator. State belongs in services.
- An aggregator that applies **business rules** to combine parts ("if credit headroom is below the basket total, apply the small-order surcharge") has become a domain service. Move that rule to Pricing or Orders and let the aggregator **display** the result.

> **Boundary check:** Aggregation composes **reads** for **one view** under **one deadline**. If it writes, joins large datasets or decides business outcomes, it's a saga, a read model or a domain service in disguise.

> **Mini-challenge:** The mobile team wants the Reorder screen to also show "Suppliers you haven't ordered from in 90 days", computed from the last 12 months of orders. Should the aggregator compute it at request time?

<details><summary>Answer</summary>

No. That's a query over a large history, not a composition of a few small reads. Computing it per request means pulling thousands of order lines through the aggregator on every screen load. Build it ahead of time as a **read model** fed by order events ([Chapter 4](#dp-cqrs-event-sourcing)), owned by Orders or a reporting service, and let the aggregator fetch it as one more optional part with its own small budget.

</details>

### Monolith vs distributed

In a monolith, the Reorder screen is one controller action that runs three SQL queries, or one query with joins, in one process. There's nothing to aggregate. The view model **is** the aggregation, and it either all works or all fails, inside one transaction if you like.

| | Monolith | Distributed with an aggregator |
|---|---|---|
| **Composition** | One query or a few in-process calls | N network calls in parallel waves |
| **Failure** | All or nothing, rare | Partial, common, must be designed |
| **Latency** | Database time | Slowest part plus one hop |
| **Consistency** | One snapshot (same transaction) | Parts read at slightly different moments |
| **Caching** | Output cache on the whole page | Part-level caches with different lifetimes |

> **Watch out!** That **consistency** row surprises people. In the aggregated response, the price was read at 07:41:09.120 and the stock at 07:41:09.180. For a screen, that's fine. For an **invoice** or a **legal document**, it isn't: build it from one owner's data, or from events with a known version, never from a live fan-out.

### Azure and C# implementation

There are two places to aggregate on Azure: **inside API Management policies** and **in code** (a BFF or a dedicated aggregator service). Use the gateway for the trivial case and code for everything else.

#### Option 1: aggregation in an APIM policy (small, fixed, read-only)

API Management can make outbound calls from a policy with `send-request`, and run several of them in parallel inside a `wait` block. That's fine for **two or three independent, read-only calls with no branching**, such as a supplier dashboard tile that shows open orders and pending payouts side by side.

```xml
<!-- Supplier dashboard tile: two parallel reads, composed. Shape only; check the policy reference. -->
<policies>
  <inbound>
    <base />
    <wait for="all">
      <send-request mode="new" response-variable-name="openOrders" timeout="2" ignore-error="true">
        <set-url>@("https://orders.internal/api/suppliers/" + (string)context.Variables["supplierId"] + "/open-order-count")</set-url>
        <set-method>GET</set-method>
        <authentication-managed-identity resource="api://nexus-orders" />
      </send-request>
      <send-request mode="new" response-variable-name="payouts" timeout="2" ignore-error="true">
        <set-url>@("https://payments.internal/api/suppliers/" + (string)context.Variables["supplierId"] + "/pending-payouts")</set-url>
        <set-method>GET</set-method>
        <authentication-managed-identity resource="api://nexus-payments" />
      </send-request>
    </wait>
    <return-response>
      <set-status code="200" reason="OK" />
      <set-header name="Content-Type" exists-action="override"><value>application/json</value></set-header>
      <set-body>@{
        var orders  = context.Variables.GetValueOrDefault<IResponse>("openOrders");
        var payouts = context.Variables.GetValueOrDefault<IResponse>("payouts");
        var missing = new JArray();
        if (orders == null || orders.StatusCode != 200) { missing.Add("openOrders"); }
        if (payouts == null || payouts.StatusCode != 200) { missing.Add("payouts"); }
        return new JObject(
          new JProperty("openOrders", orders?.StatusCode == 200 ? orders.Body.As<JObject>() : null),
          new JProperty("payouts",    payouts?.StatusCode == 200 ? payouts.Body.As<JObject>() : null),
          new JProperty("meta", new JObject(
            new JProperty("partial", missing.Count > 0),
            new JProperty("missing", missing)))
        ).ToString();
      }</set-body>
    </return-response>
  </inbound>
  <backend><base /></backend>
  <outbound><base /></outbound>
  <on-error><base /></on-error>
</policies>
```

It works, and it's a trap if it grows. Look at what's already in there: string concatenation for URLs, status-code checks, JSON assembly in policy expressions. Add a second wave, a cache, a per-part budget and a fallback, and you have 300 lines of C#-in-XML that nobody can unit-test or debug locally.

| Aggregate in an APIM policy when… | Move it to code when… |
|---|---|
| 2–3 calls, all independent | Calls depend on each other (waves) |
| Read-only | Anything resembling a write |
| No per-field business meaning | Product decides critical vs optional per field |
| Owned by the platform team | Owned by a client team that ships weekly |
| Rarely changes | Changes with every app release |

> **Watch out!** This is exactly how Ritesh's "build the Reorder screen in APIM" idea would have started: one innocent `send-request`. Gateways become god services one policy at a time.

#### Option 2: aggregation in code (the default)

**The algorithm in plain English:**

1. Register one typed `HttpClient` per back-end service, each with its **own** resilience handler: a short attempt timeout, at most one retry for idempotent reads, and a circuit breaker.
2. Create a **request deadline** from the screen's budget, linked to the caller's cancellation token.
3. Wrap each part in a `Part<T>` that records value, status and timing, and never throws for optional parts.
4. Run each wave with `Task.WhenAll`; give each part a budget of `min(its slice, time left)`.
5. Fail fast if a critical part fails; otherwise compose and attach `meta`.

This is the composition kit that every NexusCommerce BFF shares. It's platform-owned, tiny and **domain-free**:

```csharp
// Nexus.Edge.Composition/Part.cs
namespace Nexus.Edge.Composition;

public enum PartStatus { Succeeded, Fallback, Missing }

public sealed record Part<T>(string Name, T? Value, PartStatus Status, TimeSpan Elapsed)
{
    public bool HasValue => Status is PartStatus.Succeeded or PartStatus.Fallback;
}

public sealed class CriticalPartFailedException(string part, Exception inner)
    : Exception($"Critical part '{part}' failed.", inner)
{
    public string Part { get; } = part;
}
```

```csharp
// Nexus.Edge.Composition/Composer.cs
using System.Diagnostics;
using Microsoft.Extensions.Logging;

namespace Nexus.Edge.Composition;

/// One Composer per incoming request. It owns the deadline and the list of part outcomes.
public sealed class Composer(TimeSpan budget, TimeProvider clock, ILogger log, CancellationToken requestAborted)
    : IDisposable
{
    private readonly CancellationTokenSource _deadline = CreateDeadline(budget, requestAborted);
    private readonly long _start = clock.GetTimestamp();
    private readonly List<string> _missing = [];
    private readonly List<string> _stale = [];

    public TimeSpan Remaining => budget - clock.GetElapsedTime(_start);

    /// A part the response cannot live without: any failure fails the whole response.
    public async Task<Part<T>> Critical<T>(string name, TimeSpan slice,
        Func<CancellationToken, Task<T>> call)
    {
        var started = clock.GetTimestamp();
        using var cts = Slice(slice);
        try
        {
            var value = await call(cts.Token);
            return new(name, value, PartStatus.Succeeded, clock.GetElapsedTime(started));
        }
        catch (Exception ex)
        {
            log.LogWarning(ex, "Critical part {Part} failed after {Elapsed} ms",
                name, clock.GetElapsedTime(started).TotalMilliseconds);
            throw new CriticalPartFailedException(name, ex);
        }
    }

    /// A part the response can live without: failures become Fallback or Missing, never exceptions.
    public async Task<Part<T>> Optional<T>(string name, TimeSpan slice,
        Func<CancellationToken, Task<T>> call, Func<T?>? fallback = null)
    {
        var started = clock.GetTimestamp();
        using var cts = Slice(slice);
        try
        {
            var value = await call(cts.Token);
            return new(name, value, PartStatus.Succeeded, clock.GetElapsedTime(started));
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !requestAborted.IsCancellationRequested)
        {
            Activity.Current?.AddEvent(new ActivityEvent($"part.{name}.degraded"));
            log.LogInformation(ex, "Optional part {Part} degraded", name);

            if (fallback?.Invoke() is { } cached)
            {
                lock (_stale) _stale.Add(name);
                return new(name, cached, PartStatus.Fallback, clock.GetElapsedTime(started));
            }
            lock (_missing) _missing.Add(name);
            return new(name, default, PartStatus.Missing, clock.GetElapsedTime(started));
        }
    }

    public ResponseMeta Meta(string? traceId) => new(
        Partial: _missing.Count > 0 || _stale.Count > 0,
        Missing: [.. _missing],
        Stale: [.. _stale],
        GeneratedAt: clock.GetUtcNow(),
        TraceId: traceId);

    // Each part gets the smaller of its own slice and whatever is left of the request deadline.
    private CancellationTokenSource Slice(TimeSpan slice)
    {
        var cts = CancellationTokenSource.CreateLinkedTokenSource(_deadline.Token);
        var left = Remaining;
        cts.CancelAfter(left < slice ? (left > TimeSpan.Zero ? left : TimeSpan.Zero) : slice);
        return cts;
    }

    private static CancellationTokenSource CreateDeadline(TimeSpan budget, CancellationToken aborted)
    {
        var cts = CancellationTokenSource.CreateLinkedTokenSource(aborted);
        cts.CancelAfter(budget);
        return cts;
    }

    public void Dispose() => _deadline.Dispose();
}

public sealed record ResponseMeta(bool Partial, string[] Missing, string[] Stale,
    DateTimeOffset GeneratedAt, string? TraceId);
```

A few design choices worth saying out loud:

- **Optional parts never throw.** The `when` filter lets a genuine client disconnect (`requestAborted`) propagate, so you don't waste work for a user who has already walked away.
- **Budgets nest.** A slow wave 1 shrinks wave 2's slices automatically, because each slice is capped by `Remaining`.
- **The kit has no domain words.** No "price", no "credit". If someone opens a pull request adding `ApplyVolumeTier` to this package, that's your boundary alarm.

Now the per-service clients. Each gets its own resilience handler, because Pricing and Inventory have very different latency profiles:

```csharp
// Nexus.Bff.BuyerMobile/Program.cs (client registration excerpt)
using Microsoft.Extensions.Http.Resilience;

builder.Services.AddHttpClient<CatalogClient>(c => c.BaseAddress = new("https://catalog.internal"))
    .AddHttpMessageHandler<ManagedIdentityTokenHandler>()
    .AddStandardResilienceHandler(o =>
    {
        // Property names below are from Microsoft.Extensions.Http.Resilience 10.x: check the docs.
        o.AttemptTimeout.Timeout       = TimeSpan.FromMilliseconds(250);
        o.TotalRequestTimeout.Timeout  = TimeSpan.FromMilliseconds(400);   // never beyond the part's slice
        o.Retry.MaxRetryAttempts       = 1;                                // GETs only; one retry at most
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(10);
    });

builder.Services.AddHttpClient<PricingClient>(c => c.BaseAddress = new("https://pricing.internal"))
    .AddHttpMessageHandler<ManagedIdentityTokenHandler>()
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout      = TimeSpan.FromMilliseconds(300);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromMilliseconds(400);
        o.Retry.MaxRetryAttempts      = 1;
    });

builder.Services.AddHttpClient<OrdersClient>(c => c.BaseAddress = new("https://orders.internal"))
    .AddHttpMessageHandler<ManagedIdentityTokenHandler>()
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout      = TimeSpan.FromMilliseconds(200);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromMilliseconds(300);
        o.Retry.MaxRetryAttempts      = 1;
    });

builder.Services.AddHttpClient<InventoryClient>(c => c.BaseAddress = new("https://inventory.internal"))
    .AddHttpMessageHandler<ManagedIdentityTokenHandler>()
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout      = TimeSpan.FromMilliseconds(300);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromMilliseconds(300);
        o.Retry.MaxRetryAttempts      = 0;  // optional part: no retry, just degrade
    });
```

> **Watch out!** The resilience handler's **total timeout must be shorter than the part's slice**. If the handler is willing to retry for 2 seconds and the Composer cancels at 400 ms, you've written retry code that never runs, and the logs blame the wrong layer. Make the inner budget fit inside the outer one.

And the endpoint itself, which reads like the product table:

```csharp
// Nexus.Bff.BuyerMobile/Screens/ReorderScreen.cs
public static class ReorderScreen
{
    public static async Task<IResult> Get(string list, ClaimsPrincipal user,
        OrdersClient orders, CatalogClient catalog, PricingClient pricing,
        InventoryClient inventory, CreditClient credit, PromotionsCache promos,
        TimeProvider clock, ILogger<Composer> log, HttpContext http)
    {
        using var c = new Composer(TimeSpan.FromMilliseconds(1200), clock, log, http.RequestAborted);
        var org = user.BuyerOrg;   // C# 14 extension property on ClaimsPrincipal, defined in the BFF

        try
        {
            // Wave 1: what are we reordering, and can we afford it?
            var listTask   = c.Critical("list",   TimeSpan.FromMilliseconds(300), ct => orders.GetReorderListAsync(org, list, ct));
            var creditTask = c.Optional("credit", TimeSpan.FromMilliseconds(300), ct => credit.GetHeadroomAsync(org, ct));
            await Task.WhenAll(listTask, creditTask);

            var skus = listTask.Result.Value!.Skus;

            // Wave 2: everything keyed by SKU, in parallel, as batch calls (never one call per SKU)
            var products = c.Critical("products", TimeSpan.FromMilliseconds(400), ct => catalog.GetSummariesAsync(skus, ct));
            var prices   = c.Critical("prices",   TimeSpan.FromMilliseconds(400), ct => pricing.GetContractPricesAsync(org, skus, ct));
            var stock    = c.Optional("stock",    TimeSpan.FromMilliseconds(300), ct => inventory.GetRegionalStockAsync(org, skus, ct));
            var promo    = c.Optional("promotions", TimeSpan.FromMilliseconds(300),
                                      ct => pricing.GetActivePromotionsAsync(org, ct),
                                      fallback: () => promos.LastKnown(org));
            await Task.WhenAll(products, prices, stock, promo);

            var body = ReorderShaper.Shape(listTask.Result, products.Result, prices.Result,
                                           stock.Result, promo.Result, creditTask.Result);

            return TypedResults.Ok(body with { Meta = c.Meta(Activity.Current?.TraceId.ToString()) });
        }
        catch (CriticalPartFailedException ex)
        {
            return TypedResults.Problem(
                title: "The reorder screen is temporarily unavailable.",
                statusCode: StatusCodes.Status503ServiceUnavailable,
                extensions: new Dictionary<string, object?> { ["failedPart"] = ex.Part });
        }
    }
}
```

`ReorderShaper` is where the 410 KB becomes 38 KB: it picks the thumbnail rendition, drops compliance documents and long descriptions, and flattens prices into one number per line. It contains **no rules**. The contract price comes from Pricing already computed; the shaper only copies it.

> 🔗 **Deep dive:** Setting timeouts from the p99, and passing a shrinking deadline down a call chain, are covered in [System Design · Ch 8 · Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation). Hedging an idempotent read to cut tail latency is in [System Design · Ch 8 · Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency). The resilience handler itself is set up step by step in [Services · Ch 5 · Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience).

> **Try this yourself:** Run the BFF locally with the Inventory client pointed at a stub that sleeps for 2 seconds. Call the Reorder endpoint and check three things: the response arrives in about 1.2 seconds or less, `meta.missing` contains `stock`, and the trace shows the Inventory span cancelled at roughly 300 ms. Then make Pricing sleep instead, and confirm you get a `503` Problem Details response with `failedPart: prices`.

## Pattern: Gateway Offloading

### The core mechanics

**Gateway Offloading** moves shared, specialised, cross-cutting work out of every service and into the gateway layer, where it's done **once**, by people who specialise in it. The classic list: TLS termination, certificate management, web application firewall (WAF) rules, token validation, rate limiting, CORS, request size limits, compression and correlation headers.

> **Aha!** Think of **airport security**. Every passenger is screened once, thoroughly, at the terminal entrance, by specialists with scanners. The gate agents don't run their own X-ray machines. They do one quick, cheap check: is this boarding pass for **this** flight? That's the right split. The expensive, specialist check happens once at the edge. A small, uniform check happens at every door.

Notice that the gate agent still checks. Offloading **moves** work, it doesn't **delete** the last line of defence. That's the most misunderstood part of the pattern, and it's what Catalog got wrong when it skipped the audience check.

**The algorithm in plain English:**

1. **At the global edge** (Front Door): terminate TLS with one managed certificate per public host, apply WAF rules and loose per-IP flood limits, then re-encrypt to the next hop.
2. **At the API gateway** (API Management): check the request really came through the edge, validate the access token (signature, issuer, audience, expiry, required scopes), extract trusted claims into variables, and remove any client-supplied headers that could impersonate them.
3. Apply **fairness limits** keyed by who the caller is (buyer organisation, user, supplier subscription), not by IP.
4. Add correlation headers, strip internal response headers, enforce request size limits.
5. Forward to the BFF or service over an encrypted connection.
6. **In each service**: run one small, standard token check (issuer, audience, expiry, role), and make **data-level authorisation** decisions (is this order really this buyer's?) that only the service can make.

```mermaid
flowchart TB
  user["Mobile app"] --> fd["Azure Front Door<br/>TLS with a managed certificate<br/>WAF and per-IP flood limits"]
  fd -->|"re-encrypted, Private Link"| apim["Azure API Management<br/>origin check, validate-jwt<br/>limits per buyer org"]
  apim -->|"trusted claims as headers"| bff["Buyer Mobile BFF<br/>Container Apps"]
  bff -->|"managed identity token"| ord["Orders service<br/>standard token check<br/>owns data authorisation"]
  kv["Key Vault<br/>certificates and named values"] -.-> fd
  kv -.-> apim
  idp["Entra External ID<br/>issues buyer tokens"] -.->|"signing keys via metadata"| apim
  idp -.->|"signing keys via metadata"| ord
```

### What to offload, and what never to offload

| Concern | Offload to the edge? | Why |
|---|---|---|
| **TLS termination and certificates** | Yes | One managed certificate per host; no PFX files on services |
| **WAF, bot and flood protection** | Yes | Specialist rules, updated by Microsoft; nothing a service can do better |
| **Token validation (coarse)** | Yes, **and** again in each service | Reject junk early; services still do a cheap, standard check |
| **Fairness rate limits and quotas** | Yes | Shared counters across all instances; per-tenant contracts |
| **Concurrency protection for a scarce resource** | No, in the service | Only the service knows its database connection budget |
| **CORS, request size limits, compression** | Yes | Uniform and easy to get wrong in nine places |
| **Correlation headers** | Yes | One place to mint or accept a trace ID |
| **Data-level authorisation** ("is this order yours?") | **Never** | Needs the data, which only the service has |
| **Business validation** ("quantity must be a multiple of the pack size") | **Never** | Domain rule; belongs with the domain ([Chapter 2](#dp-modular-monolith-ddd)) |
| **Pricing, credit, promotions** | **Never** | That's the god-gateway road |

> 🔗 **Deep dive:** The three layers of rate limiting and what to key each one by are covered in [System Design · Ch 8 · Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers), the algorithms in [System Design · Ch 8 · Part A: Rate limiting](#sd-resilience/h-part-a-rate-limiting), and a distributed limiter built on Redis in [System Design · Case 1 · Deep dive 7: the distributed rate limiter: where it lives](#sd-case-url-shortener/h-deep-dive-7-the-distributed-rate-limiter-where-it-lives). This chapter only decides **which** limits belong at the gateway.

### The certificate problem, fixed at the root

NexusCommerce's two expiries had one cause: a certificate was a **file** that people copied. The fix isn't a calendar reminder. It's making sure the public certificate lives in **exactly one place** and renews itself.

```mermaid
stateDiagram-v2
  [*] --> Requested: custom domain added at the edge
  Requested --> Validated: DNS ownership proven
  Validated --> Active: managed certificate issued
  Active --> Renewing: renewal window opens
  Renewing --> Active: auto-renewed, no human involved
  Renewing --> AtRisk: renewal blocked, for example DNS changed
  AtRisk --> Active: fixed after the expiry alert fires
  AtRisk --> Expired: nobody acted
  Expired --> [*]
  note right of AtRisk
    Alert on days to expiry
    for every certificate,
    managed ones included
  end note
```

After the change:

- **One public certificate per host**, held by Front Door as a **managed certificate**. No PFX files exist anywhere.
- The supplier portal's Application Gateway is **removed**. The portal's host is a second Front Door custom domain with its own managed certificate.
- Internal hops use **platform-managed** TLS: Front Door to APIM over Private Link, APIM to Container Apps over HTTPS. Where you must bring your own certificate (a partner's mTLS requirement, for example), it lives in **Key Vault** and is referenced, never uploaded.
- An Azure Monitor alert fires on **days to expiry** for every certificate in Key Vault and on Front Door, because "managed" doesn't mean "can't fail".

> 🔗 **Deep dive:** Termination vs passthrough vs re-encryption, and why end-to-end TLS is the modern default, are covered in [System Design · Ch 2 · TLS at the balancer: termination, passthrough, re-encryption](#sd-load-balancing/h-tls-at-the-balancer-termination-passthrough-re-encryption).

### The JWT problem, fixed at the root

Pricing's bug is worth looking at closely, because it's the most common hand-rolled JWT mistake. Identity providers **rotate their signing keys**. A correct validator reads the provider's **OpenID Connect metadata** document, which lists the current keys, and refreshes it periodically and whenever it sees an unknown key ID. Pricing fetched the keys once at start-up and kept them forever.

```mermaid
sequenceDiagram
  participant IdP as Entra External ID
  participant App as Mobile app
  participant APIM as API Management
  participant Pri as Pricing, hand-rolled
  Note over IdP: Signing key rotates, new key ID
  App->>IdP: Sign in
  IdP-->>App: Token signed with the new key
  App->>APIM: Request with the new token
  APIM->>APIM: Unknown key ID, refresh metadata
  APIM->>IdP: Fetch OpenID metadata and keys
  IdP-->>APIM: Current key set
  APIM->>APIM: Signature valid, forward
  APIM->>Pri: Request with the token
  Pri->>Pri: Key ID not in the start-up cache
  Pri-->>APIM: 401 for every new token
  Note over Pri: Until someone restarts the service
```

The fix has two halves:

1. **The gateway** validates tokens using the provider's metadata URL, so key rotation is handled by API Management's built-in `validate-jwt`.
2. **Every service** uses the **standard library** for its language, configured from one shared validation profile, and passes the same **token conformance suite** in CI: no token gets `401`, an expired token gets `401`, a wrong-audience token gets `401`, a valid token without the role gets `403`, and a token signed with a rotated key is accepted after a metadata refresh.

> 🔗 **Deep dive:** The standard Microsoft.Identity.Web set-up for .NET services, and the 401/401/401/403 test every service should pass, are in [Services · Ch 7 · Tokens in every service](#services-gateways/h-tokens-in-every-service). Pass-through vs On-Behalf-Of vs trusted subsystem is compared in [Services · Ch 7 · Who are you, and what may you do? Security across services](#services-gateways/h-who-are-you-and-what-may-you-do-security-across-services).

### Pattern boundaries

**When to use it:**

- The **same** cross-cutting concern is implemented in several services, **differently** (NexusCommerce's nine JWT validators).
- The concern needs **specialist skills or shared state**: certificates, WAF rule sets, rate-limit counters shared across instances.
- You need **one audit answer** for a security review: "where is TLS terminated, where are tokens validated, where are limits enforced?"
- Services are written in **several languages**, so a shared library can't cover everyone.

**When NOT to use it:**

- **As a replacement for in-service security.** "The gateway checks tokens, so services don't have to" is how internal attackers, misrouted traffic and bypass paths turn into breaches.
- **For anything that needs domain data.** Data-level authorisation, business validation, pricing.
- **For concerns that are genuinely per-service.** A service's concurrency limit on its own database is not a gateway concern, because the gateway can't see the database.
- **When there's one service.** ASP.NET Core middleware does all of this in-process. A gateway just for offloading one app is a cost, not a pattern.

**Hard boundaries and trade-offs:**

| Trade-off | Detail | Mitigation |
|---|---|---|
| **Trust assumption** | Offloaded checks only protect traffic that goes **through** the gateway | Internal ingress for services; origin lock between Front Door and APIM; Private Link |
| **Header spoofing** | If services trust `x-buyer-org`, a client can send it | Gateway **removes** incoming copies, then sets the value from validated claims |
| **Approximate limits** | Gateway counters can be per region or per unit | Treat gateway limits as fairness, not as exact business rules ([System Design · Ch 8 · Gateway: API Management policies](#sd-resilience/h-gateway-api-management-policies)) |
| **Plaintext inside** | Termination without re-encryption leaves internal hops in clear text | Re-encrypt every hop |
| **Change bottleneck** | Every new policy waits for the platform team | Policies in Git, per-API scopes owned by API teams, global scope owned by platform |
| **Policy as hidden code** | Complex policy expressions are untested C# in XML | Keep policies declarative; anything with branches and loops goes into code |

> **Boundary check:** Offload what is **identical** for every request and needs **no domain data**. The moment a check needs to know what the order contains or who owns it, it belongs to the service.

### Monolith vs distributed

| | Inside one process | Across network boundaries |
|---|---|---|
| **TLS** | One certificate on one app | One certificate at the edge, platform TLS inside |
| **Token validation** | One authentication middleware | Edge validation plus a standard check in each service |
| **Rate limiting** | One middleware, in-memory counters | Shared counters at the gateway; local concurrency limits in services |
| **Spoofed headers** | Not a concern: there is no "previous hop" | A real concern: every hop must decide what it trusts |
| **Who owns it** | The app team | The platform team for the edge, every team for the last check |

> **Aha!** In a monolith, offloading is just **middleware order**: `UseHttpsRedirection`, `UseAuthentication`, `UseRateLimiter`, then your endpoints. Gateway Offloading is the same pipeline, **stretched across the network**. And once there's a network in the middle, every hop has to decide which of the previous hop's claims it believes.

### Azure and C# implementation

**The algorithm in plain English:**

1. Give Front Door a custom domain per experience (`api.` and `suppliers.`), each with a **managed certificate** and a minimum TLS version.
2. Attach a WAF policy with managed rules, bot protection and a loose per-IP rate rule.
3. Connect Front Door to APIM over **Private Link**, and make APIM reject anything without your Front Door profile's ID header.
4. In APIM's **global** policy: strip spoofable headers, validate the JWT from the provider's metadata, save trusted claims into variables, apply per-organisation limits, set the correlation ID.
5. In **product** policies: per-supplier quotas for the supplier API.
6. In each service: the standard validation profile plus data-level checks.

The Front Door custom domain, with a certificate nobody ever touches again. Bicep, shape only; check property names against the current `Microsoft.Cdn` API version:

```bicep
// edge-frontdoor.bicep (shape only)
resource apiDomain 'Microsoft.Cdn/profiles/customDomains@2024-02-01' = {
  parent: frontDoor
  name: 'api-nexuscommerce'
  properties: {
    hostName: 'api.nexuscommerce.example'
    tlsSettings: {
      certificateType: 'ManagedCertificate'   // Front Door issues and renews it
      minimumTlsVersion: 'TLS12'
    }
  }
}

resource suppliersDomain 'Microsoft.Cdn/profiles/customDomains@2024-02-01' = {
  parent: frontDoor
  name: 'suppliers-nexuscommerce'
  properties: {
    hostName: 'suppliers.nexuscommerce.example'
    tlsSettings: { certificateType: 'ManagedCertificate', minimumTlsVersion: 'TLS12' }
  }
}

resource apimOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  parent: apimOriginGroup
  name: 'apim-weu'
  properties: {
    hostName: apimGatewayHost
    originHostHeader: apimGatewayHost
    httpsPort: 443
    enforceCertificateNameCheck: true
    sharedPrivateLinkResource: {            // Premium: reach APIM privately
      privateLink: { id: apim.id }
      groupId: 'Gateway'
      privateLinkLocation: location
      requestMessage: 'Front Door to NexusCommerce APIM'
    }
  }
}
```

> 🔗 **Deep dive:** The WAF policy with managed rule sets, bot protection and a rate-limit rule is written out in [Services · Ch 7 · Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins) and [System Design · Ch 8 · Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule). Front Door Standard vs Premium is in [System Design · Ch 1 · Azure Front Door (Standard or Premium)](#sd-networking/h-azure-front-door-standard-or-premium).

Now API Management's **global** policy. This is the offloading heart of the platform, and it's owned by Charu's team:

```xml
<!-- APIM global scope: offloading only. Shape only; check against the policy reference. -->
<policies>
  <inbound>
    <!-- 1. Only traffic that came through OUR Front Door profile -->
    <check-header name="X-Azure-FDID" failed-check-httpcode="403"
                  failed-check-error-message="Direct access is not allowed" ignore-case="true">
      <value>{{frontdoor-profile-id}}</value>
    </check-header>

    <!-- 2. Remove anything a client could use to impersonate a trusted claim -->
    <set-header name="x-buyer-org" exists-action="delete" />
    <set-header name="x-supplier-id" exists-action="delete" />
    <set-header name="x-user-oid" exists-action="delete" />

    <!-- 3. Validate the token from the provider's metadata (keys refresh automatically) -->
    <validate-jwt header-name="Authorization" require-scheme="Bearer"
                  failed-validation-httpcode="401" failed-validation-error-message="Unauthorized"
                  clock-skew="60" output-token-variable-name="jwt">
      <openid-config url="{{external-id-metadata-url}}" />
      <audiences>
        <audience>{{audience-buyer-api}}</audience>
        <audience>{{audience-supplier-api}}</audience>
      </audiences>
      <issuers>
        <issuer>{{external-id-issuer}}</issuer>   <!-- buyers and suppliers only: never the staff tenant -->
      </issuers>
    </validate-jwt>

    <!-- 4. Promote validated claims to variables and trusted headers -->
    <set-variable name="buyerOrg"
                  value="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("buyer_org", ""))" />
    <set-variable name="supplierId"
                  value="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("supplier_id", ""))" />
    <set-header name="x-buyer-org" exists-action="override">
      <value>@((string)context.Variables["buyerOrg"])</value>
    </set-header>
    <set-header name="x-user-oid" exists-action="override">
      <value>@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("oid", ""))</value>
    </set-header>

    <!-- 5. Fairness: per user, and a larger budget per buyer organisation -->
    <rate-limit-by-key calls="30" renewal-period="10"
        counter-key="@("user:" + ((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("oid", context.Request.IpAddress))"
        increment-condition="@(context.Response.StatusCode < 500)"
        retry-after-header-name="Retry-After" />
    <rate-limit-by-key calls="3000" renewal-period="60"
        counter-key="@("org:" + (string)context.Variables["buyerOrg"])"
        increment-condition="@(context.Response.StatusCode < 500)"
        retry-after-header-name="Retry-After" />

    <!-- 6. Size limits and correlation -->
    <validate-content unspecified-content-type-action="prevent" max-size="262144"
                      size-exceeded-action="prevent" errors-variable-name="contentErrors" />
    <set-header name="x-correlation-id" exists-action="skip">
      <value>@(context.RequestId.ToString())</value>
    </set-header>
  </inbound>
  <backend><base /></backend>
  <outbound>
    <set-header name="Server" exists-action="delete" />
    <set-header name="X-Powered-By" exists-action="delete" />
  </outbound>
  <on-error><base /></on-error>
</policies>
```

Three things in there are easy to miss:

- **Step 2 runs before step 4.** Deleting the incoming `x-buyer-org` before setting it from the token is what makes the header trustworthy downstream. Reverse the order and you've built an impersonation feature.
- **One issuer only.** Fulfilment's bug (accepting staff tokens on buyer endpoints) disappears at the edge because the staff tenant isn't in the `issuers` list. Staff tools get their own API with their own issuer.
- **The org limit is a fairness limit, not a contract.** Trisha's chain has hundreds of stores behind one `buyer_org`, so its budget is sized from the contract, and the per-user limit stops one runaway device from eating it. Whether `calls` can be an expression per contract tier depends on the policy version, so check the reference.

The **supplier API product** adds a daily quota per supplier subscription:

```xml
<!-- Product scope: "Supplier Standard". Shape only. -->
<policies>
  <inbound>
    <base />
    <quota-by-key calls="20000" renewal-period="86400"
                  counter-key="@("supplier:" + (string)context.Variables["supplierId"])" />
  </inbound>
  <backend><base /></backend>
  <outbound><base /></outbound>
  <on-error><base /></on-error>
</policies>
```

> **Watch out!** API Management's `<base />` element decides **where** the parent scope's policy runs. The global policy above has no `<base />` in `inbound` because it **is** the top. In API and product scopes, forgetting `<base />` silently **skips** the global offloading, JWT check included. Add a CI lint that fails any API-scope policy without `<base />` as the first inbound element.

On the service side, the C# services share one extension, so "the gate agent's check" is identical everywhere:

```csharp
// Nexus.ServiceDefaults/AuthExtensions.cs
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Identity.Web;

namespace Nexus.ServiceDefaults;

public static class AuthExtensions
{
    extension(WebApplicationBuilder builder)
    {
        /// The one validation profile: issuer, audience, lifetime with small skew, keys from metadata.
        public WebApplicationBuilder AddNexusApiAuth(string apiAudience)
        {
            builder.Services
                .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                .AddMicrosoftIdentityWebApi(o =>
                {
                    builder.Configuration.Bind("Identity", o);
                    o.TokenValidationParameters.ValidAudience = apiAudience;
                    o.TokenValidationParameters.ClockSkew     = TimeSpan.FromMinutes(1);
                    // Keys come from the OpenID metadata and refresh on unknown key IDs.
                    // Never cache them yourself.
                }, o => builder.Configuration.Bind("Identity", o));

            builder.Services.AddAuthorizationBuilder()
                .AddPolicy("bff-caller", p => p.RequireRole("Nexus.Bff.ActForBuyer"))
                .AddPolicy("supplier-bff-caller", p => p.RequireRole("Nexus.Bff.ActForSupplier"));

            return builder;
        }
    }
}
```

The Node and Python services can't use that package, and that's precisely the polyglot problem [Chapter 8](#dp-sidecar-ambassador) is about. Until then, they pass the **same conformance suite** over HTTP, which doesn't care what language the service is written in. Inventory's 10-minute clock skew and Fulfilment's staff-tenant tokens were both caught by the suite on its first run.

> **Production war story:** *(Illustrative.)* A team added a new API in APIM by copying an old one's policy file. The old file was from before the global policy existed, so it had no `<base />`. For three weeks that API skipped JWT validation, protected only by the service's own check, which is exactly why "validate at every hop" exists. **Lesson:** lint policies in CI, and keep the service-side check even when the gateway "has it covered".

## Pattern: Backends for Frontends

### The core mechanics

**Backends for Frontends (BFF)** gives each distinct client **experience** its own thin back end, built and run by the team that builds that client. The BFF aggregates, trims and reshapes service data for exactly that experience, and speaks that client's security model. Services stay generic. Clients get exactly what they need.

> **Aha!** Think of a **newsroom with three editions**: the printed paper, the phone app and the evening radio bulletin. The reporters (services) write the stories once. Each edition has its own **editor** who picks, trims and reshapes those stories for the medium: long reads for print, two lines and a photo for the app, ninety spoken seconds for radio. The editors never invent the news. If the radio editor starts writing stories, you've got two newsrooms and a credibility problem.

That's the pattern and its boundary in one picture: **editors shape, reporters report**.

**The algorithm in plain English:**

1. Identify the **experiences**, not the devices: "buyer on a phone in a stockroom", "buyer at a desk in head office", "supplier managing their catalogue and shipments".
2. Give each experience one BFF, owned by the team that owns its user interface.
3. The BFF exposes endpoints shaped like the **screens and flows** of its client, not like the services behind it.
4. Inside, it uses Gateway Aggregation (above) to call services in parallel, with budgets and partial results.
5. It trims and reshapes, and speaks the client's security model: bearer tokens for the mobile app, an `HttpOnly` session cookie for the browser.
6. It calls services as a **trusted subsystem** (its own managed identity plus narrow app roles) and passes the user's identity as validated data, or uses On-Behalf-Of where a service needs cryptographic proof of the user.
7. Anything that looks like a **business rule** is pushed down into the owning service. If two BFFs need the same computed value, a service should compute it.

NexusCommerce ends up with three BFFs, and one thing that deliberately **isn't** a BFF:

| | Buyer Mobile BFF | Buyer Web BFF | Supplier Portal BFF | Partner API (not a BFF) |
|---|---|---|---|---|
| **Users** | Store managers on phones | Head-office buyers | Suppliers like Prerna | Buyers' ERP systems |
| **Network** | Weak 4G in stockrooms | Office broadband | Mixed | Server to server |
| **Shape** | Small, screen-shaped, few round trips | Rich tables, exports, filters | Supplier-scoped: my products, my shipments, my payouts | Stable, documented, versioned contracts |
| **Security model** | Bearer tokens from the app | `HttpOnly` cookie session; tokens stay on the server | Supplier tokens, supplier-scoped roles | Client credentials and subscription keys |
| **Release cadence** | App-store releases; old versions live for months | Deploys with the web app, daily | Weekly | Rarely; changes are promises |
| **Owner** | Buyer Mobile team | Buyer Web team | Supplier Experience team | Integration team (Kailash) |

> **Aha!** The partner API **isn't** a BFF because it doesn't serve one experience you control. It serves many external systems you don't. Its job is stability, not fit. It's a **product** in API Management, with quotas and a developer portal, sitting directly on service APIs.

```mermaid
flowchart TB
  mob["Mobile app"] --> fd["Azure Front Door<br/>api and suppliers hosts"]
  web["Browser"] --> fd
  sup["Supplier portal<br/>single-page app"] --> fd
  erp["Buyer ERP systems"] --> fd
  fd --> apim["Azure API Management<br/>offloading and routing"]
  apim --> mbff["Buyer Mobile BFF<br/>Container Apps"]
  apim --> wbff["Buyer Web BFF<br/>Container Apps"]
  apim --> sbff["Supplier Portal BFF<br/>Container Apps"]
  apim -->|"Partner product, keys and quotas"| svc
  subgraph svc["Domain services on Container Apps"]
    cat["Catalog"]
    pri["Pricing"]
    ord["Orders"]
  end
  mbff --> svc
  wbff --> svc
  sbff --> svc
```

### The Lyon leak, and the rule it taught

Back to Thursday's screenshot. The supplier portal called the buyer-shaped `GET /orders/{id}` and **hid** the other suppliers' lines in the browser. The obvious "fix" is to have the Supplier Portal BFF call the same endpoint and filter the lines **in the BFF**. That's better than filtering in the browser, and it's still wrong.

Why? Because the BFF would be receiving data its caller isn't allowed to see, and making an **authorisation decision** that belongs to the data's owner. Tomorrow a second supplier-facing client appears, calls the same endpoint and forgets the filter.

The rule NexusCommerce wrote on the wall:

> **Boundary check:** Services **authorise and filter**. BFFs **shape and compose**. A BFF should never receive data its user isn't allowed to see.

So Orders gets a new, supplier-scoped endpoint that only ever returns that supplier's lines, and checks the caller's role and the supplier ID itself:

```mermaid
sequenceDiagram
  participant SPA as Supplier portal
  participant APIM as API Management
  participant SB as Supplier Portal BFF
  participant Ord as Orders
  SPA->>APIM: GET my open shipments, supplier token
  APIM->>APIM: validate-jwt, set x-supplier-id from the claim
  APIM->>SB: Forward with trusted x-supplier-id
  SB->>Ord: GET supplier order lines, managed identity, supplier ID as data
  Ord->>Ord: Role is ActForSupplier, filter lines by supplier in the query
  Ord-->>SB: Only this supplier's lines, no buyer prices or credit
  SB->>SB: Group by delivery week, add pack labels
  SB-->>SPA: Shipments view, 12 KB
```

The same principle explains the difference between **shaping** and **filtering for security**. Dropping `longDescription` because the phone doesn't need it is shaping, and it belongs in the BFF. Dropping a competitor's contract price because the user mustn't see it is authorisation, and it belongs in Orders.

### What belongs in a BFF

```mermaid
mindmap
  root((BFF))
    Belongs
      Screen-shaped endpoints
      Parallel composition with budgets
      Trimming and renaming fields
      Client-specific caching of parts
      Session handling for browsers
      Mapping old app versions to new shapes
    Does not belong
      Pricing, credit or promotion rules
      Data-level authorisation
      Writes across several services
      Its own copy of domain data
      Logic shared with another BFF
      A screen per endpoint for every screen
```

### Pattern boundaries

**When to use it:**

- You have **two or more client experiences** that need genuinely different shapes, security models or release cadences.
- **Client teams are blocked** on service teams for presentation changes (Darshan's fourteen requests).
- One general-purpose API is growing **client switches**: `?view=mobile`, `?perspective=supplier`, `if (client == "web")`.
- A browser app needs the **cookie-session** security model so tokens never reach JavaScript.
- Mobile apps stay installed for months, and you need a place to **adapt old app versions** to new service contracts.

**When NOT to use it:**

- **One client**, or several clients that want the same thing. A well-designed service API plus gateway offloading is enough.
- **A BFF per screen** or per app version. That's sprawl: dozens of deployables, each with its own pipeline, on-call and drift.
- **A team without back-end skills or on-call capacity.** A BFF is a production service. If the mobile team can't run it, it becomes an orphan the platform team inherits.
- **As a place for shared business logic.** If the web and mobile BFFs both compute "volume tier savings", that computation belongs in Pricing.
- **When GraphQL already gives each client its own shape** and the team has the skills to run it safely (more on that below).

**Hard boundaries and trade-offs:**

| Trade-off | What it looks like | Mitigation |
|---|---|---|
| **Sprawl** | One BFF per screen, per app version, per partner | One per **experience**; screens are endpoints, not services |
| **Duplication** | Mobile and web BFFs both implement the same aggregation | Duplicate **shaping** freely; never duplicate **rules**. Shared code only for domain-free plumbing |
| **Another hop** | Front Door → APIM → BFF → service: three proxies before the service | Co-locate in one region; keep BFFs on internal ingress; measure p99 per hop |
| **Ownership drift** | The platform team ends up maintaining BFFs nobody wants | The client team owns it, is on call for it, and has it in its sprint |
| **Powerful identity** | The BFF's managed identity can act for **any** buyer | Narrow app roles per BFF; services check ownership on every call; audit logs |
| **Version matrix** | Mobile BFF must serve app versions N, N-1, N-2 at once | Version-aware shapers; sunset dates; usage per version |

> **Watch out!** Two BFFs that start sharing a NuGet package called `Nexus.Bff.Common` with a folder called `Pricing` are one sprint away from being one BFF with two front doors, or a god service in waiting. Shared packages for BFFs must be **domain-free**: composition, resilience defaults, telemetry.

> **Boundary check:** A BFF serves **one experience**, owned by **that experience's team**. When it serves two experiences, or nobody on the client team can deploy it, it's no longer a BFF.

### Who owns the BFF?

This is the question that decides whether the pattern works. Sam Newman's original description is clear that the **team building the user interface** should own its BFF. That's Conway's law used on purpose: the boundary of the software follows the boundary of the team, so the mobile team can ship a new screen end to end without filing tickets with five service teams.

What that means at NexusCommerce:

| Responsibility | Owner |
|---|---|
| BFF code, endpoints, shapers, deployment, on-call | Client team (Buyer Mobile, Buyer Web, Supplier Experience) |
| Generated service clients (from each service's OpenAPI) | Each service team publishes its own client package |
| The composition kit, resilience defaults, telemetry | Platform team (Charu) |
| Global gateway policy (offloading) | Platform team |
| Per-API routing and product policies | The team that owns the API |
| "Is this a business rule?" arbitration | You, the principal architect, with Lavanya for domain questions |

> **Aha!** Darshan's "JSON tailoring shop" problem disappears the day the mobile team owns its BFF. Orders publishes **one** generic, well-documented API and a generated client. Every client-specific shape now lives with the client team that wants it.

### Versioning: web and mobile are not the same problem

| | Buyer Web BFF | Buyer Mobile BFF |
|---|---|---|
| **Client and BFF deploy together?** | Yes: same pipeline, same release | No: the app store decides when users update |
| **Version skew** | Minutes (old tabs) | Months (old installs) |
| **Versioning strategy** | Usually none: change both together | Accept `X-App-Version`; keep shapers for N, N-1, N-2; sunset older |
| **Contract tests** | Front-end and BFF in one repo | Consumer-driven contract tests from each supported app version |

The mobile BFF is where a breaking service change gets **absorbed**. When Catalog renames `packQty` to `packSize`, the BFF maps both, and no installed app crashes.

> 🔗 **Deep dive:** Breaking vs non-breaking changes, versioning strategies, and `Deprecation` and `Sunset` headers are covered in [Services · Ch 7 · Designing APIs that don't break your customers' phones](#services-gateways/h-designing-apis-that-don-t-break-your-customers-phones), and the ASP.NET Core versioning set-up in [Services · Ch 7 · API versioning in ASP.NET Core](#services-gateways/h-api-versioning-in-asp-net-core).

### GraphQL: an alternative, not an upgrade

Someone in every review asks, "Why not GraphQL?" It's a fair question. A GraphQL API lets each client ask for exactly the fields it needs in one request, which attacks the same two problems as a BFF: over-fetching and too many round trips.

| | BFF per experience | One GraphQL API (possibly federated) |
|---|---|---|
| **Who shapes the response** | The BFF team, in code | The client, in its query |
| **Round trips** | One per screen | One per screen |
| **HTTP caching** | Easy: `GET` per screen | Harder: queries usually go as `POST` to one endpoint; needs persisted queries or a dedicated cache |
| **Abuse and cost control** | Fixed endpoints, predictable load | Needs query depth and cost limits, or a hostile query can fan out wildly |
| **Authorisation** | Per endpoint | Per field and per type, which is easy to get subtly wrong |
| **N+1 calls** | Visible in code | Hidden in resolvers; needs batching (the DataLoader pattern) |
| **Team model** | Each client team owns its BFF | A graph team or a federation of service-owned subgraphs |
| **Good fit** | A few distinct experiences | Many clients with fast-changing UIs and a team ready to run a graph |

On Azure, API Management can front GraphQL APIs (both pass-through and "synthetic" GraphQL over REST back ends), and in .NET the Hot Chocolate server is a common choice, including schema federation. Feature sets move quickly here, so **check the current docs** before committing.

NexusCommerce's decision, year 2: **BFFs now**, because there are three experiences, three clear owning teams and no graph expertise. Revisit if the number of client experiences grows past what three teams can sensibly own.

```mermaid
quadrantChart
  title Edge shaping options at NexusCommerce
  x-axis Poor client fit --> Excellent client fit
  y-axis Low operational cost --> High operational cost
  quadrant-1 Powerful but earn it first
  quadrant-2 Worst of both
  quadrant-3 Fine while small
  quadrant-4 Sweet spot
  Direct calls to services: [0.12, 0.18]
  One general gateway API: [0.32, 0.30]
  Aggregation in gateway policies: [0.48, 0.62]
  BFF per experience: [0.80, 0.42]
  GraphQL federation: [0.86, 0.80]
  BFF per screen: [0.70, 0.90]
```

### Monolith vs distributed

You've probably already built BFFs inside a monolith without calling them that. An ASP.NET Core MVC app with a `Mobile` area returning slim view models and a `Web` area returning rich ones is a BFF, **in process**.

| | Inside one process | Across network boundaries |
|---|---|---|
| **Form** | A controller area or endpoint group per client, with its own view models | A separate deployable per experience |
| **Composition** | In-process calls into modules | Network calls with budgets and partial results |
| **Ownership** | Folders owned by different teams in one repo | Separate repos or pipelines, separate on-call |
| **Cost of a new BFF** | A new folder | A new service: pipeline, scaling, monitoring, on-call |
| **Typical failure** | Areas grow business logic | BFFs grow business logic **and** sprawl |

```mermaid
classDiagram
  class ReorderEndpoint {
    +Get(list, user) IResult
  }
  class Composer {
    +Critical(name, slice, call)
    +Optional(name, slice, call, fallback)
    +Meta(traceId) ResponseMeta
  }
  class ReorderShaper {
    +Shape(parts) ReorderScreenV3
    +ShapeV2(parts) ReorderScreenV2
  }
  class OrdersClient {
    +GetReorderListAsync(org, list, ct)
  }
  class PricingClient {
    +GetContractPricesAsync(org, skus, ct)
  }
  class CatalogClient {
    +GetSummariesAsync(skus, ct)
  }
  ReorderEndpoint --> Composer : uses
  ReorderEndpoint --> ReorderShaper : uses
  ReorderEndpoint --> OrdersClient : calls
  ReorderEndpoint --> PricingClient : calls
  ReorderEndpoint --> CatalogClient : calls
```

The diagram reads the same in both worlds. Inside a monolith, the clients are in-process module interfaces ([Chapter 2](#dp-modular-monolith-ddd)). In a distributed system, they're generated HTTP clients. The **endpoint, composer and shaper** don't change, which is why starting with a mobile area inside the modular monolith and extracting it into a BFF later is a perfectly good migration path.

### Azure and C# implementation

**The algorithm in plain English:**

1. Create one repository folder (or repo) per BFF, owned by its client team, from a platform template.
2. Deploy each BFF as a **Container App** with internal ingress, its own user-assigned managed identity, and a minimum of one or two replicas (mobile users notice cold starts).
3. Grant each BFF identity only the app roles it needs on each service (`Nexus.Bff.ActForBuyer` vs `Nexus.Bff.ActForSupplier`).
4. Route `api.`/`mobile` paths to the Mobile BFF, `/web` to the Web BFF, and the `suppliers.` host to the Supplier BFF in API Management.
5. Build each BFF with the composition kit and generated clients; keep shapers per app version for mobile.

The layout every client team starts from:

```text
nexus-edge/
  bff/
    Nexus.Bff.BuyerMobile/          owned by Buyer Mobile team
      Screens/ReorderScreen.cs
      Shapers/ReorderShaperV2.cs     app versions 4.x
      Shapers/ReorderShaperV3.cs     app versions 5.x
    Nexus.Bff.BuyerWeb/             owned by Buyer Web team (serves the SPA too)
      Session/                       cookie session and token store
      Pages/OrderHistoryExport.cs
    Nexus.Bff.SupplierPortal/       owned by Supplier Experience team
      Views/OpenShipments.cs
      Views/PayoutSummary.cs
  shared/
    Nexus.Edge.Composition/         platform: Part, Composer, ResponseMeta (no domain words)
    Nexus.ServiceDefaults/          platform: telemetry, auth profile, resilience defaults
  clients/                          generated from each service's OpenAPI, published by service teams
    Nexus.Clients.Catalog/
    Nexus.Clients.Pricing/
    Nexus.Clients.Orders/
  tests/
    Contracts.MobileApp.v4/         consumer-driven contract tests per supported app version
    Contracts.MobileApp.v5/
```

The three BFFs as Container Apps. Bicep, shape only; check API versions against current `Microsoft.App` docs:

```bicep
// bffs.bicep (shape only)
var bffs = [
  { name: 'bff-buyer-mobile',   identity: idMobileBff.id,   minReplicas: 2, maxReplicas: 30 }
  { name: 'bff-buyer-web',      identity: idWebBff.id,      minReplicas: 2, maxReplicas: 20 }
  { name: 'bff-supplier-portal', identity: idSupplierBff.id, minReplicas: 1, maxReplicas: 10 }
]

resource bffApps 'Microsoft.App/containerApps@2024-03-01' = [for b in bffs: {
  name: b.name
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${b.identity}': {} } }
  properties: {
    environmentId: acaEnv.id
    configuration: {
      ingress: { external: false, targetPort: 8080, transport: 'http' }  // only APIM can reach it
      activeRevisionsMode: 'Multiple'                                       // canary new BFF versions
    }
    template: {
      containers: [ {
        name: 'bff'
        image: '${acr.properties.loginServer}/${b.name}:${imageTag}'
        resources: { cpu: json('0.5'), memory: '1Gi' }
        probes: [
          { type: 'Readiness', httpGet: { path: '/health/ready', port: 8080 } }
          { type: 'Liveness',  httpGet: { path: '/health/live',  port: 8080 } }
        ]
      } ]
      scale: {
        minReplicas: b.minReplicas
        maxReplicas: b.maxReplicas
        rules: [ { name: 'http', http: { metadata: { concurrentRequests: '80' } } } ]
      }
    }
  }
}]
```

> **Watch out!** `minReplicas: 0` is tempting for cost, and terrible for a mobile BFF. The first store manager after a quiet period pays the cold start on top of 4G. Keep a warm minimum on the BFFs; scale **services behind them** to zero where it's safe.

The trusted claims arrive as headers set by API Management after validation. A C# 14 extension property gives every endpoint a clean way to read them, and refuses to fall back to anything a client could forge:

```csharp
// Nexus.Bff.BuyerMobile/Identity/BuyerClaims.cs
using System.Security.Claims;

namespace Nexus.Bff.BuyerMobile.Identity;

public static class BuyerClaims
{
    extension(ClaimsPrincipal user)
    {
        /// From the validated token, never from a raw request header.
        public string BuyerOrg =>
            user.FindFirstValue("buyer_org")
            ?? throw new UnauthorizedAccessException("Token has no buyer_org claim.");

        public string UserObjectId =>
            user.FindFirstValue("oid")
            ?? throw new UnauthorizedAccessException("Token has no oid claim.");
    }
}
```

The BFF validates the token **again** with the standard profile (`AddNexusApiAuth`), so it reads claims from a token it checked itself, not from the gateway's headers. The headers are for services that sit behind the BFF and receive a managed-identity token instead.

Version-aware shaping in the mobile BFF keeps old installs alive:

```csharp
// Nexus.Bff.BuyerMobile/Screens/ReorderEndpoints.cs
public static class ReorderEndpoints
{
    public static RouteGroupBuilder MapReorder(this RouteGroupBuilder group)
    {
        group.MapGet("/reorder-screen", async (string list, HttpContext http, ReorderScreenService screen) =>
        {
            var appVersion = AppVersion.Parse(http.Request.Headers["X-App-Version"]);

            if (appVersion < AppVersion.MinimumSupported)
                return TypedResults.Problem(statusCode: StatusCodes.Status426UpgradeRequired,
                    title: "Please update the NexusCommerce Buyer app.");

            var parts = await screen.ComposeAsync(list, http.User, http.RequestAborted);

            return appVersion.Major switch
            {
                >= 5 => Results.Ok(ReorderShaperV3.Shape(parts)),   // packSize, stock badge
                4    => Results.Ok(ReorderShaperV2.Shape(parts)),   // old field names, no stock badge
                _    => Results.StatusCode(StatusCodes.Status426UpgradeRequired)
            };
        })
        .RequireAuthorization("buyer")
        .WithName("ReorderScreen");

        return group;
    }
}
```

The Supplier Portal BFF never sees what it mustn't. It asks Orders for supplier-scoped data, and Orders enforces the scope:

```csharp
// Orders service: the supplier-scoped endpoint (authorisation lives here)
app.MapGet("/api/suppliers/{supplierId}/order-lines", async (
        string supplierId, [FromHeader(Name = "x-supplier-id")] string callerSupplierId,
        OrdersDb db, CancellationToken ct) =>
    {
        // The BFF is trusted to pass the validated supplier ID, and Orders still checks it matches.
        if (!string.Equals(supplierId, callerSupplierId, StringComparison.Ordinal))
            return Results.Forbid();

        var lines = await db.OrderLines
            .Where(l => l.SupplierId == supplierId && l.Status != LineStatus.Cancelled)
            .Select(l => new SupplierOrderLine(            // projection: no buyer prices, no credit data
                l.OrderId, l.Sku, l.Quantity, l.RequestedDeliveryWeek, l.ShipToRegion))
            .ToListAsync(ct);

        return Results.Ok(lines);
    })
    .RequireAuthorization("supplier-bff-caller");
```

> **Aha!** Look at the projection: `SupplierOrderLine` has no price field at all. The Lyon leak can't happen again, not because every client remembers to hide prices, but because **the data never leaves the service** for a supplier-scoped call.

For the **Buyer Web BFF**, the security model is the interesting part. The browser holds only an opaque, `HttpOnly`, `Secure`, `SameSite` session cookie; the BFF runs the OpenID Connect sign-in, keeps the tokens server-side, and attaches them when it calls services. Same-origin hosting means no CORS, and anti-forgery tokens protect state-changing calls. Microsoft publishes guidance and samples for this with ASP.NET Core and YARP, and there are commercial libraries (Duende's BFF package, for example; **check licence terms**).

> 🔗 **Deep dive:** Where tokens should live in a browser app, and why the BFF is now the recommended default for single-page apps, is covered in the token storage part of [Angular · Ch 9 · How it works in plain English](#ng-http/h-how-it-works-in-plain-english). The original SwiftBite Mobile BFF with YARP pass-through routes is in [Services · Ch 7 · The Mobile BFF in code: YARP plus aggregation](#services-gateways/h-the-mobile-bff-in-code-yarp-plus-aggregation).

## How these patterns combine

The four patterns aren't four products. They're four **responsibilities**, and the art is putting each one in the right layer. Here's where NexusCommerce landed:

| Layer | Routing | Aggregation | Offloading | Client shaping |
|---|---|---|---|---|
| **Azure Front Door** | Host and path to APIM or Blob Storage | No | TLS, WAF, bot and flood limits | No |
| **Azure API Management** | Path, version, tenant and canary routing to BFFs and services | Only trivial, 2–3 read-only calls | Origin check, `validate-jwt`, fairness limits, quotas, headers | No |
| **BFFs on Container Apps** | Internal paths to generated clients | **Yes, the default home** | Session cookies for the browser BFF | **Yes** |
| **Services** | No | No | Standard token check only | No: one generic API each |

And here's the whole edge, with the other chapters' patterns plugged in:

```mermaid
flowchart TB
  mob["Mobile app"] --> fd
  web["Browser"] --> fd
  fd["Azure Front Door<br/>offloading: TLS, WAF"] -->|"/assets"| blob["Blob Storage<br/>static content, Ch 5"]
  fd -->|"Private Link"| apim["Azure API Management<br/>routing and offloading"]
  idp["Entra External ID<br/>federated identity, Ch 12"] -.-> apim
  apim --> bff["BFFs on Container Apps<br/>aggregation and shaping"]
  bff -->|"breakers and budgets, Ch 9"| svc["Domain services<br/>Container Apps"]
  bff -->|"read models, Ch 4"| rm["Cosmos DB<br/>materialized views"]
  apim -->|"strangler route, Ch 6"| acl["Invoicing ACL"]
  acl --> ledger["LedgerPro"]
  svc -.->|"traces"| ai["Application Insights"]
  bff -.->|"traces"| ai
```

How they compose with patterns from other chapters:

| Combination | How it works | Watch for |
|---|---|---|
| **Routing + Strangler fig** ([Chapter 6](#dp-strangler-acl)) | Each strangled slice is released by flipping one route | Route tables become migration state: version them and keep them in Git |
| **Routing + Deployment stamps** ([Chapter 11](#dp-geode-stamps)) | A tenant claim routes Trisha's chain to a dedicated stamp | Route on validated claims only, never on client headers |
| **Aggregation + Circuit breaker, timeout, bulkhead** ([Chapter 9](#dp-resilience)) | Every part has a budget, a breaker and its own connection pool | Retry in one layer only |
| **Aggregation + CQRS read models** ([Chapter 4](#dp-cqrs-event-sourcing)) | Anything that needs a join or history becomes one read-model part | Don't fan out at request time to build what a projection could pre-build |
| **BFF + Saga** ([Chapter 3](#dp-saga)) | "Place order" in the BFF is one call that **starts** the saga; the BFF never orchestrates the steps | A BFF calling Credit, then Inventory, then Payments in sequence is an unmanaged saga |
| **BFF + Asynchronous request-reply** ([Chapter 10](#dp-claim-check-async)) | Long jobs (price-list PDFs) return `202` with a status URL; the BFF passes it through | Don't hold a mobile connection open for minutes |
| **BFF + Valet key** ([Chapter 10](#dp-claim-check-async)) | The supplier BFF hands out a short-lived upload URL; files never flow through it | BFFs that proxy 200 MB uploads become the bottleneck |
| **Offloading + Gatekeeper and Federated identity** ([Chapter 12](#dp-ops-security)) | Front Door and APIM **are** the gatekeeper; Entra External ID supplies the tokens | Services stay unreachable from the internet |
| **Offloading north-south + Sidecar east-west** ([Chapter 8](#dp-sidecar-ambassador)) | The gateway offloads for client traffic; sidecars offload for service-to-service traffic | Don't hairpin internal calls through the public gateway |

> **Aha!** A neat way to remember the split: **the gateway offloads for the outside world, the sidecar offloads for the inside world, and the BFF translates between them.** [Chapter 8](#dp-sidecar-ambassador) picks up exactly where this chapter stops.

The rollout, as NexusCommerce actually ran it:

```mermaid
timeline
  title The edge programme, year 2
  Week 1 : Front Door with managed certificates on api and suppliers hosts
         : Certificate expiry alerts for everything in Key Vault
  Week 2 : APIM global policy with origin check, validate-jwt and fairness limits
         : Token conformance suite runs against all nine services
  Weeks 3 and 4 : Buyer Mobile BFF ships the Reorder screen
                : Composition kit and generated clients published
  Week 5 : Supplier Portal BFF and the supplier-scoped Orders endpoint
  Week 6 : Buyer Web BFF with cookie sessions
  Week 8 : Application Gateway removed, services on internal ingress only
```

The results, six weeks later:

| Metric | Before | After |
|---|---|---|
| Calls per Reorder screen | 11, in 3 waves | 1 |
| p95 screen load, stockroom 4G | 7.4 s | 1.1 s |
| JSON downloaded | 410 KB | 38 KB |
| Hand-uploaded certificates | 2 | 0 |
| JWT validation styles | 5 | 1 profile, 1 conformance suite |
| Client-specific change requests open against Orders | 14 | 0 |
| Phone orders keyed by hand at Trisha's chain | Most reorders | Rare |

## Production guardrails

- [ ] Every public host has **one** managed certificate at the edge, and an alert on days to expiry exists for every certificate anywhere.
- [ ] Services are on **internal ingress only**; APIM rejects requests without your Front Door profile's ID; Front Door reaches APIM over Private Link.
- [ ] The APIM global policy **deletes** client-supplied identity headers before setting them from validated claims.
- [ ] A CI lint fails any API- or product-scope policy that is missing `<base />`.
- [ ] Every service passes the **token conformance suite** (no token, expired, wrong audience, missing role, rotated key), whatever its language.
- [ ] Fairness limits are keyed by **user, organisation or subscription**, with loose per-IP limits only at the edge.
- [ ] No gateway policy contains branching business logic; aggregation in policies is limited to 2–3 independent, read-only calls.
- [ ] Every aggregated endpoint has a written **critical vs optional** table, agreed with product.
- [ ] Every part has a budget that fits inside the request deadline, and the resilience handler's total timeout fits inside the part's budget.
- [ ] **Retries happen in one layer only.** The app, APIM and the BFF don't all retry the same call.
- [ ] Partial responses carry `meta.partial`, `meta.missing` and `meta.stale`; **partial responses are never cached** as a whole.
- [ ] Each BFF has a named owning client team that is on call for it.
- [ ] BFF shared packages are domain-free; a review rule flags domain words in them.
- [ ] Supplier- and buyer-scoped data is **filtered in the owning service**, never in a BFF or the browser.
- [ ] The mobile BFF declares its supported app versions and returns `426` below the minimum.
- [ ] Per-hop latency (Front Door, APIM, BFF, service) is visible in one trace.

> 🔗 **Deep dive:** Minting and propagating correlation IDs at the gateway is covered in [Services · Ch 4 · Step 5: correlation at the gateway](#services-observability/h-step-5-correlation-at-the-gateway).

## War stories

> **Production war story: the 27 calls.** *(NexusCommerce, illustrative.)* Month 3 after the edge programme, Pricing had a slow afternoon after a bad index change. The mobile app retried failed screens up to 3 times. A well-meaning engineer had added a `retry` policy in APIM with 3 attempts "for resilience". The BFF's resilience handler also allowed 3 attempts for Pricing. One tap on Reorder could become 3 × 3 × 3 = **27** Pricing calls. Pricing went from slow to down in four minutes, and the whole Reorder screen went with it, because prices are critical. **Lesson:** retry in **one** layer, the one closest to the failing dependency that understands idempotency, which here is the BFF. The app shows a retry button; APIM doesn't retry at all.

> 🔗 **Deep dive:** The arithmetic of a retry storm is worked through in [System Design · Ch 8 · How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm), and the full retry, jitter and budget design is in [Chapter 9](#dp-resilience).

> **Production war story: the cached "unknown".** *(NexusCommerce, illustrative.)* To shave load before a seasonal promotion, the Mobile BFF team added a 60-second output cache to the whole Reorder response, keyed by buyer organisation and list. During a 20-second Inventory blip, one response was composed with `stock: null` and `meta.missing: ["stock"]`, and then served from cache for the next minute to every store manager at Trisha's chain. Inventory had recovered after 20 seconds; the screen said "stock unknown" for 80. **Lesson:** cache **parts** with their own lifetimes (catalogue for hours, promotions for minutes, stock for seconds), never a composed response, and never anything with `meta.partial: true`.

> **Production war story: one API to rule them all.** *(A well-known public pattern, described generally.)* Netflix has written publicly about its early one-size-fits-all REST API struggling to serve hundreds of different device types, each wanting different shapes and round-trip patterns. Its answer was to let **device and UI teams write server-side adapter code** for their own clients, which is the BFF idea under another name, and in later years it described moving parts of its architecture to a **federated GraphQL** layer. **Lesson:** both moves put shaping power in the hands of the client teams. Which mechanism wins depends on how many clients you have and what your teams can run.

## Interview corner

1. **"Gateway Routing, Gateway Aggregation, Gateway Offloading and BFF: aren't they all just 'an API gateway'?"**
   No. They're four responsibilities that often share a product. Routing hides topology. Aggregation reduces client round trips. Offloading centralises identical cross-cutting work. BFF gives each client experience its own shaping layer, owned by that client's team. You can put them in different layers, and you should: offloading at Front Door and APIM, aggregation and shaping in BFFs. *(More in [Interview bank · Junior and mid-level](#dp-interview-junior).)*

2. **"One of the eight services behind your aggregated screen is down. What does the user see?"**
   It depends on a table you agreed with product beforehand. Critical parts (prices, in B2B) fail the response with a clear error and a retry. Optional parts degrade to a cached copy marked stale or to "unknown", listed in a `meta` block so the client renders honestly. Every part has a budget inside one deadline, so a slow optional part can't make the screen slow. *(Follow-ups in [Interview bank · Senior](#dp-interview-senior).)*

3. **"What should never be offloaded to the gateway?"**
   Anything that needs domain data: data-level authorisation ("is this your order?"), business validation, pricing and credit rules, and per-service resource protection like a database concurrency limit. And services should still validate tokens themselves, because offloaded checks only protect traffic that actually goes through the gateway.

4. **"How many BFFs should we have, and who owns them?"**
   One per **experience**, not per device type, screen or app version, and each owned and run by the team that builds that experience's UI. If a team can't be on call for its BFF, you don't have a BFF, you have an orphan. Shared code between BFFs must be domain-free. *(Strategy questions in [Interview bank · Principal and architect](#dp-interview-principal).)*

5. **"Why not GraphQL instead of BFFs?"**
   It's a legitimate alternative that solves over-fetching and round trips by letting clients choose fields. It trades that for harder HTTP caching, query cost control, field-level authorisation and resolver N+1 problems, and it usually needs a team that owns the graph. With a few distinct experiences and client teams able to run services, BFFs are simpler. With many fast-changing clients and graph expertise, GraphQL can win.

## Key takeaways

- The edge holds **four patterns**, not one box. Decide routing, aggregation, offloading and client shaping separately, and put each in the right layer.
- **Gateway Routing** reads the envelope, never the letter. Routes on bodies or database lookups are business logic.
- **Gateway Aggregation** is for **reads** for **one view** under **one deadline**. Classify every part as critical or optional, with product, and return honest partial responses.
- Aggregation multiplies **failure** and **tail latency**. Budgets, breakers and one retry layer are part of the pattern, not extras.
- **Gateway Offloading** moves identical, domain-free work to the edge: one managed certificate, one JWT validation, fairness limits. Services still do a cheap standard check and **all** data-level authorisation.
- Delete client-supplied identity headers **before** setting them from validated claims, and lock the origin so nothing bypasses the edge.
- **BFFs** are owned by **client teams**, one per **experience**. They shape and compose; services authorise and filter.
- A gateway or BFF that accumulates pricing, credit or cross-service writes has become a **god service**. Push rules down to the domain.

## Sources

- Microsoft Azure Architecture Center, Cloud Design Patterns: [Gateway Routing](https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-routing), [Gateway Aggregation](https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-aggregation), [Gateway Offloading](https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-offloading), [Backends for Frontends](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends), [Rate Limiting](https://learn.microsoft.com/en-us/azure/architecture/patterns/rate-limiting-pattern) and the [catalogue](https://learn.microsoft.com/en-us/azure/architecture/patterns/).
- Microsoft Azure Architecture Center: [Use API gateways in microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/design/gateway).
- Microsoft Learn: Azure API Management policy reference (`validate-jwt`, `rate-limit-by-key`, `quota-by-key`, `set-backend-service`, `send-request`, `wait`, `return-response`, `check-header`, `validate-content`, `authentication-managed-identity`), backends, GraphQL APIs, APIOps: [learn.microsoft.com/azure/api-management](https://learn.microsoft.com/en-us/azure/api-management/).
- Microsoft Learn: Azure Front Door custom domains and managed certificates, Private Link origins, securing traffic to origins with the `X-Azure-FDID` header, and the classic retirement FAQ: [learn.microsoft.com/azure/frontdoor](https://learn.microsoft.com/en-us/azure/frontdoor/).
- Microsoft Learn: Azure Container Apps ingress, revisions and scaling: [learn.microsoft.com/azure/container-apps](https://learn.microsoft.com/en-us/azure/container-apps/).
- Microsoft Learn: Build resilient HTTP apps with `Microsoft.Extensions.Http.Resilience`; ASP.NET Core forwarded headers middleware; Microsoft.Identity.Web.
- Sam Newman, "Backends For Frontends" ([samnewman.io](https://samnewman.io/patterns/architectural/bff/)) and *Building Microservices*, 2nd edition.
- Chris Richardson, *Microservices Patterns* and [microservices.io](https://microservices.io/patterns/apigateway.html): API Gateway and Backends for Frontends.
- Michael Nygard, *Release It!*, 2nd edition (timeouts, cascading failures, integration points).
- IETF RFC 9110, *HTTP Semantics* (`206 Partial Content` belongs to range requests); IETF OAuth working group, *OAuth 2.0 for Browser-Based Applications* (the BFF recommendation).
- The Netflix Technology Blog ([netflixtechblog.com](https://netflixtechblog.com/)) on its API redesign and GraphQL federation.
- ChilliCream Hot Chocolate documentation ([chillicream.com](https://chillicream.com/docs/hotchocolate)) and [graphql.org](https://graphql.org/) for the GraphQL alternative.
