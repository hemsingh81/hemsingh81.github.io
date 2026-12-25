---
title: Chapter 7 · API gateway, BFF, aggregation and offloading
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce turned a mobile screen with 11 calls, nine home-made JWT checks and two expiring certificates into one edge. It uses Gateway Routing, Gateway Aggregation, Gateway Offloading and Backends for Frontends, each with clear limits.
---

In the office, the new ordering app needs 1.3 seconds to open its most important screen. Everybody was happy with that number. Then NexusCommerce had to hire two people, only to type orders that came in by telephone.

After this chapter, you can explain how both things are true. You can also design the front door of a system, and say which work belongs there and which work never does.

## Learning objectives

After reading this page, you'll be able to:

- Tell the four edge patterns apart
- Design an aggregated read with critical and optional parts
- Choose which work to move to the gateway
- Decide when a client needs its own backend (BFF)
- Spot a gateway that is becoming a "god service"

## In short

The edge of a distributed system (where clients enter) is where four separate patterns meet. Most teams mix them into one box called "API gateway".

- **Gateway Routing** gives clients one address and hides where services live.
- **Gateway Aggregation** turns many client round trips into one.
- **Gateway Offloading** does shared, boring work once: TLS, token checks, rate limits.
- **Backends for Frontends** gives each client experience its own small backend, owned by the client team.

Each pattern has a limit. The most expensive mistake on this page is letting the gateway collect business logic until it becomes a god service (one service that does everything).

