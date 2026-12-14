---
title: Interview bank · Tier 1, core building blocks
track: System Design
date: 2026-12-01
summary: Eighteen core system design questions, from "what happens when you type a URL" to back-of-the-envelope estimation, each with a short answer, a full PulseStream answer, red flags and realistic interviewer follow-ups.
---

## In short

This is part 1 of the System Design interview bank: **Q1–Q18, the core building blocks**. Every senior interview starts here, and plenty of them end here when the basics wobble. Each question gives you a short answer you can say in 20 seconds, a full answer anchored in PulseStream, what great candidates add, the red flags interviewers listen for, and the follow-ups they'll throw at you next.

> **Aha!** Tier 1 questions are not "easy" questions. They're *foundation* questions. A staff interviewer will happily spend 20 minutes on "what happens when you type a URL" just to see how deep your floor goes.

## How to use this bank

### How answers are scored

Interviewers at this level are rarely checking whether you know a definition. They're checking five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Clarity** | You give the one-sentence answer first, then go deeper only when asked. |
| **Mechanism** | You can explain *how* it works underneath, step by step, not just name it. |
| **Trade-offs** | You say when you'd use it, when you wouldn't, and what it costs. |
| **Failure thinking** | You volunteer what breaks, before they ask. |
| **Real-world mapping** | You can name the actual service and setting you'd use (here: Azure). |

### The answer framework

