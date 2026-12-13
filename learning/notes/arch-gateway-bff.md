---
title: Chapter 6 · API gateway and backend-for-frontend (BFF)
track: Architecture Patterns on Azure
date: 2026-12-06
summary: How MelaPass gave its web site, mobile app and venue scanners one safe front door with Azure Front Door and Azure API Management, and a backend-for-frontend each for web and mobile, without letting the gateway turn into a new monolith.
---

## In short

Once you have several services, every client needs to know where they live, how to sign in to each one and how to cope when one changes. An **API gateway** is one front door for all of them: it checks who is calling, slows down anyone calling too fast, sends each request to the right service and hides the inside of your system. A **backend-for-frontend (BFF)** is a small service made for one kind of client, such as the phone app, that gathers data from several services and returns exactly what that screen needs. At MelaPass, **Azure Front Door** sits at the edge, **Azure API Management** is the gateway, and `web-bff` and `mobile-bff` run on **Azure Container Apps**. The big danger is letting the gateway collect business logic until it becomes a new monolith.

**You will learn:**

- what an API gateway does, using the main gate of a festival ground;
- routing, auth offload, rate limiting, caching and versioning in Azure API Management;
- the API Management v2 tiers, and how a gateway differs from a load balancer, Front Door and Application Gateway;
- what a BFF is, why Rupali's phone needs one, and why the venue scanners get a partner API instead;
- a mobile BFF in C# on .NET 10 that combines two calls into one small response;
- the "gateway becomes a monolith" trap, and how to stay out of it.

## The MelaPass moment

Monday, 09:30. Rupali puts her phone in the middle of the meeting table, screen up, and starts a stopwatch. The event home screen shows a spinner. Somebody coughs. Somebody checks their own phone. At eight seconds, the page finally draws. "That," she says, "is what a fan sees at the gate of the Holi Colour Run. Most of them have given up by four."

