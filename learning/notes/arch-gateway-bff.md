---
title: Chapter 6 · API gateway and backend-for-frontend (BFF)
track: Architecture Patterns on Azure
date: 2026-12-06
summary: How MelaPass gave its web site, mobile app and venue scanners one safe front door with Azure Front Door and Azure API Management. Web and mobile each got their own backend-for-frontend, and the gateway was kept from turning into a new monolith.
---

You want to make one sandwich. The bread is in one shop, the cheese in the next, and the tomatoes in a third. And each shop sells only full boxes. Many apps get their data like this. After this page, you can put one front door in front of all your services and give each app a small helper. And you can say what must never go into either of them.

## Learning objectives

After reading this page, you'll be able to:

- Explain what an API gateway does at the front door of your services.
- Compare a gateway with a backend-for-frontend (BFF).
- Describe how a BFF builds one small response for a phone.
- Choose when you need a gateway or a BFF, and when you don't.
- Find business rules that don't belong in a gateway.

## In short

Once you have several services, every client app needs to know:

- where each service is;
- how to sign in to each one;
- how to cope when one changes.

An **API gateway** is one front door for all of them. It checks who is calling. It slows down anyone calling too fast. It sends each request to the right service and hides the inside of your system.

A **backend-for-frontend (BFF)** is a small service made for one kind of client, such as the phone app. It collects data from several services and returns exactly what that screen needs.

At MelaPass:

- **Azure Front Door** sits at the edge (the point closest to users).
- **Azure API Management** is the gateway.
- `web-bff` and `mobile-bff` run on **Azure Container Apps**.

The big danger is that the gateway slowly collects business rules until it becomes a new monolith (one big system where everything is mixed).

## Words you need

| Word | Simple meaning |
|---|---|
| Client | The app that calls your system, such as a web site or phone app |
| API | The set of web addresses a program calls to get or change data |
| API gateway | One front door that every API call passes through |
| BFF | A small server-side helper made for one kind of app |
| Routing | Sending each request to the right service |
| Auth offload | The gateway checks sign-in, so each service does not have to |
| Token | A signed digital pass that says who you are |
| Rate limiting | Stopping one caller from sending too many requests too fast |
| Policy | A short rule that runs in API Management on each call |
| Payload | The data sent back in a response |
| Parallel calls | Several calls made at the same time |
| Partial response | A reply with the main data, while a less important part comes later |
| WAF | Web application firewall: blocks known attacks |

## The MelaPass moment

It is Monday, 09:30. Pooja puts her phone in the middle of the meeting table, screen up, and starts a stopwatch. The event home screen shows a loading circle.

Somebody coughs. Somebody checks their own phone. At eight seconds, the page finally appears.

"That," she says, "is what a fan sees at the gate of the Holi Colour Run. Most of them have given up after four seconds."

