---
title: Chapter 7 · Gateways, APIs and service discovery
track: Services
date: 2026-12-01
summary: How SwiftBite went from nine front doors to one, using the API Gateway and Backend-for-Frontend patterns, Azure Front Door, API Management, rate limiting, token-based security, API versioning and service discovery.
---

## In short

Once you have many services, **clients shouldn't have to know about them**. An **API gateway** gives every client one front door that handles routing, authentication, rate limits, caching and versioning, so services can stay focused on business logic. A **Backend for Frontend (BFF)** gives each kind of client (mobile, web, partners) an API shaped for it. On Azure, **Front Door** guards the global edge, **API Management** runs the API layer, and the hosting platform takes care of **service discovery** inside the walls.

> **Related tracks:** [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration); [Azure Services Field Guide: Ch 2 · Core networking, load balancing and hybrid connectivity](#azs-networking); [Kubernetes and AKS: Ch 5 · Ingress, Gateway API and TLS](#k8s-ingress-gateway).

## The crisis

**SwiftBite now has 5 million users. On paper, the microservices migration is a success. Then four bad things happen in the same fortnight.**

It starts small. At 08:20 on a Monday, Lakshmi opens the SwiftBite app on a packed commuter train out of Lakeview, to order breakfast for a team meeting. The spinner turns. And turns. A woman next to her, holding the same app on her own phone, sighs and switches to a rival. Lakshmi takes a screenshot of the spinner and sends it to the architecture channel with one word: "Why?"

**Monday: the slow home screen.** The product team ships a redesigned mobile home screen. To draw it, the app makes **nine separate calls**: Catalog (nearby restaurants), Catalog again (featured dishes), Promotions (banners), Ordering (active order), Ordering again (reorder suggestions), Customer Accounts (profile), Delivery (live ETA), Notifications (unread count) and Promotions again (loyalty points). On fast Wi-Fi nobody notices. On a 4G connection in the Lakeview suburbs, the screen takes **6.4 seconds** to load, because every call pays its own TLS handshake and network round trip. The app-store rating drops from 4.6 to 4.1 in a week. Reviews say "slow" 300 times.

**Thursday 21:10: the scraper.** A rival price-comparison site starts scraping SwiftBite's menus. It hits `GET /menus` **3,000 times a second** from hundreds of rotating cloud IP addresses. The Catalog service, publicly exposed since its extraction in [Chapter 2](#services-breaking-monolith), dutifully autoscales to 40 instances. Real customers get slow menus, and the next month's compute bill has an extra digit.

**The security review.** SwiftBite is about to launch a **Partner API** so restaurant chains can sync their menus automatically. A pre-launch review finds:
- **Eight services** each validate login tokens with their own copy-pasted code, written in three slightly different ways.
- **Promotions accepts expired tokens.** Someone set `ValidateLifetime = false` while debugging two years ago and never set it back.
- Delivery exposes `/admin/riders` on the public internet. It's "protected" by a header that the mobile app also sends.

**The breaking change.** The Catalog team renames a JSON field from `price` to `priceMinor` to fix a rounding bug. It's a sensible change, but the API has no version. The **12% of customers still on an old app version** start seeing crashes on the menu screen.

In Friday's architecture review, Lakshmi Iyer (Head of Engineering) puts up a slide with one sentence:

> "We have **nine front doors**, and every one has a different lock."

Maya looks at it for a long time, then says: "Then we need **one front door**, and we need it before the partner launch."

Here's the fortnight in one picture: every client talks straight to the services, and each service guards its own door:

```mermaid
flowchart LR
  app["Mobile app<br/>home screen takes 6.4 seconds on 4G"]
  scr["Price-comparison scraper<br/>3,000 calls a second"]
  subgraph pub["Every service is its own public front door"]
    cat["Catalog<br/>autoscales to 40 instances"]
    pro["Promotions<br/>accepts expired tokens"]
    ord["Ordering"]
    acc["Customer Accounts"]
    del["Delivery<br/>/admin/riders on the internet"]
    noti["Notifications"]
  end
  app -->|"2 calls"| cat
  app -->|"2 calls"| pro
  app -->|"2 calls"| ord
  app -->|"1 call"| acc
  app -->|"1 call"| del
  app -->|"1 call"| noti
  scr -->|"GET /menus"| cat
```

## The concept in plain English

### The hotel reception

> **Aha!** An API gateway is a **hotel reception desk**.

Imagine a hotel with no reception. Guests wander the corridors, knocking on the kitchen door for breakfast, the laundry door for towels and the manager's door to complain. Every department checks your room key in its own way, and some don't check at all. Staff can't move the laundry without telling every guest. That's SwiftBite's mobile app calling nine services directly.

Now add a reception desk:
- **Guests talk to one place.** Reception routes requests to the right department.
- **Your ID is checked once, properly**, at the entrance.
- **Rules are enforced in one place**: no more than two extra towels a day; the bar closes at midnight.
- **Departments can move rooms** without guests ever knowing.

And for VIPs, there's a **personal concierge** who gathers everything they need in one trip. That's the **Backend for Frontend**.

**In plain English:** a gateway is one shared entrance that does the boring, identical checks for every service, so each service only does its own job.

Where the analogy breaks: a hotel has one reception because it has one building. SwiftBite's reception is software in the request path, so every check it does adds latency, and if reception falls over, no guest reaches any department. A gateway needs the same resilience as the most critical service behind it.

> **Boundary check:** a gateway hides how many services you have; it doesn't make them fewer or simpler. Nine services behind one door are still nine things to deploy, monitor and keep compatible.

### What a gateway does

The Azure Architecture Center describes three classic gateway patterns, plus a few extra jobs:

| Responsibility | What it means | SwiftBite example |
|---|---|---|
| **Gateway Routing** | One public address; route by path, host or header to the right service | `/menus/*` → Catalog, `/orders/*` → Ordering |
| **Gateway Aggregation** | Combine several backend calls into one response | Home screen: 9 calls become 1 |
| **Gateway Offloading** | Do shared, cross-cutting work once | TLS, token validation, rate limits, CORS, compression, request size limits |
| **Caching** | Serve repeated public reads without touching the service | Menus cached for 60 seconds |
| **Transformation** | Light reshaping of headers or payloads | Add `x-correlation-id`; strip internal headers |
| **Observability** | One place to log, trace and measure every call | Request counts and latency per API and per client |
| **Versioning and lifecycle** | Run v1 and v2 side by side; retire old versions safely | `/v1/menus` and `/v2/menus` |
| **Productising** | Package APIs for partners with keys, quotas and docs | The Partner API product |

**Worked example: one menu request after the change.** The old app calls `GET /v1/menus/42?city=Lakeview`:

1. **Offloading:** TLS ends at the edge; the WAF checks the request; no token needed for a public menu.
2. **Caching:** someone asked for this menu in Lakeview 20 seconds ago, so the cached copy goes straight back. Catalog never hears about it.
3. **Versioning and routing:** on a miss, `/v1/` routes to the Catalog operation that still returns `price`.
4. **Observability:** the call is counted against Menus v1, which tells the Catalog team how many old apps are left.

**Edge cases and exceptions:**

- **Every hop costs.** Front Door, APIM and a BFF can each add a few milliseconds (illustrative). Fine for a home screen, noticeable for a chatty internal call. Internal service-to-service traffic shouldn't loop out through the public gateway.
- **Aggregation multiplies failure.** One response built from five calls fails if any critical call fails. Decide which parts are optional, as the Mobile BFF does below.

### What a gateway must *not* do

> **Watch out!** A gateway full of business logic is the old **Enterprise Service Bus** wearing a new hat. It becomes the place where every change waits for one central team, and every outage starts.

Gateway anti-patterns:

| Anti-pattern | Why it hurts | Instead |
|---|---|---|
| **Business rules in gateway policies** ("if order total > X, apply discount") | Logic hidden in XML, untested, owned by nobody | Keep business logic in services |
| **One central team owns every route change** | The gateway becomes a bottleneck for 40 engineers | Federate: teams own their API definitions and policies in Git; the platform team owns shared guardrails |
| **One gateway API for every client type** | Endless `if (client == "mobile")` branches | One BFF per experience |
| **Heavy aggregation and orchestration in policy code** | Slow, hard to debug, hard to test | Aggregate in a BFF written in real code |
| **Gateway as a single point of failure** | Edge down = everything down | Zones, multiple units, multi-region ([Chapter 11](#services-scale)) |
| **Gateway as the only security layer** | One misconfigured route exposes a service | Services still validate tokens ("validate at every hop") |

> **Mini-challenge:** Promotions wants "free delivery on orders over a threshold, for Lakeview only, on Fridays". The quickest place to add it is an APIM policy on `POST /orders`. Should they?
>
> <details><summary>Answer</summary>
>
> No. It's a business rule: it changes, needs tests, and belongs to Promotions. In a policy it's hidden XML owned by the platform team, untestable locally, and invisible to anyone reading Ordering's code. Put it in Promotions (or Ordering asks Promotions for the delivery fee), and keep the gateway for cross-cutting concerns.
>
> </details>

### Backend for Frontend: a concierge for each kind of guest

A mobile app, a web app and a partner integration want very different things:

| | Mobile app | Web app | Partner API |
|---|---|---|---|
| **Network** | Slow, flaky, costly | Fast | Server-to-server |
| **Wants** | Few calls, small payloads | Rich data, more detail per call | Stable contracts, bulk operations |
| **Changes** | With each app release; old versions live for months | Deploys daily | Very rarely; contracts are promises |
| **Auth** | Customer tokens (Entra External ID) | Customer tokens, or cookies via a BFF | Client credentials and subscription keys |

The **BFF pattern** (named by Sam Newman) gives each experience its own thin backend, **owned by the team that builds that frontend**:

```mermaid
flowchart TB
  MOB["Mobile app"] --> FD["Azure Front Door + WAF"]
  WEB["Web app"] --> FD
  PART["Partner systems"] --> FD
  FD --> APIM["API Management"]
  APIM --> MBFF["Mobile BFF<br/>owned by Mobile team"]
  APIM --> WBFF["Web BFF<br/>owned by Web team"]
  APIM -->|"Partner API product<br/>keys + quotas"| PAPI["Partner routes"]
  MBFF --> CAT["Catalog"]
  MBFF --> ORD["Ordering"]
  MBFF --> PRO["Promotions"]
  WBFF --> CAT
  WBFF --> ORD
  PAPI --> CAT
```

> **Aha!** The BFF lets the mobile team ship the new home screen **without asking five backend teams for a new endpoint**. They aggregate, shape and trim the data themselves, in their own deployable unit.

Rules that keep BFFs healthy:
- **Thin.** Aggregation, shaping, client-specific caching. No core business rules.
- **One per experience, not one per screen.**
- **Owned by the frontend team.**
- **Not shared between clients.** If two BFFs need the same logic, it belongs in a service.

**In plain English:** a BFF is a small backend that speaks one client's language, so the client makes one call shaped exactly for its screen instead of assembling the screen itself.

Where the analogy breaks: a concierge works for the guest. A BFF works for the **frontend team**, so it moves at their speed, and if it starts making decisions about orders or money it has quietly become a second Ordering service.

**Worked example: why 9 calls hurt and 1 doesn't.** On 4G, a round trip from a phone might take 150 ms, and a fresh TLS connection several more (illustrative). Nine calls, partly sequential because the app needs the city before it can ask for restaurants, add up to Monday's 6.4 seconds. From the BFF, inside Azure, the same calls take a few milliseconds each and run in parallel. The phone pays for **one** slow trip instead of nine.

> **Boundary check:** a BFF doesn't remove versioning. Old mobile apps call the BFF for months, so the Mobile BFF now has to keep **its** contract stable. You've moved the promise, not escaped it.

**Edge cases and exceptions:**

- **The BFF grows a brain.** Reorder suggestions start as a merge of two lists, then gain rules, then gain a database. When a BFF needs its own data, that logic wants to be a service.
- **One BFF per platform, or per experience?** iOS and Android usually share one Mobile BFF because they show the same screens; a rider app is a different experience and gets its own.

> **Mini-challenge:** the Web team asks to reuse the Mobile BFF's `/mobile/home` endpoint "to save time". What goes wrong over the next six months?
>
> <details><summary>Answer</summary>
>
> The two teams now share one contract with different needs. The web wants richer data; mobile wants smaller payloads. Every change needs both teams' agreement, and the BFF fills with `if (client == "web")` branches: exactly the "one API for every client" anti-pattern. Give the web its own thin BFF, and move any logic both need into a service.
>
> </details>

### Rate limiting: the nightclub bouncer

Rate limiting protects you from scrapers, runaway scripts, buggy clients that retry in a tight loop, and your own success. It's a **bouncer at the door**: only so many people in at once, and only so many per minute.

| Algorithm | How it works | Pros | Cons | Good for |
|---|---|---|---|---|
| **Fixed window** | Count requests per clock window (e.g. 100 per minute, reset at :00) | Simple, cheap | Bursts at window edges: 100 at 12:00:59 plus 100 at 12:01:00 | Daily and monthly quotas |
| **Sliding window** | Count over the last N seconds, rolling | Smooth, fair | A bit more memory and compute | Per-user API limits |
| **Token bucket** | A bucket refills at a steady rate; each request spends a token; the bucket size allows short bursts | Allows natural bursts while capping the average | Two numbers to tune | Interactive APIs (most common) |
| **Concurrency limit** | Cap requests **in flight** at once, not per time | Protects scarce resources (DB connections, a slow downstream) | Doesn't limit total volume | Expensive endpoints like checkout |

**Where to limit?** In layers, like a nightclub with a door, a cloakroom and a bar:

| Layer | Limit by | Protects against | Azure tool |
|---|---|---|---|
| **Edge** | IP address, geography, bot signature | Floods, scrapers, crude attacks | Front Door WAF rate-limit rules, bot protection |
| **Gateway** | User, subscription key, partner, product | Fair use, per-customer and per-partner quotas | APIM `rate-limit-by-key`, `quota-by-key` |
| **Service** | Concurrency, resource cost | Overload of a database or a slow dependency | ASP.NET Core rate-limiting middleware |

Here's one checkout request passing the three layers, each counting by a different key:

```mermaid
flowchart LR
  req["Incoming request"] --> edge["Azure Front Door WAF<br/>loose limit per IP"]
  edge -->|"within limit"| gw["Azure API Management<br/>fair limit per user or partner"]
  gw -->|"within limit"| svc["Ordering service<br/>concurrency cap on checkout"]
  svc -->|"permit granted"| ok["Order placed"]
  edge -.->|"flood"| r1["Blocked at the edge"]
  gw -.->|"over the limit"| r2["429 with Retry-After"]
  svc -.->|"too many in flight"| r3["429, database connections protected"]
```

> **Watch out!** **Limiting only by IP address punishes the innocent.** Mobile carriers put thousands of phones behind one shared public IP (carrier-grade NAT), and offices do the same. Limit by **user or subscription** wherever you know who the caller is; keep IP-based limits loose and only at the edge.

**In plain English:** rate limiting decides, per caller, how much of your capacity they're allowed to use, so one greedy or broken caller can't spoil it for everyone else.

Where the analogy breaks: a bouncer sees each face. Your limiter only sees a **key** (an IP, a token subject, a subscription), and the key can be shared by thousands of people or rotated by one attacker every second.

**Worked example: the fixed-window edge.** A partner has "100 calls per minute" on a fixed window. Their sync job sends 100 calls at 12:00:59 and 100 more at 12:01:00. Both batches are legal, so Catalog takes 200 calls in two seconds. A token bucket with 100 tokens refilling at about 1.7 a second would let the first 100 through and then about 2 more. Same average, very different peak.

> **Boundary check:** a rate limit protects **capacity**, not **correctness** or **security**. A scraper staying politely under the limit still scrapes, and a stolen token used slowly still works. Pair limits with bot protection and real authorisation. The algorithms in depth: [Part A: Rate limiting](#sd-resilience/h-part-a-rate-limiting).

**Edge cases and exceptions:**

- **Counters across many gateway units aren't perfectly exact.** Distributed counters sync with a small delay, so a burst can slightly overshoot. Set limits with a margin, and check the current docs for how your APIM tier counts.
- **Clients that retry `429` immediately** turn one rejection into a storm. Send `Retry-After`, and make SwiftBite's own apps honour it with jittered backoff.
- **Rotating IPs.** The Thursday scraper used hundreds of cloud IPs, each under any sane per-IP limit. Bot protection and per-route limits catch what per-IP counting can't.

### Who are you, and what may you do? Security across services

Two separate questions:
- **Authentication:** *who are you?* (Proving identity.)
- **Authorisation:** *what may you do?* (Checking permissions.)

In a modern Azure system, both are answered with **OAuth 2.0 and OpenID Connect (OIDC)** tokens, usually JSON Web Tokens (JWTs). A token is like a **festival wristband**: issued at the gate after an ID check, colour-coded for which areas you can enter, and with an expiry time printed on it.

Key ideas, in plain English:

| Idea | Meaning | SwiftBite example |
|---|---|---|
| **Identity provider** | Who checks IDs and issues wristbands | **Microsoft Entra External ID** for customers and riders; **Microsoft Entra ID** for staff and service identities |
| **Audience (`aud`)** | Which API the wristband is for | `api://swiftbite-mobile-bff` |
| **Scopes (`scp`)** | What a *user* allowed an app to do on their behalf (delegated) | `orders.read`, `orders.write` |
| **App roles (`roles`)** | What an *application* (or a user, in a role) may do | `Orders.ReadWrite.ForCustomer` granted to the Mobile BFF |
| **Expiry (`exp`)** | When the wristband stops working | Usually minutes to an hour |
| **Managed identity** | An Azure-managed identity for a service: no passwords to store | The Mobile BFF calls Ordering as itself |

Where the analogy breaks: a festival wristband can be cut off at the gate. A JWT usually can't be recalled before it expires, because services check it offline using the issuer's public keys. That's why access tokens are short-lived.

**Worked example: what Ordering learns from Ananya's token.** The customer token reaching the Mobile BFF carries, in simplified form:

| Claim | Value | What the BFF checks |
|---|---|---|
| `iss` | SwiftBite's External ID tenant | Issued by the identity provider we trust |
| `aud` | `api://swiftbite-mobile-bff` | Meant for **this** API, not another one |
| `scp` | `orders.read orders.write` | The app may act on her orders |
| `oid` | Ananya's object ID | Who she is |
| `exp` | 40 minutes from now | Still valid |

None of those claims says "ORD-7781 belongs to Ananya". That check is Ordering's, against its own data.

> **Boundary check:** a valid token proves **who** is calling and what they were **granted**, not that they may touch **this particular object**. Broken object-level authorisation (Ananya asking for Rohit's order by guessing its ID) passes every token check. Ownership checks live in the service.

**Edge cases and exceptions:**

- **Clock skew.** Validators allow a few minutes of slack on `exp` by default (.NET's JWT handler allows five). Don't "fix" an expiry problem by turning lifetime validation off, as Promotions did.
- **Signing key rollover.** The issuer rotates its keys. Validators that fetch keys from the OpenID configuration and cache them follow along; a hard-coded key breaks on rollover day.
- **App-only tokens have no `scp`.** A service calling as itself gets `roles`, not scopes. A policy that only checks `scp` rejects every legitimate service call, or, if written loosely, accepts tokens it shouldn't.

More on the flows themselves: [Scopes, roles and consent](#sec-oauth-flows/h-scopes-roles-and-consent).

> **Watch out!** For customer sign-in on new projects, Microsoft points you to **Microsoft Entra External ID**. Azure AD B2C is no longer offered to new customers; **check current status** if you're maintaining an existing B2C tenant.

#### How identity travels between services

Once the customer's token reaches the Mobile BFF, the BFF must call Ordering. What does it send? Three common options:

| Option | How it works | Pros | Cons | Verdict |
|---|---|---|---|---|
| **Pass-through** | Forward the customer's token unchanged | Simplest | Token audience is the BFF, not Ordering; every service must accept tokens meant for someone else; a leaked token works everywhere | Avoid |
| **Token exchange / On-Behalf-Of (OBO)** | BFF swaps the customer token for a new one scoped to Ordering, still carrying the user's identity | Cryptographic user context at every hop; correct audiences | An extra token request per downstream API (cache them); flow support varies by tenant type, so **check it's supported for your setup** | Strongest when user context must be proven end to end |
| **Trusted subsystem** | BFF authenticates as **itself** (managed identity, app role) and passes the customer ID as data | Simple, fast, no user tokens inside the network | Services trust the BFF to tell the truth about the customer; a compromised BFF can act for any customer | Common and fine with narrow app roles, network isolation, ownership checks and audit logs |

SwiftBite chooses **trusted subsystem** for most internal calls (the Mobile BFF has the app role `Orders.ReadWrite.ForCustomer`; Ordering still checks that the order belongs to the customer ID it was given), and **OBO** for Payments, where auditors want the customer's identity proven cryptographically at every step.

**The everyday analogy:** pass-through is lending a colleague your house key. Trusted subsystem is a concierge saying "the guest in 412 asked for this", and the kitchen believing the concierge. OBO is the concierge carrying a note signed by the guest, which the kitchen can check itself.

> **Boundary check:** trusted subsystem is only as safe as the BFF. If the Mobile BFF is compromised, it can claim to be any customer, so keep its app role narrow, keep Ordering's ownership check, and log every call with the customer ID it claimed. Deeper: [On-Behalf-Of: APIs calling APIs for a user](#sec-oauth-flows/h-on-behalf-of-apis-calling-apis-for-a-user).

Here are both choices in one request, from the phone to Ordering and Payments:

```mermaid
sequenceDiagram
  participant App as Mobile app
  participant APIM as API Management
  participant BFF as Mobile BFF
  participant Idp as Microsoft Entra
  participant Ord as Ordering
  participant Pay as Payments
  App->>APIM: Customer token, audience is the Mobile BFF
  APIM->>APIM: Validate token, audience and scopes
  APIM->>BFF: Forward the request
  BFF->>BFF: Validate the token again
  Note over BFF,Ord: Trusted subsystem
  BFF->>Idp: Managed identity asks for an Ordering token
  Idp-->>BFF: Token with app role Orders.ReadWrite.ForCustomer
  BFF->>Ord: Call as itself, customer ID sent as data
  Ord->>Ord: Check the role and that the order belongs to that customer
  Ord-->>BFF: Order details
  Note over BFF,Pay: On-Behalf-Of
  BFF->>Idp: Exchange the customer token for a Payments token
  Idp-->>BFF: Token for Payments, still carrying the customer
  BFF->>Pay: Call with the exchanged token
  Pay->>Pay: Validate, customer identity proven at this hop too
```

> **Aha!** **Validate at every hop.** The gateway checks the token, and **so does every service**. That's **zero trust**: the network is not a security boundary, every call proves itself. Delivery's `/admin/riders` would have been safe if Delivery had validated tokens itself instead of trusting "anything that got through".

#### What about mutual TLS?

**mTLS** means both sides of a connection present certificates, so the server knows *which workload* is calling and traffic is encrypted inside your network. Options on Azure:
- A **service mesh** (the Istio-based add-on for AKS) gives automatic mTLS between pods.
- **Container Apps** can encrypt traffic between apps inside an environment (check the current peer-to-peer encryption option), and **Dapr** service invocation uses mTLS between sidecars.
- **APIM** can require **client certificates** from partners, and can present a certificate to backends.

mTLS proves *which service* is calling; tokens prove *which user or app* and *what they may do*. Mature systems use both.

**The everyday analogy:** mTLS is two staff members showing each other their staff badges before talking. A token is the signed work order saying what they're allowed to do. A badge without a work order means "a colleague"; it doesn't mean "allowed to refund this customer".

> **Boundary check:** mTLS doesn't authorise anything by itself. A compromised pod has a perfectly valid certificate. You still need policies about **which** workload may call **which** endpoint.

### Designing APIs that don't break your customers' phones

The `price` → `priceMinor` rename broke 12% of customers because **an API is a promise**, and SwiftBite broke it. Good API design is about keeping promises while still changing.

**Breaking vs non-breaking changes**

| Change | Breaking? |
|---|---|
| Add a new optional field to a response | No (clients must ignore unknown fields) |
| Add a new endpoint | No |
| Add an optional request parameter | No |
| Rename or remove a field | **Yes** |
| Change a field's type or meaning (cents → rupees) | **Yes** |
| Make an optional request field required | **Yes** |
| Change error codes or status codes clients rely on | **Yes** |
| Tighten validation | Usually yes |

**Versioning strategies**

| Strategy | Example | Pros | Cons |
|---|---|---|---|
| **URL path** | `/v2/menus/42` | Obvious, easy to route and cache, easy to test in a browser | Version baked into URLs and links |
| **Query string** | `/menus/42?api-version=2026-06-01` | Simple; Azure's own APIs use date versions | Easy to forget; caching keys must include it |
| **Header** | `api-version: 2` | Clean URLs | Invisible; harder to test and cache |
| **Media type** | `Accept: application/vnd.swiftbite.v2+json` | Very RESTful | Complex for clients and tooling |

SwiftBite uses **URL path versions for public and partner APIs** (so partners can see the version) and doesn't version internal event-driven contracts this way at all; they use additive changes and parallel V2 events ([Chapter 6](#services-messaging)).

**A deprecation policy people can trust**
- Announce the deprecation with a date; send **`Deprecation` and `Sunset` response headers** so clients' logs show the warning.
- Keep the old version running for an agreed window: 6 months for mobile, 12 months for partners.
- Watch usage per version in gateway analytics; contact the last callers personally.

The life of an old version, using Menus v1 as the example:

```mermaid
stateDiagram-v2
  [*] --> Current: Menus v1 in use
  Current --> Deprecated: v2 ships with priceMinor, sunset date announced
  Deprecated --> Deprecated: Deprecation and Sunset headers, usage per version watched
  Deprecated --> Retired: window ends and the last callers are contacted
  Retired --> [*]
  note right of Deprecated
    6 months for mobile
    12 months for partners
  end note
```

**Other habits of good APIs**
- **Resource-oriented URLs**: `/restaurants/{id}/menus`, not `/getMenusForRestaurant`.
- **Cursor-based pagination** for big lists (`?after=eyJpZCI6…&limit=50`). Offsets get slow and skip rows when data changes underneath.
- **ETags for safe updates**: return `ETag`; clients send `If-Match` when updating; you answer `412 Precondition Failed` if someone else changed it first. Two restaurant managers editing the same menu no longer overwrite each other.
- **Idempotency keys** on unsafe operations: `Idempotency-Key` on `POST /orders` ([Chapter 5](#services-resilience)).
- **One error format**: Problem Details (`application/problem+json`), supported out of the box in ASP.NET Core.
- **Contract-first with OpenAPI**: write or generate the spec, review it like code, lint it in CI, and import it into API Management.

**In plain English:** once someone else's code depends on your API, you no longer own its shape alone. You can add, but you can't take away or change meaning without warning.

**The everyday analogy:** a railway timetable. Adding a new train upsets nobody. Moving the 8:15 to 8:05 without notice strands everyone who planned their morning around it. A deprecation notice is the poster on the platform six months in advance.

> **Boundary check:** "adding is safe" assumes clients are **tolerant readers** that ignore what they don't understand. A client that fails on unknown fields, or a strict schema validator in a partner's integration, turns your safe change into a breaking one. Test with real old clients, not just the spec.

**Edge cases and exceptions:**

- **New enum values.** Adding `"scheduled"` to an order status looks additive, but an old app with a `switch` and no default case may crash. Treat new values in closed lists as potentially breaking, and tell clients to handle "unknown".
- **Sunset day arrives and a big partner is still calling v1.** Don't switch it off silently. Use the per-version analytics to find them weeks earlier; agree a short, written extension if you must.
- **Behaviour changes with no shape change.** Same field, new meaning (rupees to paise) is the most dangerous break, because no schema check notices. New meaning, new field name.

> **Mini-challenge:** the Catalog team wants to fix the rounding bug without a v2. They propose adding `priceMinor` alongside `price`, and keeping `price` exactly as before. Is that breaking, and is it enough?
>
> <details><summary>Answer</summary>
>
> It isn't breaking: old apps keep reading `price`, new apps read `priceMinor`. It's the expand step of expand-and-contract applied to an API. It's enough for now; `price` can be removed later in a real v2, once analytics show the old apps are gone. A version is only needed when you must remove or change something.
>
> </details>

### Service discovery: how does Ordering find Catalog?

In the monolith, Ordering found Catalog by calling a method. Now Catalog runs as five instances that come and go as they scale, restart and redeploy. How does a caller find a healthy one?

| Style | How it works | Example | Pros | Cons |
|---|---|---|---|---|
| **Client-side discovery** | Caller asks a registry for instances, then load-balances itself | Consul, Eureka, Aspire's resolver | Smart client-side balancing | Every client needs the library |
| **Server-side discovery** | Caller uses a stable name; the platform routes to a healthy instance | Kubernetes Services, Container Apps ingress, a load balancer | Callers stay simple | One more hop |
| **DNS** | A name resolves to a stable virtual address | `catalog.internal` | Universal | DNS caching and TTLs can delay changes |
| **Sidecar / mesh** | A local proxy next to each service handles discovery, retries and mTLS | Dapr, Istio | Language-neutral, adds security | More moving parts |

> **Aha!** On a modern Azure platform you rarely build discovery yourself. **The platform *is* the registry.** Your job is to use stable names and let Container Apps or Kubernetes do the rest.

**The everyday analogy:** client-side discovery is everyone keeping their own phone book and choosing which branch to ring. Server-side discovery is ringing one switchboard number and being put through to whoever's free. Switchboards are simpler for callers, which is why platforms provide them.

**Worked example.** Ordering calls `http://catalog/api/v2/menus/42` on Container Apps. The environment's DNS resolves `catalog` to the internal ingress; the ingress picks a healthy replica of the active revision; Catalog scales from 4 to 9 replicas during the dinner rush, and Ordering never notices.

> **Boundary check:** platform discovery finds a **live** instance, not a **correct** one. If a broken revision is getting traffic, discovery happily sends you to it. Health checks and deployment strategy ([Chapter 9](#services-deployments)) still matter.

**Edge cases and exceptions:**

- **Long-lived `HttpClient` connections and DNS.** A connection pool can keep talking to an old address long after DNS changed. Use `IHttpClientFactory`, or set `PooledConnectionLifetime` on `SocketsHttpHandler`, so connections are recycled.
- **Crossing environments.** Short names only work inside one Container Apps environment or cluster. Across them you need a full internal hostname and private DNS.

## Monolith vs microservices

| Concern | In the monolith | With microservices and no gateway | With a gateway, BFFs and platform discovery |
|---|---|---|---|
| **Entry point** | One app, one URL | Many public endpoints | One public edge, internal services hidden |
| **Auth** | One middleware in one app | Re-implemented in every service, inconsistently | Validated at the edge **and** in each service with shared, standard libraries |
| **Rate limiting** | One middleware | Per service, or nowhere | Edge plus gateway plus service, each for its own purpose |
| **Client calls per screen** | One server-rendered page or one API | Many (the 9-call home screen) | One per screen via the BFF |
| **Versioning** | The whole app ships together; server-rendered pages never "break" a client | Each service breaks clients independently | Versions managed and observed at the gateway |
| **Finding a component** | Method call | Hard-coded URLs in config files | Platform DNS, Container Apps names, Kubernetes Services |
| **TLS certificates** | One | One per public service | One at the edge (plus internal encryption) |
| **Blast radius of a security bug** | The whole app | Varies by service; hard to audit | Smaller surface; consistent policy; easier audits |

> **Aha!** The monolith never had a "nine front doors" problem because it only *had* one door. Splitting into services **multiplied the doors**. The gateway puts the single door back, without putting the single codebase back.

> **Boundary check:** the gateway gives back the monolith's **single entrance**, not its **single version**. Behind the door, services still deploy independently and still disagree about versions, which is why versioning and per-hop validation stay on the list.

## The Azure solution

### SwiftBite's new edge

```mermaid
flowchart TB
  subgraph CLIENTS["Clients"]
    MOB["Mobile app"]
    WEB["Web app"]
    PART["Partner systems"]
  end
  CLIENTS --> FD["Azure Front Door Premium<br/>global entry, CDN cache, WAF, bot protection"]
  FD -->|"Private Link"| APIM["API Management<br/>internal, zone-redundant<br/>JWT checks, rate limits, versions, products"]
  subgraph ACA["Container Apps environment, internal only"]
    MBFF["Mobile BFF"]
    WBFF["Web BFF"]
    CAT["Catalog"]
    ORD["Ordering"]
    PRO["Promotions"]
    DEL["Delivery"]
  end
  APIM --> MBFF
  APIM --> WBFF
  APIM -->|"Partner API product"| CAT
  MBFF --> CAT
  MBFF --> ORD
  MBFF --> PRO
  MBFF --> DEL
```

What each layer does:
1. **Front Door Premium** is the only thing on the public internet. It terminates TLS close to users, caches public content, runs the **WAF** (managed rule sets, bot protection, rate-limit rules) and connects to APIM over **Private Link**.
2. **API Management** runs in internal mode. It validates tokens, applies per-user and per-partner limits, manages versions and products, and adds correlation headers.
3. **BFFs** shape and aggregate. They're thin, and owned by frontend teams.
4. **Services** sit behind internal-only ingress. Each still validates tokens.

> **Aha!** After the change, `GET /menus` scraping is blocked at the Front Door edge by bot protection and rate rules. **Catalog never sees it.** Catalog's instance count during the next scraping attempt stays at its normal 4.

**Edge cases and exceptions:**

- **Locking the origin.** If APIM can be reached by anyone who finds its address, the scraper simply goes round Front Door. Keep APIM private (Private Link), and also check the `X-Azure-FDID` header for your own Front Door profile ID, so another Front Door customer can't proxy to you. Compare [The checkout route: Front Door lock, header canary, weights](#k8s-ingress-gateway/h-4-the-checkout-route-front-door-lock-header-canary-weights).
- **Edge caching of personalised data.** Front Door caches by URL and the rules you set. A personalised response cached at the edge leaks just like the APIM war story below. Cache only public routes at the edge.

> **Mini-challenge:** a month later the scraper is back, now with a valid customer account and token, staying under 20 calls per 10 seconds. Which layer catches it?
>
> <details><summary>Answer</summary>
>
> Probably none of the rate limits: it's an authenticated user within fair use. Bot protection may flag the pattern; otherwise you need behaviour-based detection (one account reading thousands of menus a day) and a daily quota per user on menu reads. Rate limits stop floods, not patient scrapers.
>
> </details>

### Azure Front Door and its cousins

Several Azure services "sit in front" of your apps. They are not interchangeable.

| | **Azure Front Door** (Standard/Premium) | **Application Gateway** (v2) | **Application Gateway for Containers** | **Traffic Manager** | **Azure Load Balancer** |
|---|---|---|---|---|---|
| **Scope** | Global, at Microsoft's edge | Regional, inside your VNet | Regional, for AKS | Global, DNS only | Regional |
| **Layer** | 7 (HTTP/S) | 7 (HTTP/S) | 7 (HTTP/S) | DNS (any protocol) | 4 (TCP/UDP) |
| **Is it a proxy?** | Yes, a global edge proxy; DNS steers each user to a nearby point of presence | Yes | Yes | No, it only answers DNS | Yes, packet-level |
| **WAF** | Yes (managed rule sets and bot protection on Premium) | Yes (WAF_v2) | Yes (check current WAF support) | No | No |
| **Caching / CDN** | Yes | No | No | No | No |
| **Multi-region failover** | Built in, fast | No (one region) | No | Yes, but limited by DNS caching | No |
| **Private origins** | Private Link (Premium) | Inside your VNet | Inside your VNet | N/A | Inside your VNet |
| **Best for** | Public, global web apps and APIs | Regional apps needing a VNet-based L7 entry | Kubernetes ingress with the Gateway API, traffic splitting | Non-HTTP global failover | Raw TCP/UDP |

**How to choose:** public HTTP traffic from many places → **Front Door**. A regional, private, VNet-only HTTP entry → **Application Gateway**. Kubernetes-native ingress → **Application Gateway for Containers**. Non-HTTP global failover → **Traffic Manager**.

The same choice as a decision tree:

```mermaid
flowchart TB
  q1{"Is the traffic HTTP or HTTPS?"}
  q1 -->|"no"| q2{"Global failover<br/>across regions?"}
  q2 -->|"yes"| tm["Traffic Manager<br/>answers DNS only"]
  q2 -->|"no"| lb["Azure Load Balancer<br/>raw TCP or UDP"]
  q1 -->|"yes"| q3{"Public users<br/>in many places?"}
  q3 -->|"yes"| fd["Azure Front Door<br/>global edge, WAF, caching"]
  q3 -->|"no, regional and private"| q4{"Kubernetes-native ingress?"}
  q4 -->|"yes"| agc["Application Gateway for Containers"]
  q4 -->|"no"| agw["Application Gateway<br/>VNet-based L7 entry"]
```

> **Watch out!** **Azure Front Door (classic) retires on 31 March 2027.** New work should use Standard or Premium; existing classic profiles need a migration plan.

**Edge cases and exceptions:**

- **Front Door plus Application Gateway.** Valid when you need a regional, VNet-level entry behind the global edge, but you now have two WAFs. Decide which one enforces which rules, or you'll debug blocks twice.
- **Traffic Manager and DNS caching.** Failover takes as long as clients and resolvers cache the old answer. Set a low TTL, and remember some clients ignore it.
- **Long-lived connections.** WebSockets for live tracking work through Front Door, but check timeouts and limits for your tier before relying on them for the rider app.

A shape-only Bicep sketch of SwiftBite's WAF policy (check property names and rule-set versions against the current API before using):

```bicep
resource wafPolicy 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name: 'swiftbiteEdgeWaf'
  location: 'global'
  sku: { name: 'Premium_AzureFrontDoor' }
  properties: {
    policySettings: {
      enabledState: 'Enabled'
      mode: 'Prevention'
    }
    customRules: {
      rules: [
        {
          name: 'menuRateLimit'
          priority: 10
          ruleType: 'RateLimitRule'
          rateLimitDurationInMinutes: 1
          rateLimitThreshold: 600            // per client IP per minute: loose on purpose (shared NAT)
          matchConditions: [
            {
              matchVariable: 'RequestUri'
              operator: 'Contains'
              matchValue: [ '/menus' ]
            }
          ]
          action: 'Block'
        }
      ]
    }
    managedRules: {
      managedRuleSets: [
        { ruleSetType: 'Microsoft_DefaultRuleSet', ruleSetVersion: '2.1', ruleSetAction: 'Block' }
        { ruleSetType: 'Microsoft_BotManagerRuleSet', ruleSetVersion: '1.1' }
      ]
    }
  }
}
```

### Azure API Management: the reception desk

API Management (APIM) has three parts:
- **The gateway** (data plane): receives calls, applies policies, forwards to backends.
- **The management plane**: where APIs, products, policies and users are defined (in the portal, or better, as code).
- **The developer portal**: a generated, customisable website where partners read docs, try APIs and get keys.

Core concepts:

| Concept | Meaning | SwiftBite example |
|---|---|---|
| **API** | A set of operations with a backend | "Menus API v2" |
| **Operation** | One method + path | `GET /menus/{restaurantId}` |
| **Product** | A bundle of APIs with terms, quotas and approval rules | "Partner Starter", "Partner Enterprise" |
| **Subscription** | A key that grants access to a product | Spice Route Kitchen's partner key |
| **Policy** | XML rules run on the request and response, at global, product, API or operation scope | JWT validation, rate limits, caching |
| **Named value** | A shared setting (can reference Key Vault) | Tenant ID, backend URLs |
| **Backend** | A configured target, with circuit-breaker and load-balancing options | The Mobile BFF Container App |

#### Choosing a tier

APIM tiers differ a lot in networking, scale and price. Feature sets change, so **always check the current feature matrix** before deciding.

| Tier family | Typical shape | Good for | Watch out |
|---|---|---|---|
| **Consumption** | Serverless, billed per call, scales automatically | Low or spiky traffic, simple public APIs | Fewer features; limited networking; cold starts |
| **Developer** | Single unit, no SLA | Dev and test, trying features | **Never for production** |
| **Basic / Standard (classic)** | Fixed units | Small production workloads | Limited networking options; slower provisioning and scaling |
| **Premium (classic)** | Multiple units, multi-region deployment, VNet injection, availability zones, self-hosted gateway | Large, private, global production | Highest cost |
| **v2 tiers (Basic v2, Standard v2, Premium v2)** | Newer platform, faster provisioning and scaling; networking features vary by tier | Most new production deployments | Check VNet integration vs injection, multi-region and self-hosted gateway support per tier |

SwiftBite runs a **zone-redundant tier with private networking** in production, chosen after checking the matrix for private endpoint inbound, VNet access to backends and zone redundancy. Dev uses the Developer tier.

#### Policies: the rules at the desk

The **Orders API** for the mobile app: validate the customer's token, limit each customer fairly, and make sure every call carries a correlation ID ([Chapter 4](#services-observability)).

```xml
<!-- Orders API, API scope — shape only; check against the current policy reference -->
<policies>
  <inbound>
    <base />
    <!-- 1. Who are you? Validate the Entra External ID token -->
    <validate-jwt header-name="Authorization" failed-validation-httpcode="401"
                  failed-validation-error-message="Unauthorized" require-scheme="Bearer">
      <openid-config url="https://{{ciam-tenant-subdomain}}.ciamlogin.com/{{ciam-tenant-id}}/v2.0/.well-known/openid-configuration" />
      <audiences>
        <audience>api://swiftbite-mobile-bff</audience>
      </audiences>
      <required-claims>
        <claim name="scp" match="any" separator=" ">
          <value>orders.write</value>
          <value>orders.read</value>
        </claim>
      </required-claims>
    </validate-jwt>

    <!-- 2. Fair use: 20 calls per 10 seconds per customer (keyed by the token subject, not the IP) -->
    <rate-limit-by-key calls="20" renewal-period="10"
        counter-key="@(context.Request.Headers.GetValueOrDefault("Authorization","").Split(' ').Last().AsJwt()?.Subject ?? context.Request.IpAddress)"
        increment-condition="@(context.Response.StatusCode < 500)" />

    <!-- 3. Correlation: keep the caller's ID if present, otherwise create one -->
    <set-header name="x-correlation-id" exists-action="skip">
      <value>@(context.RequestId.ToString())</value>
    </set-header>
  </inbound>
  <backend>
    <base />
  </backend>
  <outbound>
    <base />
    <set-header name="x-correlation-id" exists-action="override">
      <value>@(context.Request.Headers.GetValueOrDefault("x-correlation-id", context.RequestId.ToString()))</value>
    </set-header>
  </outbound>
  <on-error>
    <base />
  </on-error>
</policies>
```

The **public Menus API**: anonymous, so cache aggressively and limit by IP. The **Partner product** adds a daily quota per subscription.

```xml
<!-- Menus API v2, GET operations — public, cacheable -->
<policies>
  <inbound>
    <base />
    <rate-limit-by-key calls="300" renewal-period="60" counter-key="@(context.Request.IpAddress)" />
    <cache-lookup vary-by-developer="false" vary-by-developer-groups="false" downstream-caching-type="public">
      <vary-by-query-parameter>city</vary-by-query-parameter>
      <vary-by-query-parameter>lang</vary-by-query-parameter>
    </cache-lookup>
  </inbound>
  <backend><base /></backend>
  <outbound>
    <base />
    <cache-store duration="60" />
  </outbound>
  <on-error><base /></on-error>
</policies>

<!-- "Partner Starter" product scope: a daily quota per partner subscription -->
<policies>
  <inbound>
    <base />
    <quota-by-key calls="50000" renewal-period="86400" counter-key="@(context.Subscription.Id)" />
    <rate-limit-by-key calls="50" renewal-period="1" counter-key="@(context.Subscription.Id)" />
  </inbound>
  <backend><base /></backend>
  <outbound><base /></outbound>
  <on-error><base /></on-error>
</policies>
```

> **Watch out!** **Never cache an authenticated response without varying by user.** `cache-lookup` on `GET /orders/history` with no per-user key would happily serve Ananya's order history to the next customer. SwiftBite only caches anonymous, public reads.

> **Try this yourself:** In an APIM Developer-tier instance, import any OpenAPI file, add the `rate-limit-by-key` policy above with `calls="3" renewal-period="10"`, and call it five times quickly from the built-in test console. Look at the `429` response and its `Retry-After` header.

APIM also has a **`validate-azure-ad-token`** policy, a simpler option when the issuer is a Microsoft Entra tenant. Either way, the gateway check is a **first line of defence, not the only one**.

**In plain English:** APIM is the reception desk's rule book plus the guest register: policies say what happens to each call, products and subscriptions say who may call what, and analytics record it all.

**Edge cases and exceptions:**

- **Forgetting `<base />`.** Policies at API scope inherit from product and global scope only through `<base />`. Delete it, and the global JWT check or correlation header quietly stops running for that API.
- **`rate-limit-by-key` vs `quota-by-key`.** Rate limits smooth short bursts; quotas cap totals over long periods (a day, a month). A partner can be under its rate limit all day and still exhaust its quota.
- **Policy expressions fail at runtime.** `.AsJwt()` on a malformed header returns null, and a careless expression throws a `500`. Write defensively, as the `?? context.Request.IpAddress` fallback above does.

> **Mini-challenge:** someone tidies the Orders API policy and removes `<base />` from `<inbound>`, because "the API-level policy already validates the JWT". What else stops running?
>
> <details><summary>Answer</summary>
>
> Everything defined at the product and global scopes for inbound requests: for example a global IP filter, a product-level quota, or a correlation header set globally. The API still validates tokens, so tests pass, but partners suddenly have no quota. Keep `<base />` and add a CI lint that fails when it's missing.
>
> </details>

#### Revisions vs versions

| | **Revision** | **Version** |
|---|---|---|
| **For** | Non-breaking changes: a new policy, a new optional field, a bug fix | Breaking changes |
| **Callers see it?** | No; same URL. Test a revision with `;rev=3` before making it current | Yes; a different path, header or query value |
| **Rollback** | Make the previous revision current again | Keep the old version running |
| **SwiftBite example** | Add caching to Menus v2 | Menus v1 (`price`) vs v2 (`priceMinor`) |

With versions, the `priceMinor` change would have been **v2**, while the 12% of customers on old apps kept calling **v1** until they updated. That's exactly what SwiftBite does now.

#### Other APIM features worth knowing

- **Self-hosted gateway:** run the APIM gateway as a container in your own Kubernetes or on-premises, managed from Azure (available on specific tiers; check).
- **Backends with circuit breakers and load balancing:** APIM can trip a circuit and spread calls across backend pools.
- **APIOps:** keep API definitions and policies in Git and deploy them through CI/CD, so teams can own their APIs without clicking in the portal.
- **AI gateway capabilities:** token-based limits and metrics for model endpoints, load balancing across model deployments, and semantic caching. SwiftBite uses these later for its support copilot (see the [Azure AI Playbook](#azure-production)).

### The Mobile BFF in code: YARP plus aggregation

**YARP** (Yet Another Reverse Proxy) is Microsoft's open-source reverse-proxy library for ASP.NET Core. The Mobile BFF uses it to **pass through** simple routes, and plain minimal-API endpoints to **aggregate** the home screen. All code is **shape only — check names against the package version you install**.

```jsonc
// appsettings.json (Mobile BFF)
{
  "ReverseProxy": {
    "Routes": {
      "menus": {
        "ClusterId": "catalog",
        "Match": { "Path": "/mobile/menus/{**rest}" },
        "Transforms": [ { "PathPattern": "/api/v2/menus/{**rest}" } ]
      },
      "orders": {
        "ClusterId": "ordering",
        "Match": { "Path": "/mobile/orders/{**rest}" },
        "Transforms": [ { "PathPattern": "/api/v1/orders/{**rest}" } ]
      }
    },
    "Clusters": {
      "catalog":  { "Destinations": { "d1": { "Address": "https+http://catalog" } } },
      "ordering": { "Destinations": { "d1": { "Address": "https+http://ordering" } } }
    }
  }
}
```

```csharp
// Program.cs (Mobile BFF)
builder.Services.AddServiceDiscovery();                       // resolves "https+http://catalog"
builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"))
    .AddServiceDiscoveryDestinationResolver();

// Typed clients for aggregation, each with the standard resilience pipeline (Chapter 5)
builder.Services.AddHttpClient<CatalogClient>(c => c.BaseAddress = new("https+http://catalog"))
    .AddServiceDiscovery().AddStandardResilienceHandler();
builder.Services.AddHttpClient<PromotionsClient>(c => c.BaseAddress = new("https+http://promotions"))
    .AddServiceDiscovery().AddStandardResilienceHandler();
builder.Services.AddHttpClient<OrderingClient>(c => c.BaseAddress = new("https+http://ordering"))
    .AddServiceDiscovery().AddStandardResilienceHandler()
    .AddHttpMessageHandler(sp => new ManagedIdentityTokenHandler(
        sp.GetRequiredService<TokenCredential>(), "api://swiftbite-ordering/.default"));

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();
app.MapReverseProxy();

// One call for the whole home screen: 9 round trips from the phone become 1
app.MapGet("/mobile/home", async (
    ClaimsPrincipal user, CatalogClient catalog, PromotionsClient promos,
    OrderingClient ordering, ILogger<Program> log, CancellationToken ct) =>
{
    var customerId = user.FindFirstValue("oid")!;
    var city       = user.FindFirstValue("city") ?? "Lakeview";

    // Fire in parallel; optional parts degrade gracefully instead of failing the screen
    var restaurants = catalog.GetNearbyAsync(city, ct);                                    // critical
    var banners     = OrDefault(promos.GetBannersAsync(city, ct), Array.Empty<Banner>(), log, "banners");
    var active      = OrDefault(ordering.GetActiveOrderAsync(customerId, ct), (ActiveOrder?)null, log, "activeOrder");

    await Task.WhenAll(restaurants, banners, active);
    return Results.Ok(new HomeScreen(restaurants.Result, banners.Result, active.Result));
})
.RequireAuthorization("customer")
.RequireRateLimiting("per-user");

static async Task<T> OrDefault<T>(Task<T> task, T fallback, ILogger log, string part)
{
    try { return await task; }
    catch (Exception ex)
    {
        log.LogWarning(ex, "Home screen part {Part} unavailable; using fallback", part);
        return fallback;
    }
}
```

> **Aha!** Notice the **graceful degradation**. If Promotions is down, the home screen shows no banners, and nobody notices. If Catalog is down, the screen genuinely can't work, so that call is allowed to fail the request. **Decide per field which parts are critical.** The new home screen loads in **1.1 seconds on 4G**.

> **Mini-challenge:** Promotions isn't down, it's **slow**: every banner call takes 8 seconds before succeeding. What does the home screen do, and how would you fix it?
>
> <details><summary>Answer</summary>
>
> `OrDefault` only catches failures, so `Task.WhenAll` waits the full 8 seconds and the screen is as slow as its slowest optional part. Give optional parts their own short timeout (a linked `CancellationTokenSource` with, say, 300 ms) and fall back when it fires. Optional data should cost the screen at most its budget, never more.
>
> </details>

Here's one `/mobile/home` call on a bad day for Promotions:

```mermaid
sequenceDiagram
  participant App as Mobile app
  participant BFF as Mobile BFF
  participant Cat as Catalog
  participant Pro as Promotions
  participant Ord as Ordering
  App->>BFF: GET /mobile/home, one round trip
  Note over BFF,Ord: All three calls fire in parallel
  BFF->>Cat: Nearby restaurants
  BFF->>Pro: Banners
  BFF->>Ord: Active order
  Cat-->>BFF: Restaurants, the critical part
  Pro--xBFF: Error, Promotions is down
  BFF->>BFF: Log a warning, use an empty banner list
  Ord-->>BFF: Active order, or none
  BFF-->>App: One home screen, 1.1 seconds on 4G
```

### Rate limiting inside a service

The gateway handles fair use. Inside the service, ASP.NET Core's built-in rate limiter protects **scarce resources**:

```csharp
using System.Threading.RateLimiting;

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    // Token bucket per user: bursts of 20, refilling 10 per second
    options.AddPolicy("per-user", ctx =>
        RateLimitPartition.GetTokenBucketLimiter(
            partitionKey: ctx.User.FindFirst("oid")?.Value
                          ?? ctx.Connection.RemoteIpAddress?.ToString() ?? "anonymous",
            factory: _ => new TokenBucketRateLimiterOptions
            {
                TokenLimit          = 20,
                TokensPerPeriod     = 10,
                ReplenishmentPeriod = TimeSpan.FromSeconds(1),
                QueueLimit          = 0,
                AutoReplenishment   = true
            }));

    // Concurrency cap for checkout: protects DB connections and Payments
    options.AddConcurrencyLimiter("checkout", o =>
    {
        o.PermitLimit          = 200;
        o.QueueLimit           = 50;
        o.QueueProcessingOrder = QueueProcessingOrder.OldestFirst;
    });

    options.OnRejected = (context, _) =>
    {
        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
            context.HttpContext.Response.Headers.RetryAfter = ((int)retryAfter.TotalSeconds).ToString();
        return ValueTask.CompletedTask;
    };
});

app.UseRateLimiter();
app.MapPost("/orders", PlaceOrder).RequireRateLimiting("checkout");
```

> **Watch out!** This limiter lives **in memory, per instance**. With 10 instances, the real limit is 10 times the number you wrote. For a true global limit per user or partner, do it at the **gateway** (APIM keeps shared counters) or in a shared store such as Redis.

### Tokens in every service

Every SwiftBite service uses the same standard setup with **Microsoft.Identity.Web**, so nobody hand-writes JWT validation again (goodbye, `ValidateLifetime = false`):

```csharp
// Ordering service — shape only
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));   // issuer, audience, tenant

builder.Services.AddAuthorization(options =>
{
    // Only callers granted this app role (e.g. the Mobile BFF's managed identity) may act for customers
    options.AddPolicy("bff-for-customer", p => p.RequireRole("Orders.ReadWrite.ForCustomer"));
});

app.MapGet("/api/v1/orders/{orderId}", async (string orderId, [FromHeader(Name = "x-customer-id")] string customerId,
        OrdersDb db, CancellationToken ct) =>
    {
        var order = await db.Orders.FindAsync([orderId], ct);
        // Trusted subsystem still checks ownership: the BFF can't read someone else's order by mistake
        return order is null || order.CustomerId != customerId ? Results.NotFound() : Results.Ok(order);
    })
    .RequireAuthorization("bff-for-customer");
```

And the calling side gets a token for its **managed identity**, with no secrets anywhere:

```csharp
public sealed class ManagedIdentityTokenHandler(TokenCredential credential, string scope) : DelegatingHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        // Azure.Identity caches tokens and refreshes them before expiry; check this for your version
        AccessToken token = await credential.GetTokenAsync(new TokenRequestContext([scope]), ct);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token.Token);
        return await base.SendAsync(request, ct);
    }
}
```

> **Mini-challenge:** Write an integration test that calls a SwiftBite service with (a) no token, (b) an expired token, (c) a token for the wrong audience and (d) a valid token without the required role. You should get `401`, `401`, `401` and `403`. Run it in CI for **every** service. That test would have caught the Promotions bug two years earlier.

### API versioning in ASP.NET Core

```csharp
// Asp.Versioning.Http — shape only
builder.Services.AddApiVersioning(o =>
{
    o.DefaultApiVersion = new ApiVersion(1);
    o.ReportApiVersions = true;                          // adds api-supported-versions headers
    o.ApiVersionReader  = new UrlSegmentApiVersionReader();
});

var menus = app.NewVersionedApi("Menus");

menus.MapGroup("/api/v{version:apiVersion}/menus").HasApiVersion(1)
     .MapGet("/{restaurantId}", GetMenuV1);              // returns "price" (old shape), deprecated

menus.MapGroup("/api/v{version:apiVersion}/menus").HasApiVersion(2)
     .MapGet("/{restaurantId}", GetMenuV2);              // returns "priceMinor"
```

The service supports both versions in code; APIM exposes them as **Menus v1** and **Menus v2**; gateway analytics show how many calls still hit v1, and the deprecation date is in the response headers.

### Service discovery on each Azure platform

| Platform | How a caller finds a service | SwiftBite note |
|---|---|---|
| **Azure Container Apps** | Apps in the same environment call each other by **app name** (for example `http://catalog`) or internal FQDN; the built-in ingress load-balances across replicas and revisions | SwiftBite's default: nothing to build |
| **AKS** | A Kubernetes **Service** gives a stable virtual IP and DNS name via CoreDNS: `catalog.catalog.svc.cluster.local` | Used by Delivery's dispatch engine on AKS ([Chapter 8](#services-compute)) |
| **Dapr** (on Container Apps or AKS) | Call by **app ID** through the sidecar: `http://localhost:3500/v1.0/invoke/catalog/method/menus/42`, with built-in retries and mTLS | Optional; handy for polyglot teams |
| **App Service / Functions** | No built-in registry. Use stable hostnames or custom domains, **private endpoints with private DNS**, and keep URLs in **App Configuration** | Partner Portal on App Service calls APIM's internal hostname |
| **Aspire (development)** | The AppHost wires services together; clients use logical names like `https+http://catalog`, resolved from configuration | Every developer runs the whole system locally with one command |

```csharp
// Aspire AppHost (local development) — shape only
var builder = DistributedApplication.CreateBuilder(args);

var catalog  = builder.AddProject<Projects.SwiftBite_Catalog>("catalog");
var ordering = builder.AddProject<Projects.SwiftBite_Ordering>("ordering").WithReference(catalog);
builder.AddProject<Projects.SwiftBite_MobileBff>("mobile-bff")
       .WithReference(catalog)
       .WithReference(ordering);

builder.Build().Run();
```

### Do you need a service mesh?

A **service mesh** (on AKS, the **Istio-based service mesh add-on**) puts a proxy next to every pod to handle mTLS, retries, timeouts, traffic splitting and telemetry, without code changes.

| Worth it when… | Not worth it when… |
|---|---|
| Dozens of services on AKS, many languages | A handful of services, mostly .NET with shared libraries |
| Security requires mTLS and fine-grained service-to-service policy everywhere | Container Apps already gives you ingress, traffic splitting and Dapr |
| You need canary traffic shifting inside the cluster without changing apps | Your team can't afford another component to upgrade and debug |
| You have a platform team to own it | Nobody wants to be on call for the mesh |

SwiftBite runs a mesh **only on the AKS cluster** for Delivery's dispatch engine, where mTLS between its many small pods is required. Everything on Container Apps does without.

> **Boundary check:** a mesh moves retries, timeouts and mTLS out of code, but it doesn't remove the need to **choose** them well. A mesh retrying non-idempotent `POST`s is just as dangerous as code doing it, and now it's in YAML nobody on the service team reads.

### Pros, cons and trade-offs

| Choice | Pros | Cons | Use when |
|---|---|---|---|
| **No gateway, clients call services** | Fewest components | Exposed services, duplicated auth, chatty clients, painful versioning | Almost never beyond a prototype |
| **Front Door only** | Global edge, WAF, caching | No per-user quotas, products or API lifecycle | Public websites and simple APIs |
| **API Management** | Policies, products, versions, developer portal, analytics | Cost, another hop, risk of a central bottleneck | Many APIs, partners, governance needs |
| **Front Door + APIM** | Defence in depth; global plus API control | Two layers to configure and pay for | Public, global, partner-facing platforms (SwiftBite) |
| **BFF per client** | Client-optimised APIs, team autonomy | More deployables; risk of duplicated logic | Distinct client experiences |
| **YARP in code** | Full .NET power, testable, cheap | You own scaling, security hardening and ops | BFFs, internal routing, custom logic |
| **Service mesh** | mTLS and traffic control without code changes | Complexity, resource overhead | Large AKS estates with strict security |

## Production war stories

> **Production war story: the cached order history.** *(Illustrative.)* A well-meaning engineer added `cache-lookup` to the whole Orders API to reduce load before a marketing campaign. For eleven minutes, some customers opening "My orders" saw **another customer's order history**. **Lesson:** cache only anonymous public reads at the gateway, vary authenticated caches by user explicitly, and treat gateway policy changes like code: reviewed, tested and deployed through CI.

> **Production war story: the carrier that got blocked.** *(Illustrative.)* A strict per-IP limit of 60 requests a minute went live at the edge. Within an hour, every SwiftBite user on one mobile network was getting `429` errors, because the carrier routes thousands of phones through a handful of public IP addresses. **Lesson:** per-IP limits at the edge must be generous and aimed at floods; real fairness limits belong at the gateway, keyed by user or subscription.

> **Production war story: the gateway that became the ESB.** *(Illustrative.)* Over a year, the Partner API's policies grew to 900 lines of XML: discount rules, partner-specific field mappings, even a loop that called two backends and merged results. Every partner change needed the platform team, deployments took a week, and nobody could test it locally. **Lesson:** policies are for cross-cutting concerns. The logic moved into a **Partner BFF** in C#, with unit tests, owned by the Partner team. The policy file went back to 40 lines.

## Interview corner

1. **"What's the difference between an API gateway and a BFF?"**
   A gateway is shared infrastructure for cross-cutting concerns (routing, auth, limits, caching). A BFF is a thin, client-specific backend owned by a frontend team that aggregates and shapes data. Many systems use both: gateway in front, BFFs behind. *(More in [Interview bank · Junior and mid-level](#services-interview-junior).)*
2. **"Front Door, Application Gateway or API Management?"**
   Front Door is the global HTTP edge with WAF and caching. Application Gateway is a regional, VNet-based L7 load balancer. API Management is the API layer: policies, products, versions, keys and a developer portal. Public global APIs often use Front Door in front of APIM.
3. **"How does a user's identity reach a service three hops deep?"**
   Pass-through (avoid), token exchange with On-Behalf-Of (strongest), or a trusted subsystem with service identities, app roles and ownership checks. Whatever you choose, validate tokens at every hop. *(Follow-ups in [Interview bank · Senior](#services-interview-senior).)*
4. **"Where should rate limiting live?"**
   In layers: loose per-IP flood protection at the edge, per-user and per-partner fairness at the gateway, concurrency protection inside services. Remember that in-memory limiters are per instance.
5. **"How would you roll out a breaking API change to millions of mobile users?"**
   Ship it as a new version alongside the old one, make the app use the new version, send deprecation and sunset headers, watch usage per version in gateway analytics, and retire the old one after an agreed window. *(Strategy questions in [Interview bank · Principal and architect](#services-interview-principal).)*

## Check your understanding

1. What are the three classic gateway patterns?

<details><summary>Answer</summary>

Gateway Routing, Gateway Aggregation and Gateway Offloading.

</details>

2. Why is a per-IP limit of 60 a minute at the edge dangerous?

<details><summary>Answer</summary>

Mobile carriers and offices put thousands of people behind one IP, so you block real customers. Keep per-IP limits loose; key fairness by user or subscription.

</details>

3. The gateway validates tokens. Why must Ordering validate them too?

<details><summary>Answer</summary>

Zero trust: a misconfigured route, an internal caller or a compromised component can reach Ordering without passing the gateway. Every hop proves itself, and only Ordering can check ownership.

</details>

4. You need to rename a response field used by old mobile apps. New version, or add a field?

<details><summary>Answer</summary>

Add the new field alongside the old one first. Remove the old one only in a new version, after analytics show old callers are gone.

</details>

5. An in-process limiter allows 100 requests a minute per user. Ordering runs 10 instances. What's the real limit?

<details><summary>Answer</summary>

Up to 1,000, because each instance counts separately. Global per-user limits belong at the gateway or in a shared store.

</details>

6. Public, global HTTP API, or a regional private one: Front Door or Application Gateway?

<details><summary>Answer</summary>

Front Door for public traffic from many places; Application Gateway for a regional, VNet-based entry.

</details>

## Key takeaways

- **One front door.** Clients talk to the edge and the gateway, never directly to internal services.
- Gateways do **routing, aggregation and offloading**. **Business logic stays in services.**
- Give each client experience a **thin BFF owned by its frontend team**.
- Use **Front Door** for the global edge (WAF, caching, bot protection), **API Management** for API policies, products and versions, and **Private Link** between them.
- **Rate limit in layers**, and key fairness limits by **user or subscription**, not IP.
- **Validate tokens at every hop.** Pick an identity propagation model (OBO or trusted subsystem) deliberately, and never pass tokens meant for someone else.
- An API is a **promise**: version breaking changes, publish deprecation dates, and watch usage before retiring anything.
- On Container Apps and AKS, **the platform is your service registry**. Use stable names; add a mesh only when its benefits outweigh its weight.

## Sources

- Azure Architecture Center: [API gateways in microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/design/gateway); Gateway Routing, Gateway Aggregation and Gateway Offloading patterns; [Backends for Frontends pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends); Rate Limiting pattern.
- Azure Architecture Center: [Load-balancing options](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/load-balancing-overview) (Front Door, Application Gateway, Traffic Manager, Load Balancer).
- Microsoft Learn: Azure API Management documentation — feature-based comparison of tiers, v2 tiers, policy reference (`validate-jwt`, `validate-azure-ad-token`, `rate-limit-by-key`, `quota-by-key`, `cache-lookup`, `cache-store`, `set-header`), revisions and versions, self-hosted gateway, developer portal, AI gateway capabilities.
- Microsoft Learn: Azure Front Door documentation — tiers, WAF on Front Door (managed rule sets, bot protection, rate-limit rules), Private Link origins; [Azure Front Door (classic) retirement FAQ](https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq).
- Microsoft Learn: Application Gateway for Containers overview.
- Microsoft Learn: YARP documentation; ASP.NET Core rate-limiting middleware; ASP.NET Core Problem Details; Asp.Versioning.
- Microsoft identity platform documentation: OAuth 2.0 and OpenID Connect, scopes and app roles, the On-Behalf-Of flow, managed identities; Microsoft.Identity.Web; Microsoft Entra External ID overview.
- Microsoft Learn: Azure Container Apps networking and service-to-service communication; Dapr service invocation; Istio-based service mesh add-on for AKS; .NET Aspire / Aspire service discovery.
- Sam Newman, "Backends For Frontends" (samnewman.io) and *Building Microservices* (2nd edition).
- Chris Richardson, microservices.io: API Gateway / Backends for Frontends, Client-side and Server-side Discovery patterns.
- IETF RFC 8594, The Sunset HTTP Header Field; the Deprecation HTTP header field specification.