Use the same five beats for almost every question. The full version, with timing for a 45-minute round, is in [The 45-minute system design interview](#sd-interview-framework).

```mermaid
flowchart TB
  C["1 · Clarify<br/>What exactly is being asked? What scale?"]
  M["2 · Mechanism<br/>How it works underneath, step by step"]
  T["3 · Trade-offs<br/>When to use, when not, what it costs"]
  F["4 · Failure modes<br/>What breaks, and how you'd notice"]
  A["5 · Azure mapping<br/>The service and the setting you'd choose"]
  C --> M --> T --> F --> A
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q18 | Core building blocks every engineer should own |
| [Tier 2](#sd-interview-tier2) | Q19–Q40 | Scaling, storage and distributed edge cases |
| [Tier 3](#sd-interview-tier3) | Q41–Q58 | Staff and principal architecture and failure scenarios |

> **Try this yourself:** cover the full answer, read only the question, and say your answer out loud with a timer running. Aim for 30 seconds on the short version and 3 minutes on the full one. Then read the follow-ups and answer those too. That's the real interview.

---

## The request path

### Q1. What happens, step by step, when a user types a URL and presses Enter?

**Short answer:** The browser resolves the name to an IP through DNS, opens a connection (TCP plus TLS, or QUIC for HTTP/3), sends an HTTP request that usually lands on a nearby edge server, which either answers from cache or forwards it to an origin load balancer, then an app server, which may hit a cache and a database before the response travels back and the browser renders it.

**Full answer:**

Let's follow **Kunal**, a PulseStream user in Pune, opening `https://pulsestream.app/@anushka` on his phone.

1. **Before the network.** The browser checks whether it already knows anything: HSTS (must this site be HTTPS?), its own DNS cache, and its HTTP cache. If the page is cached and still fresh, we can stop here. Zero network.
2. **DNS resolution.** The phone asks its configured **recursive resolver** (often the mobile carrier's, or a public one). If the resolver doesn't have the answer cached, it walks the hierarchy: a **root** server says "ask the `.app` servers", the **TLD** server says "ask PulseStream's name servers", and the **authoritative** server (Azure DNS, for us) returns the answer. For PulseStream that answer points to **Azure Front Door**, which uses **anycast**: the same IP address is announced from many edge locations, and the internet's routing delivers Kunal to the nearest one, probably in Mumbai or Chennai.
3. **Connection setup.** With TCP plus TLS 1.3, that's one round trip for the TCP handshake and one for TLS. With **HTTP/3 over QUIC**, transport and encryption setup are combined into one round trip, and a returning client can sometimes send data immediately (0-RTT resumption).
4. **The request at the edge.** Front Door terminates TLS close to Kunal. If the requested object is cacheable and in the edge cache (Anushka's profile picture, the JavaScript bundle), it's returned straight away. If not, the edge forwards the request to the **origin** over a connection it already keeps warm, usually across Microsoft's backbone network rather than the public internet.
5. **At the origin.** The request passes a WAF check, then an L7 load balancer or gateway (Application Gateway or API Management), then lands on one of many stateless app instances (App Service, Container Apps or AKS).
6. **Inside the app.** The app checks Redis for Anushka's profile. On a miss, it reads from the database, writes the result back to Redis, and returns JSON.
7. **The way back.** The response flows back through the edge (which may cache it if allowed), to the phone, which parses HTML, discovers more resources (CSS, JS, images, video segments), and repeats much of this, in parallel, over the same connection thanks to HTTP/2 or HTTP/3 multiplexing.

```mermaid
sequenceDiagram
  participant K as Kunal phone
  participant R as Recursive resolver
  participant D as Azure DNS
  participant E as Front Door edge in India
  participant O as Origin app in a region
  participant C as Redis and database
  K->>R: Where is pulsestream.app?
  R->>D: Authoritative lookup if not cached
  D-->>R: nearby Front Door edge address
  R-->>K: Address with a TTL
  K->>E: QUIC or TCP plus TLS handshake
  K->>E: GET /@anushka
  E-->>K: Cache hit for static parts
  E->>O: Cache miss, forward over warm connection
  O->>C: Read profile, cache first
  C-->>O: Profile data
  O-->>E: Response with cache headers
  E-->>K: Response
```

Why the edge matters, in numbers: if Kunal talked directly to an origin in the US, each round trip might be around 200 ms. Three round trips (TCP, TLS, request) is 600 ms before the first byte of the page. With an edge 10–20 ms away, the handshakes are quick and only the cache misses pay the long trip, over a connection that's already open. See [Numbers every engineer should know](#sd-numbers) for the full table.

**What great candidates add:**
- That there are caches at every layer (browser, OS, resolver, edge, app, database buffer pool) and the fastest request is the one that never leaves the phone.
- The difference between TLS **termination** at the edge and **end-to-end** encryption to the origin (re-encrypt from edge to origin).
- That the "first visit" and "second visit" are very different stories: DNS cached, connection reused, assets cached.

**Red flags:**
- Skipping DNS or TLS entirely.
- "The request goes to the server" with no load balancer, no edge, no cache.
- Confusing DNS with routing ("DNS sends the packets to the server").

**Follow-up:** *Where would you terminate TLS, and why?*

**Answer:** At the edge (Front Door) for the user-facing connection, because a handshake 15 ms away is far cheaper than one 200 ms away, and the edge can then reuse warm connections to the origin. Then **re-encrypt** from the edge to the origin, ideally over Private Link so the origin isn't publicly reachable at all. Inside the cluster, mTLS between services if your threat model needs it. Terminating at the edge and sending plain HTTP over the internet to the origin is the mistake to avoid.

**Follow-up:** *Why is the very first request after a deploy slow for some users, even with a CDN?*

**Answer:** Several cold caches line up: new app instances have empty in-memory caches and may need JIT warm-up, connection pools to the database start empty, and if the deploy changed asset file names, the edge caches miss on every new asset until they fill. Fixes: warm-up endpoints and App Service slot warm-up, readiness probes that only pass after warm-up, and versioned asset names deployed *before* the HTML that references them.

**Follow-up:** *What does HTTP/3 actually change?*

**Answer:** It runs HTTP over **QUIC** on UDP. Connection setup combines transport and encryption into one round trip; there's no head-of-line blocking across streams (a lost packet only stalls its own stream, not every request on the connection); and connections survive network changes, like a phone switching from Wi-Fi to 4G, because they're identified by a connection ID rather than the IP and port. It matters most on lossy mobile networks, which is exactly where most of PulseStream's 100 million users are.

---

### Q2. How does DNS work, and what is a TTL? How do TTLs affect a migration?

**Short answer:** DNS maps names to addresses through a hierarchy of servers (root, TLD, authoritative), with answers cached by resolvers and clients for the record's **TTL** (time to live). Low TTLs make changes take effect quickly but cost more lookups; high TTLs are cheap and fast but make changes slow. Before a migration, lower the TTL **at least one old TTL in advance**.

**Full answer:**

**The cast of servers.** A **stub resolver** on the device asks a **recursive resolver**, which does the work: root → TLD (`.app`) → the domain's **authoritative** name servers (Azure DNS hosts these for PulseStream). Every layer caches the answer for the TTL the authoritative server attached to it.

**The common record types:**

| Record | Purpose | PulseStream example |
|---|---|---|
| A / AAAA | Name to IPv4 / IPv6 address | `legacy.pulsestream.app` to an old VM |
| CNAME | Name to another name | `www` to the Front Door endpoint host name |
| Alias (Azure DNS) | Point the zone apex at an Azure resource | `pulsestream.app` itself to Front Door |
| NS | Which servers are authoritative | Delegation to Azure DNS |
| TXT | Verification, SPF and similar | Domain validation for certificates |
| MX | Mail servers | Email for support |

**The TTL trade-off.** A TTL of 24 hours means resolvers rarely ask you, lookups are fast, and a misconfiguration sticks for a day. A TTL of 60 seconds means changes spread within minutes, at the cost of more queries (cheap on Azure DNS, but each one is latency for users whose resolver cache missed).

**The PulseStream migration story.** In launch year, Gauri moved PulseStream from a single VM to a load-balanced setup. She changed the A record at 10:00. The TTL was 24 hours. Users kept hitting the old VM until the next day, because every resolver that had cached the old answer at 09:59 was entitled to keep it for 24 hours.

Here's that day from one resolver's point of view:

```mermaid
sequenceDiagram
  participant K as Kunal's phone
  participant R as Recursive resolver
  participant D as Azure DNS
  K->>R: lookup at 09.59
  R->>D: not cached, ask the authoritative server
  D-->>R: old VM address, TTL 24 hours
  R-->>K: old VM address
  Note over D: At 10.00 Gauri changes the A record
  K->>R: lookup at 10.30
  R-->>K: old VM address, still fresh in the cache
  Note over R: The cached answer expires only at 09.59 the next day
  K->>R: lookup the next morning, after 09.59
  R->>D: cache expired, ask again
  D-->>R: new address
  R-->>K: new address
```

The right playbook:
1. Two days before, lower the TTL from 24 hours to 5 minutes. (You must wait **one full old TTL** for that change itself to spread.)
2. On the day, change the record. Users move within minutes.
3. Keep the old server running and serving for a while anyway, because some clients ignore TTLs.
4. After things are stable, raise the TTL again.

**What great candidates add:**
- **Negative caching**: "this name doesn't exist" is also cached, controlled by the zone's SOA settings. Querying a name before you create it can make it look missing for a while.
- You can't put a **CNAME at the zone apex**; Azure DNS **alias records** solve that for Azure resources.
- DNS isn't a good fast-failover tool, because caches don't respect your wishes. A global edge (Front Door) fails over between origins without any change to your DNS records.

**Red flags:**
- "Set TTL to zero." Many resolvers clamp very low TTLs, and you'd multiply query load for no benefit.
- Thinking a DNS change takes effect instantly everywhere.

**Follow-up:** *You lowered the TTL to 60 seconds an hour ago, changed the record, and users are still hitting the old IP. Why?*

**Answer:** Because resolvers cached the record **before** you lowered the TTL, under the old 24-hour TTL. They won't ask again until that old TTL runs out. Lowering a TTL only helps after the old TTL has fully passed. Other culprits: OS and browser caches, apps with their own DNS caching, and a few resolvers that ignore TTLs. Keep the old endpoint alive, or have it redirect or proxy to the new one.

**Follow-up:** *Can you use DNS to load-balance?*

**Answer:** Crudely. Round-robin DNS returns several A records; clients pick one. But DNS has no idea whether a server is healthy, clients cache and stick to one answer, and the spread is uneven. **Azure Traffic Manager** adds health checks and routing methods (priority, weighted, performance, geographic) on top of DNS, but still lives with DNS caching delays. For fast, health-aware global balancing of HTTP traffic, an anycast L7 service like **Front Door** is better. DNS-based routing is still useful for non-HTTP traffic.

**Follow-up:** *Where does DNS fit in your failover plan for a regional outage?*

**Answer:** Ideally, nowhere on the critical path. Users resolve to Front Door's edge addresses, which Front Door manages, so your records don't change. Front Door health probes see the failed origin and route to the healthy region within its probe interval. If you do rely on DNS (Traffic Manager), budget for TTL plus client cache time in your RTO, and test it.

---

### Q3. What does a CDN do, and how do Cache-Control headers decide what it caches?

**Short answer:** A CDN keeps copies of content on edge servers close to users, so most requests never travel to your origin. Your origin's `Cache-Control` header tells browsers and the CDN whether a response may be stored, by whom (`public` vs `private`), for how long (`max-age`, `s-maxage`), and how to revalidate (`ETag`, `no-cache`).

**Full answer:**

**What a CDN gives PulseStream:** lower latency (Kunal's video segments come from an edge in India), much less origin load (the edge absorbs 90%+ of static traffic), and protection (WAF, DDoS absorption at the edge). On Azure, that's **Front Door Standard/Premium** (Azure CDN Standard from Microsoft classic is being retired, so new designs should use Front Door).

**The headers that matter:**

| Directive | Meaning | PulseStream use |
|---|---|---|
| `max-age=N` | Fresh for N seconds (browser and shared caches) | Profile pictures: a day |
| `s-maxage=N` | Fresh for N seconds in **shared** caches only (CDN) | Public trending page: 30 seconds at the edge |
| `public` | Any cache may store it | Video segments, assets |
| `private` | Only the user's browser may store it | Kunal's feed JSON, notifications |
| `no-cache` | May store, but must revalidate before every use | HTML shell after a release |
| `no-store` | Must not store at all | Payment pages, anything with personal data |
| `immutable` | Never changes; don't even revalidate | Hashed asset files like `app.3f9a1c.js` |
| `stale-while-revalidate=N` | Serve stale for N seconds while fetching a fresh copy | Trending list |

**Revalidation.** When content expires, the cache can ask the origin "has this changed?" using `If-None-Match` (with the `ETag`) or `If-Modified-Since`. The origin answers `304 Not Modified` with no body if nothing changed. That saves bandwidth, but it's still a round trip.

**The golden pattern for assets:** put a content hash in the file name, cache it for a year with `immutable`, and keep the small HTML entry point on a short TTL or `no-cache`. A new release changes the hash, so the HTML points at new files and there's nothing to purge.

**Cache keys.** The edge stores one copy per **cache key**: usually the path plus the query string, plus any headers listed in `Vary`. Get this wrong and either you serve one user's content to another (too few things in the key) or your hit ratio collapses (too many).

**What great candidates add:**
- The difference between `no-cache` (store but revalidate) and `no-store` (never store). Most people mix them up.
- The edge can also accelerate **dynamic, uncacheable** requests by terminating TLS nearby and using warm, optimised routes to the origin.
- Purge is a tool for emergencies, not a deployment strategy.

**Red flags:**
- Caching authenticated, personalised API responses as `public`.
- "We'll purge the whole CDN on every deploy."

**Follow-up:** *A release shipped a broken JavaScript file. Users keep getting the broken version even after you fixed it. What happened, and how do you fix it now and forever?*

**Answer:** The file probably had a fixed name like `app.js` with a long `max-age`, so browsers and edges keep serving the cached copy. **Now:** purge it at the edge (Front Door supports purge by path) and, if you can, ship a new HTML entry point that references a new file name. Browsers that cached it will only fix themselves when their cached copy expires, which is why the long-term fix matters. **Forever:** content-hashed file names with `immutable`, and a short TTL on the HTML entry point.

**Follow-up:** *Can you cache personalised API responses at the edge?*

**Answer:** Usually not the whole response. Split it: the shared parts (Anushka's public profile, the video metadata, trending lists) are cacheable at the edge; the personal parts (has Kunal liked this? his follow state) come from a small, uncached personalised call or are merged in by the client. If you must cache per user, make sure the user identity is in the cache key, and accept that the hit ratio will be poor.

**Follow-up:** *After a marketing campaign, the edge hit ratio dropped from 95% to 40%. Why?*

**Answer:** Classic cause: campaign links added tracking query strings (`?utm_source=...&utm_campaign=...`), and the edge includes the query string in the cache key. Every unique combination became a separate cache entry. Fix: configure query-string caching behaviour to ignore those parameters (or include only the parameters that actually change the response).

---

## Load balancing and the front door

### Q4. What's the difference between L4 and L7 load balancing?

**Short answer:** An **L4** load balancer works at the transport layer: it sees IP addresses, ports and protocol, and forwards whole connections without reading the content. An **L7** load balancer reads the HTTP request (path, headers, cookies), so it can route by URL, terminate TLS, rewrite, apply a WAF and balance per request rather than per connection. L4 is faster and protocol-agnostic; L7 is smarter.

**Full answer:**

| | L4 (transport) | L7 (application) |
|---|---|---|
| Sees | IP, port, protocol | Full HTTP request: method, path, headers, cookies, body |
| Balances | Connections (flows) | Individual requests |
| TLS | Usually passes it through | Usually terminates it (can re-encrypt) |
| Can route by path or host | No | Yes |
| WAF, rewrites, redirects | No | Yes |
| Overhead | Very low | Higher (it must parse HTTP and do TLS) |
| Protocols | Any TCP or UDP | HTTP(S), HTTP/2, gRPC, WebSockets |
| Azure | Azure Load Balancer (regional), cross-region load balancer | Application Gateway (regional), Front Door (global), API Management (API gateway), Application Gateway for Containers |

**A typical PulseStream layering:**

```mermaid
flowchart TB
  U["Users everywhere"] --> FD["Front Door<br/>global L7, edge TLS, WAF, cache"]
  FD --> AG["Application Gateway or APIM<br/>regional L7, path routing, auth"]
  AG --> APP["App instances<br/>Container Apps or AKS"]
  APP --> LB["Azure Load Balancer<br/>internal L4"]
  LB --> DBP["Database proxy or<br/>other TCP services"]
```

L7 where you need intelligence about HTTP; L4 where you need raw speed or non-HTTP protocols (a TCP service, a game server, an internal database proxy).

**What great candidates add:**
- L7 needs to see the request, so it must terminate TLS, which means it holds certificates and becomes part of your security boundary.
- L4 load balancers spread **connections**, so long-lived connections (WebSockets, gRPC over HTTP/2) can end up badly unbalanced.
- Client IP visibility: behind an L7 proxy, the app sees the proxy's IP and must read `X-Forwarded-For` (or Front Door's `X-Azure-ClientIP`).

**Red flags:**
- "L7 is always better." It costs CPU and latency, and it's useless for non-HTTP traffic.
- Not knowing which Azure service sits at which layer.

**Follow-up:** *Your gRPC services sit behind an L4 load balancer and one instance is at 90% CPU while the others idle. Why?*

**Answer:** gRPC uses HTTP/2, which multiplexes many requests over **one long-lived connection**. An L4 balancer balances connections, so each client pins all its requests to whichever instance it first connected to. Fixes: balance at L7 per request (a gRPC-aware proxy or a service mesh), client-side load balancing across instances, or limiting connection lifetime so clients reconnect periodically.

**Follow-up:** *How does the app know the user's real IP address behind Front Door and Application Gateway?*

**Answer:** Each L7 proxy adds the client address to headers: `X-Forwarded-For` (a chain), and Front Door also sets `X-Azure-ClientIP`. In ASP.NET Core, use the Forwarded Headers middleware and configure the **known proxies or networks**, otherwise anyone can spoof the header. For L4 balancers that preserve the source IP, the app sees it directly.

**Follow-up:** *Do you need both Front Door and Application Gateway?*

**Answer:** Not always. Front Door alone (with Private Link to origins) covers many web apps: global entry, WAF, caching, TLS. Add a regional L7 layer when you need things Front Door doesn't do at the regional level, like routing into a VNet-only cluster, or when you need APIM's API features (keys, quotas, JWT validation, developer portal). Every extra hop costs latency and money, so each layer must earn its place. [Gateways, APIs and service discovery](#services-gateways) covers this in depth.

---

### Q5. Compare load-balancing algorithms. When would you use each?

**Short answer:** **Round robin** for identical servers and short requests; **weighted** when servers differ; **least connections** (or least outstanding requests) when request durations vary; **hashing** (IP or consistent hashing) when the same client or key should hit the same server; **power of two random choices** as a cheap, robust default at large scale.

**Full answer:**

| Algorithm | How it works | Best for | Watch out |
|---|---|---|---|
| Round robin | Next server in turn | Identical servers, similar short requests | Ignores how busy each server is |
| Weighted round robin | Turns in proportion to weights | Mixed instance sizes, gradual traffic shifts | Weights are static guesses |
| Least connections | Server with fewest open connections | Long or variable requests, WebSockets | Connection count isn't always load |
| Least response time | Fastest recent responses win | Mixed backends | Can stampede a server that just became fast |
| IP hash | Hash of client IP picks the server | Simple stickiness | Carrier NAT puts thousands of users on one IP |
| Consistent hashing | Key maps to a point on a ring | Caches, shards, stateful routing | Hotspots on popular keys (see [Q19](#sd-interview-tier2)) |
| Power of two choices | Pick two random servers, send to the less busy | Large fleets, distributed balancers | Needs a load signal per server |

**The algorithm in plain words: power of two choices.**
1. Pick two servers at random.
2. Look at a load signal for each (open requests, queue length).
3. Send the request to the less loaded one.

That's it. It sounds too simple, but it avoids the worst hotspots almost as well as checking every server, without any balancer needing a global view.

**On Azure:** Azure Load Balancer distributes flows using a hash of the connection details (with optional session persistence by client IP). Application Gateway uses round robin across healthy backends by default, with optional cookie-based affinity. Front Door routes to origins by latency, priority and weight, with health probes. API Management can send traffic to backend pools with weights and priorities (check the current tier support).

**What great candidates add:**
- Health checks matter more than the algorithm. The best algorithm still fails if it keeps sending traffic to a broken instance.
- **Slow start**: give a new instance a gradually increasing share so its cold caches and JIT don't get hammered.
- Outlier ejection: temporarily remove an instance whose error rate or latency is far worse than its peers.

**Red flags:**
- Picking one algorithm without asking about request duration, instance sizes or stickiness needs.

**Follow-up:** *One instance has a noisy neighbour and is twice as slow, but round robin keeps sending it a third of the traffic. What do you do?*

**Answer:** Switch to a load-aware method (least outstanding requests or power of two choices) so the slow instance naturally gets less. Add outlier detection to eject it if it's much worse than its peers, and let autoscaling or the platform replace it. Round robin's assumption that "all servers are the same" is exactly what broke.

**Follow-up:** *Why is IP hash a bad idea for a mobile app?*

**Answer:** Mobile carriers put huge numbers of phones behind a few public IP addresses (carrier-grade NAT). One IP can be thousands of PulseStream users, so IP hash sends all of them to one server. Phones also change IPs when they move between networks, breaking the stickiness you wanted anyway. If you need stickiness, use a cookie or token-based key, or better, make the servers stateless.

**Follow-up:** *A new instance joins and immediately gets slow. Why?*

**Answer:** It starts with cold caches, an empty connection pool and un-JITed code, and an algorithm like least connections sends it a flood because it has zero connections. Use slow start or a warm-up phase, and a readiness probe that only passes once warm-up is done.

---

### Q6. What's the difference between a reverse proxy, a load balancer and an API gateway?

**Short answer:** A **reverse proxy** sits in front of servers and forwards requests to them (often adding TLS, compression and caching). A **load balancer** is a reverse proxy whose main job is spreading traffic across many servers. An **API gateway** is a reverse proxy specialised for APIs: authentication, rate limits, quotas, API keys, request transformation, versioning and analytics, in one place.

**Full answer:**

| | Reverse proxy | Load balancer | API gateway |
|---|---|---|---|
| Main job | Forward, terminate TLS, cache, compress | Spread traffic, health checks | Manage APIs as products |
| Knows about | HTTP | Backends and their health | Consumers, keys, plans, policies |
| Typical features | Routing, caching, compression | Algorithms, probes, failover | Auth, JWT validation, rate limits, quotas, transformation, developer portal |
| Azure / .NET | YARP, NGINX on AKS | Load Balancer, Application Gateway | API Management |

The **BFF (backend for frontend)** pattern adds one more idea: instead of one gateway serving every client, each client type (mobile app, web, partner API) gets its own thin backend that shapes responses for it. PulseStream's mobile home screen needs one call that returns the feed, unread count and live badge, not five.

Here's where each piece sits for PulseStream's clients:

```mermaid
flowchart TB
  mob["Mobile app"] --> apim["Azure API Management<br/>auth, rate limits, quotas"]
  web["Web app"] --> apim
  partner["Partner integrations<br/>API keys"] --> apim
  apim --> mbff["Mobile BFF<br/>one call for the home screen"]
  apim --> wbff["Web BFF"]
  apim --> papi["Partner API"]
  mbff --> feed["Feed"]
  mbff --> unread["Notifications<br/>unread count"]
  mbff --> live["Live streams<br/>live badge"]
```

**Where to draw the line:** gateways should handle **cross-cutting** concerns (who are you, are you allowed, how often). **Business logic** belongs in services. A gateway full of business rules becomes a fragile monolith that every team must change.

**What great candidates add:**
- Gateways must be stateless and horizontally scaled, or they become your single point of failure.
- Measure the latency each layer adds; a request crossing three proxies before it reaches code is common and avoidable.

**Red flags:**
- Putting pricing rules, feed ranking or other business logic in gateway policies.

**Follow-up:** *Isn't the gateway a single point of failure?*

**Answer:** Only if you deploy it like one. Run multiple gateway units across availability zones, and in multiple regions behind Front Door for global setups. Keep it stateless (rate-limit counters and caches live in a shared store or are approximate per instance). And keep a tested runbook for bypassing a broken policy.

**Follow-up:** *How much latency is acceptable for a gateway?*

**Answer:** A few milliseconds per hop is normal. Measure it with tracing (gateway span vs backend span). If it's large, look for expensive policies (calling out to an identity provider on every request instead of validating JWTs locally with cached keys), body transformations on large payloads, or logging full bodies.

**Follow-up:** *When would you use YARP instead of API Management?*

**Answer:** When you need a programmable reverse proxy inside your own app or cluster, for example a BFF that aggregates calls, a strangler-fig router during a migration, or custom routing logic in C#. APIM is better when you need API products, subscriptions, a developer portal, quotas for external partners and managed policies without writing code. Many teams use both: APIM at the edge of the API estate, YARP inside a BFF.

---

### Q7. WebSockets vs Server-Sent Events vs long polling: which would you use for live features?

**Short answer:** **WebSockets** give a full two-way channel, best for chat and interactive features. **SSE** is a simple one-way server-to-client stream over plain HTTP, great for live feeds and notifications. **Long polling** is the fallback: the client asks, the server holds the request until there's news or a timeout. The hard part isn't the protocol; it's holding millions of open connections and fanning messages out to them.

**Full answer:**

| | Long polling | SSE | WebSockets |
|---|---|---|---|
| Direction | Client asks repeatedly | Server to client | Both ways |
| Protocol | Plain HTTP requests | HTTP response that stays open (`text/event-stream`) | HTTP upgrade to a separate protocol |
| Reconnect | Every response | Built in, with `Last-Event-ID` | You build it |
| Proxies and firewalls | Always works | Usually works | Sometimes blocked |
| Server cost | A new request per message batch | One open connection | One open connection |
| Best for | Fallback, low-frequency updates | Live comments view, notifications, tickers | Chat, typing indicators, live shopping bids |

**The PulseStream crisis (launch year):** live comments were built by polling every second. With 2,000 viewers, that's 2,000 requests per second for mostly empty answers. The fix was to push.

**Scaling live connections.** Each open connection costs memory and a file descriptor. A message must reach every connection that cares, across many servers. That needs a **backplane**: when a comment arrives on server 3, it must also be delivered to viewers connected to servers 1, 2 and 4. On Azure, **Azure Web PubSub** or **Azure SignalR Service** hold the connections for you and handle group fan-out, so your app servers stay stateless.

```mermaid
flowchart TB
  V["Viewers' phones<br/>WebSocket connections"] --> WPS["Azure Web PubSub<br/>holds connections, groups"]
  API["Comment API<br/>stateless instances"] -->|"publish to group live-123"| WPS
  WPS --> V
  API --> DB["Comment store"]
```

**What great candidates add:**
- Reconnect with **jittered exponential backoff**, or a deploy that drops 500,000 sockets will cause 500,000 reconnects in the same second.
- Resume from the last event ID, so a reconnect doesn't lose messages.
- For huge audiences, you don't send every comment to everyone; you sample, batch or rate-limit what the client displays.

**Red flags:**
- "Use WebSockets for everything" without considering one-way use cases or proxies.
- Ignoring how messages reach users connected to *other* servers.

**Follow-up:** *A live Drop has 1 million viewers. How does one comment reach all of them?*

**Answer:** The comment API writes the comment and publishes it once to a group (or topic) for that live stream. A connection service (Web PubSub or SignalR Service, or your own fleet behind a pub/sub backplane) delivers it to every connection in the group. At this size you also **batch** (send comments every 200 ms in bundles), **sample** (a viewer doesn't need all 5,000 comments per second, a readable subset will do), and prioritise (the creator's own messages always go through).

**Follow-up:** *Every deploy disconnects all live viewers. How do you fix it?*

**Answer:** Drain gracefully: stop accepting new connections on old instances, give existing ones a grace period, and send a "please reconnect" message so clients reconnect in a spread-out way with jittered backoff. Better still, move connections off your app servers into a managed connection service, so app deploys don't touch them at all.

**Follow-up:** *Some corporate networks kill WebSocket connections. What do you do?*

**Answer:** Have a fallback. SignalR negotiates transports automatically (WebSockets, then SSE, then long polling). If you roll your own, detect failure and fall back to SSE or long polling. Use `wss://` on port 443, which gets through more proxies than custom ports.

---

## Compute and state

### Q8. Vertical vs horizontal scaling: what are the trade-offs?

**Short answer:** **Vertical** scaling means a bigger machine: simple, no code changes, but it has a ceiling, gets disproportionately expensive and remains a single point of failure. **Horizontal** scaling means more machines: near-unlimited and fault-tolerant, but it needs stateless services, load balancing and a plan for data.

**Full answer:**

| | Vertical (scale up) | Horizontal (scale out) |
|---|---|---|
| How | Bigger VM or tier | More instances behind a balancer |
| Code changes | None | Must be stateless; data must be shared |
| Ceiling | The largest machine available | Very high |
| Failure | One machine, one failure | Losing one instance is routine |
| Cost curve | Gets steep at the top end | Roughly linear |
| Downtime to scale | Often a restart | None |
| Azure | App Service scale up, bigger VM sizes, higher SQL tiers | App Service scale out, VM Scale Sets, Container Apps replicas, AKS nodes and pods |

**PulseStream's path:** at 10K users, scaling the single App Service plan up was the right call: minutes of work. At 100K users, a viral video meant even the biggest plan couldn't absorb the spike, and a single instance was a single point of failure. That's when the team made the app stateless and scaled out (see [Chapter 3](#sd-scaling)).

**Databases are different.** Stateless app servers scale out easily. Databases hold state, so they usually scale **up first** (a bigger SQL tier, Hyperscale), then out for **reads** (replicas), and only later out for **writes** (sharding).

**What great candidates add:**
- Scale out still needs a sensible instance size; very small instances waste memory on per-process overhead.
- Autoscaling has lag; scaling out isn't instant protection against a sudden spike.

**Red flags:**
- "Always scale horizontally" without mentioning what it requires.
- Forgetting the database when talking about scaling out.

**Follow-up:** *You scaled from 5 to 50 instances, and throughput barely moved. Why?*

**Answer:** There's a shared bottleneck the instances all wait on: the database (CPU, locks, connection limit), a cache, a downstream API with a rate limit, or a single queue consumer. Adding instances can make it worse (more connections, more lock contention). Find the bottleneck with tracing and metrics before adding capacity.

**Follow-up:** *Autoscaling is too slow for Ishaan's Drop announcements. What can you do?*

**Answer:** Scale **before** the spike: scheduled scale-out ahead of known Drops, and higher minimum instance counts during events. Keep instances warm. Put a queue in front of slow work so the spike is absorbed rather than served instantly, and shed or degrade low-priority features during the peak.

**Follow-up:** *When is vertical scaling the right answer even at large scale?*

**Answer:** For a stateful component that's hard to split: a relational database under heavy write load, a single-leader coordination service, or software licensed per node. Buying a bigger box (or Azure SQL Hyperscale) is often cheaper than the engineering cost of sharding. It's a legitimate, temporary or even permanent answer, as long as you know its ceiling.

---

### Q9. What does it mean for a service to be stateless, and how do you handle user sessions?

**Short answer:** A stateless service keeps no per-user data in its own memory or disk between requests, so any instance can serve any request. Session data moves to a shared store (Redis, a database) or into a signed token the client carries. That's what makes scale-out, rolling deploys and instance failures painless.

**Full answer:**

**Kinds of hidden state** that break scale-out:

| Hidden state | Where it should live instead |
|---|---|
| Login session in server memory | Redis or the database, or a signed token |
| Shopping cart in memory | Redis or the database |
| Uploaded file on local disk | Blob Storage |
| In-memory rate-limit counters | Redis (if accuracy matters) |
| A timer or scheduled job in one process | A queue, a scheduler or a durable workflow |
| ASP.NET Core Data Protection keys on local disk | A shared key ring (Blob Storage, protected with Key Vault) |

**The PulseStream crisis:** at 100K users a viral video triggered autoscaling, and new instances couldn't read the in-memory sessions on the old ones. Users were logged out mid-scroll. The quick fix was **sticky sessions** (App Service "ARR affinity"), which made it worse: one instance got all the old sessions and melted, while new instances sat idle.

**Two good approaches:**
1. **Server-side sessions in Redis.** The cookie holds only a random session ID. Easy to revoke. Every request reads Redis.
2. **Self-contained tokens (JWT).** The token holds the user ID and claims, signed by the identity provider. No lookup needed. Harder to revoke before expiry.

**What great candidates add:**
- The .NET-specific trap: ASP.NET Core encrypts cookies with **Data Protection keys**. If each instance has its own keys, a cookie issued by one instance can't be read by another. Persist the key ring to a shared location.
- Turn off App Service ARR affinity for stateless apps.
- Stateless doesn't mean "no state anywhere"; it means the state lives somewhere designed to hold it.

**Red flags:**
- Sticky sessions as the long-term answer.
- Storing large objects in a session cookie.

**Follow-up:** *JWTs are stateless, so how do you log someone out immediately?*

**Answer:** Keep access tokens short-lived (minutes), with longer-lived refresh tokens that you **can** revoke server-side. For instant revocation (a stolen account), keep a small deny list of token IDs in Redis that gateways check, valid only until those tokens would have expired anyway.

**Follow-up:** *After every deploy, all users are logged out. The sessions are in Redis. What's wrong?*

**Answer:** Probably the cookie encryption keys. ASP.NET Core Data Protection generated a new key ring on the new instances, so they can't decrypt cookies issued by the old ones. Persist the key ring to Blob Storage (protected with a Key Vault key) and give all instances the same application name.

**Follow-up:** *WebSocket servers hold connections. Aren't they stateful?*

**Answer:** The connection itself is unavoidable state, but it should be **disposable**: if the server dies, the client reconnects elsewhere and resumes from the last event ID, and nothing important lived only on that server. Better still, hand connections to a managed service like Web PubSub so app servers stay fully stateless.

---

## Data basics

### Q10. SQL vs NoSQL: how do you choose?

**Short answer:** Choose based on **data shape and access patterns**, not fashion. Relational databases are the safe default: flexible queries, joins, transactions and constraints. NoSQL stores win when you need massive horizontal scale for simple, known access patterns, flexible schemas, very high write rates, or a special shape (graph, time series, wide column).

**Full answer:**

| Need | Good fit | Azure |
|---|---|---|
| Money, orders, inventory, strong integrity | Relational | Azure SQL Database, PostgreSQL flexible server |
| Profiles and documents read by ID, flexible schema, global scale | Document | Cosmos DB for NoSQL |
| Very fast lookups by key, counters, sessions | Key-value | Azure Managed Redis, Table Storage |
| Huge write volumes by key and time | Wide-column | Cosmos DB for Apache Cassandra, Managed Instance for Apache Cassandra |
| Relationships are the query (followers of followers) | Graph | Cosmos DB for Apache Gremlin, or relational with careful design |
| Metrics, logs, events over time | Time series / analytics | Azure Data Explorer, Fabric |
| Text search | Search index | Azure AI Search |

**At PulseStream:** orders and payments for Drops live in **Azure SQL**. User profiles and posts, read billions of times by key worldwide, live in **Cosmos DB**. Like counters and sessions live in **Redis**. Video metadata search lives in **AI Search**. Each choice follows the access pattern.

**What great candidates add:**
- NoSQL "schema-less" really means **schema-on-read**: the schema still exists, in your code, and you must version it.
- Many NoSQL databases now support transactions within a partition, and many SQL databases scale far further than people assume. The line is blurrier than the labels.
- Design NoSQL around queries first: in Cosmos DB, the partition key decides scale and cost.

**Red flags:**
- "NoSQL because it scales" without naming the access pattern.
- "SQL can't scale."

**Follow-up:** *Cosmos DB has no joins. How do you show a post with the author's name and avatar?*

**Answer:** **Denormalise**: store the author's name and avatar URL inside each post document. When the author changes their name, update affected posts asynchronously from the change feed (eventual consistency is fine for display names). Or fetch authors in a second batched call and cache them. Joins at read time move to writes and background work.

**Follow-up:** *Can a relational database handle 100 million users?*

**Answer:** Yes, with the right design: read replicas for read-heavy traffic, caching in front, careful indexing, and sharding by user or tenant when write volume demands it. Hyperscale-style architectures push the single-database ceiling much higher. The real question is your access patterns and write volume, not the user count.

**Follow-up:** *What does polyglot persistence cost you?*

**Answer:** More things to operate, secure, back up and monitor; more skills on the team; and **consistency between stores** becomes your problem (keeping a search index or read model in sync needs change feeds, outbox patterns and replays). Use a new store only when the access pattern really needs it.

---

### Q11. How does a database index work, and what does it cost?

**Short answer:** An index is a sorted structure (usually a **B-tree**) that lets the database find rows in a few steps instead of scanning the whole table. It speeds up reads that match its columns, but every insert, update and delete must also update every index, and indexes take storage and memory.

**Full answer:**

**The mechanism in plain words.** Imagine the phone book sorted by surname. To find "Rathore", you don't read every page: you open the middle, decide left or right, and repeat. A B-tree does this with very wide nodes, so even a billion rows need only a handful of steps (each step is one page read). The leaf entries point to the rows, or, in a **clustered** index, *are* the rows.

Finding Rathore in a three-level B-tree takes three page reads:

```mermaid
flowchart TB
  root["Root page<br/>A to M, N to Z"] -->|"Rathore is in N to Z"| p2["Branch page<br/>N to P, Q to S, T to Z"]
  root -.-> p1["Branch page<br/>A to M"]
  p2 -->|"Rathore is in Q to S"| leaf["Leaf page<br/>Raj to Ray"]
  p2 -.-> p3["Other leaf pages"]
  leaf -->|"points to the row,<br/>or is the row if clustered"| row["Row for Rathore"]
```

**Composite indexes and order.** An index on `(creator_id, created_at)` is sorted by creator first, then time. It's perfect for "Anushka's posts, newest first". It's useless for "all posts from last hour" across creators, because time isn't the leading column. That's the **leftmost prefix** rule.

**Covering indexes.** If the index includes every column the query needs (`INCLUDE (title, thumbnail_url)`), the database answers from the index alone, without touching the table.

**The costs:**

| Cost | Why |
|---|---|
| Slower writes | Every write updates the table **and** each index |
| Storage and memory | Each index is a copy of some columns |
| Lock contention | More structures to modify in each transaction |
| Maintenance | Fragmentation, statistics updates |

**On Azure:** Azure SQL's **Query Store** and automatic tuning can recommend (or create and verify) missing indexes and drop unused ones. **Cosmos DB indexes every property by default**, which makes queries flexible but costs RUs on every write; exclude paths you never query.

**What great candidates add:**
- Selectivity: an index on a column with two values (`is_deleted`) rarely helps.
- Write-heavy tables (events, likes) should carry very few indexes.

**Red flags:**
- "Index every column."
- Not knowing that column order matters in a composite index.

**Follow-up:** *There's an index on `email`, but the query still scans the table. Why?*

**Answer:** Common reasons: a function on the column (`WHERE LOWER(email) = ...`), a leading wildcard (`LIKE '%@pulsestream.app'`), an implicit type conversion (comparing an `nvarchar` column to a `varchar` parameter, or the reverse), low selectivity making a scan cheaper, or stale statistics. Check the actual execution plan.

**Follow-up:** *After adding six indexes for a new dashboard, like-writes slowed down a lot. What now?*

**Answer:** Each like insert now updates seven structures. Move the dashboard off the hot table: serve it from a read replica with its own indexes, or from an analytics store fed by change data capture. Keep the OLTP table lean.

**Follow-up:** *`(creator_id, created_at)` or `(created_at, creator_id)`?*

**Answer:** Depends on the query. For "a creator's posts by time", creator first: equality column first, range column second. For "everything in the last hour", time first. If both queries matter, you may need both indexes, which is exactly the write-cost trade-off.

---

## Caching basics

### Q12. Explain the main caching patterns.

**Short answer:** **Cache-aside**: the app checks the cache, and on a miss reads the database and fills the cache. **Read-through**: the cache itself loads from the database on a miss. **Write-through**: writes go to cache and database together. **Write-behind**: writes go to the cache and are flushed to the database later. **Refresh-ahead**: popular entries are refreshed before they expire.

**Full answer:**

| Pattern | Read path | Write path | Best for | Watch out |
|---|---|---|---|---|
| Cache-aside | App checks cache, then DB on miss, then fills cache | App writes DB, then deletes the cache key | The default for most apps | Stale reads in race windows; stampedes on hot misses |
| Read-through | Cache loads from DB on miss | Usually paired with write-through | Simpler app code | Needs a cache that can call your loader |
| Write-through | Reads hit a warm cache | Write cache and DB together | Read-after-write freshness | Write latency includes both |
| Write-behind | Reads hit cache | Write cache now, DB later in batches | Very high write rates (view counters) | Data loss if the cache dies before flush |
| Refresh-ahead | Reads rarely miss | Background refresh before expiry | Predictable hot keys (trending lists) | Refreshes things nobody reads any more |

**Cache-aside, the algorithm:**
1. Look up `profile:{id}` in Redis.
2. If found, return it.
3. If not, read from the database.
4. Store it in Redis with a TTL (add a little random jitter).
5. Return it.
6. On update: write the database, then **delete** the key (don't update it in place).

```csharp
// Cache-aside with HybridCache (shape only — check names against the package version you install)
public Task<Profile> GetProfileAsync(string id, CancellationToken ct) =>
    _cache.GetOrCreateAsync(
        $"profile:{id}",
        async token => await _db.LoadProfileAsync(id, token),
        new HybridCacheEntryOptions { Expiration = TimeSpan.FromMinutes(10) },
        cancellationToken: ct);
```

**Where caches live:** browser, CDN edge, gateway, in-process memory, distributed (Redis), and the database's own buffer pool. Each layer trades freshness for speed.

**What great candidates add:**
- Delete on write rather than update, to avoid a slow writer overwriting a newer value.
- Stampede protection (only one loader per key) is part of a real cache-aside implementation, see [Q25](#sd-interview-tier2).

**Red flags:**
- Write-behind for money or orders.
- No TTL "because we invalidate on writes" (one missed invalidation lives forever).

**Follow-up:** *A user updates their bio and still sees the old one. What went wrong?*

**Answer:** Possibly a race: a reader missed the cache, read the old value from a lagging replica, and wrote it back into the cache just after the writer deleted the key. Mitigations: read your own writes from the primary for a short window, short TTLs, delayed double delete, or version numbers on cached entries. Tier 2's [Q26](#sd-interview-tier2) goes deep.

The race, step by step:

```mermaid
sequenceDiagram
  participant Rd as Reader
  participant W as Writer
  participant C as Redis
  participant P as Primary DB
  participant Rp as Lagging replica
  Rd->>C: get the profile
  C-->>Rd: miss
  Rd->>Rp: read the profile
  Rp-->>Rd: old bio, the replica is behind
  W->>P: update the bio
  W->>C: delete the profile key
  Rd->>C: set the profile with the old bio
  Note over C: The old bio is now cached until its TTL expires
```

**Follow-up:** *Redis failed over and came back empty. The database is now at 100% CPU. What happened, and how do you prevent it next time?*

**Answer:** Every request missed at once and fell through to the database: a cold-cache stampede. Prevent with request coalescing (one load per key), a small in-process cache layer in front of Redis, rate limiting fall-through reads, gradual warm-up of hot keys after a failover, and replicas or geo-replication so a failover doesn't start empty.

**Follow-up:** *What would you never cache?*

**Answer:** Authorization decisions that must change instantly (a revoked permission), money balances used for decisions, and anything where serving a stale value is worse than being slow. Cache the *inputs* that are safe to be stale, not the final yes/no on sensitive actions.

---

### Q13. What cache eviction policies do you know, and how do you pick one?

**Short answer:** When memory fills, the cache must drop something. **LRU** drops the least recently used key; **LFU** drops the least frequently used; **FIFO** drops the oldest; **random** drops any; **TTL** expires keys after a set time regardless. LRU suits most workloads; LFU suits workloads with stable popular keys and occasional big scans.

**Full answer:**

| Policy | Keeps | Good for | Weakness |
|---|---|---|---|
| LRU | Recently used keys | General workloads | A one-off scan flushes the hot set |
| LFU | Frequently used keys | Stable popular items (Anushka's profile) | Slow to forget yesterday's favourites |
| FIFO | Newest insertions | Simple caches | Ignores popularity |
| Random | Anything | Cheap, surprisingly OK | Unpredictable |
| TTL | Fresh keys | Freshness bounds | Not a memory policy by itself |

**Redis specifics:** Redis approximates LRU and LFU by sampling a few keys rather than tracking every key exactly. The `maxmemory-policy` setting picks the behaviour, for example `allkeys-lru`, `allkeys-lfu`, `volatile-lru` (only keys with a TTL are candidates) and `noeviction` (writes fail when memory is full). Check which default your Azure Managed Redis configuration uses, and set it deliberately.

**At PulseStream:** the profile and post cache uses `allkeys-lfu`, because a small set of celebrity creators gets most reads every day. Short-lived rate-limit counters use TTLs.

**What great candidates add:**
- Monitor the **eviction rate** and **hit ratio**. Rising evictions mean the cache is too small or the TTLs too long.
- Use different caches (or databases) for different policies; one size rarely fits all.

**Red flags:**
- Not knowing what happens when Redis memory is full under `noeviction`.

**Follow-up:** *A nightly job reads every user once and the hit ratio crashes each morning. Why?*

**Answer:** LRU pollution: the scan touched millions of cold keys, making them "recently used" and pushing out the genuinely hot ones. Use LFU, keep batch jobs away from the hot cache (or tell them not to populate it), or give the job a separate cache.

**Follow-up:** *Redis is set to `noeviction` and memory hits the limit. What happens?*

**Answer:** Writes that need more memory fail with an out-of-memory error, while reads still work. For a cache, that usually breaks the app's write path for cache fills. Use an eviction policy for caches; `noeviction` is for data you must not silently lose (and then you size and alert carefully).

**Follow-up:** *Isn't a TTL enough?*

**Answer:** TTL bounds staleness; eviction bounds memory. You usually need both: TTLs so data refreshes, and an eviction policy so a burst of new keys doesn't run you out of memory before the TTLs fire.

---

## Replication and sharding basics

### Q14. What is database replication, and what are the main approaches?

**Short answer:** Replication keeps copies of the same data on several machines, for **read scale**, **availability** and **geographic closeness**. The main models are **single-leader** (one node takes writes, followers copy), **multi-leader** (several nodes take writes and sync), and **leaderless** (clients write to and read from several replicas, using quorums). Copies can be updated synchronously (safe, slower) or asynchronously (fast, can lag and lose recent writes on failover).

**Full answer:**

| Model | Writes go to | Strength | Weakness | Azure examples |
|---|---|---|---|---|
| Single-leader | One primary | Simple, no write conflicts | Primary is a bottleneck; failover needed | Azure SQL with geo-replication and read replicas; PostgreSQL read replicas |
| Multi-leader | Several primaries | Local writes in each region | Write conflicts must be resolved | Cosmos DB multi-region writes |
| Leaderless | Any replicas, by quorum | No failover step | Complex consistency reasoning | Cassandra-style systems |

**Sync vs async:**
- **Synchronous**: the write isn't confirmed until a replica has it. No data loss if the primary dies, but every write waits.
- **Asynchronous**: the write is confirmed by the primary alone. Fast, but replicas lag, and a failover can lose the last few seconds of writes.

**At PulseStream** (Chapter 4's crisis): adding async read replicas fixed database CPU, then Kunal posted a comment, refreshed, and didn't see it. The read went to a replica that hadn't caught up. That's **replication lag**, and the fix (read-your-writes) is [Q20](#sd-interview-tier2).

**What great candidates add:**
- Within one region, many managed databases replicate synchronously across zones for high availability and asynchronously across regions for disaster recovery.
- Replicas add read capacity, not write capacity.

**Red flags:**
- "Add a replica" as the fix for a write bottleneck.
- Not knowing that async failover can lose data.

**Follow-up:** *The primary fails and an async replica is promoted. What's lost?*

**Answer:** Any writes confirmed by the old primary but not yet copied to the replica, up to the replication lag at that moment. That's your **RPO** in practice. If the old primary comes back, you must not let it keep accepting writes (split brain), and you may need to reconcile its unreplicated writes.

Here's the loss window:

```mermaid
sequenceDiagram
  participant K as Kunal's app
  participant P as Primary
  participant R as Async replica
  K->>P: post a comment
  P-->>K: confirmed
  P--)R: replicate, still in flight
  Note over P: The primary dies before the change reaches the replica
  R->>R: promoted to primary
  K->>R: read my comment
  R-->>K: not found, the write is lost
  Note over P,R: The lost window is the replication lag, your real RPO
```

**Follow-up:** *How would you monitor replication lag, and what would you do when it grows?*

**Answer:** Track lag in seconds (or bytes/log position) per replica and alert on it. When it grows: check the replica's resources, long-running queries on it, and write bursts on the primary. Route lag-sensitive reads to the primary, and consider removing a badly lagging replica from the read pool until it catches up.

**Follow-up:** *What is split brain?*

**Answer:** Two nodes both believe they're the leader and both accept writes, so the data diverges. It happens when a network partition makes a healthy leader look dead. Prevent it with consensus-based leader election, fencing tokens and quorum checks, see [Q34 and Q35](#sd-interview-tier2) and [Chapter 9](#sd-coordination).

---

### Q15. What is sharding, and how do you choose a shard key?

**Short answer:** Sharding splits one big dataset across many databases (shards), each holding part of the data, so writes and storage scale out. The **shard key** decides where each row lives. A good key spreads data and traffic evenly, keeps the rows a query needs together, and doesn't change over time.

**Full answer:**

**The strategies:**

| Strategy | How it works | Good | Bad |
|---|---|---|---|
| Range | Key ranges per shard (A–F, G–M…) | Range queries stay local | Hotspots on popular ranges (recent dates) |
| Hash | Hash of the key picks the shard | Even spread | Range queries hit every shard |
| Directory | A lookup table maps keys to shards | Full control, easy moves | The directory is a dependency to scale |
| Geographic | Shard by region or country | Data residency, locality | Uneven region sizes |

```mermaid
flowchart TB
  APP["App: needs posts for user 8812"] --> R["Router<br/>hash of user id"]
  R --> S1["Shard 1<br/>users A"]
  R --> S2["Shard 2<br/>users B"]
  R --> S3["Shard 3<br/>users C"]
  R --> S4["Shard 4<br/>users D"]
```

**Picking PulseStream's key for posts:** shard by `user_id` (the author). "All of Kunal's posts" stays on one shard. "Kunal's home feed" (posts from 300 people he follows) would scatter, which is why feeds are built differently ([Case study 3](#sd-case-news-feed)).

**On Azure:** Cosmos DB shards automatically by **partition key**: you choose the key, it spreads logical partitions across physical partitions. For Azure SQL, you shard yourself (the elastic database tools help with shard maps and routing), or use PostgreSQL with Citus-style distribution where available (check current status).

**What great candidates add:**
- Sharding is a one-way door that's expensive to reverse; try bigger machines, replicas and caching first.
- Plan for **resharding** from day one ([Q22](#sd-interview-tier2)).
- High-cardinality keys only: "country" has too few values; "user id" has plenty.

**Red flags:**
- Choosing a key that changes (a user's city).
- Ignoring cross-shard queries and transactions.

**Follow-up:** *Anushka's shard is at 100% while the others idle. Why, and what do you do?*

**Answer:** The key spreads **users** evenly, but not **traffic**: one celebrity's activity lands on one shard. Short-term: cache her hot data aggressively and add read replicas for that shard. Structural fixes (key salting, splitting her data, special handling for celebrities) are in [Q19](#sd-interview-tier2).

**Follow-up:** *How do you run a query that needs data from every shard?*

**Answer:** Scatter-gather: send it to all shards in parallel and merge the results. It's slow and as fragile as the worst shard, so keep it off the hot path. Better: maintain a separate index or read model built for that query (for example, a global "trending" store fed by events).

**Follow-up:** *When should you NOT shard?*

**Answer:** When a bigger machine, read replicas, caching or archiving old data would solve the problem. Sharding adds routing, cross-shard query pain, harder transactions and harder operations forever. Shard when write volume or data size truly outgrows one node.

---

## Theory and protection

### Q16. Explain the CAP theorem in one minute.

**Short answer:** In a distributed system, network partitions will happen. When one happens, you must choose: keep answering (stay **available**, maybe with stale data) or refuse some requests to avoid giving wrong answers (stay **consistent**). CAP is about that choice during a partition, not a menu where you pick two forever.

**Full answer:**

- **C (consistency)** here means **linearizability**: every read sees the latest write, as if there were one copy.
- **A (availability)**: every request to a working node gets a non-error answer.
- **P (partition tolerance)**: the system keeps working when messages between nodes are lost.

Because networks fail, P isn't optional. So the real choice is **CP** (during a partition, some requests fail rather than return possibly wrong data) or **AP** (all requests get answers, some possibly stale or conflicting).

**PACELC** extends it: **if Partition**, choose **A or C**; **Else** (normal operation), choose **Latency or Consistency**. That second half is what you live with every day: strong consistency costs round trips even when nothing is broken.

**At PulseStream:**

| Data | During a partition | Why |
|---|---|---|
| Drop stock count, payments | **CP**: refuse the purchase | Overselling 1,000 limited sneakers is unacceptable |
| Like counts, view counts | **AP**: keep counting, reconcile later | A slightly wrong number is fine |
| Feed, profiles | **AP** | Stale for seconds is fine |

The PACELC choice as a decision, with PulseStream's answers:

```mermaid
flowchart TB
  q{"Is the network<br/>partitioned right now?"}
  q -->|"yes"| pc{"Availability or<br/>consistency?"}
  q -->|"no, the normal case"| el{"Latency or<br/>consistency?"}
  pc -->|"consistency"| cp["Refuse some requests<br/>Drop stock, payments"]
  pc -->|"availability"| ap["Answer, maybe stale<br/>likes, views, feed"]
  el -->|"latency"| fast["Answer from the<br/>nearest replica"]
  el -->|"consistency"| slow["Wait for far replicas<br/>tens to hundreds of ms"]
```

**On Azure:** Cosmos DB lets you choose per account (and relax per request) from five consistency levels: strong, bounded staleness, session, consistent prefix, eventual. That's PACELC made into a setting.

**What great candidates add:**
- Most systems are not purely CP or AP; different data in the same product gets different choices.
- "CA" isn't a real option for a distributed system.

**Red flags:**
- "We picked CA."
- Defining C as ACID consistency (it's a different C).

**Follow-up:** *Is Cosmos DB CP or AP?*

**Answer:** It depends on configuration. With strong consistency (and single-region writes) it behaves as CP. With weaker levels and multi-region writes it leans AP, resolving conflicts afterwards. That's the point: it lets you choose per workload.

**Follow-up:** *Give me a real example where you'd choose AP for money-related data.*

**Answer:** Showing a creator's **estimated** earnings dashboard: it can be a few minutes stale. The actual **payout** calculation and payment must read authoritative, consistent data. Same domain, different operations, different choices.

**Follow-up:** *Where does latency come into it if there's no partition?*

**Answer:** That's PACELC's "else" branch. Strong consistency across regions means a write waits for acknowledgements from far-away replicas, adding tens to hundreds of milliseconds. Weaker consistency answers locally and fast. Most of the time, you're trading latency against consistency, not availability.

---

### Q17. Why do we rate-limit, and how does it work at a basic level?

**Short answer:** Rate limiting caps how many requests a client can make in a period, to protect the system from abuse, bots and accidental overload, and to share capacity fairly. The server counts requests per key (user, API key, IP) and rejects the excess with `429 Too Many Requests` and a `Retry-After` header.

**Full answer:**

**Why PulseStream needs it:** Drops attract bots that hammer the checkout; a buggy client retry loop can multiply traffic; a partner integration can accidentally DDoS you; and expensive endpoints (search, video upload) need tighter limits than cheap ones.

**The common algorithms** (deep dive in [Chapter 8](#sd-resilience) and [Q29](#sd-interview-tier2)):

| Algorithm | One-line idea |
|---|---|
| Fixed window | Count per minute; reset at the boundary |
| Sliding window log | Keep timestamps; count those in the last minute |
| Sliding window counter | Blend this window's and last window's counts |
| Token bucket | Tokens refill at a steady rate; each request spends one; bursts allowed up to bucket size |
| Leaky bucket | Requests queue and leave at a steady rate |

**Where to apply limits (layers):** the edge (Front Door WAF rate-limit rules, per IP, against floods), the gateway (API Management `rate-limit-by-key` and `quota-by-key`, per subscription or user), and inside services (ASP.NET Core's rate limiting middleware, per endpoint, plus concurrency limits to protect the process).

```csharp
// ASP.NET Core token-bucket limiter per user (shape only)
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("per-user", ctx => RateLimitPartition.GetTokenBucketLimiter(
        ctx.User.FindFirst("sub")?.Value ?? ctx.Connection.RemoteIpAddress?.ToString() ?? "anon",
        _ => new TokenBucketRateLimiterOptions
        {
            TokenLimit = 20,                     // burst
            TokensPerPeriod = 10,                // steady refill
            ReplenishmentPeriod = TimeSpan.FromSeconds(1),
            QueueLimit = 0
        }));
});
```

**What great candidates add:**
- Different limits for different costs (a search call isn't a profile read).
- Tell clients the limits (`RateLimit-*` headers where supported, `Retry-After`) so well-behaved clients back off.
- In-process limiters are per instance; a global limit needs shared state ([Q30](#sd-interview-tier2)).

**Red flags:**
- Only limiting by IP.
- Returning 500 or 503 instead of 429.

**Follow-up:** *Your per-IP limit blocked an entire university's students. Why, and what do you change?*

**Answer:** Thousands of students share one public IP (NAT). Limit authenticated traffic by **user ID**, keep IP limits generous and aimed at floods, and allow-list known large NATs if needed. Use IP only for unauthenticated endpoints, combined with other signals.

**Follow-up:** *The rate limiter's Redis is down. Fail open or fail closed?*

**Answer:** Usually **fail open** with a local in-process fallback limit: you'd rather serve real users slightly over the limit than reject everyone. For abuse-critical endpoints (Drop checkout, login), a stricter local limit or fail closed may be right. Decide per endpoint, in advance, and alert either way.

**Follow-up:** *A client keeps getting 429s and retrying instantly. What do you do?*

**Answer:** Send `Retry-After`, document exponential backoff with jitter, and track clients that ignore it. Escalate with progressively stricter limits for that key, and block at the edge if it's abusive. Make your own SDKs back off correctly so the default behaviour is polite.

---

## Estimation

### Q18. How do you do a back-of-the-envelope estimate in an interview?

**Short answer:** State assumptions out loud, round aggressively, and compute the few numbers that drive the design: requests per second (average and peak), storage per day and over the retention period, bandwidth, and cache memory. Use powers of ten, and sanity-check each result against something you know.

**Full answer:**

**The method:**
1. **Users and actions.** DAU, and how many times each user does each action per day.
2. **QPS.** Requests per day ÷ 86,400 (round to 100,000 seconds). Multiply by a **peak factor** (2–3x normally, 10x+ for events like Drops).
3. **Storage.** Items per day × size per item × retention.
4. **Bandwidth.** QPS × response size.
5. **Cache memory.** Often the hot 20% of daily read data.
6. **Sanity check.** Does it fit on one machine? Ten? A thousand?

**Worked example: PulseStream comments at 100M DAU.**

```text
Writes:  100M DAU × 2 comments/day        = 200M comments/day
         200M / ~100,000 s                ≈ 2,000 writes/s average
         peak factor 5                    ≈ 10,000 writes/s peak
Reads:   100M DAU × 50 comment views/day  = 5B reads/day
         5B / ~100,000 s                  ≈ 50,000 reads/s average
         peak factor 5                    ≈ 250,000 reads/s peak
Storage: 200M × 500 bytes (text + metadata) = 100 GB/day
         × 365 × 5 years                  ≈ 180 TB (before replication)
Bandwidth (reads): 250,000/s × 1 KB      ≈ 250 MB/s at peak
Cache:   hot 20% of a day's reads, deduplicated to ~40M comments
         × 500 bytes                      ≈ 20 GB → fits comfortably in a Redis cluster
```

**What the numbers tell you:** reads outnumber writes 25 to 1, so cache and replicas matter more than write sharding at first. 180 TB over five years means old comments must tier to cheaper storage. 10,000 writes per second at peak is beyond a comfortable single relational primary for this table, so partitioning by post is on the roadmap.

The full reference (latency numbers, powers of two, units) is on [Numbers every engineer should know](#sd-numbers).

**What great candidates add:**
- They write assumptions on the board and invite the interviewer to correct them.
- They state what the numbers **change** in the design.

**Red flags:**
- Exact arithmetic with no rounding (wastes time).
- Computing numbers and then not using them.

**Follow-up:** *The interviewer says your DAU assumption is off by 10x. Does it matter?*

**Answer:** Re-run the key numbers quickly: 10x reads may move the design from "a few replicas plus cache" to "partitioned read model plus edge caching". Say what changes and what doesn't. Being 2x off rarely changes a design; 10x often does.

**Follow-up:** *Estimate how many API servers you need for 250,000 reads per second.*

**Answer:** Assume one instance handles about 1,000–2,000 simple cached reads per second (measure it in a load test in reality). That's roughly 125–250 instances at peak, plus 30–50% headroom for failures and spikes, spread across zones. Then point out that edge caching could cut origin traffic dramatically.

**Follow-up:** *How much Redis memory for caching the home feed of every active user?*

**Answer:** If each feed cache holds 500 post IDs × 8 bytes ≈ 4 KB, and we cache only users active today (100M), that's about 400 GB, plus overhead (often 1.5–2x). It's a clustered cache, not one node. Then optimise: cache only the most active users fully, keep shorter lists, and rebuild on demand for the rest.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| What does anycast do? | Announces one IP from many locations so users reach the nearest one |
| `no-cache` vs `no-store`? | `no-cache` stores but revalidates; `no-store` never stores |
| What's ARR affinity on App Service? | Sticky sessions; turn it off for stateless apps |
| Why can't you CNAME the zone apex? | DNS rules forbid it; use an alias record |
| One reason to prefer SSE over WebSockets? | Simpler, plain HTTP, built-in reconnect for one-way streams |
| What does a covering index avoid? | Reading the table rows at all |
| LRU's main weakness? | A large one-off scan flushes the hot set |
| Async replication's main risk? | Losing recent writes on failover |
| What HTTP status means "slow down"? | 429, with `Retry-After` |
| Seconds in a day, roughly? | 86,400, round to 100,000 |

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly): replication, partitioning, storage and consistency.
- Alex Xu, *System Design Interview – An Insider's Guide*, volumes 1 and 2: estimation, rate limiting, consistent hashing.
- Jeff Dean, "Numbers everyone should know" (latency numbers).
- Eric Brewer, "CAP twelve years later: how the 'rules' have changed" (IEEE Computer, 2012); Daniel Abadi, "Consistency Tradeoffs in Modern Distributed Database System Design" (PACELC, 2012).
- Michael Mitzenmacher, "The Power of Two Choices in Randomized Load Balancing".
- IETF RFC 9111 (HTTP caching) and RFC 9000 (QUIC); MDN Web Docs on Cache-Control, Server-Sent Events and WebSockets.
- Microsoft Learn: Azure Front Door caching; Azure DNS alias records; Azure Load Balancer distribution modes; Application Gateway overview; API Management rate-limit policies; Azure Web PubSub; Cosmos DB consistency levels and indexing policies; Azure SQL Query Store and automatic tuning; ASP.NET Core rate limiting middleware and Data Protection.

**Next:** [Interview bank · Tier 2, scaling and distributed edge cases](#sd-interview-tier2) (Q19–Q40).