It is **month 16**. The event page is fast now, thanks to [Chapter 5](#arch-cqrs). But three different kinds of client now need different things from MelaPass.

**The phone app is slow at the festival.** **Pooja**, the mobile developer, brings her phone to the Monday meeting. She has slowed it on purpose to a weak 4G signal, like a crowded festival field. She opens the event home screen for the **Holi Colour Run**.

- It makes **six calls** to three services, some of them one after another.
- It downloads about **180 KB** of JSON.
- The phone uses about a third of that.
- The screen takes **8 seconds** to appear.

"The web site wants the full event document," Pooja says. "My phone wants a title, a time, four numbers and a button. I am downloading a whole book to read one postcard."

**The scanners almost stopped a sale.** This was at the Holi Colour Run gate opening the week before. One venue's handheld ticket scanners got a software update with a retry bug. Every failed scan was retried at once, again and again, without end.

The scanners called `booking-api` directly, with an API key that had been in a config file since month 4. For twenty minutes they sent about **1,200 requests a second**. `booking-api` became slow for everyone, and an evening ticket sale for another event had trouble.

**Suresh**, on call, had no way to slow down only that one venue. He could only block all scanners or none.

**Every service is its own front door.** You write the public addresses on the whiteboard.

- `catalogue-api`, `booking-api` and `payments-api` each have a public URL.
- Each one checks sign-in tokens in its own way. An audit (formal check) finds one endpoint that forgot to check.
- Two weeks ago, `catalogue-api` renamed a field. Phones running a version from three months back crashed on the event page. Phones do not all update at once.

**And the business wants more.** **Mohan**, the product manager, has signed twelve new venues. Each wants to connect its own scanners and see its own sales. "I need a partner API by the summer," he says, "with keys we can give out and take back."

**Neha**, the junior developer, asks the first question. "Can't each service just add rate limiting and token checks properly? We would fix it three times, but at least it is fixed."

"You could," says **Arjun**, the principal architect. "Then you would have three copies of the same security code, kept the same by three teams. And the scanners would still need to know where every service is. Think of a festival. You do not let people climb the fence anywhere they like and check wristbands at every food stall. You build one main gate."

He draws the plan:

- **Azure Front Door** `afd-melapass` at the edge, close to every fan. It blocks attacks and serves cached (saved) files.
- **Azure API Management** `apim-melapass-prod-uks` behind it, as the one API front door: sign-in checks, rate limits, routing, versions.
- Two **backends-for-frontends**: `web-bff` for the web site and `mobile-bff` for the phone app. Each is shaped for its screens.
- A **partner API product** in API Management for venue scanners, with a key and a limit for each venue.
- Every service behind them becomes **internal**, with no public address at all.

**Amit**, the lead developer, has one worry. "Doesn't that put one box in front of everything? If it breaks, everything breaks."

"Yes," Arjun says. "So we run it with more than one unit, keep it small and simple, and never put business rules in it. A front door should be boring. The day it becomes clever is the day it becomes our next monolith."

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

- **Before:** every client talks to every service directly. So every service must protect itself, and every client must know where everything is.
- **After:** all traffic comes in through Front Door and API Management. The web site and the phone each talk to their own BFF. The scanners reach `booking-api` only through a partner product with its own limits.

(The BFFs also call `catalogue-api` and `payments-api`. The picture leaves them out to stay small.)

This chapter covers two patterns that work together. The **API gateway** is the shared front door. The **backend-for-frontend** is the helper for each app, behind that door.

> **Mini-challenge:** before you read on, make a guess. In Pooja's 8 seconds on a festival field, what costs more: making six calls, or downloading 180 KB?

<details><summary>Answer</summary>

On a weak signal, usually the download. With illustrative (example) festival numbers, three rounds of calls cost about 1.5 seconds and the 180 KB costs about 4.8 seconds. That is why `mobile-bff` both combines **and** cuts down the data. The full sum is in [Six calls versus one, worked through](#arch-gateway-bff/h-backend-for-frontend-how-it-works-the-flow).

</details>

## API gateway

An **API gateway** is one address that every app calls. It checks who is calling and sends each request to the right service.

> [!IMPORTANT]
> A gateway only protects traffic that goes through it. Your services must not keep a public address of their own.

### API gateway: The Simple Concept

Picture the **main gate of a festival ground** on the first morning.

Thousands of people arrive. Nobody climbs the fence. Everyone comes through the gate. At the gate:

- **Stewards (gate staff) scan wristbands.** If yours is fake or expired, you do not get in. The food stalls inside never need to check again.
- **Signs send you the right way**: main stage to the left, family field to the right, VIP area through the blue tent. You do not need to know the layout before you come.
- **The gate lets people in at a safe speed.** When a big crowd arrives, stewards slow the line so nobody gets crushed inside.
- **An information board answers common questions**: show times, where the toilets are. Nobody has to walk to the organisers' office to ask.
- **Last year's map still works.** The organisers moved the cider tent. The sign for "cider" now points to the new place, so old maps do not send people the wrong way.
- **Suppliers use a separate trade gate**, with their own passes and delivery times, so a lorry never blocks the fans.

An **API gateway** is that gate for your APIs. It is one address that every client calls. It:

- checks who the caller is;
- slows down anyone going too fast;
- sends each request to the right service;
- answers some common questions from a cache (saved copy);
- keeps old versions of the API working while the services behind it change.

"The steward checks my wristband once," Neha says. "Then I walk around all day."

"Our gateway checks **every** request, thousands a second," Arjun says. "So each check must be cheap."

That is why API Management checks a token's digital signature using signing keys it has already downloaded. It does not ask Entra ID about each call.

| At the festival gate | In MelaPass |
|---|---|
| The fence around the ground | Services have **no public address**. Only the gateway can be reached from the internet. |
| The main gate | **Azure API Management** `apim-melapass-prod-uks` |
| The car park and roads leading in, near every town | **Azure Front Door** `afd-melapass`, at the edge close to each fan |
| Stewards scanning wristbands | **Auth offload**: checking sign-in tokens or keys before any service sees the request |
| Signs to each area | **Routing**: `/mobile/...` goes to `mobile-bff`, `/partners/...` to `booking-api` |
| Letting people in at a safe speed | **Rate limiting** and **quotas** for each caller |
| The information board | **Response caching** for common, public answers |
| Last year's map still working | **Versioning**: `/v1` keeps working while `/v2` is introduced |
| The trade gate with supplier passes | The **partner product** for venue scanners, with a key and a limit for each venue |
| Stewards reporting crowd numbers on radios | **Logging and metrics** (records and counts) sent to Application Insights |

Here are the five jobs, one line each.

- **Routing** means reading a request (its path, host or version) and sending it to the right backend service. The client only knows one address.
- **Auth offload** means the gateway checks the caller's token or key and rejects bad ones. So each service does not have to repeat the same check. ("Offload" means taking a task away from someone else.)
- **Rate limiting** means limiting how many requests one caller can make in a short time, such as 20 every 10 seconds. A **quota** is the same idea over a long time, such as 50,000 a day.
- **Caching** means keeping a copy of a response for a short time. The next caller who asks the same thing gets the copy.
- **Versioning** means running more than one version of an API at once. Older clients keep working while newer ones use the new shape.

> **In plain English:** the gateway does the boring, repeated jobs once, at the door. So every service behind it can focus on its own work.

What the gateway must **not** do is just as important. It does not decide prices, check seat availability or calculate refunds. Those are business rules, and they belong in services. The stewards at the gate do not cook the food.

"So my home screen is fast now?" Pooja asks.

"Not yet," Arjun says. "The gateway is a door. It doesn't repair what is behind it."

> **Boundary check:** a gateway protects only the traffic that passes through it. It cannot help with a service that still has a public address. It cannot help with calls between services inside the network.

**Edge cases and exceptions:**

- **Caching something personal.** A cached "my tickets" response given to the next fan who asks the same URL is a data leak. For example, one fan sees another fan's seat numbers. Cache only public answers, or make the caller part of the cache key.
- **Big uploads.** A 14 MB seat-map file sent through the gateway uses up its capacity and request limits (check the current docs). Let the client upload straight to Blob Storage with a short-life link. This is the claim check from [Chapter 8](#arch-data-workflow-patterns).
- **Versions in the path or a header?** `/v1` in the path appears in every log and is easy to cache. A version header (a hidden field in the request) keeps URLs clean, but is easy to forget in cache keys and support tickets. MelaPass chose the path.

### API gateway: How It Works (The Flow)

Follow one request from Pooja's phone: "show me the home screen for the Holi Colour Run".

1. **The phone sends an HTTPS request** to `https://api.melapass.example/mobile/v1/events/holi-colour-run/home`. The fan's sign-in token is in the `Authorization` header. DNS (the internet's address book) sends it to the nearest **Azure Front Door** point of presence (an edge location). Microsoft runs it, close to the fan.
2. **Front Door** completes the TLS handshake (sets up the secure connection) close to the fan. It runs its **web application firewall (WAF)** rules to block known attacks. Then it sends the request to **API Management** over Microsoft's network. It adds a header, `X-Azure-FDID`, holding the ID of MelaPass's Front Door profile.
3. **API Management runs its inbound policies** (rules on the way in), in order:
   - it checks the `X-Azure-FDID` header, so only traffic from MelaPass's own Front Door is accepted;
   - it checks the sign-in token from **Microsoft Entra ID**: signature, expiry and audience (who the token is meant for);
   - it applies the **rate limit** for this fan (20 calls every 10 seconds);
   - for public data, it looks in its **cache** first.
4. **API Management routes** the request. The `/mobile/v1/` path belongs to the "MelaPass Mobile" API, version 1. Its backend is `mobile-bff`.
5. **`mobile-bff` builds the answer** (the BFF section shows how) and returns it.
6. **API Management runs its outbound policies** (rules on the way out). It removes internal headers such as server names, saves responses that can be cached, and logs the call to **Application Insights** `appi-melapass-prod-uks`.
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

Start at the top:

- All three kinds of client send HTTPS to one address (1).
- Front Door handles TLS and the firewall at the edge (2).
- API Management checks the Front Door ID, the token, the rate limit and its cache (3).
- Then it picks a backend by path and version (4).
- The phone's request goes to `mobile-bff` (5).

The answer goes back the same way, through the outbound policies (6) and Front Door (7).

Here is how API Management organises all this, in beginner terms:

| API Management word | What it means | MelaPass example |
|---|---|---|
| **API** | A set of operations with one base path and one backend | "MelaPass Mobile" at `/mobile`, backend `mobile-bff` |
| **Operation** | One endpoint: a method and a path | `GET /v1/events/{id}/home` |
| **Product** | A group of APIs that callers sign up to, with its own rules | "Venue Partners" (the scanning API), "MelaPass Apps" (web and mobile) |
| **Subscription** | A caller's membership of a product, with a key | One subscription per venue, so each venue has its own key |
| **Policy** | A short XML rule run on the way in, on the way out or on an error | Check token, limit rate, cache, remove headers |
| **Backend** | Where a request finally goes | `mobile-bff`, `web-bff`, `booking-api` |
| **Version** | A second copy of an API with a new shape, running side by side | `/mobile/v1` and `/mobile/v2` |
| **Revision** | A safe change that breaks nothing, which you can test before making it live | Adding a new optional field |
| **Developer portal** | A web site where partners read the documents and get their keys | Where venues sign up for the scanning API |

> **Aha!** Policies run at **scopes** (levels): all APIs, one product, one API, or one operation. MelaPass puts the Front Door check at the "all APIs" level. The token check is on the "MelaPass Apps" product. The per-venue limits are on the "Venue Partners" product. Each rule is in exactly one place.

#### One call through the scopes, worked through

A fan's `GET /mobile/v1/events/holi-colour-run/home` gets rules from four levels, the outer one first:

| Scope | Rule that runs | If it fails |
|---|---|---|
| All APIs | The request came through MelaPass's Front Door | 403, before anything else |
| "MelaPass Apps" product | The fan's token is valid | 401 |
| "MelaPass Mobile" API | 20 calls every 10 seconds for this fan | 429 |
| The `home` operation | Nothing extra. Public parts could be cached here. | — |

The `<base />` element in each policy links the levels. It means "run the outer level's rules here". If you leave it out of one API's policy, the outer rules stop running for that API, including the Front Door check. No error appears. For example, somebody writes a policy for a new API and forgets this one line. So check every policy change for a missing `<base />`.

#### Auth offload is not one check for everyone

The three kinds of client prove who they are in different ways. The gateway handles each one correctly:

| Client | How it proves who it is | What API Management checks | Who else checks |
|---|---|---|---|
| Phone app | A sign-in token from Microsoft Entra ID, got with Authorization Code and PKCE (a safe sign-in method) | The token's signature, expiry and audience | `booking-api` still checks that a fan sees only their own tickets |
| Web site | A secure session cookie. The tokens stay inside `web-bff`. | Nothing about identity. It passes the cookie on and applies a limit by IP address. | `web-bff` checks the cookie and keeps the tokens |
| Venue scanner | A subscription key for its venue, plus a client certificate (a digital ID file) on the scanner. Check the current docs for client certificate support in your tier. | The key, the certificate and the venue's quota | `booking-api` checks the ticket belongs to that venue's event |

The phone and the web site differ because a browser is a risky place to keep tokens. RFC 10017, published in August 2026, is the current best advice for browser apps. Its first choice is a BFF that keeps tokens on the server.

So the web site gets a cookie, and `web-bff` does the token work. You will see this again in the BFF section.

> **Watch out!** Auth offload means the gateway **authenticates** the caller (who are you?). It does not mean services can skip **authorisation** (what are you allowed to do?). `booking-api` must still check that fan 1001 cannot get fan 1002's tickets. The gateway checks the wristband. The food stall still checks that you ordered the food you are collecting.

**Edge cases and exceptions:**

- **A valid token for a blocked fan.** A signed token stays valid until it expires, even if support blocks the fan one minute after it was issued. The gateway cannot know without asking. Keep access tokens short-lived. Let `booking-api` check account status for money and tickets.
- **A certificate that expires on a Saturday.** Scanner client certificates have end dates. If a venue's certificate expires on match day, every scan fails at the gate. Raise an alert weeks before the end date, for each venue.
- **A leaked venue key.** A key copied into a public script lets anyone scan "as" that venue, within its limits. Cancel it and issue a new one from the developer portal. Use keys together with the client certificate, so a key alone is not enough.

#### When the gateway path goes wrong

**A scanner goes wild again.** A venue's scanners start retrying in a loop. This time the "Venue Partners" product limits each venue's subscription to 20 calls a second.

- API Management answers the extra calls with **HTTP 429 Too Many Requests** and a `Retry-After` header (how long to wait).
- `booking-api` never sees the flood.
- All other venues, and every fan, continue as normal.
- Suresh gets an alert naming the venue, and Mohan calls the venue's IT team.

**A backend is slow.** If `mobile-bff` takes too long, API Management stops waiting after a set time (timeout). It returns an error quickly, instead of keeping thousands of connections open. API Management backends can also have a circuit breaker rule.

It stops traffic to a failing backend for a short time (check the current docs for the options in your tier). [Chapter 7](#arch-resilience) explains timeouts and circuit breakers properly.

**The gateway itself has trouble.** This is the real risk of one front door: if API Management is down, everything is down. MelaPass runs it with more than one **unit** (one slice of gateway capacity), so one failing unit does not stop traffic.

Front Door health probes (regular test calls) report trouble at once. In year two, the second deployment stamp (a full second copy of the system) in West Europe brings a second gateway. [Chapter 9](#arch-change-scale-patterns) covers this.

**A token is expired or fake.** API Management rejects it with **401 Unauthorized** at the door. The request never reaches a service, never uses a database connection and never appears in a service log.

#### A rate limit, worked through

Here are two of the limits from this chapter, with a stopwatch (illustrative traffic):

| Caller | Limit | Normal traffic | A bad minute |
|---|---|---|---|
| One signed-in fan | 20 calls every 10 seconds | 3 or 4 calls per screen | The fan presses refresh 30 times. Calls 21 to 30 get **429** with `Retry-After`, and nothing reaches `mobile-bff`. |
| One venue's scanners | 20 calls a second | 8 scanners, about 1 scan each a second | The retry bug sends 1,200 calls a second. 20 pass and the rest get **429**. |

The limit changes "one caller behaving badly" into "one caller waiting". Everybody else never notices.

> **Boundary check:** a limit for each caller stops **one** noisy caller, not a crowd. 40,000 well-behaved fans, each under 2 calls a second, can still send up to 80,000 calls a second. A crowd needs queue-based load levelling (make people wait in a queue). This is the virtual waiting room in [Chapter 9](#arch-change-scale-patterns). A tighter limit will not solve it.

**Edge cases and exceptions:**

- **A client that ignores `Retry-After`** keeps calling and keeps getting cheap 429s. The gateway can handle this, but the client's own users see errors. So publish the retry rules in the developer portal.
- **A limit set from an average.** A limit based on a quiet Tuesday will block real traffic on the busiest day. Set it from the peak, with some extra room. Watch how often good callers get 429.
- **Shared identity.** If many devices share one key, they share one limit. For example, one wild scanner also stops the seven good scanners next to it. Limit by the most exact identity you have: the fan, then the device's certificate, then the venue.

> **Mini-challenge:** Mohan signs a stadium with 30 scanners at its main gate. At 18:00 the gates open, and each scanner reads about one ticket a second. The "Venue Partners" limit is 20 calls a second for each venue. What happens in the next ten minutes, and what would you change?

<details><summary>Answer</summary>

There are about 30 scans a second against a limit of 20. So a third of scans get 429. Scanners retry, the retries also count, and the queue at the gate grows.

The limit is right for the venues it was designed for, and wrong for this one. Set each venue's limit from its number of scanners and scan rate, with extra room. For example, use separate products or subscriptions for small and large venues.

Also count calls per scanner certificate, so one faulty scanner cannot use up the whole venue's allowance.

</details>

### API gateway: The Microsoft / Azure Stack

| Part of the flow | Azure service | Why this one | A reasonable other choice |
|---|---|---|---|
| Global edge | **Azure Front Door** (Standard or Premium) `afd-melapass` | Close to every fan. WAF, TLS and saving static files at the edge. Health probes. | Nothing at the edge, if all users are in one region and you accept less protection |
| API gateway | **Azure API Management** `apim-melapass-prod-uks`, Standard v2 tier | Policies for tokens, limits, caching and versions. Products and keys for partners. A developer portal. | YARP (a .NET reverse proxy library, which forwards requests) in your own container, if you only need routing |
| Identity provider (sign-in service) | **Microsoft Entra ID** (and Entra External ID for fan sign-in) | Creates the tokens the gateway checks. MelaPass stores no passwords. | Any OpenID Connect provider |
| Secrets the gateway needs | **Key Vault** `kv-melapass-prod-uks`, used by API Management named values | Certificates and secrets stay in one place and can be changed without editing policies | Plain named values (only for things that are not secret) |
| Backends | **Azure Container Apps** in `cae-melapass-prod-uks` | The BFFs and `booking-api` already run there. Services have no public address. | Azure Kubernetes Service or App Service |
| Monitoring | **Application Insights** `appi-melapass-prod-uks` and **Log Analytics** `log-melapass-prod-uks` | One place for every call, every 429 and every 401 | Azure Monitor workbooks on the same data |

> **Why API Management, and not our own gateway with YARP?** Venue partners get their own keys, limits and a portal where they read the API. API Management has all three on the first day. YARP is a good library for routing, but MelaPass would write those parts and patch them for years. **I'd change when** the only callers are our own web and mobile apps, and routing is all they need. [Duel in detail](#why-apim/h-api-management-or-our-own-gateway-with-yarp)

#### Gateway, load balancer, Front Door or Application Gateway?

Beginners often mix these up, because they all "sit in front". Each one reads a different amount of the request and works at a different size. Here they are as people at a large event:

- **Azure Load Balancer** is a traffic officer at a junction. It sends cars into open lanes without reading anything on them. It works on network connections (layer 4), not web requests, and stays inside one region.
- **Application Gateway** is a receptionist in one building. It reads the address on each envelope (the web request's host and path) and sends it to the right office. It has a security guard (WAF). It lives inside your virtual network (your private network in Azure) in one region.
- **Azure Front Door** is a set of entrances in every town. Each fan uses the nearest one. It reads web requests, has a WAF, saves files, and sends traffic to the nearest healthy region.
- **Azure API Management** is a helpful desk for APIs. It knows each caller by name (token or key) and by plan (product). It knows how often they may call, which version they use, and how to change a request. It thinks in APIs, not in web sites.

"And which of the four is the best?" Neha asks.

"Who is better, the traffic officer or the receptionist?" Arjun asks back. "They do different jobs. Look for the rows where only one of them says yes."

| | Load Balancer | Application Gateway | Front Door | API Management |
|---|---|---|---|---|
| Reads the web request? | No | Yes | Yes | Yes, and understands APIs |
| Where it runs | One region | One region, in your VNet | Global edge | One region per instance. More regions need a Premium tier (check the docs). |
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

Read it from the top:

- Front Door is the first thing a request meets, anywhere in the world.
- API Management applies the API rules.
- The built-in ingress (entry point) of the Container Apps environment sends the request to the right container. A load balancer works underneath, and you never manage it yourself.

Application Gateway would sit where API Management is if MelaPass had a regional web app that needed a WAF inside its own network. It did not need one.

> **Boundary check:** these four are used together, one on top of another. They do not replace each other. API Management has no WAF of its own, and Front Door does not know who the caller is. If you expect one product to do another's job, your design gets a gap that nobody noticed.

**Edge cases and exceptions:**

- **Two WAFs in one path.** Front Door's WAF plus an Application Gateway WAF behind it means two sets of rules to adjust. A good request can be blocked in two places. Run one WAF on internet traffic, unless you have a clear reason for two.
- **Containers on AKS.** Teams using Kubernetes often meet **Application Gateway for Containers**, a newer regional option built for that platform. It is a regional front, like Application Gateway. It does not replace API Management.

> **Watch out!** Know about two products that are ending. **Application Gateway v1** ended on 28 April 2026, so use v2 for anything new. **Azure Front Door (classic)** ends on 31 March 2027 and has taken no new resources since 1 April 2025. So new work uses Front Door Standard or Premium.

> **Mini-challenge:** in year two, MelaPass builds an admin site for staff only, in one region. It runs inside the virtual network, needs a web application firewall, and has no partners and no public API. Which of the four "front" services do you put in front of it?

<details><summary>Answer</summary>

**Application Gateway** (v2 with WAF): a regional web front inside the network, with a firewall. Front Door is for global traffic from the internet. API Management adds keys, products and versions that one staff site does not need. Load Balancer cannot read web requests at all.

</details>

#### API Management tiers, simply

API Management comes in two families. A tier is a price and feature level. The **classic** tiers are Consumption, Developer, Basic, Standard and Premium. The newer **v2** tiers are **Basic v2**, **Standard v2** and **Premium v2**, and all three are generally available (fully released).

| Tier | Good for | Size |
|---|---|---|
| Developer (classic) | Trying things out and test environments. Not for live use. | Small, fixed (check the docs) |
| Consumption (classic) | Small APIs, or APIs with sudden bursts, where you want to pay per call | Grows by itself (check which policies it supports) |
| Basic v2 | Small live APIs | Up to 10 units |
| Standard v2 | Most live workloads. Can reach backends in a virtual network (check the current docs for the network options of each tier). | Up to 10 units |
| Premium v2 | Large, network-isolated or demanding workloads | Up to 30 units. In 35 regions as of November 2026. |

MelaPass picked **Standard v2 with two units** for the live system, and a Developer tier instance for testing. With two units, one can fail and the front door stays up.

A **unit** is a slice of capacity that you pay for even when no traffic arrives. So, unlike Functions, the gateway costs money even when it is idle.

"We pay for it at night, when nobody buys a ticket?" Sunita asks.

"Yes," Arjun says. "Now compare it with one bad scanner update that stops a Saturday sale."

Sunita accepts the two units.

> **Boundary check:** you cannot just slide from one tier to another. Moving between the classic and v2 families is more like a migration (moving to a new system) than changing a setting. Check the current docs for what can be changed in place. So choose the family with next year's networking and regions in mind.

**Edge cases and exceptions:**

- **The test gateway is a different product.** The Developer tier is not for live use and does not behave like Standard v2 in every way. Test networking and scaling on the same tier that you run live.
- **Not every policy runs on every tier.** Consumption, classic and v2 tiers support different policies and features (check the current docs). Check before you design around one.

Here is the whole picture, with Azure product names:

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

- Every client comes in through Azure Front Door, which passes requests to the API Management gateway.
- The gateway downloads Entra ID's signing keys to check tokens.
- It reads secrets through Key Vault named values.
- It routes to the two BFFs or, for venue scanners, straight to `booking-api` through the partner product.
- Venues get their keys from the developer portal.
- Every call is logged to Application Insights.

#### Build it: the gateway and one API

This `az` (Azure command line) sketch creates the gateway and imports the description of the mobile BFF's API. It shows the shape only. Check the current docs for the exact v2 SKU (tier) name and options.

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

Then the policy does the real work. Below is the **effective** policy (everything that actually runs) for the "MelaPass Mobile" API. The Front Door check really lives once, at the All APIs level. The token check is on the product. Here they are written in one place, so you can read the whole flow together. In the portal, each sits at its own level and arrives here through `<base />`. It shows the shape only. Check the reference page of each policy.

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

Line by line:

- `check-header` rejects anything that did not come through MelaPass's Front Door profile. So nobody can skip the WAF by calling API Management directly.
- `validate-azure-ad-token` checks the fan's token and saves it in a variable called `jwt`.
- `rate-limit-by-key` counts calls per fan, using the token's subject (the fan's ID), not their IP address. Behind Front Door, the IP address the gateway sees is Front Door's own. So an IP-based limit would group thousands of fans together.
- The `{{...}}` values are **named values**: settings stored in API Management. Secret ones come from Key Vault, so the policy contains no secrets.

> **Watch out!** In a gateway with several units, each unit keeps its own rate-limit counts close by. So limits are approximate, not exact. Use them as a safety barrier, not for billing. Check the current docs for how counts are shared in your tier.

> **Boundary check:** an API Management instance lives in one region, so it is a regional front door. If UK South has a bad day, the gateway does too. More regions need a Premium tier, or a second instance per stamp (check the current docs). MelaPass does the second in year two.

**Edge cases and exceptions:**

- **Half a lock.** The `X-Azure-FDID` check stops simple bypass, but anyone who learns the ID could send the header themselves. Add network rules that accept traffic only from Front Door (the `AzureFrontDoor.Backend` service tag, a named group of addresses), or use a private connection.
- **Portal edits are live at once.** A policy changed in the portal applies to every call immediately. Use revisions to test a change before making it live, and keep the main copy in Git.
- **Changed secrets arrive late.** Some named values are backed by Key Vault. They are refreshed on a schedule, not as soon as you change them (check the current docs for how often). During a change, keep both the old and new secrets working for a while.

### API gateway: Real-World Use Case

**The feature:** the **Venue Partners** API, which lets venue scanners check tickets at the gate, and the removal of every public address.

**The problem.** One venue's scanner bug sent 1,200 requests a second straight to `booking-api` during the Holi Colour Run gate opening. Suresh could only block all scanners or none. Mohan had twelve more venues waiting. Three services were public, with three different ways of checking tokens.

**The choice.** Arjun and you set up `afd-melapass` and `apim-melapass-prod-uks` in two weeks. Neha did the first API import and really enjoyed it. The team made three decisions:

- **One product per audience.** "MelaPass Apps" is for the web site and phone app. "Venue Partners" is for scanners. Each venue gets its own subscription key from the developer portal. It also gets a limit of 20 calls a second and a quota of 50,000 calls a day. Mohan can now give out a key on Monday and cancel it on Tuesday, without a new release.
- **Services go private.** `catalogue-api`, `booking-api` and `payments-api` lost their public addresses. Their Container Apps ingress was set to internal. So they can only be reached by apps inside `cae-melapass-prod-uks`, and by API Management through the virtual network.
- **Versions in the path.** The mobile API is published as `/mobile/v1`. A month later the event home screen changed shape, so the team published `/mobile/v2` next to it. Phones that had not updated kept calling `v1` for six months, until fewer than 2% did.

**The result.** Illustrative numbers from the first month:

| Measure | Before | After |
|---|---|---|
| Services with a public address | 3 | 0 |
| Places that check sign-in tokens | 3, each different | 1 gateway policy, plus authorisation inside services |
| Venues on the partner API | 3, with shared keys | 15, each with its own key and limits |
| Worst scanner problem | 1,200 calls a second reaching `booking-api` | Limited to 20 a second for that venue. Extra calls get 429. |
| Effect of a buggy scanner on fan sales | Checkout slowed for everyone | None that can be measured |
| Extra time added by Front Door and the gateway | n/a | About 10 to 15 milliseconds per call |
| Old app versions broken by a change | 1 crash in the last month | 0, thanks to `/v1` and `/v2` |

A month later, another venue's scanners hit the same retry bug. Suresh's phone buzzed with "Venue 7 is receiving 429s". He sent it on to Mohan, who called the venue. Nothing else happened. "That," Suresh said, "is the most boring incident I have ever had. I love it."

**Elsewhere in the industry.** Most banks that offer open-banking APIs (APIs that other companies can use) publish them through an API gateway. Each partner app has its own key, quota and version. The main banking systems are never reachable directly.

> **Boundary check:** 10 to 15 ms per call cannot be noticed on a fan's screen. But it would add up quickly if services made many calls to each other this way. So services call each other inside the Container Apps environment, never through the public gateway.

**Edge cases and exceptions:**

- **Cancelling a key on match day.** Cancelling a venue's key stops its scanners while people are still entering. Agree a process with each venue, with a spare key, before you ever need it.
- **The last 2% on `v1`.** In the end, `/mobile/v1` is removed. Then those phones should get a friendly "please update" message from the gateway, not a plain 404 (not found) error.

### API gateway: Trade-offs (Pros & Cons)

| | Pros | Cons |
|---|---|---|
| **Security** | One place to check tokens and keys. Services have no public address. One WAF at the edge. | One wrong policy can open or close everything at once |
| **Operations** | One place for logs, limits and alerts. Control per caller (block one venue, not all). | A new, very important part that must always be up and be monitored |
| **Delay** | Caching can make some calls faster | Every call takes one extra step, usually a few milliseconds |
| **Cost** | Saves building the same features in every service | Gateway units cost money all day and night. You pay even when idle. |
| **Complexity** | Clients see one simple address and stable versions | Policy XML and expressions are a new skill. Settings must be managed like code. |
| **Team skills** | Service teams stop rewriting auth and limits | Someone must own the gateway and review changes to shared policies |
| **Change** | Versions let you change services without breaking old clients | Every team's API passes through one shared setup, which can slow teams down |

**Use it when:**

- you have more than a couple of services, or more than one kind of client;
- outside parties (partners, venues, other companies) call your APIs and need keys, quotas and documents;
- you want one consistent place for sign-in checks, rate limits and logging;
- old clients, such as phones that do not update, must keep working while services change.

**Avoid it when:**

- you have one app and one API. The app's own built-in request handling and Front Door are enough;
- you want to use it to hold business rules or join many services (that is the job of a BFF or a service);
- you cannot keep it always available. A gateway with one unit is a single point of failure for everything;
- every millisecond matters for calls between your own services. Those should talk directly inside the network, not through the public gateway.

> **Mini-challenge:** Amit needs to put something in front of a small internal API used by three of MelaPass's own services. There are no partners, no outside callers and no versions yet. Does it go behind `apim-melapass-prod-uks`?

<details><summary>Answer</summary>

No. That is traffic between your own services, which should stay inside the Container Apps environment. If it needs routing later, a small reverse proxy such as YARP is enough. API Management is worth its cost with many callers, outside parties, keys, quotas and versions. This API has none of them.

</details>

**Rule of thumb:** put one gateway at the edge for shared tasks (who, how often, where, which version) and keep it boring. If a policy needs an `if` about tickets, seats or prices, it belongs in a service.

> **Boundary check:** a gateway's costs start on day one (units, a new skill, a very important new part). Its benefits grow with each new client, partner and service. With one app and one API, you pay the cost and wait for benefits that may never come.

**Edge cases and exceptions:**

- **"Is it the gateway?"** Everything passes through one door, so every problem starts with that question. Give the gateway its own dashboard (429s, 401s, and gateway time compared with backend time). Then you can answer in a minute, not an hour.
- **The quick fix in the portal.** A policy fixed by hand in the portal and never copied to Git is removed by the next automatic release. Fix it in Git, even at 3 a.m.

> 🔗 **Deep dive:** API Management and its policies, explained as a reception desk, are in [Services: Azure API Management, the reception desk](#services-gateways/h-azure-api-management-the-reception-desk). What to move to the gateway, and what never to move there, is in [Design Patterns: Pattern Gateway Offloading](#dp-gateway-bff/h-pattern-gateway-offloading). Live-system tiers and settings are in [Azure Services: Azure API Management](#azs-integration/h-azure-api-management).

## Backend-for-frontend

A **backend-for-frontend** (BFF) is a small service made for one kind of app. It collects data from several services and returns only what the screen needs.

### Backend-for-frontend: The Simple Concept

Imagine a busy company with two directors and one set of departments: sales, finance and operations.

The **managing director** wants one page every morning: three numbers and a red, amber or green light. The **engineering director** wants all the detail: every chart, every figure, the raw notes. If both of them visited the departments themselves, each would make three trips and get the same thick reports. The managing director would throw most of hers away.

So each director has a **personal assistant**. Every morning, each assistant:

- visits the departments **at the same time** (one phones sales while an email goes to finance);
- collects what their director needs;
- throws away the rest;
- puts it in the style their director likes.

If finance is late, the managing director's assistant still delivers the page, with "finance figures to follow" at the bottom.

That is a **backend-for-frontend (BFF)**: a small service that works for **one kind of client**. It calls several services for the client, combines the answers, removes what that screen does not show, and formats them the way that client likes.

An assistant can wait all morning for finance. A BFF has a few hundred milliseconds. So it must decide in advance which parts of the page can be left out when a department is late. For example, the phone can show the event without "your tickets", but not without the title and the start time.

| In the company | In MelaPass |
|---|---|
| The managing director, who wants one short page | The **phone app**, which wants small, combined responses on a weak signal |
| The engineering director, who wants all the detail | The **web site**, which shows full pages on big screens |
| A personal assistant for each director | `mobile-bff` and `web-bff`, one for each kind of client |
| The departments | The services: `catalogue-api`, `booking-api`, `payments-api` |
| Asking several departments at the same time | **Parallel calls** from the BFF to the services |
| Throwing away pages the director will not read | **Trimming** the response to the fields the screen uses |
| "Finance figures to follow" | A **partial response** when one service is slow |
| An outside supplier with their own contract with the company | The **venue scanners**, which use a partner API product, not a BFF |

The last row is important. A BFF is for **your own** front ends (the screens you design and release). You change the BFF whenever the app changes, often in the same pull request (code change sent for review).

An outside party, like a venue's scanner software, needs the opposite. It needs a stable, written contract that does not change every time your app does. The "Venue Partners" product in API Management gives them that.

> **In plain English:** a BFF is like a waiter who knows your table. You order once, and the waiter brings everything from different kitchens on one tray, served the way you like it.

How does a BFF differ from the gateway?

| | API gateway | Backend-for-frontend |
|---|---|---|
| How many | One, shared by everyone | One for each kind of client |
| Knows about screens? | No | Yes, that is its whole job |
| Main jobs | Who, how often, where, which version | Combine, trim and shape data for one app |
| Who owns it | The platform team (the team that runs shared systems) | The team that builds that app |
| Changes | Rarely | Every time the app's screens change |
| MelaPass | `apim-melapass-prod-uks` | `web-bff` and `mobile-bff` |

> **Aha!** A gateway and a BFF do not compete. The gateway is the shared front door. Behind it, each app has its own assistant. MelaPass uses both, in that order.

> **Boundary check:** a BFF reduces the number of trips **from the device**. It does not reduce the work **in the back end**. The same three service calls still happen. They just happen side by side, a few milliseconds apart, inside Azure. A BFF can keep a slow service from blocking the screen, but it cannot make it faster.

**Edge cases and exceptions:**

- **A BFF that starts storing data.** It is tempting to cache event details inside `mobile-bff`. Then each app has its own copy of the truth, and each one gets old at its own speed. For example, the phone shows the new start time, and the web site still shows the old one. Keep BFFs stateless (they keep no data between requests). `web-bff`'s session store holds sessions (signed-in users) and nothing else.
- **A tablet app arrives.** A tablet usually shares `mobile-bff`, with an endpoint shaped for its bigger screen. Give it its own BFF only when a separate team or very different screens need it.

### Backend-for-frontend: How It Works (The Flow)

Here is the event home screen on Pooja's phone, after the change.

1. **The phone makes one call:** `GET /mobile/v1/events/holi-colour-run/home`, with the fan's token. Front Door and API Management check it, as you saw in the gateway section.
2. **API Management routes it** to `mobile-bff`.
3. **`mobile-bff` makes three calls at the same time**, inside the Container Apps environment:
   - `catalogue-api`: `GET /events/holi-colour-run`, for the title, times, prices and images;
   - `booking-api`: `GET /events/holi-colour-run/availability`, the read model from [Chapter 5](#arch-cqrs), answered from Redis;
   - `booking-api`: `GET /me/tickets?eventId=holi-colour-run`, passing on the fan's identity, to find tickets this fan already has.
4. **`mobile-bff` combines and trims.** It reads the 12 KB event details and the availability document. It keeps the title, the start time, the badge (label), and "seats free" for each block. It adds the fan's seat labels. It removes the long description, the full venue address and the large image links, and puts a phone-sized image link in their place.
5. **If the tickets call is slow**, `mobile-bff` waits only a short time. Then it returns the event without the "your tickets" panel, with `ticketsPending: true`. The app shows the event at once and fetches the tickets in the background a moment later.
6. **`mobile-bff` returns about 4 KB of JSON** in one response.

```text
 +------------------+
 | Pooja's phone    |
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

- The phone makes one call (1), which reaches `mobile-bff` through the front door (2).
- `mobile-bff` calls `catalogue-api` for the details (3a) and `booking-api` for availability and the fan's tickets (3b and 3c), all at the same time. So the wait is as long as the slowest call, not the total of all calls.
- It combines and trims the results (4) and sends back one small response (6).

Step 5, the slow-service case, is shown below.

Before the BFF, the phone made six calls over the mobile network, some of them one after another. On weak 4G, each call pays the full round trip (there and back) to the data centre. After the BFF, the phone pays one round trip. The other calls happen inside Azure, a few milliseconds apart.

#### Six calls versus one, worked through

Take a crowded festival field (illustrative): a round trip takes 500 ms, and the usable speed is about 300 kbit/s.

| | Before: six calls | After: `mobile-bff` |
|---|---|---|
| Round trips the phone waits for, one after another | 3 rounds: 3 × 500 ms = 1.5 s | 1 round: 0.5 s |
| Data downloaded | 180 KB: about 4.8 s | 4 KB: about 0.1 s |
| Service calls inside Azure | none | 3 at the same time, about 15 ms |
| Plus connection set-up and drawing | about 8 s in all | about 1.2 s in all |

The surprise is the second row. On a weak signal, the **payload** (amount of data) cost more than the number of calls. Cutting the data down to what the screen shows mattered as much as combining the calls.

The web site does the same thing through `web-bff`, but with a different shape. The web page shows a seat map, the full description, the line-up and related events. So `web-bff` returns more data and calls more services.

`web-bff` also does one job that `mobile-bff` does not: it handles **sign-in for the browser**. The browser gets only a secure, HTTP-only session cookie (one that page scripts cannot read). `web-bff` keeps the tokens on the server and adds them when it calls services.

This is the BFF method that RFC 10017 ranks first for browser apps. A token that never reaches the browser cannot be stolen by a bad script on the page.

#### Browser sign-in through `web-bff`, step by step

Here is what "the tokens stay in `web-bff`" means in practice:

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

The browser only ever holds a session ID, in a cookie that its scripts cannot read. The tokens live in Redis, and `web-bff` adds them to each service call. A bad script on the page can still make requests while the fan is on the page.

But it cannot steal a token and use it somewhere else.

**Edge cases and exceptions:**

- **Cookies are sent automatically.** A browser sends the cookie with every request to `web-bff`, including requests started by another web site. Use `SameSite` cookies and anti-forgery checks (checks against fake requests) on anything that changes data, such as "hold this seat".
- **Refresh in one place.** When an access token expires, `web-bff` uses the refresh token (which gets a new access token) and updates the session. Two replicas (running copies) refreshing the same session at once can clash. So make the refresh safe to repeat.

And the venue scanners? They do not get a BFF. Each scanner calls the **Venue Partners** product: `POST /partners/v1/scans`, with the ticket code and its venue key.

API Management checks the key and the venue's limits. Then it sends the request straight to `booking-api`, which marks the ticket as used. The contract is small and stable, and it is written down in the developer portal.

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

This is the whole edge in one picture.

- Each kind of client proves who it is in its own way: a cookie, a token or a venue key.
- All three pass through the same front door.
- The browser and the phone each have their own BFF, and both BFFs call the same services.
- The scanner skips the BFF layer and reaches `booking-api` through its partner product.

#### When a BFF call goes wrong

**One service is slow.** This is the usual risk of combining calls. The response is only as fast as the slowest call, and only as reliable as the least reliable one. `mobile-bff` treats the event details and availability as **required**, and the fan's tickets as **optional**.

If the tickets call does not answer within its short time limit, the BFF sends a partial response.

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

1. The BFF asks for all three at once.
2. The details and availability come back fast, but the tickets query is slow.
3. After 300 milliseconds, the BFF stops waiting. It sends the event home without the tickets, marked `ticketsPending`.
4. The app draws the screen at once and asks for the tickets separately a moment later.

The fan sees the event immediately and the tickets shortly after, instead of a loading circle for eight seconds.

**A required call fails.** If `catalogue-api` or the availability call fails, there is nothing useful to show. So `mobile-bff` returns an error quickly, and the app shows a friendly "try again" message. A BFF should never keep waiting without a limit. [Chapter 7](#arch-resilience) adds timeouts, retries and circuit breakers to these calls.

**The BFF itself has too much load.** During a drop, every phone's home screen calls `mobile-bff`. It runs on Container Apps with an HTTP scale rule, so it adds replicas as requests increase. It holds no data, so it grows easily.

This is also a reason to keep the BFF small: no database, no heavy work, just calls and shaping.

> **Boundary check:** a partial response works only when the screen was designed for it. `ticketsPending` is an agreement between `mobile-bff` and the app. An old app version that does not know this flag shows "You have no tickets", which is worse than a loading circle. Add flags only together with an app release that understands them.

**Edge cases and exceptions:**

- **Time limits in the wrong order.** The BFF's limits must be shorter than API Management's, which must be shorter than the app's. Otherwise the gateway gives up first, and the BFF keeps working for nobody.
- **Retries that multiply.** The standard resilience handler (ready code for timeouts and retries) retries the required calls. If the app also retries the whole screen, one tap can become many back-end calls, as in the 27-call story in [Chapter 7](#arch-resilience). The optional tickets call correctly has no retries.
- **More calls under load.** One phone call becomes three back-end calls. 25,000 fans opening the event at 10:00 means 75,000 back-end calls. That is why availability comes from Redis.

> **Mini-challenge:** Pooja's next release adds a "friends going" panel, served by a new `social-api` that sometimes takes two seconds. Amit adds it to the event home endpoint as a fourth parallel call. What should `mobile-bff` do with it, and what happens to phones still on the previous app version?

<details><summary>Answer</summary>

Treat it as **optional**, like the tickets: a short time limit, no retries, and a `friendsPending` flag (or just leave the panel out). Never let a social extra delay the event page. Older apps are fine as long as the panel is an **added** field, because they ignore what they do not know.

Renaming or removing an existing field is what would break them.

</details>

### Backend-for-frontend: The Microsoft / Azure Stack

| Part of the flow | Azure service | Why this one | A reasonable other choice |
|---|---|---|---|
| Web BFF (`web-bff`) | **Azure Container Apps** | Grows with HTTP requests. Runs next to the services, so calls between them are short. | Azure App Service |
| Mobile BFF (`mobile-bff`) | **Azure Container Apps** | Same platform. Grows separately from `web-bff`, so a mobile rush does not slow the web site. | Azure Functions with HTTP triggers, for a very small BFF |
| Calls from BFFs to services | **Container Apps internal ingress**, inside `cae-melapass-prod-uks` | Services can be reached by name inside the environment and cannot be seen from the internet | A service mesh (a layer that manages calls between services), rarely worth it at this size |
| Browser sign-in for `web-bff` | **Microsoft Entra External ID** (fan accounts), with tokens kept in `web-bff` | Tokens never reach the browser. The browser gets a secure cookie. | A separate part that only handles tokens |
| Session store for `web-bff` | **Azure Managed Redis** `redis-melapass-prod-uks` | Every replica of `web-bff` can find the same session | Encrypted cookies only, if sessions are very small |
| Partner contract for scanners | **API Management** product "Venue Partners" | Keys, quotas and documents for outside parties | A separate partner gateway, for very large partner programmes |
| Front door | **Azure Front Door** and **API Management** | Shared security and routing in front of both BFFs | Front Door straight to the BFFs, if you have no partners and few APIs |
| Monitoring | **Application Insights** `appi-melapass-prod-uks` | One trace (the record of one request's path) from the phone's call, through the BFF, into each service | Azure Monitor workbooks |

> **Why a cookie from `web-bff`, and not a token in the browser?** Any script on the page can read a token that the page stores. An `HttpOnly` cookie can't be read by JavaScript, so a bad script can't carry it away. The price is a server part that keeps the tokens, and MelaPass runs `web-bff` anyway. **I'd change when** there is no server part and the page shows only harmless data. [Duel in detail](#why-identity/h-token-in-the-browser-or-a-bff-with-a-cookie)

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

- Both clients come in through Azure Front Door and API Management.
- The browser's traffic goes to `web-bff`. It signs the fan in with Microsoft Entra External ID and keeps the session in Azure Managed Redis.
- The phone's traffic goes to `mobile-bff`.
- Both BFFs call `catalogue-api` and `booking-api` inside the Container Apps environment, where those services have no public address.
- Everything reports to Application Insights.

#### Build it: the mobile BFF endpoint

This is the most important part of `mobile-bff`, as a .NET 10 minimal API. It makes three calls at the same time, treats one as optional and returns a small response. It shows the shape only. Check the current docs for the resilience package options.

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

- **Named HTTP clients** point at `catalogue-api` and `booking-api` by name. In Container Apps, any app in the same environment can call an app with internal ingress by its name.
- **`AddStandardResilienceHandler()`** (from `Microsoft.Extensions.Http.Resilience`) adds sensible time limits and retries to the two required calls. Chapter 7 explains what it does.
- The **`mine` client** also points at `booking-api`, but with a short 300 ms time limit, because the fan's tickets are optional.
- **Header propagation** passes the fan's `Authorization` header on to `booking-api`. Then `booking-api` can check that the fan sees only their own tickets. Passing the token on is the simplest choice. The On-Behalf-Of flow, where the BFF exchanges it for a token meant for `booking-api`, is the stricter choice.
- **Starting both calls before using `await`** on either one is what makes them run at the same time. If you wrote `await` on the first before starting the second, they would run one after the other.
- The **anonymous object** (a quick object with no class name) at the end is the trimmed response. Nothing else leaves the BFF.

> **Try this yourself:** run `mobile-bff` on your computer with a fake `booking-api` whose `/me/tickets` waits for one second. Call the endpoint and check that you get the event with `TicketsPending: true` in about 300 ms. Then make the fake `catalogue-api` return 500 (server error) and see the whole call fail, as it should.

> **Boundary check:** header propagation sends on the fan's own token. So `booking-api` must accept tokens made for the mobile API's audience. That is simple, but one token now opens two doors. The On-Behalf-Of flow limits it to a token meant only for `booking-api`. The cost is a token exchange (saved for each fan).

**Edge cases and exceptions:**

- **Two time limits on one client.** The `mine` client's 300 ms `Timeout` limits the whole request. If you later add the standard resilience handler to it, its own retries and time limits sit inside those 300 ms. They rarely get to run. Choose one place for the limit.
- **The session store goes down.** If `redis-melapass-prod-uks` is unavailable, `web-bff` cannot find sessions, and every web fan looks signed out. Treat it as part of the sign-in path.
- **Adding replicas is slower than the crowd.** An HTTP scale rule reacts to requests, but new replicas take time to start, and a drop arrives in seconds. Raise the minimum number of replicas before a big drop.

### Backend-for-frontend: Real-World Use Case

**The feature:** the event home screen in the phone app, and the matching page on the web site.

**The problem.** On a weak festival signal, Pooja's event home screen made six calls, downloaded about 180 KB and took 8 seconds. The web site wanted more data on the same screen. So every change to the shared services for one client could break the other.

Two weeks earlier, the web team had renamed a field for the web site and crashed older phones.

**The choice.** Pooja built `mobile-bff` herself, with Amit working beside her on the first endpoint. Arjun set one ownership rule: **the team that builds the app owns its BFF**. Pooja's mobile team owns `mobile-bff`, and the web team owns `web-bff`.

A screen change and its BFF change are released together, often in the same pull request. So nobody waits for another team.

Neha asked the obvious question. "Why two BFFs? Couldn't we have one, with `?client=mobile` on the URL?"

"You could start that way," Arjun said, "and in a year you would have a file full of `if mobile ... else ...`. Every web change would need a mobile test, and every mobile release would wait for the web team's review. Two small BFFs, each owned by the team that uses it, stay simple. The day you have three apps with exactly the same screens, join them. Until then, keep them apart."

Amit pointed out a risk. "And the day someone puts the refund rules in `mobile-bff` because it is quicker?"

"Then the web site's refund rules and the phone's refund rules slowly become different, and one of them is wrong," Arjun said. "Rules live in services. BFFs only collect and shape."

**The result.** Illustrative numbers on a slowed-down 4G connection:

| Measure | Before | After `mobile-bff` |
|---|---|---|
| Calls from the phone for the event home screen | 6 | 1 |
| Data downloaded | about 180 KB | about 4 KB |
| Time to draw the screen (slowest 5%) | 8 seconds | 1.2 seconds |
| Screen shown when `booking-api` is slow | Loading circle until timeout | Event at once, tickets a moment later |
| Older app versions broken by web changes | 1 in the last month | 0 |
| Mobile releases waiting on another team's review | Most | None |

As usual, Sunita asked about cost. Two extra container apps cost very little, because they hold no data and shrink at night. The bigger saving was in support tickets. Complaints about "the app is slow at the festival" fell by about two-thirds over the summer.

**Elsewhere in the industry.** Most video-streaming and shopping apps that run on phones, TVs and web browsers keep a separate backend for each kind of device. A TV remote, a phone screen and a laptop need very different amounts of data from the same list of items.

> **Boundary check:** "the app team owns its BFF" works only if that team can run a service: releases, logs and an on-call list. Pooja's team learned this by working with Amit. Without that, nobody owns the BFF, and slowly everybody starts changing it.

**Edge cases and exceptions:**

- **Shared needs that are not rules.** Both BFFs format prices for display. A small shared library for formatting is fine. A shared library that holds **pricing rules** is really a hidden service.
- **A screen used by both apps.** Sometimes the web and phone need the same new data. Add it to the **service** once, then shape it in each BFF. Do not make one BFF call the other.

### Backend-for-frontend: Trade-offs (Pros & Cons)

Suresh isn't happy yet. "Two more services. So two more things can wake me at 3 a.m."

"Not `mobile-bff`," Pooja says. "It belongs to my team. If it breaks, you wake me."

That is the deal in this table. Each app team gets its freedom, and also the work that comes with it.

| | Pros | Cons |
|---|---|---|
| **Delay** | One round trip from the device. Calls run at the same time inside Azure. | One more step for every call. The BFF waits for the slowest required service. |
| **Payload size** | Phones get only what they show: smaller, faster, less mobile data | Each BFF must be updated when a screen changes |
| **Team independence** | Each app team owns its BFF and releases at its own speed | More services to build, release and watch |
| **Security** | `web-bff` keeps tokens out of the browser. Services stay private. | A BFF is one more part that handles tokens and must be protected |
| **Cost** | Small and stateless, so cheap when there is little traffic | Each BFF is one more always-running app if you do not let it shrink |
| **Complexity** | Clients become simpler. Services do not need special endpoints for each client. | Risk of the same logic being copied into each BFF |
| **Operations** | Partial responses keep screens working when one service is slow | Following one call now covers device, gateway, BFF and services. You need good tracing across all of them. |

**Use it when:**

- you have two or more kinds of client (web, phone, TV, kiosk) whose screens need different shapes of data;
- a device on a slow network must make several calls to draw one screen;
- different teams build different apps and keep getting in each other's way in shared services;
- a browser app needs to keep tokens out of the browser (the `web-bff` case).

**Avoid it when:**

- you have one client, or all your clients need the same data in the same shape;
- the BFF would only pass calls through without changing them. That is just an extra step;
- you would put business rules in it (prices, refunds, seat rules), because they would become different in each BFF;
- the "client" is an outside party, such as a venue's scanner software. Give them a stable partner API instead.

"But I have twelve new venues," Mohan says. "Do we build twelve BFFs?"

"None," says Pooja. "My BFF changes whenever my screens change. A venue wants an API that stays the same."

**Edge cases and exceptions:**

- **GraphQL instead of BFFs.** With GraphQL, one endpoint lets each client ask for exactly the fields it wants. It replaces shaping for each app with one shared schema (data description). That schema then needs its own owner and its own limits on expensive queries. It is a different set of trade-offs, not a free one.
- **A BFF per platform.** iPhone and Android apps usually show the same screens and are built by the same team, so they share `mobile-bff`. Split by **user experience** and **team**, not by operating system.

**Rule of thumb:** one BFF for each kind of user experience, owned by the team that builds that experience. It holds no data and no business rules. If two BFFs start sharing logic, move that logic down into a service.

> **Boundary check:** the more your clients differ, the stronger the case for a BFF. Say the phone and web screens become the same, for example with a web app that fits any screen. Then the second BFF is not worth its cost. Join them when they do the same job.

> 🔗 **Deep dive:** who owns a BFF and how to version it? The strict version of the pattern is in [Design Patterns: Pattern Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends). A mobile BFF built with YARP, which also combines calls, is in [Services: The Mobile BFF in code](#services-gateways/h-the-mobile-bff-in-code-yarp-plus-aggregation). How a BFF keeps tokens out of the browser is in [Security: The BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser).

## The "gateway becomes a monolith" trap

Nobody plans to build a second monolith. It begins with one small, friendly request.

> [!CAUTION]
> Keep prices, seats and refunds out of the gateway. Those rules belong in the services.

Three weeks after the new front door went live, Mohan came to the daily team meeting with a request. "Loyalty members should get early-bird prices (cheaper early prices) when Diwali on the Common goes on sale again later this year. The booking team is busy until next month. Couldn't we add a policy in API Management that takes 10% off when the token says 'gold member'? It is only a few lines."

It **was** only a few lines. That is exactly how the trap works.

Arjun explained it with the festival gate. "Imagine the stewards at the gate started selling food, checking which stage you may enter, and giving refunds for lost wristbands. Every change to the food menu would mean training the stewards again. Any steward's mistake would stop everyone getting in. And the queue at the gate would get longer every month. That is what happens when a gateway collects business rules. It becomes the same monolith we spent a year getting away from."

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

- **On the left**, the gateway answers four questions about every request, and nothing about tickets. It changes rarely, and one team looks after it.
- **On the right**, every team's "quick" rule has been added to the same shared setup. Now every change, for any team, goes through one file and one release. One bad edit can break every API. And the rules cannot be unit-tested (tested in small pieces) like normal code.

Those are exactly the problems that [Chapter 1](#arch-monolith-layered) described in the monolith, now back inside the gateway.

#### The early-bird discount, both ways

Here is Mohan's discount built in the two places it could live (line counts are illustrative):

| | As a gateway policy | In `booking-api` |
|---|---|---|
| Lines to write | About 10 of XML and expressions | About 40 of C#, plus tests |
| Unit tests | None that are practical | Yes, for each loyalty tier (level) and date |
| Who reviews it | The platform team, who do not own prices | The booking team, who do |
| How far a bug spreads | Every API under that policy level | Pricing only |
| Undoing it | Release the shared gateway setup again | Turn off the feature flag (an on/off switch) |
| The receipt and refund | Do not know the discount happened | Use the same price the fan paid |

The last row is the hidden danger. The code that writes receipts and calculates refunds cannot see a discount applied at the gateway. So it uses the full price, unless someone copies the rule there too.

Then there are two copies to keep the same. The booking team spent four days and gave one price, used everywhere.

**How to spot the trap early:**

| Warning sign | What it means |
|---|---|
| A policy mentions tickets, seats, prices, refunds or loyalty tiers | Business rules are getting into the gateway |
| A policy calls three backends and joins the results | The gateway is doing a BFF's job |
| Policies are getting long, with many `@(...)` expressions | Code is being written where it cannot be unit-tested or debugged properly |
| Teams wait in line to get "their" gateway change released | The gateway has become a shared point where work gets stuck |
| Only one person understands the policies | The knowledge is in one weak place |
| A gateway change needs testing of every API | Everything is tied together through the gateway |

**How MelaPass avoids it:**

- **The gateway rule.** Gateway policies may only answer: who is calling, how often, where to send it, which version, and which headers to add or remove. Anything else needs Arjun's review and, almost always, gets a "no".
- **Rules in services.** The early-bird discount went into `booking-api`'s pricing code, with unit tests, a feature flag and a launch date. Once Mohan explained the deadline, it took the booking team four days, not a month.
- **Combining in BFFs.** Any "call several services and join the results" logic lives in `web-bff` or `mobile-bff`, in C#, where it can be tested and debugged.
- **Settings kept as code.** API Management's APIs and policies are kept in Git and released by a pipeline (automatic release steps). This approach is often called **APIOps**. Each service team owns its own API definition in its own repository. The platform team owns only the global policies.
- **The same rule for BFFs.** A BFF can also become a small monolith, if every team adds "just one more" feature to one shared BFF. So: one BFF for each kind of client, owned by that client's team, and no business rules in any of them.

> **Boundary check:** not every clever policy is business logic. These are all about the request, not about tickets:
> - changing headers and mapping versions;
> - checking a request against its JSON schema;
> - sending 5% of traffic to a new version (a canary, meaning a small test group).
>
> The test is: does the rule need to know what a ticket, a seat or a price **means**? For example, "20 calls every 10 seconds" also works for a shop that sells shoes. "Block F is full" doesn't.

**Edge cases and exceptions:**

- **The emergency policy.** During an incident, a quick policy that blocks one venue or returns a maintenance message is fine. Give it a removal date, or temporary policies become permanent.
- **The AI gateway.** In year three, API Management gets token limits for AI calls ([Chapter 10](#arch-ai-integration)). (Here, tokens are the units of text that AI models count.) That is still "who, and how much": a shared task, not business logic.
- **Changes that keep growing.** Renaming one field for old phones in a policy looks harmless. After ten renames, the gateway holds a second copy of the API's shape. Do it in `mobile-bff` instead.

> **Mini-challenge:** four policies are suggested for API Management. Which ones stay at the gateway?
> - (a) reject requests without MelaPass's `X-Azure-FDID`;
> - (b) return 403 to any fan holding more than six tickets for an event;
> - (c) send 5% of `web-bff` traffic to its new version;
> - (d) give gold loyalty members a 10-minute head start on a drop.

<details><summary>Answer</summary>

(a) and (c) stay. One is about where traffic came from, the other about where it goes. (b) and (d) go to services. The six-ticket rule needs to know what a ticket is and how many this fan holds, so it belongs in `booking-api`.

The head start is a business decision about who may buy when. So it belongs in the booking or waiting-room code, behind a feature flag.

</details>

> **Interview tip:** an interviewer may ask, "what are the downsides of an API gateway?". Do not stop at "single point of failure" and "extra delay". Mention the **gateway monolith**: business logic and combining of data slowly move into the gateway until every team is tied together through it. Then say how you would prevent it: only shared tasks at the gateway, rules in services, combining in BFFs, and gateway settings in Git.

## When one call passes through several gateways

Some calls cross a public gateway, then a team gateway, then a third one. Each adds a **network hop** (one more trip), and often repeats the same checks.

Think of a building where three guards in a row ask to see the same badge. It takes longer, and when you're refused, you don't know which guard did it.

The costs are more than speed:

- The same rate limit set three times gives a real limit that nobody can explain.
- Retries at several layers **multiply** the load.
- One change needs three teams.

First draw the path of one request, and write down what each gateway does. Then give **each rule one home**.

| Job | A sensible home |
|---|---|
| Web attack filtering, global routing | The edge |
| Checking the caller, product limits, API keys | One API gateway |
| Shaping data for one app | Its backend-for-frontend |
| "May this user see this order?" | The service that owns the order |

A hop is fine when it has its own job, for example a network boundary that a law or a security rule needs. Remove a layer only after its checks have a new home.

**Don't trust the order blindly.** A service behind a gateway must still check the token or the caller's identity, because someone may find another way in.

Measure the time added by each layer before and after. Then you can show what you gained.

## Sharing a busy gateway fairly

Teams often share one platform for gateways or live connections. It saves money only if their **busy times differ**.

Think of one car park for an office and a theatre. It works, because one is full by day and the other at night. On a bank holiday sale that fills both at once, it's too small.

**Size it for the worst shared moment.** Draw each app's traffic on the same time line. Look for events that hit all of them together, such as a big sale, a public holiday or a deadline. Then plan for that sum, not the average.

If the shared part, or the system behind it, clears work at a fixed rate, you must also choose **what goes first**.

| Kind of work | Rule |
|---|---|
| Must finish before a deadline | Goes first, the nearest deadline first |
| A person is waiting | Next |
| Reports and copies | Later, and may wait until the peak ends |

Agree these classes before the busy day, with the business. Give each team a **quota** (a fixed share), so one team can't use everything. Tell callers honestly when work is queued or refused.

**Watch out!** A queue doesn't create capacity. Work out whether the whole pile can finish before the deadline: items waiting divided by items cleared per second. If it can't, say so early and ask which work may move.

## GraphQL: multiply the lists before you allow the query

With **GraphQL**, the caller writes which fields it wants, and gets them in one reply. That's friendly for a mobile app. But a short query can ask for a huge amount of work.

Think of a restaurant order that fits on one line: "one of everything, for every table, for every evening this month."

The work is the list sizes **multiplied**, not added. The numbers are for illustration.

| Level of the query | Size | Objects so far |
|---|---|---|
| Festivals | 20 | 20 |
| Stalls for each festival | 50 | 1,000 |
| Orders for each stall | 40 | 40,000 |

If the server makes one call for each order to fill one field, this one query makes 40,000 calls. The gateway counts it as a single request, so a limit on requests doesn't see it.

Protect the server in this order:

1. **Limit every list.** A caller must say how many it wants, and there's a maximum.
2. **Calculate the cost before running.** Multiply the sizes, and refuse a query above your limit with a clear message.
3. **Limit the depth**, so nobody can ask for the friends of friends of friends.
4. **Fetch in batches.** Collect all the keys that are needed, and ask the database once. This is often called a **data loader**.
5. **Allow only known queries** if all callers are your own apps. The app sends the number of a stored query, not free text.

Count cost for each caller, not requests. A caller with ten expensive queries can weigh more than one with a thousand cheap ones.

If your screens are few and change slowly, a [backend-for-frontend](#arch-gateway-bff/h-backend-for-frontend-the-simple-concept) with fixed replies is simpler to protect.

**The mistake:** you test with your own small account. It has three orders, so every query is fast.

## Common mistakes

You've already seen number 8: it crashed the older phones. And Neha's question about one BFF for everybody leads to number 5.

1. **Leaving services public "for now".** The gateway is in place, but the services still have public addresses, so attackers simply go around it. **Fix:** make services internal (Container Apps internal ingress) and accept traffic only from the gateway. Also check that API Management accepts traffic only from your Front Door.
2. **Rate limiting by IP address behind Front Door.** Every request seems to come from Front Door's addresses, so thousands of fans share one limit. **Fix:** limit by something that identifies the caller. Use the token's subject, the subscription key, or Front Door's client IP header (check the current docs for its name).
3. **Skipping authorisation because the gateway "did security".** The gateway checked the token, so `booking-api` returned any ticket for any ticket ID. **Fix:** the gateway authenticates. Every service still authorises (is this fan allowed to see this ticket?).
4. **Putting business rules in gateway policies.** "It's only a few lines" grows into a gateway monolith. **Fix:** only shared tasks at the gateway, rules in services, combining in BFFs.
5. **One BFF for every client, with flags.** `?client=mobile` turns into a file full of `if` statements that two teams argue over. **Fix:** one BFF for each kind of client, owned by the team that builds it.
6. **Calling services one after another in the BFF.** Three calls of 100 ms each take 300 ms in a row, but about 100 ms at the same time. **Fix:** start every independent call first, then await them together, and mark which ones are optional.
7. **Only one gateway unit in the live system.** If that unit fails, every API goes offline. **Fix:** run at least two units, watch the gateway like any very important service, and plan a second gateway with the second region.
8. **Breaking old phone apps.** A field is renamed and every phone that has not updated crashes. **Fix:** publish versions side by side (`/v1` and `/v2`), add fields instead of renaming them, and remove old versions only when few people use them.

## Key takeaways

- An **API gateway** is one front door for all your APIs. It handles **routing**, **auth offload**, **rate limiting**, **caching** and **versioning**, so services do not each repeat them.
- At MelaPass, **Azure Front Door** `afd-melapass` is the global edge (WAF, TLS, caching), and **Azure API Management** `apim-melapass-prod-uks` is the API gateway behind it.
- **Load Balancer** spreads connections. **Application Gateway** routes web requests in one region with a WAF. **Front Door** is the global web edge. **API Management** understands APIs and callers. They often work together.
- API Management has **classic** tiers and **v2** tiers (Basic v2, Standard v2, Premium v2, all generally available). Run the live system on at least two units.
- The gateway **authenticates**. Services still **authorise**.
- A **backend-for-frontend** is a small service for one kind of client. It calls services at the same time, trims and shapes the result, and can return partial responses.
- MelaPass runs `web-bff` and `mobile-bff` on Azure Container Apps. `web-bff` also keeps tokens out of the browser.
- Outside parties, like the venue scanners, get a stable **partner API product** with keys and quotas, not a BFF.
- The biggest long-term risk is the **gateway monolith**. Keep business rules in services, combining in BFFs, and gateway settings in Git.

## Check yourself

1. Name the five jobs MelaPass's API gateway does, in one word or phrase each.

<details><summary>Answer</summary>

Routing, auth offload (checking who is calling), rate limiting, caching and versioning. You could also mention logging and hiding internal headers.

</details>

2. Neha says: "Front Door already reads web requests and has a WAF. Why do we also need API Management?" What do you tell her?

<details><summary>Answer</summary>

Front Door is a global web edge. It blocks attacks, handles TLS near the user, saves files and picks a healthy region. It does not know who the caller is or what plan they are on.

API Management understands APIs and callers. It checks tokens and keys, applies limits per fan or per venue, manages versions and products, and gives partners a developer portal. They do different jobs and work well together.

</details>

3. Why does the phone app get `mobile-bff`, but the venue scanners do not get a "scanner BFF"?

<details><summary>Answer</summary>

A BFF serves your own front end and changes whenever that app's screens change. The scanners run software owned by other companies. That needs a small, stable, written contract that does not change with MelaPass's apps. That is a partner API product in API Management, with a key and a limit for each venue.

</details>

4. `booking-api` is slow. What does the phone show, and why?

<details><summary>Answer</summary>

`mobile-bff` treats the event data as required and the fan's tickets as optional. It waits only 300 ms for `booking-api`. Then it returns the event without tickets, with `ticketsPending: true`.

The app shows the event at once and fetches the tickets a moment later. So one slow service makes only part of the screen late, not the whole screen.

</details>

5. Mohan asks to put an early-bird discount in an API Management policy "because it's only a few lines". What is the risk, and where should it go?

<details><summary>Answer</summary>

It is the first step towards a gateway monolith. Business rules would sit in a shared setup that every team must change. They cannot be unit-tested like normal code, and one bad edit can break every API. The discount belongs in `booking-api`'s pricing code, with tests and a feature flag.

</details>

6. At the gateway, every fan is limited to 20 calls every 10 seconds. Does that protect `booking-api` when 40,000 fans arrive at 10:00?

<details><summary>Answer</summary>

No. The limit stops one noisy caller, but 40,000 polite callers can still send tens of thousands of calls a second. A crowd needs queue-based load levelling (the virtual waiting room in Chapter 9). The gateway's limits are a safety barrier for single callers.

</details>

## Where to go deeper

These links are optional. They cover gateway policies and BFF ownership in more detail.

- [Services: Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins): a longer comparison of Front Door, Application Gateway, Application Gateway for Containers, Traffic Manager and Load Balancer.
- [Services: Azure API Management, the reception desk](#services-gateways/h-azure-api-management-the-reception-desk): API Management's policies and products in more detail.
- [Services: Rate limiting, the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer): the methods behind rate limits.
- [Services: Designing APIs that don't break your customers' phones](#services-gateways/h-designing-apis-that-don-t-break-your-customers-phones): versioning and compatibility rules.
- [Design Patterns: Pattern Gateway Routing](#dp-gateway-bff/h-pattern-gateway-routing), [Pattern Gateway Aggregation](#dp-gateway-bff/h-pattern-gateway-aggregation) and [Pattern Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends): the strict versions of each idea, with clear limits.
- [Azure Services: Azure API Management](#azs-integration/h-azure-api-management): live-system tiers, networking and settings.
- [Azure Services: Load balancing and the edge](#azs-networking/h-load-balancing-and-the-edge): Front Door, Application Gateway and Load Balancer set up for live use.
- [Security: The BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser) and [On-Behalf-Of](#sec-oauth-flows/h-on-behalf-of-apis-calling-apis-for-a-user): how `web-bff` keeps tokens safe and how a BFF calls services for a user.
- In this track: [Chapter 5](#arch-cqrs) for the read model the BFFs call. [Chapter 7](#arch-resilience) for the timeouts, retries and circuit breakers around every BFF call.

## Next steps

- [Chapter 7 · Cloud resilience patterns](#arch-resilience)
- [Chapter 5 · CQRS, separating reads from writes](#arch-cqrs)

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
- GraphQL, Security (demand control): https://graphql.org/learn/security/