It is **month 16**. The event page is fast now, thanks to [Chapter 5](#arch-cqrs). But three different kinds of client are pulling MelaPass in three directions.

**The phone app is slow at the festival.** **Rupali Gadre**, the mobile developer, brings her phone to the Monday meeting. She has throttled it to a weak 4G signal, like a crowded festival field. She opens the event home screen for the **Holi Colour Run**. It makes **six calls** to three services, one after another for some of them, and downloads about **180 KB** of JSON. The phone uses about a third of it. The screen takes **8 seconds** to draw.

"The web site wants the full event document," Rupali says. "My phone wants a title, a time, four numbers and a button. I'm downloading a novel to read a postcard."

**The scanners almost took down a sale.** At the Holi Colour Run gate opening the week before, one venue's handheld ticket scanners got a software update with a retry bug. Every failed scan was retried immediately, forever. The scanners called `booking-api` directly with an API key that had been in a config file since month 4. For twenty minutes they sent about **1,200 requests a second**. `booking-api` slowed down for everyone, and an evening ticket sale for a different event stumbled. **Rajendra Vaidya**, on call, had no way to slow down just that one venue. He could only block all scanners or none.

**Every service is its own front door.** You list the public addresses on the whiteboard. `catalogue-api`, `booking-api` and `payments-api` each have a public URL. Each one checks sign-in tokens in its own way, and an audit finds one endpoint that forgot. When `catalogue-api` renamed a field two weeks ago, phones running the version from three months back crashed on the event page. Phones don't all update at once.

**And the business wants more.** **Milind Dabholkar**, the product manager, has signed twelve new venues. Each wants to plug in its own scanners and see its own sales. "I need a partner API by the summer," he says, "with keys we can hand out and take back."

**Pournima Lele**, the junior developer, asks the first question. "Can't each service just add rate limiting and token checks properly? We'd fix it five times, but at least it's fixed."

"You could," says **Sudhir Karnik**, the principal architect. "Then you'd have five copies of the same security code, kept in step by five teams, and the scanners would still need to know where every service lives. Think of a festival. You don't let people climb the fence wherever they like and check wristbands at every food stall. You build one main gate."

He draws the plan:

- **Azure Front Door** `afd-melapass` at the edge, close to every fan, blocking attacks and serving cached files.
- **Azure API Management** `apim-melapass-prod-uks` behind it as the one API front door: sign-in checks, rate limits, routing, versions.
- Two **backends-for-frontends**: `web-bff` for the web site and `mobile-bff` for the phone app, each shaped for its screens.
- A **partner API product** in API Management for venue scanners, with a key and a limit per venue.
- Every service behind them becomes **internal**: no public address at all.

**Ganesh Mirajkar**, the lead developer, has one worry. "Doesn't that put one box in front of everything? If it breaks, everything breaks."

"Yes," Sudhir says. "So we run it with more than one unit, keep it thin, and never put business logic in it. A front door should be boring. The day it gets clever is the day it becomes our next monolith."

Here is the before and after:

```mermaid
flowchart LR
  subgraph before["Before: every service is a front door"]
    w1["Web site"] --> c1["catalogue-api"]
    w1 --> b1["booking-api"]
    m1["Phone app"] --> c1
    m1 --> b1
    m1 --> p1["payments-api"]
    s1["Venue scanners"] --> b1
  end
  subgraph after["After: one front door, one BFF per app"]
    w2["Web site"] --> fd["Azure Front Door"]
    m2["Phone app"] --> fd
    s2["Venue scanners"] --> fd
    fd --> apim["API Management"]
    apim --> wb["web-bff"]
    apim --> mb["mobile-bff"]
    apim -->|"partner product"| b2["booking-api"]
    wb --> b2
    mb --> b2
  end
```

On the left, every client talks to every service directly, so every service must defend itself and every client must know the whole map. On the right, all traffic enters through Front Door and API Management. The web site and the phone each talk to their own BFF, and the scanners reach `booking-api` only through a partner product with its own limits. (The BFFs also call `catalogue-api` and `payments-api`; they are left out to keep the picture small.)

This chapter covers two patterns that work together. The **API gateway** is the shared front door. The **backend-for-frontend** is the per-app helper behind it.

> **Mini-challenge:** before you read on, make a guess. Of Rupali's 8 seconds on a festival field, what costs more: making six calls, or downloading 180 KB?

<details><summary>Answer</summary>

On a weak signal, usually the download. With illustrative festival numbers, three rounds of calls cost about 1.5 seconds and the 180 KB about 4.8 seconds. That's why `mobile-bff` both combines **and** trims. The full sum is in [Six calls versus one, worked through](#arch-gateway-bff/h-backend-for-frontend-how-it-works-the-flow).

</details>

## API gateway

### API gateway: The Simple Concept

Picture the **main gate of a festival ground** on the first morning.

Thousands of people arrive. Nobody climbs the fence; everyone comes through the gate. At the gate:

- **Stewards scan wristbands.** If yours is fake or expired, you don't get in. The food stalls inside never have to check again.
- **Signposts send you the right way**: main stage to the left, family field to the right, VIP area through the blue tent. You don't need to know the layout in advance.
- **The gate lets people in at a safe pace.** When the crowd surges, stewards slow the line so nobody gets crushed inside.
- **An information board answers the common questions**: set times, where the toilets are. Nobody has to walk to the organisers' office to ask.
- **Last year's map still works.** The organisers moved the cider tent, but the signpost for "cider" now points to the new spot, so old maps don't send people into a hedge.
- **Suppliers use a separate trade gate**, with their own passes and their own delivery slots, so a lorry never blocks the fans.

An **API gateway** is that gate for your APIs. It is one address that every client calls. It checks who the caller is, slows down anyone going too fast, sends each request to the right service, answers some common questions from a cache, and keeps old versions of the API working while the services behind it change.

Where the analogy breaks: a steward checks your wristband once, and then you roam. A gateway checks **every** request, thousands a second, so each check must be cheap. That's why API Management validates a token's signature against signing keys it has already fetched, rather than asking Entra ID about each call.

| At the festival gate | In MelaPass |
|---|---|
| The fence around the ground | Services have **no public address**; only the gateway is reachable from the internet |
| The main gate | **Azure API Management** `apim-melapass-prod-uks` |
| The car park and approach roads, near every town | **Azure Front Door** `afd-melapass`, at the edge close to each fan |
| Stewards scanning wristbands | **Auth offload**: checking sign-in tokens or keys before any service sees the request |
| Signposts to each area | **Routing**: `/mobile/...` goes to `mobile-bff`, `/partners/...` to `booking-api` |
| Letting people in at a safe pace | **Rate limiting** and **quotas** per caller |
| The information board | **Response caching** for common, public answers |
| Last year's map still working | **Versioning**: `/v1` keeps working while `/v2` is introduced |
| The trade gate with supplier passes | The **partner product** for venue scanners, with a key and a limit per venue |
| Stewards' radios reporting crowd numbers | **Logging and metrics** to Application Insights |

Let's define the five jobs in one line each.

- **Routing** means looking at a request (its path, host or version) and forwarding it to the right backend service. The client only knows one address.
- **Auth offload** means the gateway checks the caller's token or key and rejects bad ones, so each service doesn't have to repeat the same check. ("Offload" just means taking a chore off someone else's plate.)
- **Rate limiting** means capping how many requests one caller can make in a short window, such as 20 every 10 seconds. A **quota** is the same idea over a long window, such as 50,000 a day.
- **Caching** means keeping a copy of a response for a short time and serving the copy to the next caller who asks the same thing.
- **Versioning** means running more than one version of an API at once, so older clients keep working while newer ones use the new shape.

> **In plain English:** the gateway does the boring, repeated jobs once, at the door, so every service behind it can focus on its own work.

What the gateway must **not** do is just as important. It doesn't decide prices, check seat availability or calculate refunds. Those are business rules, and they belong in services. The stewards at the gate don't cook the food.

> **Boundary check:** a gateway protects only the traffic that passes through it. It can't help with a service that still has a public address, or with calls between services inside the network, and it can't make a slow backend fast. It's a door, not a doctor.

**Edge cases and exceptions:**

- **Caching something personal.** A cached "my tickets" response served to the next fan who asks the same URL is a data leak. Cache only public answers, or include the caller in the cache key.
- **Big uploads.** A 14 MB seat-map file sent through the gateway uses its capacity and request limits (check the current docs). Let the client upload straight to Blob Storage with a short-lived link: the claim check from [Chapter 8](#arch-data-workflow-patterns).
- **Versions in the path or a header?** `/v1` in the path is visible in every log and easy to cache. A version header keeps URLs tidy, but is easy to forget in cache keys and support tickets. MelaPass chose the path.

### API gateway: How It Works (The Flow)

Follow one request from Rupali's phone: "show me the home screen for the Holi Colour Run".

1. **The phone sends an HTTPS request** to `https://api.melapass.example/mobile/v1/events/holi-colour-run/home`, with the fan's sign-in token in the `Authorization` header. DNS sends it to the nearest **Azure Front Door** point of presence (an edge location run by Microsoft, close to the fan).
2. **Front Door** finishes the TLS handshake close to the fan, runs its **web application firewall (WAF)** rules to block known attack patterns, and forwards the request to **API Management** over Microsoft's network. It adds a header, `X-Azure-FDID`, carrying the ID of MelaPass's Front Door profile.
3. **API Management runs its inbound policies**, in order:
   - it checks the `X-Azure-FDID` header, so only traffic from MelaPass's own Front Door is accepted;
   - it validates the sign-in token from **Microsoft Entra ID**: signature, expiry and audience;
   - it applies the **rate limit** for this fan (20 calls every 10 seconds);
   - for public data, it looks in its **cache** first.
4. **API Management routes** the request. The `/mobile/v1/` path belongs to the "MelaPass Mobile" API, version 1, whose backend is `mobile-bff`.
5. **`mobile-bff` builds the answer** (you'll see how in the BFF section) and returns it.
6. **API Management runs its outbound policies**: it removes internal headers such as server names, stores cacheable responses, and logs the call to **Application Insights** `appi-melapass-prod-uks`.
7. **Front Door returns the response** to the phone.

```text
 +-------+   +-------+   +---------+
 |  Web  |   | Phone |   | Scanner |
 +-------+   +-------+   +---------+
      \          |          /
       \    (1) HTTPS      /
        v        v        v
  +-------------------------------+
  | Azure Front Door afd-melapass |
  | (2) TLS, WAF, edge cache      |
  +-------------------------------+
                 |
                 v
  +-------------------------------+
  | API Management                |
  | (3) FDID, token, limit, cache |
  | (4) route by path + version   |
  +-------------------------------+
     |            |            |
     v            v            v
 +--------+ +------------+ +-------------+
 |web-bff | | mobile-bff | | booking-api |
 |        | |    (5)     | | /partners   |
 +--------+ +------------+ +-------------+
```

Start at the top: all three kinds of client send HTTPS to one address (1). Front Door handles TLS and the firewall at the edge (2). API Management checks the Front Door ID, the token, the rate limit and its cache (3), then picks a backend by path and version (4). The phone's request goes to `mobile-bff` (5). The way back is the same path in reverse, with outbound policies (6) and Front Door (7) on the way out.

How API Management organises all this, in beginner terms:

| API Management word | What it means | MelaPass example |
|---|---|---|
| **API** | A set of operations with one base path and one backend | "MelaPass Mobile" at `/mobile`, backend `mobile-bff` |
| **Operation** | One endpoint: a method and a path | `GET /v1/events/{id}/home` |
| **Product** | A bundle of APIs that callers sign up to, with its own rules | "Venue Partners" (the scanning API), "MelaPass Apps" (web and mobile) |
| **Subscription** | A caller's membership of a product, with a key | One subscription per venue, so each venue has its own key |
| **Policy** | A short XML rule run on the way in, on the way out or on error | Validate token, rate limit, cache, strip headers |
| **Backend** | Where a request finally goes | `mobile-bff`, `web-bff`, `booking-api` |
| **Version** | A side-by-side copy of an API with a new shape | `/mobile/v1` and `/mobile/v2` |
| **Revision** | A safe, non-breaking change you can test before making it current | Adding a new optional field |
| **Developer portal** | A website where partners read the docs and get their keys | Where venues sign up for the scanning API |

> **Aha!** Policies run at **scopes**: all APIs, one product, one API, or one operation. MelaPass puts the Front Door check at the "all APIs" scope, the token check on the "MelaPass Apps" product and the per-venue limits on the "Venue Partners" product. Each rule lives in exactly one place.

#### One call through the scopes, worked through

A fan's `GET /mobile/v1/events/holi-colour-run/home` picks up rules from four levels, outermost first:

| Scope | Rule that runs | If it fails |
|---|---|---|
| All APIs | The request came through MelaPass's Front Door | 403, before anything else |
| "MelaPass Apps" product | The fan's token is valid | 401 |
| "MelaPass Mobile" API | 20 calls every 10 seconds for this fan | 429 |
| The `home` operation | Nothing extra; public parts could be cached here | — |

The glue is the `<base />` element in each policy. It means "run the outer scope's rules here". Leave it out of one API's policy, and the outer rules, the Front Door check among them, quietly stop running for that API. Nothing errors. Review every policy change for a missing `<base />`.

#### Auth offload is not one check for everyone

The three kinds of client prove who they are in different ways, and the gateway treats each one correctly:

| Client | How it proves who it is | What API Management checks | Who else checks |
|---|---|---|---|
| Phone app | A sign-in token from Microsoft Entra ID, got with Authorization Code and PKCE | The token's signature, expiry and audience | `booking-api` still checks that a fan can only see their own tickets |
| Web site | A secure session cookie; the tokens stay inside `web-bff` | Nothing about identity: it passes the cookie through and applies an IP-based limit | `web-bff` checks the cookie and holds the tokens |
| Venue scanner | A subscription key for its venue, plus a client certificate on the scanner (check the current docs for client certificate support in your tier) | The key, the certificate and the venue's quota | `booking-api` checks the ticket belongs to that venue's event |

The phone and the web site differ because a browser is a risky place to keep tokens. The current best practice for browser apps (RFC 10017, published in August 2026) ranks a BFF that keeps tokens on the server as the first choice. So the web site gets a cookie, and `web-bff` does the token work. You'll see this again in the BFF section.

> **Watch out!** Auth offload means the gateway **authenticates** the caller (who are you?). It doesn't mean services can skip **authorisation** (what may you do?). `booking-api` must still check that fan 1001 can't fetch fan 1002's tickets. The gateway checks the wristband; the stall still checks you ordered the food you're collecting.

**Edge cases and exceptions:**

- **A valid token for a blocked fan.** A signed token stays valid until it expires, even if support blocks the fan a minute after it was issued. The gateway can't know without asking. Keep access tokens short-lived, and let `booking-api` check account status for money and tickets.
- **The certificate that expires on a Saturday.** Scanner client certificates have expiry dates. If a venue's certificate lapses on match day, every scan fails at the gate. Alert weeks ahead of expiry, per venue.
- **A leaked venue key.** A key copied into a public script lets anyone scan "as" that venue, within its limits. Revoke it, issue a new one from the developer portal, and pair keys with the client certificate so a key alone isn't enough.

#### When the gateway path goes wrong

**A scanner goes wild again.** A venue's scanners start retrying in a loop. This time the "Venue Partners" product limits each venue's subscription to 20 calls a second. API Management answers the extra calls with **HTTP 429 Too Many Requests** and a `Retry-After` header. `booking-api` never sees the flood. The other eleven venues, and every fan, carry on as normal. Rajendra gets an alert naming the venue, and Milind calls the venue's IT team.

**A backend is slow.** If `mobile-bff` takes too long, API Management stops waiting after a set timeout and returns an error quickly, instead of holding thousands of connections open. API Management backends can also have a circuit breaker rule that stops sending traffic to a failing backend for a short time (check the current docs for the options in your tier). [Chapter 7](#arch-resilience) explains timeouts and circuit breakers properly.

**The gateway itself has trouble.** This is the real risk of a single front door: if API Management is down, everything is down. MelaPass runs it with more than one **unit** (a unit is one slice of gateway capacity), so one unit failing doesn't stop traffic, and Front Door health probes report trouble at once. In year two, the second deployment stamp in West Europe brings a second gateway, which [Chapter 9](#arch-change-scale-patterns) covers.

**A token is expired or forged.** API Management rejects it with **401 Unauthorized** at the door. The request never reaches a service, never uses a database connection and never appears in a service log.

#### A rate limit, worked through

Two of the limits from this chapter, with a stopwatch (illustrative traffic):

| Caller | Limit | Normal traffic | A bad minute |
|---|---|---|---|
| One signed-in fan | 20 calls every 10 seconds | 3 or 4 calls per screen | Pressing refresh 30 times: calls 21 to 30 get **429** with `Retry-After`, and nothing reaches `mobile-bff` |
| One venue's scanners | 20 calls a second | 8 scanners, about 1 scan each a second | The retry bug: 1,200 calls a second, of which 20 pass and the rest get **429** |

The limit turns "one caller misbehaving" into "one caller waiting". Everybody else never notices.

> **Boundary check:** per-caller limits stop **one** noisy caller, not a crowd. 40,000 well-behaved fans, each under 2 calls a second, can still send up to 80,000 calls a second. A crowd needs queue-based load levelling, the virtual waiting room in [Chapter 9](#arch-change-scale-patterns), not a tighter limit.

**Edge cases and exceptions:**

- **A client that ignores `Retry-After`** keeps knocking and keeps getting cheap 429s. The gateway absorbs it, but the client's own users see errors, so publish the retry rules in the developer portal.
- **A limit set from an average.** Limits sized from a quiet Tuesday throttle real traffic on the busiest day. Size them from the peak, with headroom, and watch how often good callers get 429.
- **Shared identity.** If many devices share one key, they share one limit. Limit by the most specific identity you have: the fan, the device's certificate, then the venue.

> **Mini-challenge:** Milind signs a stadium with 30 scanners at its main gate. At 18:00 the gates open, and each scanner reads about one ticket a second. The "Venue Partners" limit is 20 calls a second per venue. Predict the next ten minutes, and say what you'd change.

<details><summary>Answer</summary>

About 30 scans a second against a limit of 20: a third of scans get 429, scanners retry, the retries also count, and the queue at the gate grows. The limit is right for the venues it was sized for, and wrong for this one. Size each venue's limit from its scanner count and scan rate, with headroom (for example, separate products or subscriptions for small and large venues), and count calls per scanner certificate as well, so one faulty scanner can't use up the whole venue's allowance.

</details>

### API gateway: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | A reasonable alternative |
|---|---|---|---|
| Global edge | **Azure Front Door** (Standard or Premium) `afd-melapass` | Close to every fan; WAF, TLS and static caching at the edge; health probes | Nothing at the edge, if all users are in one region and you accept less protection |
| API gateway | **Azure API Management** `apim-melapass-prod-uks`, Standard v2 tier | Policies for tokens, limits, caching and versions; products and keys for partners; a developer portal | YARP (a .NET reverse proxy library) in your own container, if you only need routing |
| Identity provider | **Microsoft Entra ID** (and Entra External ID for fan sign-in) | Issues the tokens the gateway checks; no passwords stored by MelaPass | Any OpenID Connect provider |
| Secrets the gateway needs | **Key Vault** `kv-melapass-prod-uks`, referenced from API Management named values | Certificates and secrets stay in one place and rotate without editing policies | Plain named values (fine for non-secrets only) |
| Backends | **Azure Container Apps** in `cae-melapass-prod-uks` | The BFFs and `booking-api` already run there; services have no public address | Azure Kubernetes Service or App Service |
| Monitoring | **Application Insights** `appi-melapass-prod-uks` and **Log Analytics** `log-melapass-prod-uks` | One place for every call, every 429 and every 401 | Azure Monitor workbooks over the same data |

#### Gateway, load balancer, Front Door or Application Gateway?

Beginners often mix these up, because they all "sit in front". Each one reads a different amount of the request and works at a different scale. Here they are as people at a large event:

- **Azure Load Balancer** is a traffic marshal at a junction. It waves cars into open lanes without reading anything on them. It works on network connections (layer 4), not web requests, and stays inside one region.
- **Application Gateway** is a receptionist in one building. It reads the address on each envelope (the web request's host and path), sends it to the right office, and has a security guard (WAF). It lives inside your virtual network in one region.
- **Azure Front Door** is a network of entrances in every town. Each fan uses the nearest one. It reads web requests, has a WAF, caches files, and sends traffic to the nearest healthy region.
- **Azure API Management** is the API concierge. It knows each caller by name (token or key), what plan they are on (product), how often they may call, which version they speak, and how to rewrite a request. It thinks in APIs, not in websites.

| | Load Balancer | Application Gateway | Front Door | API Management |
|---|---|---|---|---|
| Reads the web request? | No | Yes | Yes | Yes, and understands APIs |
| Where it runs | One region | One region, in your VNet | Global edge | One region per instance (more regions need a Premium tier; check the docs) |
| Web application firewall | No | Yes (v2) | Yes | No (put a WAF in front) |
| Knows who the caller is? | No | No | No | Yes: tokens, keys, products |
| Rate limits per caller | No | Only by WAF rule | Only by WAF rule | Yes, per key, user or any value |
| Caching | No | No | Yes, files and pages | Yes, API responses |
| API versions and developer portal | No | No | No | Yes |
| At MelaPass | Used for you, under Container Apps | Not needed | Yes: `afd-melapass` | Yes: `apim-melapass-prod-uks` |

The usual order, from the internet inwards, looks like this:

```text
  Internet
     |
     v
 [ Azure Front Door ]    global: WAF, TLS, cache
     |
     v
 [ API Management ]      APIs: who, how often,
     |                   which version, where
     v
 [ Container Apps ingress ]   regional, built in
     |     (a load balancer works under here)
     v
 [ web-bff | mobile-bff | booking-api | ... ]
```

Read it from the top. Front Door is the first thing a request meets, anywhere in the world. API Management applies the API rules. The Container Apps environment's built-in ingress gets the request to the right container, with a load balancer doing its job underneath, which you never manage yourself. Application Gateway would sit where API Management is if MelaPass had a regional web app that needed a WAF inside its own network, but it didn't need one.

> **Boundary check:** these four stack; they don't replace each other. API Management doesn't have its own WAF, and Front Door doesn't know who the caller is. Asking one product to do another's job is how a design gets a gap nobody drew.

**Edge cases and exceptions:**

- **Two WAFs in one path.** Front Door's WAF plus an Application Gateway WAF behind it means two rule sets to tune and two places a good request can be blocked. Run one WAF on internet traffic unless you have a specific reason for two.
- **Containers on AKS.** Teams on Kubernetes often meet **Application Gateway for Containers**, a newer regional option built for that platform. It's a regional front, like Application Gateway, not a replacement for API Management.

> **Watch out!** Two retirements to know about. **Application Gateway v1** retired on 28 April 2026, so use v2 for anything new. **Azure Front Door (classic)** retires on 31 March 2027 and stopped accepting new profiles in August 2025, so new work uses Front Door Standard or Premium.

> **Mini-challenge:** in year two, MelaPass builds a staff-only admin site for one region. It runs inside the virtual network, needs a web application firewall, and has no partners and no public API. Which of the four "front" services do you put in front of it?

<details><summary>Answer</summary>

**Application Gateway** (v2 with WAF): a regional, in-network web front with a firewall. Front Door is for global, internet-facing traffic, and API Management adds keys, products and versions that a single staff site doesn't need. Load Balancer can't read web requests at all.

</details>

#### API Management tiers, simply

API Management comes in two families. The **classic** tiers are Consumption, Developer, Basic, Standard and Premium. The newer **v2** tiers are **Basic v2**, **Standard v2** and **Premium v2**, and all three are generally available.

| Tier | Good for | Scale |
|---|---|---|
| Developer (classic) | Trying things out and test environments; not for production | Small, fixed (check the docs) |
| Consumption (classic) | Small or very spiky APIs where you want to pay per call | Scales for you (check which policies it supports) |
| Basic v2 | Small production APIs | Up to 10 units |
| Standard v2 | Most production workloads; can reach backends in a virtual network (check the current docs for the networking options per tier) | Up to 10 units |
| Premium v2 | Large, network-isolated or demanding workloads | Up to 30 units; in 35 regions as of November 2026 |

MelaPass picked **Standard v2 with two units** for production, and a Developer tier instance for the test environment. Two units means one can fail without taking the front door down. A **unit** is a slice of capacity you pay for whether or not traffic arrives, so the gateway is a cost you pay for idle capacity, unlike Functions. Ujwala accepted that once Sudhir compared it with "one bad scanner update taking down a Saturday sale".

> **Boundary check:** a tier is not a slider. Moving between the classic and v2 families is closer to a migration than a setting change (check the current docs for what can be changed in place), so choose the family with next year's networking and regions in mind.

**Edge cases and exceptions:**

- **The test gateway is a different product.** The Developer tier isn't for production and doesn't behave like Standard v2 in every way. Test networking and scaling on the same tier you run.
- **Not every policy runs on every tier.** Consumption, classic and v2 tiers differ in the policies and features they support (check the current docs). Check before you design around one.

The whole picture with Azure product names:

```mermaid
flowchart LR
  clients["Web, phone app<br/>and venue scanners"]
  fd["Azure Front Door<br/>afd-melapass, WAF"]
  subgraph apimbox["API Management: apim-melapass-prod-uks"]
    gw["Gateway<br/>policies"]
    portal["Developer portal<br/>for venues"]
  end
  entra["Microsoft Entra ID"]
  kv["Key Vault<br/>kv-melapass-prod-uks"]
  subgraph cae["Azure Container Apps: cae-melapass-prod-uks"]
    wb["web-bff"]
    mb["mobile-bff"]
    bk["booking-api"]
  end
  appi["Application Insights<br/>appi-melapass-prod-uks"]
  clients --> fd
  fd --> gw
  gw -.->|"signing keys"| entra
  gw -.->|"named values"| kv
  gw --> wb
  gw --> mb
  gw -->|"Venue Partners product"| bk
  gw -.-> appi
```

Every client enters through Azure Front Door, which passes requests to the API Management gateway. The gateway fetches Entra ID's signing keys to check tokens, reads secrets through Key Vault named values, and routes to the two BFFs or, for venue scanners, straight to `booking-api` through the partner product. Venues get their keys from the developer portal. Every call is logged to Application Insights.

#### Build it: the gateway and one API

This `az` CLI sketch creates the gateway and imports the mobile BFF's API description. Shape only: check the current docs for the exact v2 SKU name and flags.

```bash
# 1. Create the gateway: Standard v2, two units, UK South.
az apim create \
  --name apim-melapass-prod-uks \
  --resource-group rg-melapass-prod-uks \
  --location uksouth \
  --publisher-name "MelaPass" \
  --publisher-email platform@melapass.example \
  --sku-name StandardV2 --sku-capacity 2

# 2. Import mobile-bff's OpenAPI file as the API at /mobile/v1.
az apim api import \
  --resource-group rg-melapass-prod-uks \
  --service-name apim-melapass-prod-uks \
  --api-id mobile-v1 --path mobile/v1 \
  --specification-format OpenApi \
  --specification-path ./openapi/mobile-v1.json \
  --service-url "https://mobile-bff.internal.<your-environment-domain>"
```

Then the policy does the real work. Below is the **effective** policy for the "MelaPass Mobile" API: the Front Door check (which really lives once at the All APIs scope) and the token check (on the product) are written out in one place so you can read the whole pipeline together. In the portal, each sits at its own scope and arrives here through `<base />`. Shape only: check each policy's reference page.

```xml
<policies>
  <inbound>
    <base />
    <!-- Only accept requests that came through our own Front Door. -->
    <check-header name="X-Azure-FDID" failed-check-httpcode="403"
                  failed-check-error-message="Not via Front Door" ignore-case="true">
      <value>{{front-door-id}}</value>
    </check-header>
    <!-- Auth offload: reject bad or expired Entra tokens at the door. -->
    <validate-azure-ad-token tenant-id="{{entra-tenant-id}}" output-token-variable-name="jwt">
      <audiences><audience>{{mobile-api-audience}}</audience></audiences>
    </validate-azure-ad-token>
    <!-- Fairness: 20 calls every 10 seconds for each signed-in fan. -->
    <rate-limit-by-key calls="20" renewal-period="10"
        counter-key="@(((Jwt)context.Variables["jwt"]).Subject)" />
  </inbound>
  <outbound>
    <base />
    <!-- Hide internal details from the outside world. -->
    <set-header name="X-Powered-By" exists-action="delete" />
  </outbound>
</policies>
```

Line by line: `check-header` rejects anything that didn't come through MelaPass's Front Door profile, so nobody can skip the WAF by calling API Management directly. `validate-azure-ad-token` checks the fan's token and saves it in a variable called `jwt`. `rate-limit-by-key` counts calls per fan, using the token's subject (the fan's ID), not their IP address. Behind Front Door, the IP address the gateway sees is Front Door's own, so an IP-based limit would lump thousands of fans together. The `{{...}}` values are **named values**, settings stored in API Management (secrets among them come from Key Vault), so the policy holds no secrets.

> **Watch out!** Rate-limit counters in a gateway with several units are kept close to each unit, so limits are approximate, not exact. Treat them as a safety fence, not as billing. Check the current docs for how counters are shared in your tier.

> **Boundary check:** an API Management instance lives in one region, so it's a regional front door. If UK South has a bad day, so does the gateway. More regions need a Premium tier or a second instance per stamp (check the current docs), which is what MelaPass does in year two.

**Edge cases and exceptions:**

- **Half a lock.** The `X-Azure-FDID` check stops casual bypass, but anyone who learns the ID could send the header themselves. Pair it with network rules that only accept traffic from Front Door (the `AzureFrontDoor.Backend` service tag), or a private connection.
- **Portal edits are live edits.** A policy changed in the portal applies to every call at once. Use revisions to test a change before making it current, and keep the real copy in Git.
- **Rotated secrets arrive late.** Named values backed by Key Vault are refreshed on a schedule, not the moment you rotate (check the current docs for the interval). Overlap old and new secrets during a rotation.

### API gateway: Real-World Use Case

**The feature:** the **Venue Partners** API, which lets venue scanners check tickets at the gate, and the clean-up of every public address.

**The problem.** One venue's scanner bug sent 1,200 requests a second straight to `booking-api` during the Holi Colour Run gate opening, and Rajendra could only block all scanners or none. Milind had twelve more venues waiting. Three services were public, with three different ways of checking tokens.

**The choice.** Sudhir and you set up `afd-melapass` and `apim-melapass-prod-uks` in two weeks. Pournima did the first API import and found it oddly satisfying. The team made three decisions:

- **One product per audience.** "MelaPass Apps" for the web site and phone app, and "Venue Partners" for scanners. Each venue gets its own subscription key from the developer portal, a limit of 20 calls a second, and a quota of 50,000 calls a day. Milind can now hand out a key on Monday and revoke it on Tuesday without a deploy.
- **Services go private.** `catalogue-api`, `booking-api` and `payments-api` lost their public addresses. Their Container Apps ingress was set to internal, so only apps inside `cae-melapass-prod-uks`, and API Management through the virtual network, can reach them.
- **Versions in the path.** The mobile API is published as `/mobile/v1`. When the event home screen changed shape a month later, the team published `/mobile/v2` next to it. Phones that hadn't updated kept calling `v1` for six months until fewer than 2% did.

**The outcome.** Illustrative numbers from the first month:

| Measure | Before | After |
|---|---|---|
| Services with a public address | 3 | 0 |
| Places that check sign-in tokens | 3, each different | 1 gateway policy, plus authorisation inside services |
| Venues on the partner API | 3, with shared keys | 15, each with its own key and limits |
| Worst scanner incident | 1,200 calls a second reaching `booking-api` | Capped at 20 a second for that venue; extra calls get 429 |
| Effect of a buggy scanner on fan sales | Checkout slowed for everyone | None measurable |
| Extra time added by Front Door and the gateway | n/a | About 10 to 15 milliseconds per call |
| Old app versions broken by a change | 1 crash in the last month | 0, thanks to `/v1` and `/v2` |

A month later, a different venue's scanners hit the same retry bug. Rajendra's phone buzzed with "Venue 7 is receiving 429s". He forwarded it to Milind, who called the venue. Nothing else happened. "That," Rajendra said, "is the most boring incident I've ever had. I love it."

**Elsewhere in the industry.** Most banks that offer open-banking APIs publish them through an API gateway, where each partner app has its own key, quota and version, and the core banking systems are never exposed directly.

> **Boundary check:** 10 to 15 ms per call is nothing on a fan's screen. It would add up fast on chatty service-to-service calls, which is why services call each other inside the Container Apps environment, never through the public gateway.

**Edge cases and exceptions:**

- **Revoking a key on match day.** Revoking a venue's key stops its scanners mid-entry. Agree a process with each venue, with a spare key, before you ever need it.
- **The last 2% on `v1`.** When `/mobile/v1` finally retires, those phones should get a friendly "please update" response from the gateway, not a bare 404.

### API gateway: Trade-offs (Pros & Cons)

| | Pros | Cons |
|---|---|---|
| **Security** | One place to check tokens and keys; services have no public address; one WAF at the edge | One misconfigured policy can open or close everything at once |
| **Operations** | One place for logs, limits and alerts; per-caller control (block one venue, not all) | A new critical component that must be highly available and monitored |
| **Latency** | Caching can make some calls faster | Every call takes an extra hop, usually a few milliseconds |
| **Cost** | Saves building the same features in every service | Gateway units cost money around the clock; you pay for idle capacity |
| **Complexity** | Clients see one simple address and stable versions | Policy XML and expressions are a new skill; config must be managed as code |
| **Team skills** | Services teams stop rewriting auth and limits | Someone must own the gateway and review changes to shared policies |
| **Change** | Versions let you change services without breaking old clients | Every team's API passes through one shared config, which can become a bottleneck |

**Use it when:**

- you have more than a couple of services, or more than one kind of client;
- outside parties (partners, venues, other companies) call your APIs and need keys, quotas and docs;
- you want one consistent place for sign-in checks, rate limits and logging;
- old clients, such as phones that don't update, must keep working while services change.

**Avoid it when:**

- you have one app and one API; the app's own middleware and Front Door are enough;
- you are tempted to use it to hold business rules or to stitch many services together (that is a BFF's or a service's job);
- you can't run it highly available; a single-unit gateway is a single point of failure for everything;
- every millisecond matters for internal service-to-service calls; those should talk directly inside the network, not via the public gateway.

> **Mini-challenge:** Ganesh needs to put something in front of a small internal API used by three of MelaPass's own services: no partners, no outside callers, no versions yet. Does it go behind `apim-melapass-prod-uks`?

<details><summary>Answer</summary>

No. That's internal service-to-service traffic, which should stay inside the Container Apps environment. If it needs routing later, a small reverse proxy such as YARP is enough. API Management earns its keep with many callers, outside parties, keys, quotas and versions, and this API has none of them.

</details>

**Rule of thumb:** put one gateway at the edge for cross-cutting chores (who, how often, where, which version) and keep it boring; if a policy needs an `if` about tickets, seats or prices, it belongs in a service.

> **Boundary check:** a gateway's costs arrive on day one (units, a new skill, a critical component), while its benefits grow with each new client, partner and service. With one app and one API, you pay the cost and wait for benefits that may never come.

**Edge cases and exceptions:**

- **"Is it the gateway?"** When everything passes one door, every incident starts with that question. Give the gateway its own dashboard (429s, 401s, and gateway time against backend time) so the answer takes a minute, not an hour.
- **The portal hotfix.** A policy fixed by hand in the portal and never copied to Git is undone by the next pipeline run. Fix it in Git, even at 3 a.m.

> 🔗 **Deep dive:** the reception-desk view of API Management and its policies is in [Services: Azure API Management, the reception desk](#services-gateways/h-azure-api-management-the-reception-desk); what to offload and what never to offload is in [Design Patterns: Pattern Gateway Offloading](#dp-gateway-bff/h-pattern-gateway-offloading); production tiers and settings are in [Azure Services: Azure API Management](#azs-integration/h-azure-api-management).

## Backend-for-frontend

### Backend-for-frontend: The Simple Concept

Imagine a busy company with two directors and one set of departments: sales, finance and operations.

The **managing director** wants a single page every morning: three numbers and a red, amber or green light. The **engineering director** wants the full detail: every chart, every figure, the raw notes. If both of them walked round the departments themselves, they would each make three trips and get the same thick reports, and the managing director would throw most of hers away.

So each director has a **personal assistant**. Every morning, each assistant visits the departments **at the same time** (one rings sales while another email goes to finance), collects what their director needs, throws away the rest, and puts it in the format their director likes. If finance is late, the managing director's assistant still delivers the page, with "finance figures to follow" at the bottom.

That is a **backend-for-frontend (BFF)**: a small service that works for **one kind of client**. It calls several services on the client's behalf, combines the answers, trims them to what that screen draws, and formats them the way that client likes.

Where the analogy breaks: an assistant can wait all morning for finance. A BFF has a few hundred milliseconds, so it must decide in advance which parts of the page can be left out when a department is late.

| In the company | In MelaPass |
|---|---|
| The managing director, who wants one short page | The **phone app**, which wants small, combined responses on a weak signal |
| The engineering director, who wants all the detail | The **web site**, which shows rich pages on big screens |
| A personal assistant for each director | `mobile-bff` and `web-bff`, one per kind of client |
| The departments | The services: `catalogue-api`, `booking-api`, `payments-api` |
| Asking several departments at the same time | **Parallel calls** from the BFF to the services |
| Throwing away pages the director won't read | **Trimming** the response to the fields the screen uses |
| "Finance figures to follow" | A **partial response** when one service is slow |
| An outside supplier who has their own contract with the company | The **venue scanners**, which use a partner API product, not a BFF |

The last row is important. A BFF is for **your own** front ends, the ones you design and ship. You change the BFF whenever the app changes, often in the same pull request. An outside party, like a venue's scanner software, needs the opposite: a stable, documented contract that doesn't change every time your app does. That is what the "Venue Partners" product in API Management gives them.

> **In plain English:** a BFF is a waiter who knows your table. You order once, and they bring everything from different kitchens on one tray, cut the way you like it.

How does a BFF differ from the gateway?

| | API gateway | Backend-for-frontend |
|---|---|---|
| How many | One, shared by everyone | One per kind of client |
| Knows about screens? | No | Yes, that's its whole job |
| Main jobs | Who, how often, where, which version | Combine, trim and shape data for one app |
| Who owns it | The platform team | The team that builds that app |
| Changes | Rarely | Every time the app's screens change |
| MelaPass | `apim-melapass-prod-uks` | `web-bff` and `mobile-bff` |

> **Aha!** A gateway and a BFF are not rivals. The gateway is the shared front door. Behind it, each app has its own assistant. MelaPass uses both, in that order.

> **Boundary check:** a BFF cuts round trips **from the device**, not work **in the back end**. The same three service calls still happen; they just happen side by side, a few milliseconds apart, inside Azure. A BFF can hide a slow service from the screen, but it can't make it faster.

**Edge cases and exceptions:**

- **A BFF that starts keeping data.** It's tempting to cache event details inside `mobile-bff`. Then each app has its own copy of the truth, going stale at its own speed. Keep BFFs stateless; `web-bff`'s session store holds sessions, nothing else.
- **A tablet app arrives.** A tablet usually shares `mobile-bff`, with an endpoint shaped for its bigger screen. Split it into its own BFF only when a separate team or very different screens demand it.

### Backend-for-frontend: How It Works (The Flow)

Here is the event home screen on Rupali's phone, after the change.

1. **The phone makes one call:** `GET /mobile/v1/events/holi-colour-run/home`, with the fan's token. Front Door and API Management check it, as you saw in the gateway section.
2. **API Management routes it** to `mobile-bff`.
3. **`mobile-bff` makes three calls at the same time**, inside the Container Apps environment:
   - `catalogue-api`: `GET /events/holi-colour-run`, for the title, times, prices and images;
   - `booking-api`: `GET /events/holi-colour-run/availability`, the read model from [Chapter 5](#arch-cqrs), served from Redis;
   - `booking-api`: `GET /me/tickets?eventId=holi-colour-run`, passing the fan's identity, to find tickets this fan already has.
4. **`mobile-bff` combines and trims.** From the 12 KB event details and the availability document it keeps the title, the start time, the badge, and "seats free" for each block. It adds the fan's seat labels. It drops the long description, the full venue address and the high-resolution image URLs, and replaces them with a phone-sized image link.
5. **If the tickets call is slow**, `mobile-bff` waits only a short time, then returns the event without the "your tickets" panel and with `ticketsPending: true`. The app shows the event straight away and quietly fetches the tickets a moment later.
6. **`mobile-bff` returns about 4 KB of JSON** in one response.

```text
 +------------------+
 | Rupali's phone   |
 +------------------+
          | (1) one call
          v
 +------------------+
 | Front Door, APIM |
 +------------------+
          | (2)
          v
 +------------------+      (3a)     +---------------+
 |    mobile-bff    | ------------> | catalogue-api |
 |                  |               +---------------+
 | (4) combine,     |   (3b) (3c)   +---------------+
 |     trim, shape  | ------------> |  booking-api  |
 +------------------+               +---------------+
          | (6) about 4 KB
          v
       the phone
```

The phone makes one call (1), which reaches `mobile-bff` through the front door (2). `mobile-bff` calls `catalogue-api` for the details (3a) and `booking-api` for availability and the fan's tickets (3b and 3c), all in parallel, so the wait is as long as the slowest call, not the sum. It combines and trims the results (4) and sends back one small response (6). Step 5, the slow-service case, is shown below.

Before the BFF, the phone made six calls over the mobile network, some of them one after another. Each call over weak 4G pays the full round trip to the data centre. After the BFF, the phone pays one round trip, and the other calls happen inside Azure, a few milliseconds apart.

#### Six calls versus one, worked through

Take a crowded festival field (illustrative): a 500 ms round trip and about 300 kbit/s of usable bandwidth.

| | Before: six calls | After: `mobile-bff` |
|---|---|---|
| Round trips the phone waits for, one after another | 3 rounds: 3 × 500 ms = 1.5 s | 1 round: 0.5 s |
| Data downloaded | 180 KB: about 4.8 s | 4 KB: about 0.1 s |
| Service calls inside Azure | none | 3 in parallel, about 15 ms |
| Plus connection set-up and drawing | about 8 s in all | about 1.2 s in all |

The surprise is the second row: on a weak signal, the **payload** cost more than the number of calls. Trimming to what the screen draws mattered as much as combining.

The web site does the same thing through `web-bff`, but with a different shape. The web page shows a seat map, the full description, the line-up and related events, so `web-bff` returns more data and calls more services. `web-bff` also does one job `mobile-bff` doesn't: it handles **sign-in for the browser**. The browser gets only a secure, HTTP-only session cookie; `web-bff` keeps the tokens on the server and attaches them when it calls services. That is the BFF approach that RFC 10017 ranks first for browser apps, because a token that never reaches the browser can't be stolen by a malicious script on the page.

#### Browser sign-in through `web-bff`, step by step

Here's what "the tokens stay in `web-bff`" means in practice:

```mermaid
sequenceDiagram
  participant BR as Browser
  participant W as web-bff
  participant ID as Entra External ID
  participant R as Redis sessions
  participant B as booking-api
  BR->>W: Sign in
  W-->>BR: Redirect to the sign-in page
  BR->>ID: Fan signs in
  ID-->>BR: Redirect back with a one-time code
  BR->>W: The code
  W->>ID: Swap the code for tokens
  ID-->>W: Access and refresh tokens
  W->>R: Store tokens under a new session ID
  W-->>BR: Secure HTTP-only cookie with the session ID
  BR->>W: Show my tickets, with the cookie
  W->>R: Look up the session
  W->>B: Get tickets, with the access token
  B-->>W: Two tickets
  W-->>BR: Two tickets
```

The browser only ever holds a session ID in a cookie its scripts can't read. The tokens live in Redis, and `web-bff` attaches them to each service call. A malicious script on the page can still make requests while the fan is on the page, but it can't steal a token and use it elsewhere.

**Edge cases and exceptions:**

- **Cookies travel by themselves.** A browser sends the cookie with every request to `web-bff`, including ones started by another website. Use `SameSite` cookies and anti-forgery checks on anything that changes data, such as "hold this seat".
- **Refresh in one place.** When an access token expires, `web-bff` uses the refresh token and updates the session. Two replicas refreshing the same session at once can race, so make the refresh safe to repeat.

And the venue scanners? They don't get a BFF. Each scanner calls the **Venue Partners** product: `POST /partners/v1/scans` with the ticket code and its venue key. API Management checks the key and the venue's limits and sends the request straight to `booking-api`, which marks the ticket as used. The contract is small and stable, and it's written down in the developer portal.

```text
  Web browser      Phone app       Venue scanner
  (cookie)         (token)         (venue key)
      |               |                 |
      v               v                 v
 +--------------------------------------------+
 |   Azure Front Door  ->  API Management     |
 +--------------------------------------------+
      |               |                 |
      v               v                 |
 +---------+   +------------+           |
 | web-bff |   | mobile-bff |           |
 +---------+   +------------+           |
    |    \       /       |              |
    v     v     v        v              v
 +---------------+   +--------------------+
 | catalogue-api |   |    booking-api     |
 +---------------+   +--------------------+
```

This is the whole edge in one picture. Each kind of client proves itself differently: a cookie, a token or a venue key. All three pass through the same front door. The browser and the phone each have their own BFF, and both BFFs call the same services. The scanner skips the BFF layer and reaches `booking-api` through its partner product.

#### When a BFF call goes wrong

**One service is slow.** This is the classic risk of combining calls: the response is only as fast as the slowest call, and only as reliable as the least reliable one. `mobile-bff` treats the event details and availability as **required** and the fan's tickets as **optional**. If the tickets call doesn't answer within its short timeout, the BFF sends a partial response.

```mermaid
sequenceDiagram
  participant P as Phone app
  participant M as mobile-bff
  participant C as catalogue-api
  participant B as booking-api
  P->>M: GET event home
  par Ask all three at once
    M->>C: GET event details
    M->>B: GET availability
    M->>B: GET my tickets
  end
  C-->>M: Details in 15 ms
  B-->>M: Availability in 5 ms, from Redis
  Note over M,B: The tickets query is slow, timeout after 300 ms
  M-->>P: Event home, ticketsPending true
  P->>M: GET my tickets, a moment later
  M->>B: GET my tickets
  B-->>M: Two tickets
  M-->>P: Two tickets
```

The BFF asks for all three at once. The details and availability come back fast, but the tickets query is slow, so after 300 milliseconds the BFF stops waiting and sends the event home without the tickets, marked `ticketsPending`. The app draws the screen at once and asks for the tickets separately a moment later. The fan sees the event immediately and their tickets shortly after, instead of a spinner for eight seconds.

**A required call fails.** If `catalogue-api` or the availability call fails, there's nothing useful to show, so `mobile-bff` returns an error quickly and the app shows a friendly "try again" message. A BFF should never hang while it waits; [Chapter 7](#arch-resilience) adds timeouts, retries and circuit breakers to these calls.

**The BFF itself is overloaded.** During a drop, every phone's home screen hits `mobile-bff`. It runs on Container Apps with an HTTP scale rule, so it adds replicas as requests climb. Because it holds no data, it scales out easily. It is also a reason to keep the BFF thin: no database, no heavy work, just calls and shaping.

> **Boundary check:** a partial response works only when the screen was designed for it. `ticketsPending` is a contract between `mobile-bff` and the app. An old app version that doesn't know the flag shows "You have no tickets", which is worse than a spinner. Add flags only alongside an app release that understands them.

**Edge cases and exceptions:**

- **Timeouts that don't nest.** The BFF's limits must be shorter than API Management's, which must be shorter than the app's. Otherwise the gateway gives up first and the BFF keeps working for nobody.
- **Retries that multiply.** The standard resilience handler retries the required calls. If the app also retries the whole screen, one tap can become many back-end calls, as in the 27-call story in [Chapter 7](#arch-resilience). The optional tickets call, rightly, has no retries.
- **Fan-out under load.** One phone call becomes three back-end calls. 25,000 fans opening the event at 10:00 means 75,000 back-end calls, which is why availability comes from Redis.

> **Mini-challenge:** Rupali's next release adds a "friends going" panel, served by a new `social-api` that sometimes takes two seconds. Ganesh adds it to the event home endpoint as a fourth parallel call. What should `mobile-bff` do with it, and what happens to phones still on the previous app version?

<details><summary>Answer</summary>

Treat it as **optional**, like the tickets: a short timeout, no retries, and a `friendsPending` flag (or simply leave the panel out). Never let a social extra hold up the event page. Older apps are fine as long as the panel is an **added** field: they ignore what they don't know. Renaming or removing an existing field is what would break them.

</details>

### Backend-for-frontend: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | A reasonable alternative |
|---|---|---|---|
| Web BFF (`web-bff`) | **Azure Container Apps** | Scales on HTTP requests; runs next to the services, so calls between them are short | Azure App Service |
| Mobile BFF (`mobile-bff`) | **Azure Container Apps** | Same platform; scales separately from `web-bff`, so a mobile surge doesn't slow the web site | Azure Functions with HTTP triggers, for a very small BFF |
| Calls from BFFs to services | **Container Apps internal ingress**, inside `cae-melapass-prod-uks` | Services are reachable by name inside the environment and invisible from the internet | A service mesh, rarely worth it at this size |
| Browser sign-in for `web-bff` | **Microsoft Entra External ID** (fan accounts), with tokens kept in `web-bff` | Tokens never reach the browser; the browser gets a secure cookie | A dedicated token-handler component |
| Session store for `web-bff` | **Azure Managed Redis** `redis-melapass-prod-uks` | Every replica of `web-bff` can find the same session | Encrypted cookies only, if sessions are tiny |
| Partner contract for scanners | **API Management** product "Venue Partners" | Keys, quotas and docs for outside parties | A separate partner gateway, for very large partner programmes |
| Front door | **Azure Front Door** and **API Management** | Shared security and routing in front of both BFFs | Front Door straight to the BFFs, if you have no partners and few APIs |
| Monitoring | **Application Insights** `appi-melapass-prod-uks` | One trace from the phone's call through the BFF into each service | Azure Monitor workbooks |

```mermaid
flowchart LR
  web["Web browser"]
  phone["Phone app"]
  fd["Azure Front Door<br/>afd-melapass"]
  apim["API Management<br/>apim-melapass-prod-uks"]
  idp["Microsoft Entra External ID"]
  subgraph cae["Azure Container Apps: cae-melapass-prod-uks"]
    wb["web-bff"]
    mb["mobile-bff"]
    cat["catalogue-api"]
    book["booking-api"]
  end
  redis["Azure Managed Redis<br/>web-bff sessions"]
  appi["Application Insights<br/>appi-melapass-prod-uks"]
  web --> fd
  phone --> fd
  fd --> apim
  apim --> wb
  apim --> mb
  wb -.->|"sign-in"| idp
  wb --> redis
  wb --> cat
  wb --> book
  mb --> cat
  mb --> book
  cae -.-> appi
```

Both clients come in through Azure Front Door and API Management. The browser's traffic goes to `web-bff`, which signs the fan in with Microsoft Entra External ID and keeps the session in Azure Managed Redis. The phone's traffic goes to `mobile-bff`. Both BFFs call `catalogue-api` and `booking-api` inside the Container Apps environment, where those services have no public address. Everything reports to Application Insights.

#### Build it: the mobile BFF endpoint

This is the heart of `mobile-bff`, as a .NET 10 minimal API. It makes three calls in parallel, treats one as optional and returns a small response. Shape only: check the current docs for the resilience package options.

```csharp
var builder = WebApplication.CreateBuilder(args);
// Inside the Container Apps environment, an internal app is reachable by its name.
builder.Services.AddHttpClient("catalogue", c => c.BaseAddress = new("http://catalogue-api"))
    .AddStandardResilienceHandler();   // timeouts and retries (Chapter 7)
builder.Services.AddHttpClient("booking", c => c.BaseAddress = new("http://booking-api"))
    .AddStandardResilienceHandler();
builder.Services.AddHttpClient("mine", c => {
        c.BaseAddress = new("http://booking-api");
        c.Timeout = TimeSpan.FromMilliseconds(300); })   // optional data: don't wait long
    .AddHeaderPropagation();            // pass the fan's token on to booking-api
builder.Services.AddHeaderPropagation(o => o.Headers.Add("Authorization"));
var app = builder.Build();
app.UseHeaderPropagation();

// API Management forwards /mobile/v1/events/{id}/home to this route.
app.MapGet("/events/{id}/home", async (string id, IHttpClientFactory http) =>
{
    // (3) Start all three calls before awaiting any, so they run at the same time.
    var infoTask = http.CreateClient("catalogue").GetFromJsonAsync<EventInfo>($"/events/{id}");
    var seatTask = http.CreateClient("booking").GetFromJsonAsync<Availability>($"/events/{id}/availability");
    var mineTask = http.CreateClient("mine").GetFromJsonAsync<string[]>($"/me/tickets?eventId={id}");
    var info = await infoTask; var seats = await seatTask;   // required: fail if these fail
    string[]? mine = null;
    try { mine = await mineTask; } catch { }           // (5) optional: send the page anyway
    // (4) Return only what the phone draws.
    return Results.Ok(new { info!.Title, info.StartsAt, seats!.Badge,
        Blocks = seats.Blocks.ToDictionary(b => b.Key, b => b.Value.Free),
        MyTickets = mine, TicketsPending = mine is null });
});
app.Run();

record EventInfo(string Title, DateTimeOffset StartsAt);
record Block(int Free);
record Availability(string? Badge, Dictionary<string, Block> Blocks);
```

What each part does:

- **Named HTTP clients** point at `catalogue-api` and `booking-api` by name. In Container Apps, an app with internal ingress can be called by its name from any app in the same environment.
- **`AddStandardResilienceHandler()`** (from `Microsoft.Extensions.Http.Resilience`) adds sensible timeouts and retries to the two required calls. Chapter 7 explains what it does.
- The **`mine` client** also points at `booking-api`, but with a short 300 ms timeout, because the fan's tickets are optional.
- **Header propagation** passes the fan's `Authorization` header to `booking-api`, so `booking-api` can check that the fan only sees their own tickets. Passing the token along is the simplest option; the On-Behalf-Of flow, where the BFF swaps it for a token meant for `booking-api`, is the stricter one.
- **Starting both calls before awaiting** either is what makes them parallel. If you wrote `await` on the first before starting the second, they would run one after the other.
- The **anonymous object** at the end is the trimmed response. Nothing else leaves the BFF.

> **Try this yourself:** run `mobile-bff` locally with a fake `booking-api` whose `/me/tickets` sleeps for one second. Call the endpoint and check you get the event with `TicketsPending: true` in about 300 ms. Then make the fake `catalogue-api` return 500 and see the whole call fail, as it should.

> **Boundary check:** header propagation forwards the fan's own token, so `booking-api` must accept tokens issued for the mobile API's audience. That's simple, but one token now opens two doors. The On-Behalf-Of flow narrows it to a token meant only for `booking-api`, at the cost of a token exchange (cached per fan).

**Edge cases and exceptions:**

- **Two timeouts on one client.** The `mine` client's 300 ms `Timeout` caps the whole request. Add the standard resilience handler to it later, and its own retries and timeouts sit inside those 300 ms and rarely get to run. Choose one place for the limit.
- **The session store goes down.** If `redis-melapass-prod-uks` is unavailable, `web-bff` can't find sessions and every web fan looks signed out. Treat it as part of the sign-in path.
- **Scale-out lags the crowd.** An HTTP scale rule reacts to requests, but new replicas take time to start, and a drop arrives in seconds. Raise the minimum replicas before a big drop.

### Backend-for-frontend: Real-World Use Case

**The feature:** the event home screen in the phone app, and the matching page on the web site.

**The problem.** On a weak festival signal, Rupali's event home screen made six calls, downloaded about 180 KB and took 8 seconds. The web site wanted more data on the same screen, so every change to the shared services for one client risked breaking the other. Two weeks earlier, the web team had renamed a field for the web site and crashed older phones.

**The choice.** Rupali built `mobile-bff` herself, with Ganesh pairing on the first endpoint. Sudhir set one ownership rule: **the team that builds the app owns its BFF**. Rupali's mobile team owns `mobile-bff`, and the web team owns `web-bff`. A screen change and its BFF change ship together, often in the same pull request, so nobody waits for another team.

Pournima asked the obvious question. "Why two BFFs? Couldn't we have one, with `?client=mobile` on the URL?"

"You could start that way," Sudhir said, "and in a year you'd have a file full of `if mobile ... else ...`. Every web change would need a mobile test, and every mobile release would wait for the web team's review. Two small BFFs, each owned by the team that uses it, stay simple. The day you have three apps with exactly the same screens, merge them. Until then, keep them apart."

Ganesh raised the risk on the other side. "And the day someone puts the refund rules in `mobile-bff` because it's quicker?"

"Then the web site's refund rules and the phone's refund rules drift apart, and one of them is wrong," Sudhir said. "Rules live in services. BFFs only gather and shape."

**The outcome.** Illustrative numbers on a throttled 4G connection:

| Measure | Before | After `mobile-bff` |
|---|---|---|
| Calls from the phone for the event home screen | 6 | 1 |
| Data downloaded | about 180 KB | about 4 KB |
| Time to draw the screen (slowest 5%) | 8 seconds | 1.2 seconds |
| Screen shown when `booking-api` is slow | Spinner until timeout | Event at once, tickets a moment later |
| Older app versions broken by web changes | 1 in the last month | 0 |
| Mobile releases waiting on another team's review | Most | None |

Ujwala's question was, as ever, cost. Two extra container apps cost very little, because they hold no data and scale down at night. The bigger saving was in support tickets: complaints about "the app is slow at the festival" fell by about two-thirds over the summer.

**Elsewhere in the industry.** Most streaming and shopping apps that run on phones, TVs and web browsers keep a separate backend for each kind of device, because a TV remote, a phone screen and a laptop need very different amounts of data from the same catalogue.

> **Boundary check:** "the app team owns its BFF" works only if that team can run a service: deployments, logs and an on-call rota. Rupali's team got there by pairing with Ganesh. Without that, the BFF becomes nobody's, and slowly turns into everybody's.

**Edge cases and exceptions:**

- **Shared needs that aren't rules.** Both BFFs format prices for display. A small shared library for formatting is fine; a shared library holding **pricing rules** is a service in disguise.
- **A screen used by both apps.** When the web and phone need the same new data, add it to the **service** once, then shape it in each BFF. Don't make one BFF call the other.

### Backend-for-frontend: Trade-offs (Pros & Cons)

| | Pros | Cons |
|---|---|---|
| **Latency** | One round trip from the device; parallel calls inside Azure | One more hop for every call; the BFF waits for the slowest required service |
| **Payload size** | Phones get only what they draw: smaller, faster, cheaper on data plans | Each BFF must be updated when a screen changes |
| **Team independence** | Each app team owns its BFF and ships at its own pace | More services to build, deploy and watch |
| **Security** | `web-bff` keeps tokens off the browser; services stay private | A BFF is another component that handles tokens and must be secured |
| **Cost** | Small and stateless, so cheap at low volume | Each BFF is another always-on app if you don't let it scale down |
| **Complexity** | Clients become simpler; services don't need client-specific endpoints | Risk of the same logic being copied into each BFF |
| **Operations** | Partial responses keep screens working when one service is slow | Tracing a call now spans device, gateway, BFF and services; you need good distributed tracing |

**Use it when:**

- you have two or more kinds of client (web, phone, TV, kiosk) whose screens need different shapes of data;
- a device on a slow network has to make several calls to draw one screen;
- different teams build different apps and keep stepping on each other's toes in shared services;
- a browser app needs to keep tokens off the browser (the `web-bff` case).

**Avoid it when:**

- you have one client, or all your clients need the same data in the same shape;
- the BFF would only pass calls through unchanged; that's just an extra hop;
- you would put business rules in it (prices, refunds, seat rules), because they would drift apart between BFFs;
- the "client" is an outside party, such as a venue's scanner software; give them a stable partner API instead.

**Edge cases and exceptions:**

- **GraphQL instead of BFFs.** One GraphQL endpoint lets each client ask for exactly the fields it wants. It replaces per-app shaping with a shared schema, which then needs its own owner and its own limits on expensive queries. It's a different trade, not a free one.
- **A BFF per platform.** iPhone and Android apps usually draw the same screens from the same team, so they share `mobile-bff`. Split by **experience** and **team**, not by operating system.

**Rule of thumb:** one BFF per kind of user experience, owned by the team that builds that experience, holding no data and no business rules; if two BFFs start sharing logic, push that logic down into a service.

> **Boundary check:** the case for a BFF grows with the difference between your clients. If the phone and web screens converge (a responsive web app, say), the second BFF stops paying for itself. Merge them when they're doing the same job.

> 🔗 **Deep dive:** the strict version of the pattern, including who owns a BFF and how to version it, is in [Design Patterns: Pattern Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends); a mobile BFF built with YARP plus aggregation is in [Services: The Mobile BFF in code](#services-gateways/h-the-mobile-bff-in-code-yarp-plus-aggregation); how a BFF keeps tokens out of the browser is in [Security: The BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser).

## The "gateway becomes a monolith" trap

Three weeks after the new front door went live, Milind came to the stand-up with a request. "Loyalty members should get early-bird prices when Diwali on the Common goes on sale again later this year. The booking team is busy until next month. Couldn't we add a policy in API Management that knocks 10% off when the token says 'gold member'? It's only a few lines."

It **was** only a few lines. That is exactly how the trap works.

Sudhir explained it with the festival gate. "Imagine the stewards at the gate started selling food, checking which stage you're allowed into, and giving refunds for lost wristbands. Every change to the food menu would mean retraining the stewards. Every steward's mistake would stop everyone getting in. And the queue at the gate would get longer every month. That's what happens when a gateway collects business logic. It turns into the very monolith we spent a year leaving."

```text
   HEALTHY GATEWAY          GATEWAY MONOLITH

 +----------------+     +---------------------+
 | who?           |     | who?                |
 | how often?     |     | how often?          |
 | where?         |     | where?              |
 | which version? |     | which version?      |
 +----------------+     | + early-bird prices |
                        | + merge 5 services  |
                        | + seat rules        |
                        | + refund checks     |
                        +---------------------+
 changes: rarely        changes: every sprint
 owner: one team        owner: everyone, in
                        one shared config
```

On the left, the gateway answers four questions about every request, and nothing about tickets. It changes rarely, and one team looks after it. On the right, every team's "quick" rule has landed in the same shared configuration. Now every change, for any team, goes through one file and one deployment, one bad edit can break every API, and the rules can't be unit-tested like normal code. Those are the exact problems [Chapter 1](#arch-monolith-layered) described in the monolith, back in the gateway.

#### The early-bird discount, both ways

Here's Milind's discount built in the two places it could live (line counts illustrative):

| | As a gateway policy | In `booking-api` |
|---|---|---|
| Lines to write | About 10 of XML and expressions | About 40 of C#, plus tests |
| Unit tests | None practical | Yes, for each loyalty tier and date |
| Who reviews it | The platform team, who don't own prices | The booking team, who do |
| A bug's blast radius | Every API behind that policy scope | Pricing only |
| Rolling it back | Redeploy the shared gateway config | Turn off the feature flag |
| The receipt and refund | Don't know the discount happened | Use the same price the fan paid |

The last row is the quiet killer. A discount applied at the gateway is invisible to the code that writes receipts and calculates refunds, so they use the undiscounted price unless someone copies the rule there too, and then there are two copies to keep in step. The booking team's four days bought one price, used everywhere.

**How to spot the trap early:**

| Warning sign | What it means |
|---|---|
| A policy mentions tickets, seats, prices, refunds or loyalty tiers | Business rules are leaking into the gateway |
| A policy calls three backends and merges the results | The gateway is doing a BFF's job |
| Policies are getting long, with many `@(...)` expressions | Code is being written where it can't be unit-tested or debugged properly |
| Teams queue to get "their" gateway change released | The gateway has become a shared bottleneck |
| Only one person understands the policies | Knowledge has concentrated in one fragile place |
| A gateway change needs testing of every API | Everything is coupled through the gateway |

**How MelaPass stays out of it:**

- **The gateway rule.** Gateway policies may only answer: who is calling, how often, where to send it, which version, and what headers to add or remove. Anything else needs Sudhir's review and, almost always, a "no".
- **Rules in services.** The early-bird discount went into `booking-api`'s pricing code, with unit tests, a feature flag and a launch date. It took the booking team four days, not a month, once Milind explained the deadline.
- **Combining in BFFs.** Any "call several services and merge" logic lives in `web-bff` or `mobile-bff`, in C#, where it can be tested and debugged.
- **Config as code.** API Management's APIs and policies are kept in Git and deployed by a pipeline (an approach often called **APIOps**). Each service team owns its own API definition in its own repository. The platform team owns only the global policies.
- **The same rule for BFFs.** A BFF can turn into a small monolith too, if every team adds "just one more" feature to one shared BFF. One BFF per kind of client, owned by that client's team, and no business rules in any of them.

> **Boundary check:** not every clever policy is business logic. Header rewrites, mapping versions, checking a request against its JSON schema, and sending 5% of traffic to a new version (a canary) are all about the request, not about tickets. The test: does the rule need to know what a ticket, a seat or a price **means**?

**Edge cases and exceptions:**

- **The emergency policy.** During an incident, a quick policy that blocks one venue or returns a maintenance message is fine. Put a removal date on it: temporary policies become permanent.
- **The AI gateway.** In year three, API Management gains token limits for AI calls ([Chapter 10](#arch-ai-integration)). That's still "who, and how much": cross-cutting, not business logic.
- **Transformations that grow.** Renaming one field for old phones in a policy looks harmless. Ten renames later, the gateway holds a second copy of the API's shape. Do it in `mobile-bff`.

> **Mini-challenge:** four policies are proposed for API Management. Which stay at the gateway? (a) reject requests without MelaPass's `X-Azure-FDID`; (b) return 403 to any fan holding more than six tickets for an event; (c) send 5% of `web-bff` traffic to its new version; (d) give gold loyalty members a 10-minute head start on a drop.

<details><summary>Answer</summary>

(a) and (c) stay: one is about where traffic came from, the other about where it goes. (b) and (d) go to services. The six-ticket rule needs to know what a ticket is and how many this fan holds, so it belongs in `booking-api`. The head start is a business decision about who may buy when, so it belongs in the booking or waiting-room logic, behind a feature flag.

</details>

> **Interview tip:** if an interviewer asks "what are the downsides of an API gateway?", don't stop at "single point of failure" and "extra latency". Mention the **gateway monolith**: business logic and aggregation creeping into the gateway until every team is coupled through it. Then say how you'd prevent it: cross-cutting concerns only, rules in services, aggregation in BFFs, and gateway config in Git.

## Common mistakes

1. **Leaving services public "for now".** The gateway is in place, but the services still have public addresses, so attackers simply go round it. **Fix:** make services internal (Container Apps internal ingress) and accept traffic only from the gateway. Check API Management only accepts traffic from your Front Door, too.
2. **Rate limiting by IP address behind Front Door.** Every request appears to come from Front Door's addresses, so one limit is shared by thousands of fans. **Fix:** limit by something that identifies the caller: the token's subject, the subscription key, or the client IP header that Front Door adds (check the current docs for its name).
3. **Skipping authorisation because the gateway "did security".** The gateway checked the token, so `booking-api` returned any ticket for any ticket ID. **Fix:** the gateway authenticates; every service still authorises (is this fan allowed to see this ticket?).
4. **Putting business rules in gateway policies.** "It's only a few lines" grows into a gateway monolith. **Fix:** cross-cutting concerns only at the gateway; rules in services; combining in BFFs.
5. **One BFF for every client, with flags.** `?client=mobile` turns into a file full of `if` statements that two teams fight over. **Fix:** one BFF per kind of client, owned by the team that builds it.
6. **Calling services one after another in the BFF.** Three calls of 100 ms each take 300 ms in a row, but about 100 ms in parallel. **Fix:** start every independent call first, then await them together, and mark which ones are optional.
7. **A single gateway unit in production.** One unit's failure takes every API offline. **Fix:** run at least two units, watch the gateway like any critical service, and plan a second gateway with the second region.
8. **Breaking old phone apps.** A field is renamed and every phone that hasn't updated crashes. **Fix:** publish versions side by side (`/v1` and `/v2`), add fields rather than renaming them, and retire old versions only when usage has dropped.

## Key takeaways

- An **API gateway** is one front door for all your APIs. It handles **routing**, **auth offload**, **rate limiting**, **caching** and **versioning**, so services don't each repeat them.
- At MelaPass, **Azure Front Door** `afd-melapass` is the global edge (WAF, TLS, caching) and **Azure API Management** `apim-melapass-prod-uks` is the API gateway behind it.
- **Load Balancer** spreads connections, **Application Gateway** routes web requests in one region with a WAF, **Front Door** is the global web edge, and **API Management** understands APIs and callers. They often work together.
- API Management has **classic** tiers and **v2** tiers (Basic v2, Standard v2, Premium v2, all generally available). Run production on at least two units.
- The gateway **authenticates**; services still **authorise**.
- A **backend-for-frontend** is a small service for one kind of client. It calls services in parallel, trims and shapes the result, and can return partial responses.
- MelaPass runs `web-bff` and `mobile-bff` on Azure Container Apps. `web-bff` also keeps tokens off the browser.
- Outside parties, like the venue scanners, get a stable **partner API product** with keys and quotas, not a BFF.
- The biggest long-term risk is the **gateway monolith**: keep business rules in services, combining in BFFs, and gateway config in Git.

## Check yourself

1. Name the five jobs MelaPass's API gateway does, in one word or phrase each.

<details><summary>Answer</summary>

Routing, auth offload (checking who is calling), rate limiting, caching and versioning. You could also mention logging and hiding internal headers.

</details>

2. Pournima says: "Front Door already reads web requests and has a WAF. Why do we also need API Management?" What do you tell her?

<details><summary>Answer</summary>

Front Door is a global web edge: it blocks attacks, ends TLS near the user, caches files and picks a healthy region. It doesn't know who the caller is or what plan they're on. API Management understands APIs and callers: it checks tokens and keys, applies limits per fan or per venue, manages versions and products, and gives partners a developer portal. They do different jobs and work well together.

</details>

3. Why does the phone app get `mobile-bff`, but the venue scanners don't get a "scanner BFF"?

<details><summary>Answer</summary>

A BFF serves your own front end and changes whenever that app's screens change. The scanners run software owned by other companies, which needs a small, stable, documented contract that doesn't change with MelaPass's apps. That's a partner API product in API Management, with a key and a limit per venue.

</details>

4. `booking-api` is slow. What does the phone show, and why?

<details><summary>Answer</summary>

`mobile-bff` treats the event data as required and the fan's tickets as optional. It waits only 300 ms for `booking-api`, then returns the event without tickets and with `ticketsPending: true`. The app shows the event at once and fetches the tickets a moment later. One slow service makes part of the screen late instead of the whole screen.

</details>

5. Milind asks to put an early-bird discount in an API Management policy "because it's only a few lines". What is the risk, and where should it go?

<details><summary>Answer</summary>

It's the first step towards a gateway monolith: business rules in a shared config that every team must change, that can't be unit-tested like normal code, and where one bad edit can break every API. The discount belongs in `booking-api`'s pricing code, with tests and a feature flag.

</details>

6. Every fan is limited to 20 calls every 10 seconds at the gateway. Does that protect `booking-api` when 40,000 fans arrive at 10:00?

<details><summary>Answer</summary>

No. The limit stops one noisy caller, but 40,000 polite callers can still send tens of thousands of calls a second. A crowd needs queue-based load levelling (the virtual waiting room in Chapter 9), with the gateway's limits as a safety fence for individual callers.

</details>

## Where to go deeper

- [Services: Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins): a fuller comparison of Front Door, Application Gateway, Application Gateway for Containers, Traffic Manager and Load Balancer.
- [Services: Azure API Management, the reception desk](#services-gateways/h-azure-api-management-the-reception-desk): API Management's policies and products in more detail.
- [Services: Rate limiting, the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer): the algorithms behind rate limits.
- [Services: Designing APIs that don't break your customers' phones](#services-gateways/h-designing-apis-that-don-t-break-your-customers-phones): versioning and compatibility rules.
- [Design Patterns: Pattern Gateway Routing](#dp-gateway-bff/h-pattern-gateway-routing), [Pattern Gateway Aggregation](#dp-gateway-bff/h-pattern-gateway-aggregation) and [Pattern Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends): the strict, boundary-focused versions of each idea.
- [Azure Services: Azure API Management](#azs-integration/h-azure-api-management): production tiers, networking and settings.
- [Azure Services: Load balancing and the edge](#azs-networking/h-load-balancing-and-the-edge): Front Door, Application Gateway and Load Balancer configured for production.
- [Security: The BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser) and [On-Behalf-Of](#sec-oauth-flows/h-on-behalf-of-apis-calling-apis-for-a-user): how `web-bff` keeps tokens safe and how a BFF calls services for a user.
- In this track: [Chapter 5](#arch-cqrs) for the read model the BFFs call, and [Chapter 7](#arch-resilience) for the timeouts, retries and circuit breakers around every BFF call.

## Sources

- Azure Architecture Center, The API gateway pattern versus direct client-to-microservice communication: https://learn.microsoft.com/azure/architecture/microservices/design/gateway
- Azure Architecture Center, Backends for Frontends pattern: https://learn.microsoft.com/azure/architecture/patterns/backends-for-frontends
- Azure Architecture Center, Gateway Routing pattern: https://learn.microsoft.com/azure/architecture/patterns/gateway-routing
- Azure Architecture Center, Gateway Aggregation pattern: https://learn.microsoft.com/azure/architecture/patterns/gateway-aggregation
- Azure Architecture Center, Gateway Offloading pattern: https://learn.microsoft.com/azure/architecture/patterns/gateway-offloading
- Azure Architecture Center, Load-balancing options: https://learn.microsoft.com/azure/architecture/guide/technology-choices/load-balancing-overview
- API Management v2 tiers overview: https://learn.microsoft.com/azure/api-management/v2-service-tiers-overview
- API Management, rate-limit-by-key policy: https://learn.microsoft.com/azure/api-management/rate-limit-by-key-policy
- API Management, validate-azure-ad-token policy: https://learn.microsoft.com/azure/api-management/validate-azure-ad-token-policy
- API Management, validate-jwt policy: https://learn.microsoft.com/azure/api-management/validate-jwt-policy
- Azure Front Door overview: https://learn.microsoft.com/azure/frontdoor/front-door-overview
- Azure Front Door (classic) retirement FAQ: https://learn.microsoft.com/azure/frontdoor/classic-retirement-faq
- Application Gateway v1 retirement: https://learn.microsoft.com/azure/application-gateway/v1-retirement
- Ingress in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/ingress-overview
- RFC 10017, OAuth 2.0 for Browser-Based Applications: https://www.rfc-editor.org/info/rfc10017
