---
title: Chapter 7 · Gateways, APIs and service discovery
track: Services
date: 2026-12-01
summary: How SwiftBite went from nine front doors to one. It uses the API Gateway and Backend-for-Frontend patterns, Azure Front Door, API Management, rate limiting, token security, API versioning and service discovery.
---

Count the questions that one screen asks before it opens. Which restaurants are near? Which dishes are special today? Is there an offer? Is my order on its way, and when does it arrive? At SwiftBite you get to nine, and somebody on a train waits for all of them. After this chapter, you can build one front door for these questions on Azure, and change what's behind it without breaking anybody's app.

## Learning objectives

After reading this page, you'll be able to:

- Explain what an API gateway does
- Decide when a Backend for Frontend helps
- Set up Front Door and API Management
- Protect APIs with token checks, rate limits and versions
- Let services find each other

## In short

When you have many services, **client apps should not need to know about all of them**.

- An **API gateway** gives every client one front door. It handles routing, sign-in checks, rate limits, caching and versions. Then services can focus on business logic.
- A **Backend for Frontend (BFF)** gives each kind of client (mobile, web, partners) an API made for it.
- On Azure, **Front Door** protects the worldwide edge (entry point), and **API Management** runs the API layer.
- Inside the system, the hosting platform does **service discovery** (finding where each service is).