> **Related tracks:** Read [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration). Also read [LLMOps and AI Evaluation: Ch 9 · AI FinOps, latency engineering and semantic caching](#llmops-finops).

## Words you need

| Word | Simple meaning |
|---|---|
| Edge | The front entry of the system, where client requests arrive |
| Gateway | A server that sits in front of services and passes requests on |
| Round trip | A request going to the server and the answer coming back |
| BFF | A backend made for one kind of client |
| TLS | The encryption used by HTTPS |
| Certificate | A file that proves a server's identity for TLS |
| JWT | A signed token that says who the caller is |
| Rate limit | A cap on how many requests a caller may make |
| WAF | Web application firewall, which blocks attacks |
| Fan-out | One request that makes many calls to services |
| Latency | How long a reply takes |
| p95 | 95 out of 100 requests are faster than this |
| Deadline | The latest time a request may finish |
| Offload | Move shared work from services to the gateway |

## The architectural crisis

Every team did good work, and still Mary's people put the app away. With each problem of this week, ask yourself where it happens: inside a service, or on the way to it?

**Year 2. NexusCommerce has finished the hard part.** Orders, Credit and Payments run as a saga (a chain of steps with undo steps) ([Chapter 3](#dp-saga)). Supplier reports read from their own read models ([Chapter 4](#dp-cqrs-event-sourcing)).

Product images come straight from Blob Storage ([Chapter 5](#dp-sharding-index-static)). Invoicing talks to LedgerPro only through an anti-corruption layer (a translation layer) ([Chapter 6](#dp-strangler-acl)). There are nine services, each with a clear owner.

Then the clients arrive.

**Monday, 07:40.** Mary's chain has given the new **NexusCommerce Buyer** mobile app to its store managers. The idea is simple. A manager walks down the paint aisle, opens the **Reorder** screen, changes quantities and taps "Place order". But stockrooms are concrete boxes with one bar of 4G.

To draw that one screen, the app makes **11 calls**:

| # | Call | Service | Why the screen needs it |
|---|---|---|---|
| 1 | `GET /me` | Identity profile | Which buyer organisation and store am I? |
| 2 | `GET /permissions` | Identity profile | Can this manager order above the store limit? |
| 3 | `GET /reorder-lists/weekly` | Orders | The saved list of SKUs |
| 4 | `GET /orders?last=1` | Orders | What did we order last time? |
| 5 | `GET /products?skus=…` | Catalog | Names, pack sizes, image URLs |
| 6 | `GET /prices?skus=…` | Pricing | Mary's contract prices |
| 7 | `GET /tiers?skus=…` | Pricing | Volume tiers ("buy 40, save 6%") |
| 8 | `GET /promotions/active` | Pricing | This week's promotions |
| 9 | `GET /stock?skus=…` | Inventory | Is it in the regional warehouse? |
| 10 | `GET /credit/headroom` | Credit | Will this order fit the credit limit? |
| 11 | `GET /delivery-slots` | Fulfilment | When could it arrive? |

Calls 1–3 must finish before calls 4–11 can start, because the app first needs the organisation and the SKU (product code) list. So the phone pays for **three waves** of round trips. Each uses a new connection with its own TLS handshake.

On a radio link, one round trip can take hundreds of milliseconds. The p95 load time in stockrooms is **7.4 seconds**. On office Wi-Fi it is 1.3 seconds, so nobody in head office noticed.

Worse, the app downloads **410 KB of JSON** to draw a screen that uses **38 KB**. The Catalog API returns full product descriptions, all twelve image sizes and the supplier's compliance documents, because the web catalogue needs them.

**Monday, 11:15.** Divya forwards a message from Mary:

> "My managers have stopped using the app. They phone our sales rep instead, and the rep types the order in by hand. That is not why we signed."

**Tuesday, 02:13.** Kiran's phone rings. Every call from the mobile app fails with a general network error. It takes 25 minutes to find the cause: the TLS certificate for `api.nexuscommerce.example` has expired.

A year ago, someone uploaded it by hand as a PFX file to the Orders service's custom domain. At that time, nobody kept a list of certificates. Kiran renews it, uploads it, and goes back to bed at 02:51.

**Nine days later, 06:05.** The *same* certificate expires again. This time it is on the Application Gateway in front of the supplier portal. Someone had uploaded a second copy there.

Geeta opens the portal to check this week's paint orders and sees a browser security warning. There were two copies and two expiry dates, and the on-call engineer did not know about the second.

**Wednesday.** A security review for Mary's contract renewal asks a simple question: "How do your APIs check access tokens?" Rohan spends two days collecting the honest answer. It is a table that nobody wants to show:

| Service | Language | How it validates the JWT | Problem |
|---|---|---|---|
| Orders, Credit | C# | Microsoft.Identity.Web | Fine |
| Pricing | C# | Home-made. Signing keys fetched **once at start-up** | Breaks when Entra changes keys |
| Catalog | C# | Checks signature and expiry, **not audience** (who the token is for) | Accepts tokens made for other APIs |
| Inventory | Python | A JWT library that allows 10 minutes of clock difference | Expired tokens work 10 minutes longer |
| Fulfilment | Node | Accepts tokens from the buyer **and** staff tenants | A staff token works on buyer endpoints |
| Supplier Onboarding | Node | Checks a shared API key, no JWT at all | The key is inside the portal's JavaScript file |
| Invoicing | C# | Behind the ACL. Checks properly | Fine |
| Payments | C# | Checks properly | Fine |

**Thursday, 16:40.** A supplier in Lyon opens the browser developer tools on the supplier portal and emails Divya a screenshot. The portal calls the same `GET /orders/{id}` endpoint as the buyer web app. The portal screen shows only that supplier's lines.

But the **JSON** holds every line on the order. This includes a competitor's products and **Mary's agreed contract prices for them**. The screen hid the data, but the API still sent it.

**Friday, 10:00. The architecture review.** Vikram, Divya, Amit, Kiran, Rohan and Seema are in the room, and you are at the whiteboard.

Amit speaks first. "Orders has become a shop that cuts JSON to order. I have three client teams and fourteen open requests against my API: a mobile shape, a supplier shape, a lighter detail view. None of them are about orders."

Kiran: "I have certificates in two places, JWT checks in nine places and rate limits in zero places."

Seema: "We hired two temporary workers to type in phone orders. Can someone tell me why a mobile app costs us *people*?"

Rohan, keen: "API Management can call backends from a policy (a gateway rule). What if we build the whole Reorder screen in APIM? Get the prices, check the credit, even apply the volume discounts there. One place for everything."

Vikram looks at you. He hates big rewrites, and he hates single points of failure even more.

"These are four different problems that look like one," you say. "Routing, aggregation, offloading and client shaping. They are four patterns. They live in different places, and each has a line you must not cross. Rohan's idea crosses all four lines at once. Let me show you where they are."

Here is the week in one picture:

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

And here is what a store manager's morning felt like:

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
| Places that check JWTs | 9, in 3 languages, 5 different ways |
| Places holding the public TLS certificate | 2, both uploaded by hand |
| Rate limits on public APIs | None |
| Client teams with open change requests to Orders | 3 (14 requests) |

"So which service do we repair first?" Vikram asks.

You go through the table once more, line by line. "None of them."

> **Aha!** None of these problems is a problem *inside a service*. Every service does its job. The pain is **between the clients and the services**: in the shape of the conversation, not in what it says. That is exactly the area of the four edge patterns.

> 🔗 **Deep dive:** The basics of gateways, BFFs and API Management are in [Services · Ch 7 · Gateways, APIs and discovery](#services-gateways). That page covers the hotel reception tour, APIM tiers, YARP set-up, passing tokens on and API versions. This chapter does not repeat them. It treats each edge pattern as a separate design decision, with its own triggers, limits and ways to fail.

## Pattern: Gateway Routing

The client calls one address, and the gateway sends each request to the right service.

**Think of it like this:** a post room reads the address on the envelope and passes it on. It does not open the letter.

### The core mechanics

**Gateway Routing** puts one reverse proxy (a server in front) before many services. It sends each request to the right one, using information in the HTTP request (layer 7): the host name, the path, a header or a query value.

Clients learn **one address**. Behind it, services can move, split, join and change version without any client noticing.

> **Aha!** Think of the **mailroom** of an office building. Letters arrive at one street address: "NexusCommerce, Floor ?, Department ?". The mailroom reads the department name and sends each letter to the right floor. When Pricing moves from floor 3 to floor 7, nobody outside changes their address book. The mailroom changes one line in its list.

This example also shows the limit. The mailroom reads the **envelope**, not the **letter**. Suppose it opens letters to decide where they go ("if the order total is over 10,000, send it to the credit team"). Then it is no longer a mailroom.

**The steps in plain English:**

1. The client sends every request to one public host, for example `api.nexuscommerce.example`.
2. The gateway compares the request with an ordered routing table. It uses only the envelope: host, start of the path, method, a version header or a tenant claim (a field in the token).
3. It picks a backend. This can be one service, a group of copies or a particular version (for a canary, a small test share). It can also be a particular deployment stamp (a full copy of the system) ([Chapter 11](#dp-geode-stamps)).
4. It changes the path if needed (`/v2/prices/…` becomes `/api/prices/…`). It adds forwarding headers so the backend knows the original host and protocol.
5. It passes the request on, sends the response back and records which route was used.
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

There are several types of routing, and you will use most of them:

| Routing key | Example | What it buys you |
|---|---|---|
| **Path prefix** | `/v2/orders/*` → Orders | One host for many services |
| **Host name** | `suppliers.nexuscommerce.example` → supplier BFF | Separate experiences with separate certificates and rules |
| **Version** | `api-version: 3` → Orders v3 | Breaking changes while old clients still work |
| **Weight** | 10% → new version | Canary releases ([Services · Ch 9](#services-deployments)) |
| **Tenant claim** | `buyer_org = mary-chain` → its own stamp | Stops one busy tenant hurting others ([Chapter 11](#dp-geode-stamps)) |
| **Migration state** | `/v1/invoices` → ACL, `/v2/invoices` → new Invoicing | The strangler fig front door ([Chapter 6](#dp-strangler-acl)) |

> **Aha!** **Gateway Routing is how you steer a strangler fig.** In [Chapter 6](#dp-strangler-acl), each piece taken out of LedgerPro was "released" by changing one route. Routing makes migration a settings change, not a new client release.

### Pattern boundaries

**When to use it:**

- You have **more than one deployable app** behind a public address, and clients should not know the inside layout.
- You expect services to **split, join or move** (strangler migrations, taking parts out of a modular monolith, region moves).
- You need **versions** or **weighted** traffic: v1 and v2 side by side, canaries, blue-green (old and new, then switch).
- You need to send **tenants** to different stamps or regions while giving them one URL.

**When NOT to use it:**

- **One deployable app.** A modular monolith ([Chapter 2](#dp-modular-monolith-ddd)) already has a router: ASP.NET Core endpoint routing. API Management in front of a single app "for the future" costs you an extra step, a bill and a second place to set up CORS.
- **East-west traffic** (service to service). These calls should not go out through the public gateway and back in. That adds delay, makes internal calls depend on an edge part, and lets the gateway's rate limits slow your own back end. Use the platform's service discovery or a sidecar (a helper process next to the service) ([Chapter 8](#dp-sidecar-ambassador)).
- **Routing on the body.** "Send orders over 10,000 to the premium cluster" is a business rule. If you need it, the service that owns it decides. Or you route on a **claim** that the identity provider already put in the token.

**Hard boundaries and trade-offs:**

| Concern | What actually happens | Mitigation |
|---|---|---|
| **The extra step** | Every request passes one more proxy. Inside a region it is usually a few milliseconds. Across regions it can be much more | Keep gateway and back ends in the same region. Measure p99, not averages |
| **Single point of failure** | If the gateway is down, everything is down | Spread across zones, several units, gateway in several regions ([Chapter 11](#dp-geode-stamps)) |
| **Too many routes** | Hundreds of hand-written routes stop matching what services offer | Generate routes from each service's OpenAPI (API description). Keep them in Git (APIOps) |
| **Bypass** | A service that can also be reached directly ignores everything the gateway enforces | Internal access only. Lock the origin (see Offloading below) |
| **Side effects of changing paths** | Redirects, full links and `Location` headers point at internal paths | Forwarded headers and a path base in every service |
| **Central bottleneck** | Every route change waits for one platform team | Shared ownership: teams own their API definitions. The platform owns shared rules |

- Routing keeps **no state**, and it should stay that way. If a route needs a database lookup, you have built a service and called it a gateway. For example, "is this supplier still active?" is a question for a service, not for a route.
- A gateway route table is **production code**. It needs review, tests and a way to go back.

> **Boundary check:** Gateway Routing reads the envelope (host, path, headers, claims), never the letter. When a route depends on the request body or a database lookup, it is business logic in the wrong place.

### Monolith vs distributed

| | Inside one process | Across network boundaries |
|---|---|---|
| **Who routes** | ASP.NET Core endpoint routing connects `/orders` to a handler | A reverse proxy connects `/orders` to a service |
| **Cost of a route** | A lookup in memory, nanoseconds | A network step, milliseconds |
| **Moving a feature** | Change the code. The URL stays | Change one route. The URL stays |
| **Versions** | Two handlers in one app | Two services or two versions |
| **Failure** | Route bug = 404 | Route bug = 404, or traffic sent to the wrong service, region or tenant |

> **Watch out!** When teams take services out of a modular monolith, they often forget that **the monolith's router was doing Gateway Routing all the time**. When the first module leaves, its URLs must keep working. Put the gateway in **before** the first move, sending 100% of traffic to the monolith. Then the move itself is just a route change.

### Azure and C# implementation

**The steps in plain English:**

1. Put **Azure Front Door** at the global edge, with two routes. Send `/assets/*` to Blob Storage (static content, [Chapter 5](#dp-sharding-index-static)). Send everything else to API Management over Private Link (a private network path).
2. In **Azure API Management**, create one API for each bounded context (business area) (`catalog`, `pricing`, `orders`, `invoicing`). Each has a **backend** entry that points at the service's internal Container Apps address.
3. Use `set-backend-service` with a `backend-id` for normal routing, and a `choose` block for routing by version or tenant.
4. Make every service use forwarded headers, so redirects and links use the public host.
5. In the CI pipeline, generate the API definitions from each service's OpenAPI document. Fail the build if a public route has no backend.

First, the APIM backend. You declare it once, and rules then use it by name. This is Bicep and shows the shape only. Check property names against the current `Microsoft.ApiManagement` API version:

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

Then the routing rule on the Orders API. Version routing uses a header, and tenant routing uses a checked claim. Neither reads the body:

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
      <when condition="@(context.Variables.GetValueOrDefault<string>("buyerOrg", "") == "mary-chain")">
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

> **Watch out!** The tenant route reads `buyerOrg` from a **variable set after the JWT is checked**, never from a header the client sends. If a route used a client header `x-buyer-org`, anyone could send themselves to Mary's own stamp.

Now the service side. After a gateway changes paths and ends TLS, the service sees `http://orders.internal/api/orders/42`, not `https://api.nexuscommerce.example/v2/orders/42`. Any `Location` header or link it builds will point to the wrong place. Every NexusCommerce service gets the same few lines from the shared service-defaults package:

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

The C# 14 **extension members** (the `extension(...)` blocks) let the package add methods to `WebApplicationBuilder` and `WebApplication` without the old `this` parameter style. The property names on `ForwardedHeadersOptions` have changed between .NET versions (`KnownNetworks` and `KnownIPNetworks`), so check the docs for your target framework.

Last, a routing contract test. It runs in CI against the exported APIM settings and each service's OpenAPI document, so a route cannot point at nothing without anyone knowing:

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

`ApimExport` and `OpenApiSpecs` are small helpers in the test project that read the files your APIOps pipeline already makes. The important thing is the shape of the check, not the library.

> 🔗 **Deep dive:** How to choose between Front Door, Application Gateway and Traffic Manager is in [Services · Ch 7 · Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins). How services find each other *behind* the gateway is in [Services · Ch 7 · Service discovery on each Azure platform](#services-gateways/h-service-discovery-on-each-azure-platform). A YARP reverse proxy with active health checks is built in [System Design · Ch 2 · Code: YARP as a reverse proxy with health checks](#sd-load-balancing/h-code-yarp-as-a-reverse-proxy-with-health-checks).

## Pattern: Gateway Aggregation

The gateway, or a service at the edge, calls several services and returns one answer. Use it for reads that feed one screen under one deadline.

> [!CAUTION]
> More calls mean more ways to fail. You need time budgets, circuit breakers and only one layer that retries.

### The core mechanics

**Gateway Aggregation** takes one client request, sends calls to several back-end services, collects the answers and returns one combined response. The client pays for **one** round trip over its slow network. The many round trips happen **inside the data centre**, where they are fast and cheap.

> **Aha!** Picture a **food court** and a **waiter**. In the food court you queue at the noodle stall, then the drinks counter, then the dessert stand, carrying a tray between them. With a waiter, you order once and the waiter visits the kitchens for you. The kitchens are just as busy. What changed is that **you** made only one trip. The waiter walks short corridors, and you do not cross a crowded hall.

That is the whole idea. So the pattern is worth it only when the client's network is the costly part. A server in the same region that calls 11 services directly does not need a waiter.

**The steps in plain English:**

1. Receive one request, for example `GET /mobile/v3/reorder-screen?list=weekly`, and check it.
2. Make a **fan-out plan**: which back-end calls are needed, which depend on each other (waves), and which are **critical** (must work) or **optional**.
3. Start a **deadline** for the whole request, for example 1,200 ms. Every back-end call gets a share of it, never more than what is left.
4. Send every call in the current wave **at the same time**.
5. As each part returns, record its result: success, timeout, failure, or a fallback (a cached or default value).
6. If a **critical** part fails, the whole response fails with a clear error. If an **optional** part fails, continue without it.
7. Build the response, keeping only the fields the client needs.
8. Add **metadata** (extra information) saying which parts are missing or old, so the client can show this honestly ("Delivery slots unavailable, try again").
9. Return one response, and log one trace that shows the result and time of every part.

Here is the Reorder screen through an aggregator. Notice the two waves: you need the SKU list before you can ask for prices.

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

Why does one round trip matter so much? On a mobile network, the **round-trip time** (RTT, the time for data to go to the server and back) is by far the biggest cost. Here is a rough comparison for the stockroom, with a weak 4G link with 250 ms RTT and fast services:

| | Direct calls, 3 waves | One aggregated call |
|---|---|---|
| New connections and TLS handshakes | Several, one per host and connection group | 1 |
| Network waves the phone pays for | 3 waves × (RTT + server time) | 1 × (RTT + server time) |
| Server time per wave | \~150 ms | \~300 ms for both internal waves |
| Rough total | 3 × (250 + 150) ms + handshakes ≈ 1.5–2.5 s, much worse on a weak signal | 250 + 300 ms + one handshake ≈ 0.7–0.9 s |
| Data over the radio | 410 KB | 38 KB |

"Can't we simply make the services faster?" Rohan asks.

"How fast?" says Amit. "Let's say they need no time at all. The phone still makes three trips of 250 ms, one after the other. We'd have the fastest kitchen in the world, and the same long road."

The data size matters as much as the waves. A weak signal may move only a few hundred kilobits per second. So 410 KB of JSON alone can take seconds to download. Cutting it to 38 KB is the less visible half of the gain.

> 🔗 **Deep dive:** To learn why handshakes and round trips are the main cost on mobile networks, see [System Design · Ch 1 · TLS 1.3: the secure handshake](#sd-networking/h-tls-1-3-the-secure-handshake). Also see [System Design · Ch 1 · Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling).

### Partial responses and the fan-out failure problem

Aggregation has a bad side, and it is simple arithmetic. If a response needs **all** its parts, its availability (share of time it works) is the availabilities of the parts **multiplied together**. Five parts at 99.9% each give about 99.5%.

Eleven parts give about 98.9%. You have built a screen that is **less** reliable than any service behind it.

> 🔗 **Deep dive:** The availability maths of a chain of dependencies is worked through in [Services · Ch 6 · The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain).

The same happens with time. The combined response is as slow as its **slowest** part. So the aggregator's p99 is about the worst p99 of all the parts. For example, four parts answer in 100 ms, and stock needs 300 ms. Then the screen needs 300 ms.

This is called **tail-latency amplification** (the rare slow cases add up). If you call 11 services, one of them will almost surely be slow on any given request.

The fix is to stop treating every part as equal. For each part, decide at the start:

| Part | Critical? | Budget | If it fails or is late |
|---|---|---|---|
| Saved list (Orders) | **Yes** | 300 ms | Fail the screen with a retry button: without SKUs there is nothing to show |
| Product details (Catalog) | **Yes** | 400 ms | Fail: names and pack sizes are needed to order |
| Contract prices (Pricing) | **Yes** | 400 ms | Fail: in business-to-business sales, **never show a guessed price** |
| Volume tiers (Pricing) | No | 400 ms | Hide the "buy 40, save 6%" hints |
| Regional stock (Inventory) | No | 300 ms | Show "stock unknown", still allow ordering |
| Credit headroom (Credit) | No | 300 ms | Hide the banner. The saga checks credit at order time anyway ([Chapter 3](#dp-saga)) |
| Delivery slots (Fulfilment) | No | 300 ms | Show "slots load at checkout" |
| Promotions (Pricing) | No | 300 ms | Use the last cached list, marked as old |

> **Watch out!** "Optional" is a **product decision**, not a technical one. Divya, not Amit, decides that a missing stock level is acceptable but a missing contract price is not. Write the table with her, and put it in the code.

Each part goes through a small life cycle. A drawing of it makes the "what happens when" talk with the product team much shorter:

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

How do you tell the client which parts are missing? Return **200 OK** with a clear block of metadata. Do not use `206 Partial Content`. That status is for HTTP range requests (parts of a file), and caches and clients treat it that way.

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

> **Aha!** A `null` alone is unclear: does it mean "no stock" or "we do not know"? In wholesale, that difference is real money. The `meta.missing` list turns an unclear `null` into an honest "unknown". The app can then show a grey "stock unknown" label instead of a red "out of stock".

### Pattern boundaries

**When to use it:**

- A client on a **slow or paid-by-data network** (mobile, satellite, a far region) needs data from **several services** for one view.
- The client makes calls in **waves that depend on each other** (call A to learn what to ask B).
- Clients download more than they need because services return general shapes.
- You can say, for each part, what is critical and what is optional.

**When NOT to use it:**

- **Writes that cross services.** "Place order" touches Orders, Credit, Inventory and Payments. An aggregator that calls them one after another is a saga with no undo steps and no saved state. That is the job of [Chapter 3](#dp-saga), not the edge.
- **Joins, filters or sorting over large data.** Take "all open orders for every supplier whose stock is under 10%". It needs a read model built ahead of time ([Chapter 4](#dp-cqrs-event-sourcing)), not thousands of calls at request time.
- **Server clients in the same region.** A partner's back end in the same Azure region gains little from aggregation, and loses the chance to cache parts separately.
- **When one service already owns all the data.** Combining three endpoints of one service shows that its API has a bad shape. Fix the API.
- **N+1 fan-outs** (one call plus one per item). The plan may loop over a list and call a service **for each item** (24 SKUs → 24 calls). Then you need a **batch** endpoint (`GET /prices?skus=a,b,c`), not a faster loop.

**Hard boundaries and trade-offs:**

| Trade-off | Why it bites | What to do |
|---|---|---|
| **Availability multiplies** | If all parts are required, the screen is less reliable than any one service | Sort parts into groups. Fail only on critical ones |
| **Slow cases add up** | The slowest part sets the speed | A time budget per part inside one deadline. A second copy of a slow read (hedging) for safe-to-repeat reads |
| **Retries multiply** | Client retries × aggregator retries × service retries | Retry in **one** layer only, with a limit |
| **Caching gets harder** | The combined response mixes data with different lifetimes (catalogue: hours, prices: minutes, stock: seconds) | Cache **parts**, not the whole response |
| **Errors** | Clients must handle partial data | A written `meta` block and screen states for "unknown" |
| **Coupling** | The aggregator knows many services and changes when any of them changes | Keep it small. Generated clients. Contract tests |
| **More load** | One client request becomes N back-end requests | Limit at the edge **per client request**, and watch how many back-end calls each makes |

- An aggregator that keeps state between requests (sessions, carts) is no longer an aggregator. State belongs in services.
- An aggregator that uses **business rules** to combine parts ("if credit left is below the basket total, add the small-order fee") has become a domain service. Move that rule to Pricing or Orders, and let the aggregator only **show** the result.

> **Boundary check:** Aggregation combines **reads** for **one view** under **one deadline**. If it writes, joins large data or decides business results, it is really a saga, a read model or a domain service.

> **Mini-challenge:** The mobile team wants the Reorder screen to also show "Suppliers you have not ordered from in 90 days". It is calculated from the last 12 months of orders. Should the aggregator calculate it at request time?

<details><summary>Answer</summary>

No. That is a query over a long history, not a combination of a few small reads. Calculating it per request means pulling thousands of order lines through the aggregator on every screen load.

Build it ahead of time as a **read model** fed by order events ([Chapter 4](#dp-cqrs-event-sourcing)), owned by Orders or a reporting service. Then the aggregator gets it as one more optional part with its own small budget.

</details>

### Monolith vs distributed

In a monolith, the Reorder screen is one controller action that runs three SQL queries, or one query with joins, in one process. There is nothing to aggregate. The view model **is** the combination. It all works or all fails, inside one transaction if you like.

| | Monolith | Distributed with an aggregator |
|---|---|---|
| **Combining** | One query or a few calls inside the process | N network calls in parallel waves |
| **Failure** | All or nothing, rare | Partial, common, must be designed |
| **Time taken** | Database time | Slowest part plus one step |
| **Consistency** | One moment in time (same transaction) | Parts read at slightly different moments |
| **Caching** | Output cache of the whole page | A cache for each part, with different lifetimes |

> **Watch out!** The **consistency** row surprises people. In the combined response, the price was read at 07:41:09.120 and the stock at 07:41:09.180. For a screen, that is fine. For an **invoice** or a **legal document**, it is not. Build those from one owner's data, or from events with a known version, never from live calls.

### Azure and C# implementation

There are two places to aggregate on Azure: **inside API Management rules** and **in code** (a BFF or a separate aggregator service). Use the gateway for the very simple case, and code for everything else.

#### Option 1: aggregation in an APIM policy (small, fixed, read-only)

API Management can call other services from a rule with `send-request`, and run several calls in parallel inside a `wait` block. This is fine for **two or three separate, read-only calls with no branches**. An example is a supplier dashboard box that shows open orders and waiting payments side by side.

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

It works, but it becomes a trap if it grows. Look at what is already there: URLs built from text, status-code checks, JSON built in rule expressions. Add a second wave, a cache, a budget per part and a fallback.

Now you have 300 lines of C# inside XML that nobody can unit-test or debug on their own machine.

| Aggregate in an APIM policy when… | Move it to code when… |
|---|---|
| 2–3 calls, all separate | Calls depend on each other (waves) |
| Read-only | Anything like a write |
| No business meaning for single fields | The product team decides critical or optional per field |
| Owned by the platform team | Owned by a client team that releases every week |
| Rarely changes | Changes with every app release |

> **Watch out!** This is exactly how Rohan's idea ("build the Reorder screen in APIM") would have started: one harmless `send-request`. Gateways become god services one rule at a time.

#### Option 2: aggregation in code (the default)

**The steps in plain English:**

1. Register one typed `HttpClient` for each back-end service. Each has its **own** resilience handler. It has a short time limit per attempt and at most one retry for safe-to-repeat reads. It also has a circuit breaker (stop calling a failing service for a while).
2. Create a **request deadline** from the screen's time budget, linked to the caller's cancel signal.
3. Wrap each part in a `Part<T>` that records value, status and time, and never throws for optional parts.
4. Run each wave with `Task.WhenAll`. Give each part a budget of `min(its share, time left)`.
5. Stop at once if a critical part fails. If not, combine the parts and add `meta`.

This is the combining toolkit that every NexusCommerce BFF uses. The platform team owns it. It is tiny and has **no business knowledge**:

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

Some design choices to say out loud:

- **Optional parts never throw.** The `when` filter lets a real client disconnect (`requestAborted`) pass through, so you do not do work for a user who has left.
- **Budgets fit inside each other.** A slow wave 1 makes the shares of wave 2 smaller by itself, because each share is limited by `Remaining`.
- **The toolkit has no business words.** No "price", no "credit". If someone adds `ApplyVolumeTier` to this package, that is your warning sign.

Now the clients for each service. Each gets its own resilience handler, because Pricing and Inventory have very different speeds:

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

> **Watch out!** The resilience handler's **total time limit must be shorter than the part's share**. Suppose the handler can retry for 2 seconds but the Composer cancels at 400 ms. Then your retry code never runs, and the logs blame the wrong layer. Make the inner budget fit inside the outer one.

And here is the endpoint itself, which reads like the product table:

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

`ReorderShaper` is where 410 KB becomes 38 KB. It picks the small image, drops compliance documents and long descriptions, and turns prices into one number per line. It contains **no rules**. The contract price arrives from Pricing already calculated. The shaper only copies it.

> 🔗 **Deep dive:** To set time limits from the p99, and pass a shrinking deadline down a chain of calls, see [System Design · Ch 8 · Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation). You can hedge a safe-to-repeat read to cut the slowest cases. See [System Design · Ch 8 · Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency). To set up the resilience handler step by step, see [Services · Ch 5 · Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience).

> **Try this yourself:** Run the BFF on your machine, with the Inventory client pointed at a fake service that sleeps for 2 seconds. Call the Reorder endpoint and check three things. The response arrives in about 1.2 seconds or less. `meta.missing` contains `stock`. The trace shows the Inventory call cancelled at about 300 ms. Then make Pricing sleep instead, and check that you get a `503` Problem Details response with `failedPart: prices`.

## Pattern: Gateway Offloading

Here the gateway takes over work that every service would repeat, such as certificates and token checks. The work must need no business knowledge.

> [!IMPORTANT]
> Services still check data-level permissions themselves. The gateway check is not enough.

### The core mechanics

**Gateway Offloading** moves shared, specialist work out of every service and into the gateway layer. There it is done **once**, by people who specialise in it. The classic list starts with ending TLS, managing certificates, web application firewall (WAF) rules and checking tokens. It also has rate limits, CORS, request size limits, compression and correlation headers (an ID to follow a request).

> **Aha!** Think of **airport security**. Every passenger is checked once, carefully, at the entrance, by specialists with scanners. The gate workers do not run their own X-ray machines. They do one quick, cheap check: is this boarding pass for **this** flight? That is the right split. The expensive, specialist check happens once at the edge. A small, same check happens at every door.

"Great," says Rohan. "The gateway checks every token now. So I can delete the check in Catalog."

"And who checks a request that doesn't come through the gateway?" Kiran asks.

"There is no such request."

"Not today. One wrong route is enough, and Catalog believes everybody."

That's why the gate worker still checks. Offloading **moves** work. It does not **remove** the last line of defence. This part of the pattern is the most misunderstood.

**The steps in plain English:**

1. **At the global edge** (Front Door), end TLS with one managed certificate per public host. Apply WAF rules and loose limits per IP address against floods. Then encrypt again for the next step.
2. **At the API gateway** (API Management): check that the request really came through the edge. Check the access token (signature, issuer, audience, expiry, required scopes). Copy trusted claims into variables. Remove any headers from the client that could pretend to be them.
3. Apply **fairness limits** based on who the caller is (buyer organisation, user, supplier subscription), not on the IP address.
4. Add correlation headers, remove internal response headers, and limit request size.
5. Pass the request to the BFF or service over an encrypted connection.
6. **In each service**: run one small, standard token check (issuer, audience, expiry, role). Make **data-level permission** decisions (is this order really this buyer's?), which only the service can make.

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
| **TLS and certificates** | Yes | One managed certificate per host. No certificate files on services |
| **WAF, bot and flood protection** | Yes | Specialist rules, updated by Microsoft. A service cannot do it better |
| **Token check (basic)** | Yes, **and** again in each service | Reject bad requests early. Services still do a cheap, standard check |
| **Fairness rate limits and quotas** | Yes | Shared counters for all copies. Contracts per tenant |
| **Limit on parallel work for a scarce resource** | No, in the service | Only the service knows how many database connections it can use |
| **CORS, request size limits, compression** | Yes | The same everywhere, and easy to get wrong in nine places |
| **Correlation headers** | Yes | One place to create or accept a trace ID |
| **Data-level permission** ("is this order yours?") | **Never** | Needs the data, which only the service has |
| **Business checks** ("quantity must be a multiple of the pack size") | **Never** | A domain rule. It belongs with the domain ([Chapter 2](#dp-modular-monolith-ddd)) |
| **Pricing, credit, promotions** | **Never** | That is the road to a god gateway |

> 🔗 **Deep dive:** For the three layers of rate limiting, and what to base each on, see [System Design · Ch 8 · Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers). For the methods, see [System Design · Ch 8 · Part A: Rate limiting](#sd-resilience/h-part-a-rate-limiting). For a distributed limiter built on Redis, see [System Design · Case 1 · Deep dive 7: the distributed rate limiter: where it lives](#sd-case-url-shortener/h-deep-dive-7-the-distributed-rate-limiter-where-it-lives). This chapter only decides **which** limits belong at the gateway.

### The certificate problem, fixed at the root

NexusCommerce's two expiries had one cause: a certificate was a **file** that people copied. The fix is not a calendar reminder. The fix is that the public certificate lives in **exactly one place** and renews itself.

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
- Internal steps use **platform-managed** TLS: Front Door to APIM over Private Link, APIM to Container Apps over HTTPS. Where you must bring your own certificate (for example, a partner requires mTLS, certificates on both sides), it lives in **Key Vault** and is referenced, never uploaded.
- An Azure Monitor alert fires on **days until expiry** for every certificate in Key Vault and on Front Door, because "managed" does not mean "cannot fail".

> 🔗 **Deep dive:** You can end TLS, pass it through or encrypt again. Full end-to-end TLS is the modern default. To learn why, see [System Design · Ch 2 · TLS at the balancer: termination, passthrough, re-encryption](#sd-load-balancing/h-tls-at-the-balancer-termination-passthrough-re-encryption).

### The JWT problem, fixed at the root

Look closely at Pricing's bug, because it is the most common mistake in home-made JWT checks. Identity providers **change their signing keys** from time to time. A correct checker reads the provider's **OpenID Connect metadata** document, which lists the current keys.

It reads it again regularly, and whenever it sees an unknown key ID. Pricing got the keys once at start-up and kept them for ever.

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

1. **The gateway** checks tokens using the provider's metadata URL, so API Management's built-in `validate-jwt` handles key changes.
2. **Every service** uses the **standard library** for its language, set up from one shared check profile. Every service passes the same **token test set** in CI. No token gets `401`. An expired token gets `401`. A token for the wrong audience gets `401`. A valid token without the role gets `403`. A token signed with a new key is accepted after the metadata is read again.

> 🔗 **Deep dive:** See [Services · Ch 7 · Tokens in every service](#services-gateways/h-tokens-in-every-service). It has the standard Microsoft.Identity.Web set-up for .NET services. It also has the 401/401/401/403 test that every service should pass. To compare pass-through, On-Behalf-Of and trusted subsystem, see [Services · Ch 7 · Who are you, and what may you do? Security across services](#services-gateways/h-who-are-you-and-what-may-you-do-security-across-services).

### Pattern boundaries

**When to use it:**

- The **same** shared concern is built in several services, **in different ways** (NexusCommerce's nine JWT checkers).
- The concern needs **specialist skills or shared state**: certificates, WAF rule sets, rate-limit counters shared between copies.
- You need **one answer** for a security review: "where does TLS end, where are tokens checked, where are limits enforced?"
- Services are written in **several languages**, so one shared library cannot serve all of them.

**When NOT to use it:**

- **As a replacement for security inside services.** Someone says "The gateway checks tokens, so services do not need to". That is how inside attackers, wrongly routed traffic and bypass paths turn into data leaks.
- **For anything that needs business data.** Data-level permission, business checks, pricing. For example, the gateway can see that the caller is Geeta's company. It can't see which order lines are hers.
- **For concerns that really belong to one service.** An example is a service's limit on parallel work for its own database. That is not a gateway job, because the gateway cannot see the database.
- **When there is only one service.** ASP.NET Core middleware does all of this inside the app. A gateway just to offload one app is a cost, not a pattern.

**Hard boundaries and trade-offs:**

| Trade-off | Detail | Mitigation |
|---|---|---|
| **Trust** | Offloaded checks protect only traffic that goes **through** the gateway | Internal access for services. Origin lock between Front Door and APIM. Private Link |
| **Faked headers** | If services trust `x-buyer-org`, a client can send it | The gateway **removes** any incoming copy, then sets the value from checked claims |
| **Limits are not exact** | Gateway counters can be per region or per unit | Treat gateway limits as fairness, not as exact business rules ([System Design · Ch 8 · Gateway: API Management policies](#sd-resilience/h-gateway-api-management-policies)) |
| **Unencrypted inside** | Ending TLS without encrypting again leaves internal steps readable | Encrypt every step again |
| **Change bottleneck** | Every new rule waits for the platform team | Rules in Git. API teams own their API rules. The platform owns global rules |
| **Rules as hidden code** | Complex rule expressions are untested C# inside XML | Keep rules simple. Anything with branches and loops goes into code |

> **Boundary check:** Offload what is **the same** for every request and needs **no business data**. When a check needs to know what is in the order or who owns it, it belongs to the service.

### Monolith vs distributed

| | Inside one process | Across network boundaries |
|---|---|---|
| **TLS** | One certificate on one app | One certificate at the edge, platform TLS inside |
| **Token check** | One authentication middleware (code that runs on every request) | A check at the edge plus a standard check in each service |
| **Rate limits** | One middleware, counters in memory | Shared counters at the gateway. Local limits on parallel work in services |
| **Faked headers** | Not a problem: there is no "previous step" | A real problem: every step must decide what it trusts |
| **Who owns it** | The app team | The platform team for the edge, every team for the last check |

> **Aha!** In a monolith, offloading is just the **order of middleware**: `UseHttpsRedirection`, `UseAuthentication`, `UseRateLimiter`, then your endpoints. Gateway Offloading is the same pipeline, **stretched across the network**. And once a network is in the middle, every step must decide which claims from the previous step it believes.

### Azure and C# implementation

**The steps in plain English:**

1. Give Front Door a custom domain for each experience (`api.` and `suppliers.`), each with a **managed certificate** and a minimum TLS version.
2. Attach a WAF policy with managed rules, bot protection and a loose rate rule per IP address.
3. Connect Front Door to APIM over **Private Link**, and make APIM reject anything without your Front Door profile's ID header.
4. In APIM's **global** rules, remove headers that could be faked. Check the JWT using the provider's metadata and save trusted claims in variables. Apply limits per organisation and set the correlation ID.
5. In **product** rules (for a group of APIs): quotas per supplier for the supplier API.
6. In each service: the standard check profile plus data-level checks.

> **Why Front Door at the edge, and not Application Gateway?** Buyers sit in shops all over the country, on mobile networks. Front Door has entry points near them and a cache for the images. It also stays up when the region fails. An Application Gateway lives in one region and fails with it. Its strength is that TLS can end inside your own network. **I'd change when** only staff in a private network use the app. [Duel in detail](#why-network/h-front-door-or-application-gateway)

The Front Door custom domain, with a certificate that nobody ever touches again. This is Bicep and shows the shape only. Check property names against the current `Microsoft.Cdn` API version:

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

> 🔗 **Deep dive:** For a written-out WAF policy with managed rule sets, bot protection and a rate-limit rule, see [Services · Ch 7 · Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins) and [System Design · Ch 8 · Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule). To compare Front Door Standard and Premium, see [System Design · Ch 1 · Azure Front Door (Standard or Premium)](#sd-networking/h-azure-front-door-standard-or-premium).

Now API Management's **global** rules. This is the heart of offloading for the platform, and Kiran's team owns it:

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

Three things in it are easy to miss:

- **Step 2 runs before step 4.** The incoming `x-buyer-org` is deleted before the value from the token is set. This is what makes the header trustworthy later. If you reverse the order, anyone can pretend to be another buyer.
- **Only one issuer.** Fulfilment's bug (accepting staff tokens on buyer endpoints) is gone at the edge, because the staff tenant is not in the `issuers` list. Staff tools get their own API with their own issuer.
- **The organisation limit is for fairness, not a contract.** Mary's chain has hundreds of stores behind one `buyer_org`. So its budget is sized from the contract, and the per-user limit stops one broken device from using it all. Whether `calls` can be an expression for each contract level depends on the rule version, so check the reference.

The **supplier API product** adds a daily quota for each supplier subscription:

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

> **Watch out!** The `<base />` element in API Management decides **where** the parent level's rules run. The global rules above have no `<base />` in `inbound` because they **are** the top level. In API and product levels, forgetting `<base />` **skips** the global offloading without any warning, including the JWT check. Add a CI check that fails any API-level rule file without `<base />` as the first inbound element.

On the service side, the C# services share one extension, so "the gate worker's check" is the same everywhere:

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

The Node and Python services cannot use that package. This problem of many languages is what [Chapter 8](#dp-sidecar-ambassador) is about. Until then, they pass the **same test set** over HTTP, which does not care what language the service is written in.

On its first run, the test set caught both Inventory's 10-minute clock difference and Fulfilment's staff-tenant tokens.

> **Production war story:** *(Illustrative.)* A team added a new API in APIM by copying the rule file of an old one. The old file came from before the global rules existed, so it had no `<base />`. For three weeks that API skipped the JWT check. Only the service's own check protected it. That is exactly why "check at every step" exists. **Lesson:** check rule files in CI, and keep the check in the service even when the gateway "covers it".

## Pattern: Backends for Frontends

A **BFF** is a backend made for one kind of client experience, such as a mobile app. The client team owns it. It shapes and combines data for that client.

### The core mechanics

**Backends for Frontends (BFF)** gives each different client **experience** its own small back end. The team that builds that client builds and runs it. The BFF combines, trims and reshapes service data for exactly that experience, and uses that client's security model. Services stay general. Clients get exactly what they need.

> **Aha!** Think of a **newsroom with three editions**: the printed paper, the phone app and the evening radio news. The reporters (services) write the stories once. Each edition has its own **editor**, who picks, trims and reshapes them. Print gets long reads. The app gets two lines and a photo. Radio gets ninety spoken seconds. The editors never invent news. If the radio editor starts writing stories, you have two newsrooms, and people stop trusting you.

This is the pattern and its limit in one picture: **editors shape, reporters report**.

**The steps in plain English:**

1. Find the **experiences**, not the devices: "buyer on a phone in a stockroom", "buyer at a desk in head office", "supplier managing their catalogue and shipments".
2. Give each experience one BFF, owned by the team that owns its screens.
3. The BFF has endpoints shaped like the **screens and steps** of its client, not like the services behind it.
4. Inside, it uses Gateway Aggregation (above) to call services in parallel, with time budgets and partial results.
5. It trims and reshapes, and uses the client's security model: bearer tokens for the mobile app, an `HttpOnly` session cookie for the browser.
6. It calls services as a **trusted subsystem** (with its own managed identity and a few app roles) and passes the user's identity as checked data. Where a service needs proof of the user, it uses On-Behalf-Of (a token exchange in the user's name).
7. Anything that looks like a **business rule** is moved down into the service that owns it. If two BFFs need the same calculated value, a service should calculate it. For example, Pricing works out "you save 6%", and the phone and the browser only show it.

NexusCommerce ends up with three BFFs, and one thing that is on purpose **not** a BFF:

| | Buyer Mobile BFF | Buyer Web BFF | Supplier Portal BFF | Partner API (not a BFF) |
|---|---|---|---|---|
| **Users** | Store managers on phones | Head-office buyers | Suppliers like Geeta | Buyers' ERP systems |
| **Network** | Weak 4G in stockrooms | Office broadband | Mixed | Server to server |
| **Shape** | Small, shaped like the screen, few round trips | Rich tables, exports, filters | For one supplier: my products, my shipments, my payments | Steady, documented, versioned contracts |
| **Security model** | Bearer tokens from the app | `HttpOnly` cookie session. Tokens stay on the server | Supplier tokens, roles limited to the supplier | Client credentials and subscription keys |
| **How often released** | App store releases. Old versions live for months | With the web app, daily | Weekly | Rarely. Changes are promises |
| **Owner** | Buyer Mobile team | Buyer Web team | Supplier Experience team | Integration team (Vivek) |

> **Aha!** The partner API is **not** a BFF, because it does not serve one experience that you control. It serves many outside systems that you do not control. Its job is to stay stable, not to fit one client. It is a **product** in API Management, with quotas and a developer portal, placed directly on service APIs.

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

Back to Thursday's screenshot. The supplier portal called the buyer-shaped `GET /orders/{id}` and **hid** the other suppliers' lines in the browser. The obvious "fix" is for the Supplier Portal BFF to call the same endpoint and filter the lines **in the BFF**. That is better than filtering in the browser, and it is still wrong.

"Why is it wrong?" Divya asks. "The screen is clean, and nothing secret reaches the browser."

"But the BFF still receives prices that its user may not see," you say. "And it makes a **permission decision** that belongs to the owner of the data. Next year, somebody builds a second app for suppliers. It calls the same endpoint, and they forget the filter."

Divya thinks of the email from Lyon. "Then I get the same screenshot again."

The rule NexusCommerce wrote on the wall:

> **Boundary check:** Services **check permission and filter**. BFFs **shape and combine**. A BFF should never receive data that its user may not see.

So Orders gets a new endpoint for suppliers. It only ever returns that supplier's lines, and it checks the caller's role and supplier ID itself:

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

The same idea explains the difference between **shaping** and **filtering for security**. Dropping `longDescription` because the phone does not need it is shaping, and it belongs in the BFF. Dropping a competitor's contract price because the user must not see it is permission, and it belongs in Orders.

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

- You have **two or more client experiences** that need really different shapes, security models or release speeds.
- **Client teams are waiting** for service teams to make screen changes (Amit's fourteen requests).
- One general API is collecting **client switches**: `?view=mobile`, `?perspective=supplier`, `if (client == "web")`.
- A browser app needs the **cookie session** model, so tokens never reach JavaScript.
- Mobile apps stay installed for months, and you need a place to **adapt old app versions** to new service contracts.

**When NOT to use it:**

- **One client**, or several clients that want the same thing. A well-designed service API plus gateway offloading is enough.
- **A BFF per screen** or per app version. That is sprawl (too many small parts): dozens of deployables, each with its own pipeline and on-call, slowly becoming different. For example, Reorder and delivery slots are two screens of one experience. So they are two endpoints of one BFF.
- **A team without back-end skills or on-call capacity.** A BFF is a production service. If the mobile team cannot run it, it has no real owner, and the platform team inherits it.
- **As a home for shared business logic.** If the web and mobile BFFs both calculate "volume discount savings", that belongs in Pricing.
- **When GraphQL already gives each client its own shape** and the team can run it safely (more on this below).

**Hard boundaries and trade-offs:**

| Trade-off | What it looks like | Mitigation |
|---|---|---|
| **Sprawl** | One BFF per screen, app version or partner | One per **experience**. Screens are endpoints, not services |
| **Duplication** | Mobile and web BFFs both build the same combining | Copy **shaping** freely. Never copy **rules**. Share code only for plumbing with no business knowledge |
| **Another step** | Front Door → APIM → BFF → service: three proxies before the service | Keep them in one region. Keep BFFs internal. Measure p99 per step |
| **Ownership drift** | The platform team ends up looking after BFFs nobody wants | The client team owns it, is on call for it, and plans its work |
| **Powerful identity** | The BFF's managed identity can act for **any** buyer | Narrow app roles per BFF. Services check ownership on every call. Audit logs |
| **Many versions** | The mobile BFF must serve app versions N, N-1, N-2 at once | Shapers that know the version. End dates. Count use per version |

> **Watch out!** Suppose two BFFs start to share a NuGet package called `Nexus.Bff.Common` with a folder called `Pricing`. Soon they are really one BFF with two front doors, or a god service is coming. Shared packages for BFFs must have **no business knowledge**: combining, resilience defaults, telemetry (logs and numbers).

> **Boundary check:** A BFF serves **one experience**, and **that experience's team** owns it. If it serves two experiences, or nobody on the client team can deploy it, it is no longer a BFF.

### Who owns the BFF?

This question decides whether the pattern works. Sam Newman's original description is clear: the **team that builds the screens** should own its BFF. This uses Conway's law (software takes the shape of the teams) on purpose.

The software boundary follows the team boundary. So the mobile team can release a new screen from start to end without sending requests to five service teams. For example, store managers want bigger product photos. The mobile team changes the screen and its BFF together, and Amit hears about it at lunch.

What this means at NexusCommerce:

| Responsibility | Owner |
|---|---|
| BFF code, endpoints, shapers, deployment, on-call | Client team (Buyer Mobile, Buyer Web, Supplier Experience) |
| Generated service clients (from each service's OpenAPI) | Each service team publishes its own client package |
| The combining toolkit, resilience defaults, telemetry | Platform team (Kiran) |
| Global gateway rules (offloading) | Platform team |
| Routing and product rules per API | The team that owns the API |
| Deciding "is this a business rule?" | You, the principal architect, with Divya for domain questions |

> **Aha!** Amit's "JSON shop" problem ends on the day the mobile team owns its BFF. Orders publishes **one** general, well-documented API and a generated client. Every client-specific shape now lives with the client team that wants it.

### Versioning: web and mobile are not the same problem

| | Buyer Web BFF | Buyer Mobile BFF |
|---|---|---|
| **Do client and BFF deploy together?** | Yes: same pipeline, same release | No: the app store decides when users update |
| **Version gap** | Minutes (old browser tabs) | Months (old installs) |
| **Version method** | Usually none: change both together | Accept `X-App-Version`. Keep shapers for N, N-1, N-2. Retire older ones |
| **Contract tests** | Front end and BFF in one repository | Contract tests written from each supported app version |

"Why do we keep three old shapes?" Rohan asks. "Everybody can press 'Update'."

"Would you press it?" says Divya. "In a stockroom, with one bar of 4G and a delivery at the door?"

So the mobile BFF is where a breaking service change is **absorbed**. When Catalog renames `packQty` to `packSize`, the BFF handles both, and no installed app crashes.

> 🔗 **Deep dive:** For breaking and non-breaking changes, version methods, and the `Deprecation` and `Sunset` headers, see [Services · Ch 7 · Designing APIs that don't break your customers' phones](#services-gateways/h-designing-apis-that-don-t-break-your-customers-phones). For the ASP.NET Core versioning set-up, see [Services · Ch 7 · API versioning in ASP.NET Core](#services-gateways/h-api-versioning-in-asp-net-core).

### GraphQL: an alternative, not an upgrade

In every review someone asks, "Why not GraphQL?" It is a fair question. A GraphQL API lets each client ask for exactly the fields it needs in one request. This solves the same two problems as a BFF: downloading too much and too many round trips.

| | BFF per experience | One GraphQL API (possibly federated) |
|---|---|---|
| **Who shapes the response** | The BFF team, in code | The client, in its query |
| **Round trips** | One per screen | One per screen |
| **HTTP caching** | Easy: one `GET` per screen | Harder: queries usually go as `POST` to one endpoint. Needs saved queries or a special cache |
| **Abuse and cost control** | Fixed endpoints, load you can predict | Needs limits on query depth and cost, or a harmful query can fan out widely |
| **Permissions** | Per endpoint | Per field and per type, which is easy to get slightly wrong |
| **N+1 calls** | Visible in code | Hidden in resolvers (field functions). Needs batching (the DataLoader pattern) |
| **Team model** | Each client team owns its BFF | A graph team, or a group of service-owned subgraphs |
| **Good fit** | A few clearly different experiences | Many clients with fast-changing screens and a team ready to run a graph |

On Azure, API Management can sit in front of GraphQL APIs (both pass-through and "synthetic" GraphQL over REST back ends). In .NET, the Hot Chocolate server is a common choice, including schema federation (joining several schemas). Features change quickly here, so **check the current docs** before you commit.

NexusCommerce's decision in year 2: **BFFs now**, because there are three experiences, three clear owning teams and no graph skills. Look again if the number of experiences grows beyond what three teams can sensibly own.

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

You have probably built BFFs inside a monolith already without using the name. An ASP.NET Core MVC app with a `Mobile` area that returns small view models and a `Web` area that returns rich ones is a BFF, **inside one process**.

| | Inside one process | Across network boundaries |
|---|---|---|
| **Form** | A controller area or group of endpoints per client, with its own view models | A separate deployable per experience |
| **Combining** | Calls into modules inside the process | Network calls with budgets and partial results |
| **Ownership** | Folders owned by different teams in one repository | Separate repositories or pipelines, separate on-call |
| **Cost of a new BFF** | A new folder | A new service: pipeline, scaling, monitoring, on-call |
| **Usual failure** | Areas collect business logic | BFFs collect business logic **and** multiply |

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

The diagram reads the same in both cases. Inside a monolith, the clients are module interfaces in the same process ([Chapter 2](#dp-modular-monolith-ddd)). In a distributed system, they are generated HTTP clients.

The **endpoint, composer and shaper** do not change. So starting with a mobile area inside the modular monolith, and moving it into a BFF later, is a perfectly good path.

### Azure and C# implementation

**The steps in plain English:**

1. Create one repository folder (or repository) per BFF from a platform template. The client team owns it.
2. Deploy each BFF as a **Container App** with internal access. Give it its own user-assigned managed identity (an Azure identity with no password). Run at least one or two copies, because mobile users notice slow cold starts.
3. Give each BFF identity only the app roles it needs on each service (`Nexus.Bff.ActForBuyer` or `Nexus.Bff.ActForSupplier`).
4. In API Management, route `api.`/`mobile` paths to the Mobile BFF, `/web` to the Web BFF, and the `suppliers.` host to the Supplier BFF.
5. Build each BFF with the combining toolkit and generated clients. For mobile, keep a shaper for each app version.

The folder layout every client team starts from:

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

The three BFFs as Container Apps. This is Bicep and shows the shape only. Check API versions in the current `Microsoft.App` docs:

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

> **Watch out!** `minReplicas: 0` looks good for cost, and is terrible for a mobile BFF. The first store manager after a quiet time waits for the cold start on top of slow 4G. Keep some copies warm on the BFFs. Scale the **services behind them** to zero where it is safe.

The trusted claims arrive as headers that API Management sets after checking. A C# 14 extension property gives every endpoint a clean way to read them, and never falls back to anything a client could fake:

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

The BFF checks the token **again** with the standard profile (`AddNexusApiAuth`). So it reads claims from a token it checked itself, not from the gateway's headers. The headers are for services behind the BFF, which receive a managed identity token instead.

Shaping by version in the mobile BFF keeps old installs working:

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

The Supplier Portal BFF never sees what it must not see. It asks Orders for data limited to the supplier, and Orders enforces that limit:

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

> **Aha!** Look at the selected fields: `SupplierOrderLine` has no price field at all. The Lyon leak cannot happen again. This is not because every client remembers to hide prices. It is because **the data never leaves the service** on a supplier call.

For the **Buyer Web BFF**, the security model is the interesting part. The browser holds only a session cookie that means nothing by itself, marked `HttpOnly`, `Secure` and `SameSite`. The BFF does the OpenID Connect sign-in, keeps the tokens on the server, and adds them when it calls services.

The page and the BFF share one origin, so no CORS is needed. Anti-forgery tokens protect calls that change data.

Microsoft publishes guidance and samples for this with ASP.NET Core and YARP. There are also paid libraries (Duende's BFF package, for example. **Check licence terms**).

> 🔗 **Deep dive:** Where should tokens live in a browser app? Why is a BFF now the recommended default for single-page apps? See the token storage part of [Angular · Ch 9 · How it works in plain English](#ng-http/h-how-it-works-in-plain-english). For the first SwiftBite Mobile BFF with YARP pass-through routes, see [Services · Ch 7 · The Mobile BFF in code: YARP plus aggregation](#services-gateways/h-the-mobile-bff-in-code-yarp-plus-aggregation).

## How these patterns combine

"Four patterns," says Seema. "Which four products do I have to pay for?"

"They aren't products," you say. "They are four **jobs**. Two of them fit into one product, and one job never belongs in a product that we buy."

The skill is putting each job in the right layer. This is where NexusCommerce ended up:

| Layer | Routing | Aggregation | Offloading | Client shaping |
|---|---|---|---|---|
| **Azure Front Door** | Host and path to APIM or Blob Storage | No | TLS, WAF, limits on bots and floods | No |
| **Azure API Management** | Path, version, tenant and canary routing to BFFs and services | Only very simple, 2–3 read-only calls | Origin check, `validate-jwt`, fairness limits, quotas, headers | No |
| **BFFs on Container Apps** | Internal paths to generated clients | **Yes, the normal home** | Session cookies for the browser BFF | **Yes** |
| **Services** | No | No | Standard token check only | No: one general API each |

And here is the whole edge, with the patterns from other chapters added:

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

How they work with patterns from other chapters:

| Combination | How it works | Watch for |
|---|---|---|
| **Routing + Strangler fig** ([Chapter 6](#dp-strangler-acl)) | Each strangled piece is released by changing one route | Route tables become migration state: version them and keep them in Git |
| **Routing + Deployment stamps** ([Chapter 11](#dp-geode-stamps)) | A tenant claim sends Mary's chain to its own stamp | Route only on checked claims, never on client headers |
| **Aggregation + Circuit breaker, timeout, bulkhead** ([Chapter 9](#dp-resilience)) | Every part has a budget, a breaker and its own connection pool | Retry in one layer only |
| **Aggregation + CQRS read models** ([Chapter 4](#dp-cqrs-event-sourcing)) | Anything that needs a join or history becomes one read-model part | Do not fan out at request time to build what could be built earlier |
| **BFF + Saga** ([Chapter 3](#dp-saga)) | "Place order" in the BFF is one call that **starts** the saga. The BFF never runs the steps itself | A BFF that calls Credit, then Inventory, then Payments is a saga that nobody manages |
| **BFF + Asynchronous request-reply** ([Chapter 10](#dp-claim-check-async)) | Long jobs (price-list PDFs) return `202` with a status URL, which the BFF passes on | Do not keep a mobile connection open for minutes |
| **BFF + Valet key** ([Chapter 10](#dp-claim-check-async)) | The supplier BFF gives a short-lived upload URL. Files never pass through it | BFFs that pass 200 MB uploads become the bottleneck |
| **Offloading + Gatekeeper and Federated identity** ([Chapter 12](#dp-ops-security)) | Front Door and APIM **are** the gatekeeper. Entra External ID gives the tokens | Services cannot be reached from the internet |
| **Offloading from outside + Sidecar between services** ([Chapter 8](#dp-sidecar-ambassador)) | The gateway offloads for client traffic. Sidecars offload for service-to-service traffic | Do not send internal calls out through the public gateway |

> **Aha!** Here is an easy way to remember the split. **The gateway offloads for the outside world, the sidecar offloads for the inside world, and the BFF translates between them.** [Chapter 8](#dp-sidecar-ambassador) continues from exactly where this chapter stops.

The rollout, as NexusCommerce really did it:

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
| JWT checking styles | 5 | 1 profile, 1 test set |
| Client-specific change requests open against Orders | 14 | 0 |
| Phone orders typed by hand at Mary's chain | Most reorders | Rare |

## Production guardrails

Rohan counts the lines of this list. "Which one do we do first?"

"The first one," says Kiran. "I know how an old certificate feels at 02:13."

Check the whole list before real clients use the edge.

- [ ] Every public host has **one** managed certificate at the edge, and every certificate anywhere has an alert on days until expiry.
- [ ] Services have **internal access only**. APIM rejects requests without your Front Door profile's ID. Front Door reaches APIM over Private Link.
- [ ] The APIM global rules **delete** identity headers sent by clients before setting them from checked claims.
- [ ] A CI check fails any API or product rule file that has no `<base />`.
- [ ] Every service passes the **token test set** (no token, expired, wrong audience, missing role, new key), in any language.
- [ ] Fairness limits are based on **user, organisation or subscription**, with loose limits per IP only at the edge.
- [ ] No gateway rule contains business logic with branches. Aggregation in rules is limited to 2–3 separate, read-only calls.
- [ ] Every aggregated endpoint has a written **critical or optional** table, agreed with the product team.
- [ ] Every part has a budget that fits inside the request deadline. The resilience handler's total time limit fits inside the part's budget.
- [ ] **Retries happen in one layer only.** The app, APIM and the BFF do not all retry the same call.
- [ ] Partial responses carry `meta.partial`, `meta.missing` and `meta.stale`. **Partial responses are never cached** as a whole.
- [ ] Each BFF has a named client team that owns it and is on call for it.
- [ ] Shared BFF packages have no business knowledge. A review rule flags business words in them.
- [ ] Supplier and buyer data is **filtered in the owning service**, never in a BFF or the browser.
- [ ] The mobile BFF lists its supported app versions and returns `426` (please upgrade) below the minimum.
- [ ] The time for each step (Front Door, APIM, BFF, service) is visible in one trace.

> 🔗 **Deep dive:** Creating and passing on correlation IDs at the gateway is in [Services · Ch 4 · Step 5: correlation at the gateway](#services-observability/h-step-5-correlation-at-the-gateway).

## War stories

One tap that became many calls, one answer that was remembered for too long, and one famous company with hundreds of kinds of screens.

> **Production war story: the 27 calls.** *(NexusCommerce, illustrative.)* In month 3 after the edge work, Pricing had a slow afternoon after a bad index change. The mobile app retried failed screens up to 3 times. A helpful engineer had added a `retry` rule in APIM with 3 attempts "for resilience". The BFF's resilience handler also allowed 3 attempts for Pricing. So one tap on Reorder could become 3 × 3 × 3 = **27** calls to Pricing. Pricing went from slow to down in four minutes. The whole Reorder screen went down with it, because prices are critical. **Lesson:** retry in **one** layer. Choose the one closest to the failing service that knows whether a repeat is safe. Here that is the BFF. The app shows a retry button, and APIM does not retry at all.

> 🔗 **Deep dive:** The maths of a retry storm is worked through in [System Design · Ch 8 · How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm). The full design of retries, jitter (random waits) and budgets is in [Chapter 9](#dp-resilience).

> **Production war story: the cached "unknown".** *(NexusCommerce, illustrative.)* A seasonal offer was coming. To reduce load, the Mobile BFF team cached the whole Reorder response for 60 seconds, by buyer organisation and list. During a 20-second Inventory problem, one response was built with `stock: null` and `meta.missing: ["stock"]`. The cache then served it for the next minute to every store manager at Mary's chain. Inventory had recovered after 20 seconds, but the screen said "stock unknown" for 80. **Lesson:** cache **parts**, each with its own lifetime (catalogue for hours, promotions for minutes, stock for seconds). Never cache a combined response, and never anything with `meta.partial: true`.

> **Production war story: one API to rule them all.** *(A well-known public pattern, described generally.)* Netflix has written publicly about its early REST API, one size for all. It struggled to serve hundreds of device types. Each wanted different shapes and round-trip patterns.
>
> Its answer was to let **device and UI teams write server-side adapter code** for their own clients. This is the BFF idea with another name. In later years it described moving parts of its design to a **federated GraphQL** layer.
>
> **Lesson:** both moves gave the client teams power over shaping. The better method depends on how many clients you have. It also depends on what your teams can run.

## Interview corner

Practise these interview questions, then compare with the model answers.

1. **"Gateway Routing, Gateway Aggregation, Gateway Offloading and BFF: aren't they all just 'an API gateway'?"**
   No. They are four jobs that often share one product. Routing hides the layout of services. Aggregation reduces client round trips. Offloading puts identical shared work in one place. BFF gives each client experience its own shaping layer, owned by that client's team. You can put them in different layers, and you should: offloading at Front Door and APIM, aggregation and shaping in BFFs. *(More in [Interview bank · Junior and mid-level](#dp-interview-junior).)*

2. **"One of the eight services behind your aggregated screen is down. What does the user see?"**
   It depends on a table you agreed with the product team before. If a critical part fails (prices, in business-to-business), the response fails with a clear error and a retry. Optional parts fall back to a cached copy marked as old, or to "unknown". They are listed in a `meta` block so the client shows this honestly. Every part has a budget inside one deadline, so a slow optional part cannot make the screen slow. *(Follow-ups in [Interview bank · Senior](#dp-interview-senior).)*

3. **"What should never be offloaded to the gateway?"**
   Anything that needs business data. This includes data-level permission ("is this your order?"), business checks, and pricing and credit rules. It also includes protection of a service's own resources, such as a limit on database connections. Services should also check tokens themselves. Offloaded checks protect only traffic that really goes through the gateway.

4. **"How many BFFs should we have, and who owns them?"**
   One per **experience**, not per device type, screen or app version. The team that builds that experience's screens owns and runs each one. If a team cannot be on call for its BFF, you do not have a BFF. You have a service with no owner. Code shared between BFFs must have no business knowledge. *(Strategy questions in [Interview bank · Principal and architect](#dp-interview-principal).)*

5. **"Why not GraphQL instead of BFFs?"**
   It is a fair choice. It solves downloading too much and too many round trips by letting clients pick fields. In return, HTTP caching is harder, and you need control of query cost, permissions per field and handling of N+1 calls in resolvers. It usually needs a team that owns the graph. With a few clear experiences and client teams that can run services, BFFs are simpler. With many fast-changing clients and GraphQL skills, GraphQL can win.

## Key takeaways

- The edge holds **four patterns**, not one box. Decide routing, aggregation, offloading and client shaping separately, and put each in the right layer.
- **Gateway Routing** reads the envelope, never the letter. Routes based on bodies or database lookups are business logic.
- **Gateway Aggregation** is for **reads** for **one view** under **one deadline**. With the product team, mark every part as critical or optional, and return honest partial responses.
- Aggregation multiplies **failures** and **the slowest cases**. Budgets, breakers and one retry layer are part of the pattern, not extras.
- **Gateway Offloading** moves identical work with no business knowledge to the edge: one managed certificate, one JWT check, fairness limits. Services still do a cheap standard check and **all** data-level permission checks.
- Delete identity headers sent by clients **before** you set them from checked claims, and lock the origin so nothing can skip the edge.
- **Client teams** own **BFFs**, one per **experience**. BFFs shape and combine. Services check permission and filter.
- A gateway or BFF that collects pricing, credit or writes across services has become a **god service**. Move rules down into the domain.

## Check your knowledge

**1. A route depends on a value in the request body and a database lookup. Is that gateway routing?**

<details><summary>Show answer</summary>

No. That is business logic. Gateway Routing reads the envelope, never the letter.

</details>

**2. One optional part of an aggregated screen fails. What should happen?**

<details><summary>Show answer</summary>

Return an honest partial response. Decide with the product team which parts are critical and which are optional.

</details>

**3. What is the warning sign that a BFF has become a god service?**

<details><summary>Show answer</summary>

It collects pricing, credit or writes across services. Move those rules down into the domain.

</details>

## Next steps

- [Sidecar, ambassador and compute resource consolidation](#dp-sidecar-ambassador)
- [Circuit breaker, bulkhead, timeout and retry with jitter](#dp-resilience)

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