> **Related tracks:** [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration);
> [Azure Services Field Guide: Ch 2 · Core networking, load balancing and hybrid connectivity](#azs-networking);
> [Kubernetes and AKS: Ch 5 · Ingress, Gateway API and TLS](#k8s-ingress-gateway).

## Words you need

| Word | Simple meaning |
|---|---|
| Client | The app or system that calls your API |
| API gateway | One shared entrance in front of all services |
| BFF | A small backend made for one kind of client |
| Routing | Sending each request to the right service |
| Caching | Keeping a copy so you can answer faster |
| Rate limit | The most requests a caller may send in a set time |
| Authentication | Checking who you are |
| Authorisation | Checking what you may do |
| Token (JWT) | A signed pass that says who the caller is |
| Versioning | Keeping old and new forms of an API working together |
| WAF | A filter that blocks web attacks |
| Service discovery | Finding the address of a service |
| TLS | The encryption that protects HTTPS |

## The crisis

**SwiftBite now has 5 million users. On paper, the move to microservices is a success. Then four bad things happen in two weeks.**

It starts small. At 08:20 on a Monday, Anita is on a full train leaving Lakeview. She opens the SwiftBite app to order breakfast for a team meeting.

The loading circle spins and spins. A woman next to her has the same app open. She sighs and changes to a rival app.

Anita takes a screenshot of the loading circle and sends it to the architecture chat channel with one word: "Why?"

**Monday: the slow home screen.** The product team releases a new mobile home screen. To draw it, the app makes **nine separate calls**:

- Catalog (nearby restaurants) and Catalog again (featured dishes)
- Promotions (banners)
- Ordering (active order) and Ordering again (reorder suggestions)
- Customer Accounts (profile)
- Delivery (live arrival time)
- Notifications (unread count)
- Promotions again (loyalty points)

On fast Wi-Fi nobody notices. On 4G in the outer areas of Lakeview, the screen takes **6.4 seconds** to load. Every call needs its own TLS setup and its own trip across the network. The app-store rating falls from 4.6 to 4.1 in a week. Reviews say "slow" 300 times.

**Thursday 21:10: the scraper (a program that copies web data).** A rival price-comparison site starts copying SwiftBite's menus. It calls `GET /menus` **3,000 times a second** from hundreds of changing cloud IP addresses. The Catalog service has been open to the internet since [Chapter 2](#services-breaking-monolith).

It does its job and autoscales to 40 instances. Real customers get slow menus, and the next month's server bill has one more digit.

**The security review.** SwiftBite will soon launch a **Partner API**, so restaurant chains can update their menus automatically. A review before launch finds:
- **Eight services** each check login tokens with their own copied code, written in three slightly different ways.
- **Promotions accepts expired tokens.** Someone set `ValidateLifetime = false` while finding a bug two years ago and never changed it back.
- Delivery has `/admin/riders` open on the public internet. Its only "protection" is a header that the mobile app also sends.

**The breaking change.** The Catalog team renames a JSON field from `price` to `priceMinor` to fix a rounding bug. The change is sensible, but the API has no version. **12% of customers still use an old app version**, and their menu screen starts to crash.

In Friday's architecture review, Anita (Head of Engineering) shows a slide with one sentence:

> "We have **nine front doors**, and every one has a different lock."

Meera looks at it for a long time. Then she says: "Then we need **one front door**, and we need it before the partner launch."

Count the arrows that come from outside. Every client talks directly to the services, and each service guards its own door:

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

Some work belongs at the front door, and some work must never stand there.

### The hotel reception

> **Aha!** An API gateway is a **hotel reception desk**.

Think of a hotel with no reception. Guests walk around the building. They knock on the kitchen door for breakfast, the laundry door for towels and the manager's door to complain.

Every department checks your room key in its own way, and some do not check at all. Staff cannot move the laundry without telling every guest. That is SwiftBite's mobile app calling nine services directly.

Now add a reception desk:
- **Guests talk to one place.** Reception sends each request to the right department.
- **Your ID is checked once, properly**, at the entrance.
- **Rules are applied in one place**: no more than two extra towels a day, and the bar closes at midnight.
- **Departments can change rooms** and guests never need to know.

Very important guests also get a **personal concierge** (helper) who collects everything they need in one trip. That is the **Backend for Frontend**.

**In plain English:** a gateway is one shared entrance. It does the same routine checks for every service, so each service only does its own job.

"And if reception falls asleep?" asks Meera.

"Then no guest can reach any department," you say. "Every request passes through it. So each check adds a little delay, and a stop is a stop for everybody."

"So it must be as reliable as the most important service behind it," says Anita.

> **Boundary check:** a gateway hides how many services you have. It does not make them fewer or simpler. Nine services behind one door are still nine things to deploy, watch and keep compatible.

### What a gateway does

The Azure Architecture Center describes three classic gateway patterns, plus a few extra jobs:

| Responsibility | What it means | SwiftBite example |
|---|---|---|
| **Gateway Routing** | One public address. It sends each request to the right service by path, host or header. | `/menus/*` → Catalog, `/orders/*` → Ordering |
| **Gateway Aggregation** | Combine several backend calls into one response | Home screen: 9 calls become 1 |
| **Gateway Offloading** | Do shared work once, for all services | TLS, token checks, rate limits, CORS, compression, request size limits |
| **Caching** | Answer repeated public reads without calling the service | Menus cached for 60 seconds |
| **Transformation** | Small changes to headers or data | Add `x-correlation-id`; remove internal headers |
| **Observability** | One place to log, trace and measure every call | Request counts and latency per API and per client |
| **Versioning and lifecycle** | Run v1 and v2 side by side. Remove old versions safely. | `/v1/menus` and `/v2/menus` |
| **Productising** | Package APIs for partners with keys, limits and documents | The Partner API product |

**Worked example: one menu request after the change.** The old app calls `GET /v1/menus/42?city=Lakeview`:

1. **Offloading:** TLS ends at the edge. The WAF checks the request. A public menu needs no token.
2. **Caching:** someone asked for this Lakeview menu 20 seconds ago. So the saved copy goes straight back. Catalog never receives the call.
3. **Versioning and routing:** if there is no saved copy, `/v1/` goes to the Catalog operation that still returns `price`.
4. **Observability:** the call is counted for Menus v1. This tells the Catalog team how many old apps are left.

**Special cases:**

- **Every step has a cost.** Front Door, APIM and a BFF can each add a few milliseconds (illustrative). This is fine for a home screen. It is noticeable for an internal call that happens very often. Calls between your own services should not go out through the public gateway. For example, Ordering asks Catalog for a price directly, and not by way of Front Door.
- **Combining calls multiplies failure.** One response built from five calls fails if any important call fails. Decide which parts are optional, as the Mobile BFF does below.

### What a gateway must *not* do

> **Watch out!** A gateway full of business logic is the old **Enterprise Service Bus** (one central system with all the logic) with a new name. Every change must wait for one central team, and every outage starts there.

Common gateway mistakes:

| Anti-pattern | Why it hurts | Instead |
|---|---|---|
| **Business rules in gateway policies** ("if order total > X, apply discount") | Logic is hidden in XML, not tested, and nobody owns it | Keep business logic in services |
| **One central team owns every route change** | The gateway slows down 40 engineers | Share the work: teams own their API definitions and policies in Git. The platform team owns shared safety rules. |
| **One gateway API for every client type** | Endless `if (client == "mobile")` branches | One BFF per type of user experience |
| **Heavy combining and step control in policy code** | Slow, hard to debug, hard to test | Combine calls in a BFF written in normal code |
| **Gateway as a single point of failure** | Edge down = everything down | Availability zones, several units, several regions ([Chapter 11](#services-scale)) |
| **Gateway as the only security layer** | One wrong route setting exposes a service | Services still check tokens ("check at every step") |

> **Mini-challenge:** Promotions wants "free delivery on orders over a set amount, for Lakeview only, on Fridays". The quickest place to add it is an APIM policy on `POST /orders`. Should they do that?
>
> <details><summary>Answer</summary>
>
> No. It is a business rule. It changes, it needs tests, and it belongs to Promotions. In a policy it is hidden XML owned by the platform team. You cannot test it on your own machine, and people reading Ordering's code cannot see it. Put it in Promotions (or let Ordering ask Promotions for the delivery fee). Keep the gateway for shared concerns.
>
> </details>

### Backend for Frontend: a concierge for each kind of guest

A mobile app, a web app and a partner system want very different things:

| | Mobile app | Web app | Partner API |
|---|---|---|---|
| **Network** | Slow, unstable, costly | Fast | Server to server |
| **Wants** | Few calls, small responses | A lot of data, more detail per call | Contracts that do not change, bulk operations |
| **Changes** | With each app release. Old versions live for months. | Deploys every day | Very rarely. Contracts are promises. |
| **Sign-in** | Customer tokens (Entra External ID) | Customer tokens, or cookies through a BFF | Client credentials and subscription keys |

The **BFF pattern** (named by Sam Newman) gives each user experience its own small backend. The **team that builds that frontend owns it**:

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

> **Aha!** With a BFF, the mobile team can release the new home screen **without asking five backend teams for a new endpoint**. They combine, shape and cut down the data themselves, in their own deployable unit.

Rules that keep BFFs healthy:
- **Small.** Combine calls, shape data, cache for that client. No main business rules.
- **One per user experience, not one per screen.**
- **Owned by the frontend team.**
- **Not shared between clients.** If two BFFs need the same logic, it belongs in a service.

**In plain English:** a BFF is a small backend that speaks one client's language. So the client makes one call made exactly for its screen. It does not have to build the screen data itself.

But a concierge works for the guest. A BFF works for the **frontend team**, so it changes at their speed. If it starts to make decisions about orders or money, it has become a second Ordering service without anyone deciding this.

**Worked example: why 9 calls hurt and 1 does not.** On 4G, one trip from a phone and back might take 150 ms. A new TLS connection takes several more trips (illustrative). Some of the nine calls must happen one after another, because the app needs the city before it can ask for restaurants.

Together they make Monday's 6.4 seconds. From the BFF, inside Azure, the same calls take a few milliseconds each and run at the same time. The phone pays for **one** slow trip instead of nine.

> **Boundary check:** a BFF does not remove versioning. Old mobile apps call the BFF for months. So the Mobile BFF must now keep **its** contract stable. You moved the promise. You did not remove it.

**Special cases:**

- **The BFF starts to think.** Reorder suggestions start as two lists joined together. Then they get rules, then a database. When a BFF needs its own data, that logic should be a service.
- **One BFF per platform, or per experience?** iOS and Android usually share one Mobile BFF, because they show the same screens. A rider app is a different experience and gets its own.

> **Mini-challenge:** the Web team asks to reuse the Mobile BFF's `/mobile/home` endpoint "to save time". What goes wrong over the next six months?
>
> <details><summary>Answer</summary>
>
> The two teams now share one contract but need different things. The web wants more data. Mobile wants smaller responses. Every change needs both teams to agree. The BFF fills with `if (client == "web")` branches. This is exactly the "one API for every client" mistake. Give the web its own small BFF, and move logic that both need into a service.
>
> </details>

### Rate limiting: the nightclub bouncer

Rate limiting protects you from scrapers, scripts that run out of control, buggy clients that retry in a fast loop, and your own success. It is like a **guard at a club door**: only so many people inside at once, and only so many per minute.

| Algorithm | How it works | Pros | Cons | Good for |
|---|---|---|---|---|
| **Fixed window** | Counts requests in each clock period (for example 100 per minute, reset at :00) | Simple, cheap | Peaks at the edges: 100 at 12:00:59 plus 100 at 12:01:00 | Daily and monthly limits |
| **Sliding window** | Counts over the last N seconds, moving all the time | Smooth, fair | Needs a bit more memory and compute | Limits per user |
| **Token bucket** | A bucket refills at a steady speed. Each request uses one token. The bucket size allows short peaks. | Allows normal peaks but limits the average | Two numbers to tune | Apps that people use directly (most common) |
| **Concurrency limit** | Limits requests **running at the same time**, not per period | Protects limited resources (database connections, a slow service) | Does not limit the total number | Costly endpoints like checkout |

**Where should you limit?** In layers, like a club with a door, a coat room and a bar:

| Layer | Limit by | Protects against | Azure tool |
|---|---|---|---|
| **Edge** | IP address, country, bot signs | Floods, scrapers, simple attacks | Front Door WAF rate-limit rules, bot protection |
| **Gateway** | User, subscription key, partner, product | Fair use, limits per customer and per partner | APIM `rate-limit-by-key`, `quota-by-key` |
| **Service** | Requests at once, resource cost | Too much load on a database or a slow service | ASP.NET Core rate-limiting middleware |

Here is one checkout request passing the three layers. Each layer counts by a different key:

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

> **Watch out!** **Limiting only by IP address punishes innocent people.** Mobile networks put thousands of phones behind one shared public IP (carrier-grade NAT). Offices do the same. Limit by **user or subscription** where you know who the caller is. Keep IP limits generous, and only at the edge.

**In plain English:** rate limiting decides, for each caller, how much of your capacity they may use. So one greedy or broken caller cannot spoil it for everyone else. For example, 3,000 calls a second from a scraper must not make Geeta wait for her menu.

A guard sees each face. Your limiter only sees a **key** (an IP, a user ID in a token, a subscription). Thousands of people may share one key, or an attacker may change keys every second.

**Worked example: the edge of a fixed window.** A partner may make "100 calls per minute" on a fixed window. Their sync job sends 100 calls at 12:00:59 and 100 more at 12:01:00. Both groups are allowed.

So Catalog gets 200 calls in two seconds. A token bucket with 100 tokens, refilling at about 1.7 a second, would let the first 100 through and then only about 2 more. The average is the same, but the peak is very different.

> **Boundary check:** a rate limit protects **capacity**, not **correctness** or **security**. A scraper that stays under the limit still copies your data. A stolen token used slowly still works. Use limits together with bot protection and real authorisation. The algorithms in depth: [Part A: Rate limiting](#sd-resilience/h-part-a-rate-limiting).

**Special cases:**

- **Counts across many gateway units are not exact.** The units share their counts with a small delay, so a sudden peak can pass the limit slightly. Set limits with some spare room, and check the current docs for how your APIM tier counts.
- **Clients that retry a `429` at once** turn one rejection into a storm. Send `Retry-After`. Make SwiftBite's own apps follow it, with backoff and jitter.
- **Changing IPs.** The Thursday scraper used hundreds of cloud IPs, and each one stayed under any sensible limit per IP. Bot protection and limits per route catch what counting per IP cannot.

### Who are you, and what may you do? Security across services

There are two separate questions:
- **Authentication:** *who are you?* (Proving identity.)
- **Authorisation:** *what may you do?* (Checking permissions.)

A modern Azure system answers both with **OAuth 2.0 and OpenID Connect (OIDC)** tokens, usually JSON Web Tokens (JWTs). A token is like a **festival wristband**. You get it at the gate after an ID check. Its colour shows which areas you can enter. It has an end time printed on it.

The key ideas in plain English:

| Idea | Meaning | SwiftBite example |
|---|---|---|
| **Identity provider** | The system that checks IDs and gives out wristbands | **Microsoft Entra External ID** for customers and riders; **Microsoft Entra ID** for staff and service identities |
| **Audience (`aud`)** | Which API the wristband is for | `api://swiftbite-mobile-bff` |
| **Scopes (`scp`)** | What a *user* allowed an app to do for them (delegated) | `orders.read`, `orders.write` |
| **App roles (`roles`)** | What an *application* (or a user with a role) may do | `Orders.ReadWrite.ForCustomer` given to the Mobile BFF |
| **Expiry (`exp`)** | When the wristband stops working | Usually minutes to an hour |
| **Managed identity** | An identity that Azure manages for a service. No passwords to store. | The Mobile BFF calls Ordering as itself |

Staff can cut off a festival wristband at the gate. But you usually cannot cancel a JWT before it expires, because services check it on their own using the issuer's public keys. That is why access tokens live for a short time.

**Worked example: what Ordering learns from Geeta's token.** The customer token that reaches the Mobile BFF holds, in simple form:

| Claim (a fact in the token) | Value | What the BFF checks |
|---|---|---|
| `iss` | SwiftBite's External ID tenant | It comes from an identity provider that we trust |
| `aud` | `api://swiftbite-mobile-bff` | It is meant for **this** API, not another one |
| `scp` | `orders.read orders.write` | The app may act on her orders |
| `oid` | Geeta's object ID | Who she is |
| `exp` | 40 minutes from now | Still valid |

None of these claims says "ORD-7781 belongs to Geeta". Ordering must check that itself, against its own data.

> **Boundary check:** a valid token proves **who** is calling and what they **may do** in general. It does not prove that they may touch **this particular item**. Broken object-level authorisation (Geeta asks for Raju's order by guessing its ID) passes every token check. The service must check who owns the item.

**Special cases:**

- **Clock differences.** By default, checkers allow a few minutes of extra time on `exp` (.NET's JWT handler allows five). Do not "fix" an expiry problem by turning off lifetime validation, as Promotions did.
- **Signing key changes.** The issuer changes its keys from time to time. Checkers that fetch keys from the OpenID configuration and save them keep working. A key written into the code stops working on the day of the change.
- **App-only tokens have no `scp`.** A service that calls as itself gets `roles`, not scopes. A rule that checks only `scp` rejects every correct service call. If it is written loosely, it may also accept tokens it should not.

More about the flows themselves: [Scopes, roles and consent](#sec-oauth-flows/h-scopes-roles-and-consent).

> **Watch out!** For customer sign-in on new projects, Microsoft recommends **Microsoft Entra External ID**. Azure AD B2C is no longer sold to new customers. If you maintain an old B2C tenant, **check current status**.

#### How identity travels between services

The customer's token reaches the Mobile BFF. Then the BFF must call Ordering. What does it send? There are three common choices:

| Option | How it works | Pros | Cons | Verdict |
|---|---|---|---|---|
| **Pass-through** | Send the customer's token on, unchanged | Simplest | The token is meant for the BFF, not Ordering. Every service must accept tokens meant for someone else. A stolen token works everywhere. | Avoid |
| **Token exchange / On-Behalf-Of (OBO)** | The BFF swaps the customer token for a new one made for Ordering. It still carries the user's identity. | Proof of the user (using cryptography) at every step. Correct audiences. | One extra token request for each API it calls (save the tokens). Support differs by tenant type, so **check it's supported for your setup**. | Strongest when you must prove the user from end to end |
| **Trusted subsystem** | The BFF signs in as **itself** (managed identity, app role) and sends the customer ID as data | Simple, fast, no user tokens inside the network | Services trust the BFF to tell the truth about the customer. A hacked BFF can act for any customer. | Common and fine with narrow app roles, network separation, ownership checks and audit logs |

SwiftBite chooses **trusted subsystem** for most internal calls. The Mobile BFF has the app role `Orders.ReadWrite.ForCustomer`. Ordering still checks that the order belongs to the customer ID it was given.

For Payments it uses **OBO**, because auditors want proof of the customer's identity at every step.

**The everyday example:**

- Pass-through is like giving a colleague your house key.
- Trusted subsystem is like a concierge who says "the guest in 412 asked for this", and the kitchen believes the concierge.
- OBO is like the concierge carrying a note signed by the guest, which the kitchen can check itself.

> **Boundary check:** trusted subsystem is only as safe as the BFF. A hacked Mobile BFF can claim to be any customer. So keep its app role narrow, keep Ordering's ownership check, and log every call with the customer ID that it sent. More detail: [On-Behalf-Of: APIs calling APIs for a user](#sec-oauth-flows/h-on-behalf-of-apis-calling-apis-for-a-user).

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

> **Aha!** **Check at every step.** The gateway checks the token, and **so does every service**. This is **zero trust**: being inside the network does not make a call safe, and every call must prove itself. Delivery's `/admin/riders` would have been safe if Delivery had checked tokens itself, and had not trusted "anything that got in".

#### What about mutual TLS?

With **mTLS** (mutual TLS), both sides of a connection show certificates. So the server knows *which program* is calling, and traffic is encrypted inside your network. Choices on Azure:
- A **service mesh** (the Istio-based add-on for AKS) gives automatic mTLS between pods.
- **Container Apps** can encrypt traffic between apps in one environment (check the current peer-to-peer encryption option). **Dapr** service calls use mTLS between sidecars (helper processes).
- **APIM** can require **client certificates** from partners, and can show a certificate to backends.

mTLS proves *which service* is calling. Tokens prove *which user or app*, and *what they may do*. Mature systems use both.

**The everyday example:** mTLS is two staff members showing each other their staff badges before they talk. A token is the signed work order that says what they may do. A badge with no work order means "a colleague". It does not mean "may refund this customer".

> **Boundary check:** mTLS alone does not give any permission. A hacked pod has a perfectly valid certificate. You still need rules about **which** program may call **which** endpoint.

### Designing APIs that don't break your customers' phones

Renaming `price` to `priceMinor` broke 12% of customers, because **an API is a promise**, and SwiftBite broke it. Good API design means keeping promises while you still make changes.

**Breaking vs non-breaking changes**

| Change | Breaking? |
|---|---|
| Add a new optional field to a response | No (clients must ignore fields they do not know) |
| Add a new endpoint | No |
| Add an optional request parameter | No |
| Rename or remove a field | **Yes** |
| Change a field's type or meaning (cents → rupees) | **Yes** |
| Make an optional request field required | **Yes** |
| Change error codes or status codes that clients depend on | **Yes** |
| Make input checks stricter | Usually yes |

**Versioning strategies**

| Strategy | Example | Pros | Cons |
|---|---|---|---|
| **URL path** | `/v2/menus/42` | Clear, easy to route and cache, easy to test in a browser | The version is fixed inside URLs and links |
| **Query string** | `/menus/42?api-version=2026-06-01` | Simple. Azure's own APIs use date versions. | Easy to forget. Cache keys must include it. |
| **Header** | `api-version: 2` | Clean URLs | Hidden. Harder to test and cache. |
| **Media type** | `Accept: application/vnd.swiftbite.v2+json` | Very close to REST ideas | Hard for clients and tools |

SwiftBite puts **versions in the URL path for public and partner APIs**, so partners can see the version. It does not version internal event contracts this way. They use only additions, and V2 events published side by side ([Chapter 6](#services-messaging)).

**A retirement (deprecation) policy that people can trust**
- Announce the retirement with a date. Send **`Deprecation` and `Sunset` response headers**, so clients' logs show the warning.
- Keep the old version running for an agreed time: 6 months for mobile, 12 months for partners.
- Watch how much each version is used in gateway reports. Contact the last callers personally.

Here is the life of an old version, with Menus v1 as the example:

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
- **URLs name things**: `/restaurants/{id}/menus`, not `/getMenusForRestaurant`.
- **Cursor-based paging** for long lists (`?after=eyJpZCI6…&limit=50`). A cursor is a bookmark. Page numbers (offsets) get slow and skip rows when data changes.
- **ETags for safe updates** (an ETag is a version mark). Return `ETag`. Clients send `If-Match` when they update. You answer `412 Precondition Failed` if someone else changed it first. Two restaurant managers who edit the same menu no longer overwrite each other.
- **Idempotency keys** on unsafe operations: `Idempotency-Key` on `POST /orders` ([Chapter 5](#services-resilience)).
- **One error format**: Problem Details (`application/problem+json`), built into ASP.NET Core.
- **Contract first with OpenAPI**: write or generate the spec, review it like code, check it in CI, and import it into API Management.

**In plain English:** once other people's code depends on your API, you cannot change its shape alone. You can add things. You cannot remove things or change their meaning without warning.

**The everyday example:** a train timetable. A new train upsets nobody. Moving the 8:15 to 8:05 with no notice leaves behind everyone who planned their morning around it. A retirement notice is the poster on the platform six months before.

> **Boundary check:** "adding is safe" assumes that clients are **tolerant readers** that ignore what they do not understand. Some clients fail on unknown fields. A partner may use a strict data checker. Then your safe change breaks them. Test with real old clients, not only with the spec.

**Special cases:**

- **New list values.** Adding `"scheduled"` to an order status looks like only an addition. But an old app with a `switch` and no default case may crash. Treat new values in fixed lists as possibly breaking, and tell clients to handle "unknown".
- **The retirement day arrives and a big partner still calls v1.** Do not turn it off without warning. Use the reports for each version to find them weeks before. If you must, agree on a short, written extension.
- **A change in behaviour with no change in shape.** The same field gets a new meaning (rupees to paise). This is the most dangerous break, because no schema check sees it. A new meaning needs a new field name.

> **Mini-challenge:** the Catalog team wants to fix the rounding bug without a v2. They want to add `priceMinor` next to `price`, and keep `price` exactly as before. Is this breaking, and is it enough?
>
> <details><summary>Answer</summary>
>
> It is not breaking. Old apps keep reading `price`, and new apps read `priceMinor`. It is the first step of expand-and-contract (add the new one first, remove the old one later), used on an API. It is enough for now. `price` can be removed later in a real v2, when the reports show that the old apps are gone. You need a new version only when you must remove or change something.
>
> </details>

### Governing API and event contracts across teams

A contract is the agreed shape of an API or event that other teams depend on. Governance means the rules and checks that keep those promises safe as teams change things.

With many teams, a review board that approves every change becomes a queue. With no rules, one team renames a field and breaks another team's screen. So let tools do the routine work, and keep people for real judgement.

- Write a short style guide for names, errors, paging and versions.
- Keep each contract as a file in the team's repository, such as OpenAPI or an event schema.
- Let the pipeline check style, and compare the new file with the published one. A breaking change fails the build.
- List every API and event in one catalogue, with a named owner.
- Ask a person only for new business areas, approved breaking changes and sensitive data.

Events need the same care as APIs, because you may not know who's listening. Add fields rather than changing their meaning. For a real break, publish a new version beside the old one, with a retirement date.

You know it works when breaking changes are caught in builds rather than in production. Also track how long teams wait for a human review. If that grows, automate more.

### Service discovery: how does Ordering find Catalog?

In the monolith, Ordering found Catalog by calling a method. Now Catalog runs as five instances. They start and stop as they scale, restart and deploy again. How does a caller find a healthy one?

| Style | How it works | Example | Pros | Cons |
|---|---|---|---|---|
| **Client-side discovery** | The caller asks a registry (list of instances), then shares the load itself | Consul, Eureka, Aspire's resolver | Smart load sharing at the client | Every client needs the library |
| **Server-side discovery** | The caller uses a fixed name. The platform sends the call to a healthy instance. | Kubernetes Services, Container Apps ingress, a load balancer | Callers stay simple | One more step |
| **DNS** | A name turns into a fixed virtual address | `catalog.internal` | Works everywhere | DNS caching and TTLs (keeping times) can delay changes |
| **Sidecar / mesh** | A local proxy next to each service handles discovery, retries and mTLS | Dapr, Istio | Works with any language, adds security | More parts |

"I could keep Catalog's five addresses in my settings," says Amit.

"That list is wrong by dinner," says Ritu. "Then there are more of them, at other addresses. You keep the name, and the platform keeps the list."

> **Aha!** On a modern Azure platform you almost never build discovery yourself. **The platform *is* the registry.** Your job is to use fixed names and let Container Apps or Kubernetes do the rest.

**The everyday example:** with client-side discovery, everyone keeps their own phone book and chooses which office to call. With server-side discovery, you call one reception number and are connected to whoever is free. One number is simpler for callers, so platforms provide it.

**Worked example.** On Container Apps, Ordering calls `http://catalog/api/v2/menus/42`.

- The environment's DNS turns `catalog` into the internal ingress.
- The ingress chooses a healthy replica (copy) of the active revision (version).
- Catalog scales from 4 to 9 replicas during the dinner rush, and Ordering never notices.

> **Boundary check:** platform discovery finds a **running** instance, not a **correct** one. If a broken revision gets traffic, discovery will send you to it. For example, a Catalog copy that answers every question with an empty menu is still running. Health checks and a good deployment method ([Chapter 9](#services-deployments)) still matter.

**Special cases:**

- **Long-lived `HttpClient` connections and DNS.** A saved connection can keep talking to an old address long after DNS changed. Use `IHttpClientFactory`, or set `PooledConnectionLifetime` on `SocketsHttpHandler`, so connections are renewed.
- **Crossing environments.** Short names work only inside one Container Apps environment or cluster. Between them you need a full internal host name and private DNS.

## Monolith vs microservices

One app has one entry point. Many services need one built for them.

| Concern | In the monolith | With microservices and no gateway | With a gateway, BFFs and platform discovery |
|---|---|---|---|
| **Entry point** | One app, one URL | Many public endpoints | One public edge, internal services hidden |
| **Auth (sign-in and permissions)** | One middleware (shared layer) in one app | Written again in every service, in different ways | Checked at the edge **and** in each service with shared, standard libraries |
| **Rate limiting** | One middleware | Per service, or nowhere | Edge plus gateway plus service, each for its own purpose |
| **Client calls per screen** | One server-rendered page or one API | Many (the 9-call home screen) | One per screen via the BFF |
| **Versioning** | The whole app is released together. Pages built on the server never "break" a client. | Each service can break clients on its own | Versions are managed and watched at the gateway |
| **Finding a part** | Method call | URLs written in config files | Platform DNS, Container Apps names, Kubernetes Services |
| **TLS certificates** | One | One per public service | One at the edge (plus internal encryption) |
| **Damage from a security bug** | The whole app | Differs by service. Hard to check. | Smaller area open to attack. Same rules everywhere. Easier audits. |

> **Aha!** The monolith never had a "nine front doors" problem, because it only *had* one door. Splitting into services **created many doors**. The gateway brings back the single door, without bringing back the single codebase.

> **Boundary check:** the gateway brings back the monolith's **single entrance**, not its **single version**. Behind the door, services are still released separately and still differ in versions. So versioning and checking at every step stay on the list.

## The Azure solution

Now you design SwiftBite's new front door, layer by layer.

> [!CAUTION]
> Be careful when you cache at the gateway. A wrong cache can show one customer another customer's data.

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
1. **Front Door Premium** is the only part on the public internet. It ends TLS close to users and caches public content. It runs the **WAF** (ready rule sets, bot protection, rate-limit rules). It connects to APIM over **Private Link** (a private network path).
2. **API Management** runs in internal mode. It checks tokens, applies limits per user and per partner, manages versions and products, and adds correlation headers.
3. **BFFs** shape and combine data. They are small, and frontend teams own them.
4. **Services** are behind internal-only ingress. Each one still checks tokens.

"Four layers for one plate of rice?" asks Meera. "Isn't one good lock enough?"

"Delivery's `/admin/riders` had one lock," says Anita. "It was a header that every phone sends."

> **Aha!** After the change, bot protection and rate rules block the `GET /menus` scraping at the Front Door edge. **Catalog never sees it.** During the next scraping attempt, Catalog stays at its normal 4 instances.

**Special cases:**

- **Protect the origin (the server behind).** If anyone who finds APIM's address can reach it, the scraper simply goes around Front Door. Keep APIM private (Private Link). Also check the `X-Azure-FDID` header for your own Front Door profile ID, so another Front Door customer cannot send traffic to you. Compare [The checkout route: Front Door lock, header canary, weights](#k8s-ingress-gateway/h-4-the-checkout-route-front-door-lock-header-canary-weights).
- **Edge caching of personal data.** Front Door caches by URL and by your rules. A personal response cached at the edge leaks, just like the APIM war story below. Cache only public routes at the edge.

> **Mini-challenge:** a month later the scraper is back. This time it has a real customer account and token, and stays under 20 calls per 10 seconds. Which layer catches it?
>
> <details><summary>Answer</summary>
>
> Probably none of the rate limits, because it is a signed-in user within fair use. Bot protection may notice the pattern. If not, you need detection based on behaviour (one account reads thousands of menus a day) and a daily limit on menu reads for each user. Rate limits stop floods, not slow and patient scrapers.
>
> </details>

### Azure Front Door and its cousins

Several Azure services "sit in front" of your apps. You cannot swap one for another.

| | **Azure Front Door** (Standard/Premium) | **Application Gateway** (v2) | **Application Gateway for Containers** | **Traffic Manager** | **Azure Load Balancer** |
|---|---|---|---|---|---|
| **Scope** | Global, at Microsoft's edge | Regional, inside your VNet | Regional, for AKS | Global, DNS only | Regional |
| **Layer** | 7 (HTTP/S) | 7 (HTTP/S) | 7 (HTTP/S) | DNS (any protocol) | 4 (TCP/UDP) |
| **Is it a proxy?** | Yes, a global edge proxy; DNS steers each user to a nearby point of presence | Yes | Yes | No, it only answers DNS | Yes, packet-level |
| **WAF** | Yes (managed rule sets and bot protection on Premium) | Yes (WAF_v2) | Yes (check current WAF support) | No | No |
| **Caching / CDN** | Yes | No | No | No | No |
| **Multi-region failover** | Built in, fast | No (one region) | No | Yes, but DNS caching slows it | No |
| **Private origins** | Private Link (Premium) | Inside your VNet | Inside your VNet | N/A | Inside your VNet |
| **Best for** | Public, worldwide web apps and APIs | Regional apps that need an L7 entry inside a VNet | Kubernetes ingress with the Gateway API, traffic splitting | Failover between regions for non-HTTP traffic | Raw TCP/UDP |

**How to choose:**

- public HTTP traffic from many places → **Front Door**.
- a regional, private HTTP entry inside a VNet → **Application Gateway**.
- ingress built for Kubernetes → **Application Gateway for Containers**.
- worldwide failover for non-HTTP traffic → **Traffic Manager**.

Here is the same choice as a decision tree:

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

> **Watch out!** **Azure Front Door (classic) ends on 31 March 2027.** New work should use Standard or Premium. Existing classic profiles need a plan to move.

**Special cases:**

- **Front Door plus Application Gateway.** This is fine when you need a regional entry in a VNet behind the worldwide edge. But now you have two WAFs. Decide which one applies which rules, or you will investigate every block twice.
- **Traffic Manager and DNS caching.** Failover takes as long as clients and DNS servers keep the old answer. Set a low TTL, and remember that some clients ignore it.
- **Long-lived connections.** WebSockets for live tracking work through Front Door. But check the timeouts and limits for your tier before you depend on them for the rider app.

Here is a Bicep sketch of SwiftBite's WAF policy. It shows the shape only (check property names and rule-set versions against the current API before using):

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
- **The gateway** (data plane): receives calls, applies policies (rules), and sends the calls to the backends.
- **The management plane**: where you define APIs, products, policies and users (in the portal, or better, as code).
- **The developer portal**: a ready website that you can change. Partners read the documents there, try the APIs and get keys.

The main ideas:

| Concept | Meaning | SwiftBite example |
|---|---|---|
| **API** | A set of operations with a backend (the service behind) | "Menus API v2" |
| **Operation** | One method + path | `GET /menus/{restaurantId}` |
| **Product** | A package of APIs with terms, limits and approval rules | "Partner Starter", "Partner Enterprise" |
| **Subscription** | A key that gives access to a product | Spice Route Kitchen's partner key |
| **Policy** | XML rules that run on the request and response. You can set them at global, product, API or operation level. | JWT checks, rate limits, caching |
| **Named value** | A shared setting (can reference Key Vault) | Tenant ID, backend URLs |
| **Backend** | A set-up target, with circuit-breaker and load-sharing options | The Mobile BFF Container App |

#### Choosing a tier

APIM tiers (price levels) differ a lot in networking, size and price. The features change, so **always check the current feature matrix** before you decide.

| Tier family | Typical shape | Good for | Watch out |
|---|---|---|---|
| **Consumption** | Serverless, pay for each call, scales by itself | Low or uneven traffic, simple public APIs | Fewer features, limited networking, slow first call (cold start) |
| **Developer** | One unit, no SLA (no uptime promise) | Dev and test, trying features | **Never for production** |
| **Basic / Standard (classic)** | A fixed number of units | Small production systems | Limited networking options; slower to set up and scale |
| **Premium (classic)** | Many units, several regions, placed inside a VNet, availability zones, self-hosted gateway | Large, private, worldwide production | Highest cost |
| **v2 tiers (Basic v2, Standard v2, Premium v2)** | Newer platform, faster to set up and scale. Network features differ by tier. | Most new production systems | Check for each tier: VNet integration or injection, several regions, and self-hosted gateway support |

In production, SwiftBite uses a **zone-redundant tier with private networking**. It checked the feature list for private inbound access, VNet access to backends and zone redundancy before choosing. The dev environment uses the Developer tier.

#### Policies: the rules at the desk

This is the **Orders API** for the mobile app. It checks the customer's token, limits each customer fairly, and makes sure that every call has a correlation ID ([Chapter 4](#services-observability)).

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

The **public Menus API** needs no sign-in. So cache a lot and limit by IP. The **Partner product** adds a daily limit for each subscription.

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

> **Watch out!** **Never cache a signed-in response unless the cache is separate for each user.** Take `cache-lookup` on `GET /orders/history` with no per-user key. It would give Geeta's order history to the next customer. SwiftBite caches only public reads that need no sign-in.

> **Try this yourself:** In an APIM Developer-tier instance, import any OpenAPI file. Add the `rate-limit-by-key` policy above with `calls="3" renewal-period="10"`. Call it five times quickly from the built-in test console. Look at the `429` response and its `Retry-After` header.

APIM also has a **`validate-azure-ad-token`** policy. It is simpler when the token comes from a Microsoft Entra tenant. In both cases, the gateway check is the **first line of defence, not the only one**.

**In plain English:** APIM is the reception desk's rule book plus the guest list. Policies say what happens to each call. Products and subscriptions say who may call what. Analytics records it all.

**Special cases:**

- **Forgetting `<base />`.** Policies at API level get the rules from product and global level only through `<base />`. Delete it, and the global JWT check or correlation header stops running for that API, with no error.
- **`rate-limit-by-key` and `quota-by-key` differ.** Rate limits control short peaks. Quotas limit the total over long periods (a day, a month). A partner can stay under the rate limit all day and still use up the quota. For example, two calls a second sound harmless, but in a day they are 172,800 calls.
- **Policy expressions can fail while running.** `.AsJwt()` on a badly formed header returns null, and careless code then throws a `500`. Write safely, as the `?? context.Request.IpAddress` backup above does.

> **Mini-challenge:** someone tidies the Orders API policy and removes `<base />` from `<inbound>`, because "the API-level policy already checks the JWT". What else stops running?
>
> <details><summary>Answer</summary>
>
> Everything set at product and global level for incoming requests. Examples are a global IP filter, a product quota, or a global correlation header. The API still checks tokens, so tests pass. But partners suddenly have no quota. Keep `<base />` and add a CI check that fails when it is missing.
>
> </details>

#### Revisions vs versions

| | **Revision** | **Version** |
|---|---|---|
| **For** | Changes that break nothing: a new policy, a new optional field, a bug fix | Breaking changes |
| **Callers see it?** | No, same URL. Test a revision with `;rev=3` before you make it current. | Yes: a different path, header or query value |
| **Rollback** | Make the old revision current again | Keep the old version running |
| **SwiftBite example** | Add caching to Menus v2 | Menus v1 (`price`) vs v2 (`priceMinor`) |

With versions, the `priceMinor` change would have been **v2**. The 12% of customers on old apps would keep calling **v1** until they updated. That is exactly what SwiftBite does now.

#### Other APIM features worth knowing

- **Self-hosted gateway:** run the APIM gateway as a container in your own Kubernetes or in your own data centre, managed from Azure (only on some tiers; check).
- **Backends with circuit breakers and load sharing:** APIM can open a circuit and spread calls across groups of backends.
- **APIOps:** keep API definitions and policies in Git and release them through CI/CD. Then teams own their APIs without clicking in the portal.
- **AI gateway features:** limits and measures based on tokens for AI model endpoints, load sharing across model deployments, and semantic caching (saving answers to similar questions). SwiftBite uses these later for its support copilot (see the [Azure AI Playbook](#azure-production)).

### Self-hosted gateway: surviving outages and token expiry

API Management can run a self-hosted gateway, which is a gateway container on your own servers. Imagine SwiftBite runs one in each large kitchen site. It gets its settings from Azure, so you need to plan for that link failing.

**Configuration backup.** A running gateway keeps its latest settings in memory and carries on when Azure is unreachable. A restarted one has lost that memory. Unless it saved a copy to disk that survives restarts, it can't serve. So turn on local configuration backup, with a persistent volume.

Also check what else a restart needs. A new node may have to download the container image. Pin an exact image version, and keep it somewhere you can reach during an outage. Test by cutting the link in a test site, then deleting a gateway pod.

**Access token expiry.** The gateway can sign in with an access token that lasts at most 30 days. When it expires, the gateway can't fetch new settings or report health. Traffic may keep flowing on old settings, so nothing looks broken until a pod restarts.

Automate renewal well before the expiry date, and deliver the new token to every site. Where it fits your set-up, check whether Microsoft Entra authentication removes the token chore. Don't let every site fail on one shared date without warning. Monitor two things for each gateway: days left on its token, and time since it last contacted Azure.

### The Mobile BFF in code: YARP plus aggregation

**YARP** (Yet Another Reverse Proxy) is Microsoft's open-source library for building a reverse proxy (a server that passes calls on) with ASP.NET Core. The Mobile BFF uses it to **pass through** simple routes. It uses normal minimal-API endpoints to **combine** data for the home screen.

All code shows **the shape only. Check names against the package version you install**.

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

> **Aha!** Look at the **graceful degradation** (the screen still works, with less on it). If Promotions is down, the home screen shows no banners, and nobody notices. If Catalog is down, the screen really cannot work, so that call may fail the request. **Decide for each part whether it is critical.** The new home screen loads in **1.1 seconds on 4G**.

"So we show our customers a screen with a hole in it?" asks Meera.

"A screen without banners," you say. "When did you last open the app for the banners?"

> **Mini-challenge:** Promotions is not down, it is **slow**. Every banner call takes 8 seconds and then succeeds. What does the home screen do, and how would you fix it?
>
> <details><summary>Answer</summary>
>
> `OrDefault` only catches failures. So `Task.WhenAll` waits the full 8 seconds, and the screen is as slow as its slowest optional part. Give optional parts their own short timeout (a linked `CancellationTokenSource` with, say, 300 ms) and use the backup when it fires. Optional data should cost the screen at most its time budget, never more.
>
> </details>

Here is one `/mobile/home` call on a bad day for Promotions:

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

The gateway handles fair use. Inside the service, ASP.NET Core's built-in rate limiter protects **limited resources**:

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

> **Watch out!** This limiter lives **in memory, in each instance**. With 10 instances, the real limit is 10 times the number you wrote. For one true limit per user or partner, do it at the **gateway** (APIM keeps shared counts) or in a shared store such as Redis.

### Tokens in every service

"Eight services, and three ways to check a token," says Anita. "Which one do we keep?"

"None of the three," you say. "We take the standard library."

Now every SwiftBite service uses the same setup with **Microsoft.Identity.Web**. So nobody writes JWT checks by hand again (no more `ValidateLifetime = false`):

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

The calling side gets a token for its **managed identity**. No secrets are stored anywhere:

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

> **Mini-challenge:** write an integration test that calls a SwiftBite service with:
> - (a) no token,
> - (b) an expired token,
> - (c) a token for the wrong audience,
> - (d) a valid token without the needed role.
>
> You should get `401`, `401`, `401` and `403`. Run it in CI for **every** service. This test would have caught the Promotions bug two years earlier.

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

The service supports both versions in code. APIM shows them as **Menus v1** and **Menus v2**. Gateway reports show how many calls still use v1, and the response headers give the retirement date.

### Service discovery on each Azure platform

| Platform | How a caller finds a service | SwiftBite note |
|---|---|---|
| **Azure Container Apps** | Apps in one environment call each other by **app name** (for example `http://catalog`) or internal FQDN (full name). The built-in ingress shares the load across replicas and revisions. | SwiftBite's default: nothing to build |
| **AKS** | A Kubernetes **Service** gives a fixed virtual IP and DNS name through CoreDNS: `catalog.catalog.svc.cluster.local` | Used today by Delivery's dispatcher on Vivek's cluster ([Chapter 8](#services-compute) looks at it again) |
| **Dapr** (on Container Apps or AKS) | Call by **app ID** through the sidecar: `http://localhost:3500/v1.0/invoke/catalog/method/menus/42`, with built-in retries and mTLS | Optional. Useful for teams with many languages. |
| **App Service / Functions** | No built-in registry. Use fixed host names or custom domains, **private endpoints with private DNS**, and keep URLs in **App Configuration** | Partner Portal on App Service calls APIM's internal host name |
| **Aspire (development)** | The AppHost connects the services. Clients use names such as `https+http://catalog`, which are read from configuration. | Every developer runs the whole system on their own machine with one command |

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

A **service mesh** (on AKS, the **Istio-based service mesh add-on**) puts a proxy next to every pod. It handles mTLS, retries, timeouts, traffic splitting and measurements, with no code changes.

| Worth it when… | Not worth it when… |
|---|---|
| Dozens of services on AKS, many languages | A few services, mostly .NET with shared libraries |
| Security needs mTLS and detailed rules between services everywhere | Container Apps already gives you ingress, traffic splitting and Dapr |
| You need canary traffic shifting (move a small share of traffic first) inside the cluster without changing apps | Your team cannot manage one more part to upgrade and debug |
| You have a platform team to own it | Nobody wants to be on call for the mesh |

"No code changes?" says Meera. "Then why not everywhere?"

"Who gets up at night when the mesh has a problem?" asks Ritu. "If nobody says 'me', we don't take it."

At this stage, SwiftBite runs a mesh **only on Vivek's AKS cluster**, for Delivery's dispatcher and its many small pods. Everything on Container Apps works without it. In [Chapter 8](#services-compute), the team asks if it still needs this cluster at all.

> **Boundary check:** a mesh moves retries, timeouts and mTLS out of your code. You still need to **choose** them well. A mesh that retries non-idempotent `POST`s is just as dangerous as code that does it. For example, it can order Geeta's dinner twice. And now the setting is in YAML that nobody on the service team reads.

### Pros, cons and trade-offs

Meera reads the "Cons" column twice. "Every row costs us something. Which one has the fewest parts?"

"The first," says Anita. "No gateway at all. We tried it for two weeks."

| Choice | Pros | Cons | Use when |
|---|---|---|---|
| **No gateway, clients call services** | Fewest parts | Services open to the internet, sign-in code repeated, many calls from clients, painful versions | Almost never, except a prototype |
| **Front Door only** | Worldwide edge, WAF, caching | No limits per user, no products or API lifecycle | Public websites and simple APIs |
| **API Management** | Policies, products, versions, developer portal, reports | Cost, one more step, risk of one central slow point | Many APIs, partners, need for control |
| **Front Door + APIM** | Several layers of defence; worldwide plus API control | Two layers to set up and pay for | Public, worldwide platforms with partners (SwiftBite) |
| **BFF per client** | APIs made for each client, teams work on their own | More things to deploy. Risk of repeated logic. | Clearly different client experiences |
| **YARP in code** | Full power of .NET, testable, cheap | You handle scaling, security and operations yourself | BFFs, internal routing, custom logic |
| **Service mesh** | mTLS and traffic control with no code changes | Hard to manage, uses extra resources | Large AKS systems with strict security |

> **Why API Management for the partners, and not only YARP?** SwiftBite already writes YARP code for the Mobile BFF, so the question will come. Partners need keys, limits, versions and a portal. API Management has them on the first day. With YARP, you'd build a small product, and patch it for years. **I'd change when** the rules need special C# logic, as in a BFF for one app. [Duel in detail](#why-apim/h-api-management-or-our-own-gateway-with-yarp)

## Production war stories

All three began with a change that was meant to help.

> **Production war story: the cached order history.** *(Illustrative.)* An engineer added `cache-lookup` to the whole Orders API, to lower the load before a marketing campaign. For eleven minutes, some customers who opened "My orders" saw **another customer's order history**.
>
> **Lesson:** at the gateway, cache only public reads with no sign-in. If you cache signed-in data, separate it by user on purpose. Treat gateway policy changes like code: review, test and release them through CI.

> **Production war story: the mobile network that got blocked.** *(Illustrative.)* A strict limit of 60 requests a minute per IP went live at the edge. Within an hour, every SwiftBite user on one mobile network got `429` errors. The network sends thousands of phones through a few public IP addresses.
>
> **Lesson:** limits per IP at the edge must be generous and aimed at floods. Real fairness limits belong at the gateway, by user or subscription.

> **Production war story: the gateway that became the ESB.** *(Illustrative.)* Over a year, the Partner API's policies grew to 900 lines of XML. They held discount rules, field mappings for each partner, and even a loop that called two backends and joined the results. Every partner change needed the platform team. A release took a week, and nobody could test it on their own machine.
>
> **Lesson:** policies are for shared concerns. The logic moved into a **Partner BFF** in C#, with unit tests, owned by the Partner team. The policy file went back to 40 lines.

## Interview corner

Keep the hotel in mind while you answer: the reception, the concierge and the guard at the door.

1. **"What's the difference between an API gateway and a BFF?"**
   A gateway is shared infrastructure for shared concerns (routing, sign-in checks, limits, caching). A BFF is a small backend for one kind of client, owned by a frontend team, that combines and shapes data. Many systems use both: the gateway in front and BFFs behind. *(More in [Interview bank · Junior and mid-level](#services-interview-junior).)*
2. **"Front Door, Application Gateway or API Management?"**
   Front Door is the worldwide HTTP edge with WAF and caching. Application Gateway is a regional L7 load balancer inside a VNet. API Management is the API layer: policies, products, versions, keys and a developer portal. Public worldwide APIs often put Front Door in front of APIM.
3. **"How does a user's identity reach a service three hops deep?"**
   Pass-through (avoid it), token exchange with On-Behalf-Of (strongest), or a trusted subsystem. The subsystem uses service identities, app roles and ownership checks. In every case, check tokens at every step. *(Follow-ups in [Interview bank · Senior](#services-interview-senior).)*
4. **"Where should rate limiting live?"**
   In layers. Use generous protection per IP against floods at the edge. Give fairness per user and per partner at the gateway. Limit requests at once inside services. Remember that limiters in memory count per instance.
5. **"How would you release a breaking API change to millions of mobile users?"**
   Release it as a new version next to the old one. Make the app use the new version. Send deprecation and sunset headers. Watch the use of each version in gateway reports. Remove the old one after an agreed time. *(Strategy questions in [Interview bank · Principal and architect](#services-interview-principal).)*

## Check your understanding

1. What are the three classic gateway patterns?

<details><summary>Answer</summary>

Gateway Routing, Gateway Aggregation and Gateway Offloading.

</details>

2. Why is a per-IP limit of 60 a minute at the edge dangerous?

<details><summary>Answer</summary>

Mobile networks and offices put thousands of people behind one IP, so you block real customers. Keep limits per IP generous. Base fairness on the user or subscription.

</details>

3. The gateway validates tokens. Why must Ordering validate them too?

<details><summary>Answer</summary>

Because of zero trust. A wrong route setting, an internal caller or a hacked part can reach Ordering without passing the gateway. Every step must prove itself, and only Ordering can check who owns the order.

</details>

4. You need to rename a response field that old mobile apps use. A new version, or add a field?

<details><summary>Answer</summary>

First add the new field next to the old one. Remove the old one only in a new version, after reports show that old callers are gone.

</details>

5. A limiter inside the program allows 100 requests a minute per user. Ordering runs 10 instances. What is the real limit?

<details><summary>Answer</summary>

Up to 1,000, because each instance counts on its own. Limits per user across all instances belong at the gateway or in a shared store.

</details>

6. A public, worldwide HTTP API, or a private regional one: Front Door or Application Gateway?

<details><summary>Answer</summary>

Front Door for public traffic from many places. Application Gateway for a regional entry inside a VNet.

</details>

## Key takeaways

- **One front door.** Clients talk to the edge and the gateway, never directly to internal services.
- Gateways do **routing, combining and offloading** (shared work). **Business logic stays in services.**
- Give each client experience a **small BFF owned by its frontend team**.
- Use **Front Door** for the worldwide edge (WAF, caching, bot protection), **API Management** for API policies, products and versions, and **Private Link** between them.
- **Limit rates in layers.** Base fairness limits on the **user or subscription**, not the IP.
- **Check tokens at every step.** Choose on purpose how identity travels (OBO or trusted subsystem), and never pass on tokens meant for someone else.
- An API is a **promise**. Give breaking changes a new version, publish retirement dates, and check the use before you remove anything.
- On Container Apps and AKS, **the platform is your service registry**. Use fixed names. Add a mesh only when its benefits are bigger than its cost.

## Next steps

- [Chapter 8 · Where do services live](#services-compute)
- [Chapter 10 · Security, secrets and governance](#services-security)
- [Chapter 6 · Messaging and events](#services-messaging)

## Sources

- Azure Architecture Center: [API gateways in microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/design/gateway); Gateway Routing, Gateway Aggregation and Gateway Offloading patterns; [Backends for Frontends pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends); Rate Limiting pattern.
- Azure Architecture Center: [Load-balancing options](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/load-balancing-overview) (Front Door, Application Gateway, Traffic Manager, Load Balancer).
- Microsoft Learn: Azure API Management documentation. Topics: feature-based comparison of tiers, v2 tiers and the policy reference (`validate-jwt`, `validate-azure-ad-token`, `rate-limit-by-key`, `quota-by-key`, `cache-lookup`, `cache-store`, `set-header`).
  Also revisions and versions, self-hosted gateway, developer portal and AI gateway capabilities.
- Microsoft Learn: Azure Front Door documentation. Topics: tiers, WAF on Front Door (managed rule sets, bot protection, rate-limit rules) and Private Link origins.
  Also [Azure Front Door (classic) retirement FAQ](https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq).
- Microsoft Learn: Application Gateway for Containers overview.
- Microsoft Learn: YARP documentation; ASP.NET Core rate-limiting middleware; ASP.NET Core Problem Details; Asp.Versioning.
- Microsoft identity platform documentation: OAuth 2.0 and OpenID Connect, scopes and app roles, the On-Behalf-Of flow, managed identities; Microsoft.Identity.Web; Microsoft Entra External ID overview.
- Microsoft Learn: Azure Container Apps networking and service-to-service communication; Dapr service invocation; Istio-based service mesh add-on for AKS; .NET Aspire / Aspire service discovery.
- Sam Newman, "Backends For Frontends" (samnewman.io) and *Building Microservices* (2nd edition).
- Chris Richardson, microservices.io: API Gateway / Backends for Frontends, Client-side and Server-side Discovery patterns.
- IETF RFC 8594, The Sunset HTTP Header Field; the Deprecation HTTP header field specification.
- Microsoft Learn: [Authentication options for the self-hosted gateway](https://learn.microsoft.com/en-us/azure/api-management/self-hosted-gateway-authentication-options).
