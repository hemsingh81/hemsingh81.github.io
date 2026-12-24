---
title: Interview bank · Tier 1, core building blocks
track: System Design
date: 2026-12-01
summary: Eighteen core system design questions, from "what happens when you type a URL" to rough size estimates. Each has a short answer, a full PulseStream answer, warning signs and likely follow-up questions.
---

Could you say in 20 seconds what a cache does? And if somebody asks "why?" three more times, do you still have something to say?

After these 18 questions, you can give a short answer to each one, explain how the thing works inside, and say what it costs.

## Learning objectives

After reading this page, you'll be able to:

- Explain the path of a request from the browser to the database.
- Compare load balancing, scaling and caching choices.
- Choose data stores, indexes, replication and shard keys.
- Do a rough estimate and say your assumptions.

## In short

This is part 1 of the System Design interview bank: **Q1–Q18, the core building blocks**. Every senior interview starts here. Many also end here, when the basic answers are weak.

Each question gives you:
- a short answer you can say in 20 seconds;
- a full answer that uses PulseStream as the example;
- what great candidates add;
- red flags (warning signs that interviewers listen for);
- the follow-up questions they are likely to ask next.

> **Aha!** Tier 1 questions are not "easy" questions. They are *foundation* questions. A staff (very senior) interviewer may spend 20 minutes on "what happens when you type a URL". They want to see how deep your knowledge goes.

## How to use this bank

### How answers are scored

Interviewers at this level rarely check only whether you know a definition. They check five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Clarity** | You give the one-sentence answer first. You go deeper only when asked. |
| **Mechanism** | You can explain *how* it works inside, step by step. You do not just name it. |
| **Trade-offs** | You say when you would use it, when you would not, and what it costs. |
| **Failure thinking** | You say what can break before they ask. |
| **Real-world mapping** | You can name the real service and setting you would use (here: Azure). |

"What does a CDN do?" asks the interviewer.

"It keeps copies of files near the users," you say. "So most requests never reach our servers. The price: a copy can be old."

That took ten seconds, and three boxes have a tick. Now stop. They'll ask.

### The answer framework

Use the same five steps for almost every question. The full version, with timing for a 45-minute round, is in [The 45-minute system design interview](#sd-interview-framework).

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

Start here, even if you're senior. For example, Q12 asks how a cache works on a quiet day. In Tier 2, the same cache comes back on its worst day.

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q18 | Core building blocks every engineer should know well |
| [Tier 2](#sd-interview-tier2) | Q19–Q40 | Scaling, storage and unusual cases in distributed systems |
| [Tier 3](#sd-interview-tier3) | Q41–Q58 | Staff and principal level: architecture and failure cases |

> **Try this yourself:** hide the full answer and read only the question. Say your answer out loud with a timer running. Aim for 30 seconds for the short answer and 3 minutes for the full one. Then read the follow-ups and answer those too. This is what the real interview is like.

---

## The request path

### Q1. What happens, step by step, when a user types a URL and presses Enter?

> **The idea:** A request passes through several stops: name lookup, a secure connection, the edge and your servers. Each stop can answer early from a cache. Tell the story in order, one stop at a time.

**Short answer:** First, DNS turns the name into an IP address. Then the browser opens a connection (TCP plus TLS, or QUIC for HTTP/3). It sends an HTTP request, which usually reaches a nearby edge server.

The edge answers from its cache, or forwards the request to the origin (your own servers). There a load balancer picks an app server. The app server may use a cache and a database.

The response travels back, and the browser shows the page.

**Full answer:**

Let us follow **Raju**, a PulseStream user in Pune. He opens `https://pulsestream.app/@priya` on his phone.

1. **Before the network.** The browser checks what it already knows.
   - HSTS (must this site use HTTPS?), its own DNS cache, and its HTTP cache.
   - If the page is cached and still fresh, it stops here. It uses no network at all.
2. **DNS lookup.** The phone asks its **recursive resolver** (a server that finds the answer for you). It often belongs to the mobile company, or it is a public one.
   - If the resolver has no cached answer, it asks level by level.
   - A **root** server says "ask the `.app` servers".
   - The **TLD** server (for endings like `.app`) says "ask PulseStream's name servers".
   - The **authoritative** server (the official source, Azure DNS for us) gives the answer.
   - For PulseStream, the answer points to **Azure Front Door**. It uses **anycast**: many edge locations announce the same IP address. Internet routing takes Raju to the nearest one, probably in Mumbai or Chennai.
3. **Connection setup.**
   - With TCP plus TLS 1.3, there is one round trip for TCP and one for TLS.
   - With **HTTP/3 over QUIC**, connection and encryption are set up together in one round trip.
   - A returning client can sometimes send data at once (0-RTT resumption).
4. **The request at the edge.** Front Door ends the TLS connection close to Raju.
   - Some objects can be cached, such as Priya's profile picture or the JavaScript bundle. If the edge has a copy, it returns it at once.
   - If not, the edge forwards the request to the **origin**. It uses a connection that is already open. It usually travels on Microsoft's own network, not the public internet.
5. **At the origin.** A WAF (web application firewall) checks the request. Then an L7 load balancer or gateway (Application Gateway or API Management) receives it. It sends it to one of many stateless app instances (App Service, Container Apps or AKS).
6. **Inside the app.** The app looks for Priya's profile in Redis. If it is not there, the app reads the database, saves the result in Redis, and returns JSON.
7. **The way back.** The response returns through the edge to the phone. The edge may cache it if that is allowed. The phone reads the HTML and finds more files (CSS, JS, images, video segments). It fetches them in a similar way. HTTP/2 or HTTP/3 lets many requests share one connection at the same time.

```mermaid
sequenceDiagram
  participant K as Raju phone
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
  K->>E: GET /@priya
  E-->>K: Cache hit for static parts
  E->>O: Cache miss, forward over warm connection
  O->>C: Read profile, cache first
  C-->>O: Profile data
  O-->>E: Response with cache headers
  E-->>K: Response
```

Here is why the edge matters, in numbers:
- If Raju talked directly to an origin in the US, each round trip might take around 200 ms.
- Three round trips (TCP, TLS, request) take 600 ms before the first byte of the page arrives.
- With an edge 10–20 ms away, the setup steps are quick.
- Only cache misses make the long trip, and they use a connection that is already open.

See [Numbers every engineer should know](#sd-numbers) for the full table.

**What great candidates add:**
- Every layer has a cache (browser, operating system, resolver, edge, app, database memory). The fastest request never leaves the phone.
- TLS **termination** (ending encryption) at the edge is different from **end-to-end** encryption. For end-to-end, the edge encrypts again on the way to the origin.
- The first visit and the second visit are very different. On the second, DNS is cached, the connection is reused and files are cached.

**Red flags:**
- Leaving out DNS or TLS completely.
- Saying "The request goes to the server", with no load balancer, edge or cache.
- Mixing up DNS and routing (for example, "DNS sends the packets to the server").

**Follow-up:** *Where would you terminate TLS, and why?*

**Answer:** End the user's TLS connection at the edge (Front Door). A handshake with a server 15 ms away is much cheaper than one 200 ms away. The edge can also reuse open connections to the origin.

Then **encrypt again** from the edge to the origin. Ideally use Private Link, so the public internet cannot reach the origin at all. Inside the cluster, add mTLS (both sides prove who they are) between services if your security risks need it.

The mistake to avoid is sending plain HTTP over the internet from the edge to the origin.

**Follow-up:** *Why is the very first request after a deploy slow for some users, even with a CDN?*

**Answer:** Several caches are empty at the same time:
- New app instances have empty memory caches. .NET may still need to compile code (JIT warm-up).
- Database connection pools (sets of ready connections) start empty.
- If file names changed in the deploy, the edge has no copy of the new files yet.

Fixes:
- Warm-up endpoints and App Service slot warm-up.
- Readiness probes (health checks) that pass only after warm-up.
- New versioned file names, deployed *before* the HTML that points to them.

**Follow-up:** *What does HTTP/3 actually change?*

**Answer:** It runs HTTP over **QUIC**, which uses UDP.
- Connection and encryption are set up together in one round trip.
- A lost packet delays only its own stream, not every request on the connection. So there is no head-of-line blocking across streams.
- A connection survives a network change, such as a phone moving from Wi-Fi to 4G. It is identified by a connection ID, not by IP and port.

It matters most on mobile networks that lose packets. Most of PulseStream's 100 million users are on such networks.

---

### Q2. How does DNS work, and what is a TTL? How do TTLs affect a migration?

> **The idea:** DNS is like a phone book for the internet. Answers are saved for a set time, called the **TTL**. So a change reaches users only after the old saved answer expires.

**Short answer:** DNS turns names into addresses using levels of servers (root, TLD, authoritative). Resolvers and clients cache each answer for the record's **TTL** (time to live). A low TTL means changes apply quickly, but there are more lookups.

A high TTL is cheap and fast, but changes are slow. Before a migration, lower the TTL **at least one old TTL in advance**.

**Full answer:**

**The servers involved.** A **stub resolver** (a small client) on the device asks a **recursive resolver**. The recursive resolver does the work: root → TLD (`.app`) → the domain's **authoritative** name servers. Azure DNS hosts these for PulseStream. Every layer caches the answer for the TTL that the authoritative server gave it.

**The common record types:**

| Record | Purpose | PulseStream example |
|---|---|---|
| A / AAAA | Name to IPv4 / IPv6 address | `legacy.pulsestream.app` to an old VM |
| CNAME | Name to another name | `www` to the Front Door endpoint host name |
| Alias (Azure DNS) | Point the zone apex at an Azure resource | `pulsestream.app` itself to Front Door |
| NS | Which servers are authoritative | Delegation to Azure DNS |
| TXT | Verification, SPF and similar | Domain validation for certificates |
| MX | Mail servers | Email for support |

**The TTL trade-off.**
- With a TTL of 24 hours, resolvers rarely ask you and lookups are fast. But a wrong setting stays for a day.
- With a TTL of 60 seconds, changes spread within minutes. But there are more queries. They are cheap on Azure DNS, but each one adds delay for a user whose resolver had no cached answer.

**The PulseStream migration story.** In launch year, Ritu moved PulseStream from one VM to a load-balanced setup. She changed the A record at 10:00. The TTL was 24 hours.

"I changed it an hour ago," she says at eleven. "Why is the old machine still busy?"

Users still reached the old VM until the next day. A resolver that had cached the old answer at 09:59 was allowed to keep it for 24 hours.

Here is that day, seen from one resolver:

```mermaid
sequenceDiagram
  participant K as Raju's phone
  participant R as Recursive resolver
  participant D as Azure DNS
  K->>R: lookup at 09.59
  R->>D: not cached, ask the authoritative server
  D-->>R: old VM address, TTL 24 hours
  R-->>K: old VM address
  Note over D: At 10.00 Ritu changes the A record
  K->>R: lookup at 10.30
  R-->>K: old VM address, still fresh in the cache
  Note over R: The cached answer expires only at 09.59 the next day
  K->>R: lookup the next morning, after 09.59
  R->>D: cache expired, ask again
  D-->>R: new address
  R-->>K: new address
```

The right steps:
1. Two days before, lower the TTL from 24 hours to 5 minutes. (This change also needs **one full old TTL** to spread.)
2. On the day, change the record. Users move within minutes.
3. Keep the old server running for a while anyway, because some clients ignore TTLs.
4. When things are stable, raise the TTL again.

**What great candidates add:**
- **Negative caching**: the answer "this name does not exist" is also cached. The zone's SOA settings control this. If you look up a name before you create it, it can seem missing for a while.
- You cannot put a **CNAME at the zone apex** (the bare domain). Azure DNS **alias records** solve this for Azure resources.
- DNS is not good for fast failover (switching to a backup), because caches may not obey you. A global edge (Front Door) can switch between origins with no DNS change.

**Red flags:**
- "Set TTL to zero." Many resolvers raise very low TTLs to their own minimum. You would also create many more queries for no benefit.
- Thinking a DNS change takes effect everywhere at once.

**Follow-up:** *You lowered the TTL to 60 seconds an hour ago, changed the record, and users are still hitting the old IP. Why?*

**Answer:** Some resolvers cached the record **before** you lowered the TTL, so they still use the old 24-hour TTL. They will not ask again until that time ends. A lower TTL helps only after the old TTL has fully passed.

Other possible causes:
- operating system and browser caches;
- apps with their own DNS cache;
- a few resolvers that ignore TTLs.

Keep the old endpoint running, or make it redirect or forward to the new one.

**Follow-up:** *Can you use DNS to load-balance?*

**Answer:** Only in a basic way. Round-robin DNS returns several A records, and the client picks one.
- DNS does not know if a server is healthy.
- Clients cache one answer and keep using it.
- Traffic spreads unevenly.

**Azure Traffic Manager** adds health checks and routing methods (priority, weighted, performance, geographic) on top of DNS. It still has DNS caching delays. For fast global balancing of HTTP traffic that reacts to health, an anycast L7 service such as **Front Door** is better. DNS routing is still useful for traffic that is not HTTP.

**Follow-up:** *Where does DNS fit in your failover plan for a regional outage?*

**Answer:** Ideally, DNS should not be part of it. Users resolve to Front Door's edge addresses. Front Door manages those, so your records do not change.

Front Door health probes notice the failed origin and send traffic to the healthy region within the probe interval. If you do depend on DNS (Traffic Manager), include TTL plus client cache time in your RTO (the time allowed to recover). Then test it.

---

### Q3. What does a CDN do, and how do Cache-Control headers decide what it caches?

> **The idea:** A **CDN** keeps copies of files close to users. Your server tells it what to keep and for how long with response headers. Personal data must not be kept in a shared copy.

**Short answer:** A CDN keeps copies of content on edge servers near users. So most requests never reach your origin. Your origin's `Cache-Control` header tells browsers and the CDN:
- whether they may store a response;
- who may store it (`public` or `private`);
- for how long (`max-age`, `s-maxage`);
- how to check if it is still current (`ETag`, `no-cache`).

**Full answer:**

**What a CDN gives PulseStream:**
- Lower delay. Raju's video segments come from an edge in India.
- Much less load on the origin. The edge handles 90%+ of static traffic.
- Protection. The WAF and DDoS (flood attack) protection work at the edge.

On Azure, this is **Front Door Standard/Premium**. Azure CDN Standard from Microsoft (classic) is being retired, so new designs should use Front Door.

**The headers that matter:**

| Directive | Meaning | PulseStream use |
|---|---|---|
| `max-age=N` | Fresh for N seconds (browser and shared caches) | Profile pictures: a day |
| `s-maxage=N` | Fresh for N seconds in **shared** caches only (CDN) | Public trending page: 30 seconds at the edge |
| `public` | Any cache may store it | Video segments, assets |
| `private` | Only the user's browser may store it | Raju's feed JSON, notifications |
| `no-cache` | May store, but must revalidate before every use | HTML shell after a release |
| `no-store` | Must not store at all | Payment pages, anything with personal data |
| `immutable` | Never changes; don't even revalidate | Hashed asset files like `app.3f9a1c.js` |
| `stale-while-revalidate=N` | Serve stale for N seconds while fetching a fresh copy | Trending list |

**Revalidation** (checking if a copy is still current). When content expires, the cache can ask the origin "has this changed?". It sends `If-None-Match` (with the `ETag`) or `If-Modified-Since`. If nothing changed, the origin answers `304 Not Modified` with no body. This saves bandwidth, but it still needs a round trip.

**The best pattern for static files:**
- Put a content hash (a short code made from the file) in the file name.
- Cache it for a year with `immutable`.
- Give the small HTML start page a short TTL or `no-cache`.

A new release changes the hash. So the HTML points to new files, and there is nothing to purge (delete from the cache).

**Cache keys.** The edge stores one copy per **cache key**. The key is usually the path plus the query string, plus any headers listed in `Vary`.
- Too few things in the key: one user may get another user's content.
- Too many things in the key: very few requests find a cached copy (a low hit ratio).

**What great candidates add:**
- `no-cache` means store it, but check before use. `no-store` means never store it. Many people mix them up.
- The edge can also speed up **dynamic** requests that cannot be cached. It ends TLS nearby and uses fast, open routes to the origin.
- Purge is for emergencies. It is not a way to deploy.

**Red flags:**
- Caching logged-in, personal API responses as `public`.
- "We will purge the whole CDN on every deploy."

**Follow-up:** *A release shipped a broken JavaScript file. Users keep getting the broken version even after you fixed it. What happened, and how do you fix it now and forever?*

**Answer:** The file probably had a fixed name such as `app.js` and a long `max-age`. So browsers and edges keep using the cached copy.
- **Now:** purge it at the edge (Front Door can purge by path). If you can, ship a new HTML start page that points to a new file name. Browsers that cached the bad file fix themselves only when their copy expires. That is why the long-term fix matters.
- **Forever:** use file names with a content hash and `immutable`. Give the HTML start page a short TTL.

**Follow-up:** *Can you cache personalised API responses at the edge?*

**Answer:** Usually not the whole response. Split it.
- Shared parts can be cached at the edge: Priya's public profile, video details, trending lists.
- Personal parts (did Raju like this? does he follow her?) come from a small personal call that is not cached. Or the client app combines them.

If you must cache per user, put the user's identity in the cache key. Expect a poor hit ratio.

**Follow-up:** *After a marketing campaign, the edge hit ratio dropped from 95% to 40%. Why?*

**Answer:** This is a common cause. Campaign links added tracking query strings (`?utm_source=...&utm_campaign=...`). The edge includes the query string in the cache key. So every different combination became a separate cache entry. Fix: tell the cache to ignore those parameters. Or include only the parameters that really change the response.

---

## Load balancing and the front door

### Q4. What's the difference between L4 and L7 load balancing?

> **The idea:** The difference is how much the balancer reads. An L4 balancer sees only addresses and ports. An L7 balancer reads the request itself, so it can make smarter choices.

**Short answer:**
- An **L4** load balancer works at the transport layer. It sees IP addresses, ports and protocol. It forwards whole connections and does not read the content.
- An **L7** load balancer reads the HTTP request (path, headers, cookies). So it can route by URL, end TLS, change requests, apply a WAF and balance each request, not each connection.

L4 is faster and works with any protocol. L7 is smarter.

**Full answer:**

| | L4 (transport) | L7 (application) |
|---|---|---|
| Sees | IP, port, protocol | Full HTTP request: method, path, headers, cookies, body |
| Balances | Connections (flows) | Each request |
| TLS | Usually passes it through | Usually ends it (can encrypt again) |
| Can route by path or host | No | Yes |
| WAF, rewrites, redirects | No | Yes |
| Extra cost per request | Very low | Higher (it must read HTTP and handle TLS) |
| Protocols | Any TCP or UDP | HTTP(S), HTTP/2, gRPC, WebSockets |
| Azure | Azure Load Balancer (regional), cross-region load balancer | Application Gateway (regional), Front Door (global), API Management (API gateway), Application Gateway for Containers |

**PulseStream uses layers like this:**

```mermaid
flowchart TB
  U["Users everywhere"] --> FD["Front Door<br/>global L7, edge TLS, WAF, cache"]
  FD --> AG["Application Gateway or APIM<br/>regional L7, path routing, auth"]
  AG --> APP["App instances<br/>Container Apps or AKS"]
  APP --> LB["Azure Load Balancer<br/>internal L4"]
  LB --> DBP["Database proxy or<br/>other TCP services"]
```

Use L7 where you need to understand HTTP. Use L4 where you need pure speed or a protocol that is not HTTP (a TCP service, a game server, an internal database proxy).

**What great candidates add:**
- L7 must see the request, so it must end TLS. That means it holds certificates and becomes part of your security boundary.
- L4 load balancers spread **connections**, not requests. With long connections (WebSockets, gRPC over HTTP/2), some servers can get far more work than others.
- The client's IP address: behind an L7 proxy, the app sees the proxy's IP. It must read `X-Forwarded-For` (or Front Door's `X-Azure-ClientIP`).

**Red flags:**
- "L7 is always better." It costs CPU time and delay, and it is useless for traffic that is not HTTP.
- Not knowing which Azure service works at which layer.

**Follow-up:** *Your gRPC services sit behind an L4 load balancer and one instance is at 90% CPU while the others idle. Why?*

**Answer:** gRPC uses HTTP/2, which sends many requests over **one long-lived connection**. An L4 balancer balances connections only. So each client sends all its requests to the first instance it connected to.

Fixes:
- Balance each request at L7 (a proxy that understands gRPC, or a service mesh).
- Let the client spread requests across instances.
- Limit how long a connection lives, so clients reconnect from time to time.

**Follow-up:** *How does the app know the user's real IP address behind Front Door and Application Gateway?*

**Answer:** Each L7 proxy adds the client address to headers. `X-Forwarded-For` holds a list of addresses, and Front Door also sets `X-Azure-ClientIP`. In ASP.NET Core, use the Forwarded Headers middleware and set the **known proxies or networks**.

If you do not, anyone can fake the header. An L4 balancer that keeps the source IP lets the app see it directly.

**Follow-up:** *Do you need both Front Door and Application Gateway?*

**Answer:** Not always. Front Door alone (with Private Link to origins) is enough for many web apps. It gives a global entry point, WAF, caching and TLS. Add a regional L7 layer when you need something Front Door does not do inside a region:
- routing into a cluster that is only reachable inside a VNet (private network);
- API Management features (keys, quotas, JWT validation, developer portal).

Every extra step adds delay and cost, so each layer must be worth it. [Gateways, APIs and service discovery](#services-gateways) explains this in detail.

---

### Q5. Compare load-balancing algorithms. When would you use each?

> **The idea:** A balancing algorithm is just the rule for picking the next server. The right rule depends on whether requests are similar and whether the same client must reach the same server.

**Short answer:**
- **Round robin:** servers are the same and requests are short.
- **Weighted:** servers have different sizes.
- **Least connections** (or fewest open requests): request times differ a lot.
- **Hashing** (IP or consistent hashing): the same client or key should reach the same server.
- **Power of two random choices:** a cheap, reliable default at large scale.

**Full answer:**

| Algorithm | How it works | Best for | Watch out |
|---|---|---|---|
| Round robin | Next server in turn | Same-size servers, similar short requests | Ignores how busy each server is |
| Weighted round robin | Turns follow the weights | Mixed instance sizes, moving traffic slowly | Weights are fixed guesses |
| Least connections | Server with fewest open connections | Long or uneven requests, WebSockets | Connection count is not always real load |
| Least response time | Server with the fastest recent responses | Mixed backends | Many requests can suddenly rush to a server that just became fast |
| IP hash | Hash of client IP picks the server | Simple stickiness (same server each time) | Mobile company NAT puts thousands of users on one IP |
| Consistent hashing | Each key maps to a point on a ring | Caches, shards, routing where servers keep state | Very popular keys overload one server (see [Q19](#sd-interview-tier2)) |
| Power of two choices | Pick two random servers, send to the less busy one | Many servers, many balancers | Needs a load signal from each server |

**Power of two choices, in plain words:**
1. Pick two servers at random.
2. Check how busy each one is (open requests, queue length).
3. Send the request to the less busy one.

Amit, backend engineer, doesn't trust it: "Only two? Why not ask all of them and take the best?"

"Because every balancer finds the same best one," says Ritu, edge engineer. "They all send their requests there, and a moment later it's the worst."

So two random servers avoid the crowd almost as well as checking every server. No balancer needs to know about all servers at once.

**On Azure:**
- Azure Load Balancer spreads flows using a hash of the connection details. You can also keep a client on one server by its IP.
- Application Gateway uses round robin across healthy backends by default. Cookie-based affinity (same server each time) is optional.
- Front Door picks origins by delay, priority and weight, and uses health probes.
- API Management can send traffic to backend pools with weights and priorities (check the current tier support).

**What great candidates add:**
- Health checks matter more than the algorithm. The best algorithm fails if it keeps sending traffic to a broken instance.
- **Slow start**: give a new instance a small share first, then more. This protects it while its caches are empty and its code is still compiling.
- Outlier ejection: remove an instance for a while if its errors or delay are much worse than the others.

**Red flags:**
- Choosing an algorithm without asking how long requests take, what size the instances are, or whether users must stay on one server.

**Follow-up:** *One instance has a noisy neighbour and is twice as slow, but round robin keeps sending it a third of the traffic. What do you do?*

**Answer:** Use a method that looks at load (fewest open requests, or power of two choices). Then the slow instance gets less work. Add outlier detection to remove it if it is much worse than the others.

Let autoscaling or the platform replace it. Round robin assumes all servers are the same. That assumption is what failed.

**Follow-up:** *Why is IP hash a bad idea for a mobile app?*

**Answer:** Mobile companies put very many phones behind a few public IP addresses (carrier-grade NAT).
- One IP can be thousands of PulseStream users, so IP hash sends them all to one server.
- A phone also gets a new IP when it changes network. That breaks the stickiness you wanted.

If you need stickiness, use a key from a cookie or token. Even better, make the servers stateless (they keep no user data between requests).

**Follow-up:** *A new instance joins and immediately gets slow. Why?*

**Answer:** It starts with empty caches, an empty connection pool and code that is not compiled yet. An algorithm such as least connections then sends it many requests, because it has zero connections. Use slow start or a warm-up step. Also use a readiness probe that passes only after warm-up.

---

### Q6. What's the difference between a reverse proxy, a load balancer and an API gateway?

> **The idea:** All three stand in front of your servers and pass requests on. They differ in their main job: forwarding, spreading the load or managing APIs.

**Short answer:**
- A **reverse proxy** stands in front of servers and forwards requests to them. It often adds TLS, compression and caching.
- A **load balancer** is a reverse proxy whose main job is to spread traffic across many servers.
- An **API gateway** is a reverse proxy made for APIs. In one place it does login checks, rate limits, quotas, API keys, request changes, versions and usage reports.

**Full answer:**

| | Reverse proxy | Load balancer | API gateway |
|---|---|---|---|
| Main job | Forward, end TLS, cache, compress | Spread traffic, health checks | Manage APIs as products |
| Knows about | HTTP | Backend servers and their health | API users, keys, plans, rules |
| Typical features | Routing, caching, compression | Algorithms, probes, failover | Login checks, JWT validation, rate limits, quotas, request changes, developer portal |
| Azure / .NET | YARP, NGINX on AKS | Load Balancer, Application Gateway | API Management |

The **BFF (backend for frontend)** pattern adds one more idea. There is not one gateway for every client. Each client type (mobile app, web, partner API) gets its own small backend that shapes responses for it. PulseStream's mobile home screen needs one call that returns the feed, unread count and live badge, not five calls.

Here is where each piece sits for PulseStream's clients:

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

**Where to draw the line:** gateways should handle **shared** concerns: who are you, are you allowed, and how often. **Business logic** belongs in services. A gateway full of business rules becomes a fragile single app that every team must change.

"A lower price for Priya's fans, only today," says Rajesh. "Can't the gateway do that? It's one line."

"Next month there are twenty," says Amit, "and nobody dares to touch them."

**What great candidates add:**
- Gateways must be stateless and run as many copies. Otherwise they are a single point of failure (one part that stops everything).
- Measure the delay each layer adds. It is common, and avoidable, for a request to pass three proxies before it reaches code.

**Red flags:**
- Putting price rules, feed ranking or other business logic in gateway policies.

**Follow-up:** *Isn't the gateway a single point of failure?*

**Answer:** Only if you deploy it that way.
- Run several gateway units across availability zones (separate data centres in a region).
- For global setups, run them in several regions behind Front Door.
- Keep it stateless. Rate-limit counters and caches live in a shared store, or each instance keeps a rough count.
- Keep a tested runbook (written steps) to skip a broken policy.

**Follow-up:** *How much delay is acceptable for a gateway?*

**Answer:** A few milliseconds per step is normal. Measure it with tracing (compare gateway time with backend time). If it is large, look for:
- costly policies (calling the identity provider on every request, not checking JWTs locally with cached keys);
- changing large message bodies;
- logging full bodies.

**Follow-up:** *When would you use YARP instead of API Management?*

**Answer:** Use YARP when you need a reverse proxy you can program inside your own app or cluster. Examples: a BFF that combines calls, a strangler-fig router (moves traffic from the old system bit by bit) during a migration, or custom routing in C#.

APIM is better when you need API products, subscriptions, a developer portal, quotas for outside partners and ready-made policies without code. Many teams use both: APIM in front of all APIs, and YARP inside a BFF.

---

### Q7. WebSockets vs Server-Sent Events vs long polling: which would you use for live features?

> **The idea:** In normal HTTP, the client must ask first. These three methods let a server send news sooner. Choose by who needs to talk: only the server, or both sides.

**Short answer:**
- **WebSockets** give a full two-way channel. They are best for chat and interactive features.
- **SSE** (Server-Sent Events) is a simple one-way stream from server to client over plain HTTP. It is very good for live feeds and notifications.
- **Long polling** is the backup: the client asks, and the server holds the request until there is news or a timeout.

The protocol is not the hard part. The hard part is keeping millions of connections open and sending messages to all of them.

**Full answer:**

| | Long polling | SSE | WebSockets |
|---|---|---|---|
| Direction | Client asks again and again | Server to client | Both ways |
| Protocol | Plain HTTP requests | HTTP response that stays open (`text/event-stream`) | HTTP upgrade to a separate protocol |
| Reconnect | After every response | Built in, with `Last-Event-ID` | You build it |
| Proxies and firewalls | Always works | Usually works | Sometimes blocked |
| Server cost | A new request for each batch of messages | One open connection | One open connection |
| Best for | Backup, rare updates | Live comments view, notifications, tickers | Chat, typing indicators, live shopping bids |

**The PulseStream crisis (launch year):** live comments worked by asking the server every second (polling). With 2,000 viewers, that is 2,000 requests per second, and most answers were empty. It's like a child in the back of the car: "Are we there yet?" Only it's 2,000 children. The fix was to push: the server sends new comments to the viewers.

**Scaling live connections.** Each open connection uses memory and a file handle. A message must reach every connection that wants it, across many servers. That needs a **backplane** (a shared message channel between servers).

When a comment arrives on server 3, viewers on servers 1, 2 and 4 must also get it. On Azure, **Azure Web PubSub** or **Azure SignalR Service** hold the connections for you and send messages to groups. So your app servers stay stateless.

```mermaid
flowchart TB
  V["Viewers' phones<br/>WebSocket connections"] --> WPS["Azure Web PubSub<br/>holds connections, groups"]
  API["Comment API<br/>stateless instances"] -->|"publish to group live-123"| WPS
  WPS --> V
  API --> DB["Comment store"]
```

**What great candidates add:**
- Reconnect with **jittered exponential backoff** (wait longer each time, plus a random extra). If not, a deploy that drops 500,000 connections causes 500,000 reconnects in the same second.
- Continue from the last event ID, so a reconnect does not lose messages.
- With huge audiences, you do not show every comment to everyone. You pick a sample, group them or limit the rate on the client.

**Red flags:**
- "Use WebSockets for everything", without thinking about one-way needs or proxies.
- Not explaining how messages reach users connected to *other* servers.

**Follow-up:** *A live Drop has 1 million viewers. How does one comment reach all of them?*

**Answer:** The comment API saves the comment and publishes it once to a group (or topic) for that live stream. A connection service sends it to every connection in the group. This can be Web PubSub, SignalR Service, or your own servers with a pub/sub backplane. At this size you also:
- **batch:** send comments in bundles every 200 ms;
- **sample:** a viewer does not need all 5,000 comments per second, only a readable part;
- prioritise: the creator's own messages are always sent.

**Follow-up:** *Every deploy disconnects all live viewers. How do you fix it?*

**Answer:** Drain the old instances gently:
- stop accepting new connections on them;
- give current connections some extra time;
- send a "please reconnect" message, so clients reconnect at different times, with jittered backoff.

Even better, move connections from your app servers to a managed connection service. Then app deploys do not touch them at all.

**Follow-up:** *Some corporate networks kill WebSocket connections. What do you do?*

**Answer:** Have a backup. SignalR chooses the transport automatically (WebSockets, then SSE, then long polling). If you build your own, detect the failure and switch to SSE or long polling. Use `wss://` on port 443, which passes more proxies than custom ports.

---

## Compute and state

### Q8. Vertical vs horizontal scaling: what are the trade-offs?

> **The idea:** Scaling up means a bigger machine. Scaling out means more machines. One is simple but has a limit, and the other needs your app to be ready for it.

**Short answer:**
- **Vertical** scaling means a bigger machine. It is simple and needs no code changes. But there is a maximum size, the price rises fast, and one failure still stops everything.
- **Horizontal** scaling means more machines. It can grow almost without limit and survives failures. But it needs stateless services, load balancing and a plan for data.

**Full answer:**

| | Vertical (scale up) | Horizontal (scale out) |
|---|---|---|
| How | Bigger VM or tier | More instances behind a balancer |
| Code changes | None | Must be stateless; data must be shared |
| Ceiling | The largest machine available | Very high |
| Failure | One machine, one failure | Losing one instance is normal |
| Cost curve | Rises sharply for the biggest sizes | Grows roughly in line with size |
| Downtime to scale | Often a restart | None |
| Azure | App Service scale up, bigger VM sizes, higher SQL tiers | App Service scale out, VM Scale Sets, Container Apps replicas, AKS nodes and pods |

**PulseStream's path:**
- At 10K users, making the single App Service plan bigger was the right choice. It took minutes.
- At 100K users, a video became very popular (viral). Even the biggest plan could not handle the sudden traffic, and one instance was a single point of failure.
- Then the team made the app stateless and added more instances (see [Chapter 3](#sd-scaling)).

**Databases are different.** Stateless app servers are easy to scale out. Databases hold data, so they usually:
1. scale **up first** (a bigger SQL tier, Hyperscale);
2. then scale out for **reads** (replicas, which are copies);
3. and only later scale out for **writes** (sharding: splitting the data across databases).

**What great candidates add:**
- Scale out still needs a sensible instance size. Very small instances waste memory, because every process has a fixed overhead.
- Autoscaling reacts with a delay. It does not protect you at once from a sudden spike.

**Red flags:**
- "Always scale horizontally", without saying what it needs.
- Forgetting the database when talking about scaling out.

**Follow-up:** *You scaled from 5 to 50 instances, and throughput barely moved. Why?*

**Answer:** All instances wait on one shared bottleneck (slowest part). It may be the database (CPU, locks, connection limit), a cache, another API with a rate limit, or a single queue consumer. More instances can make it worse (more connections, more waiting for locks). Find the bottleneck with tracing and metrics before you add capacity.

**Follow-up:** *Autoscaling is too slow for Rajesh's Drop announcements. What can you do?*

**Answer:** Scale **before** the spike:
- plan the scale-out ahead of known Drops;
- keep more instances running during events;
- keep instances warm (ready).

Put a queue in front of slow work, so the spike waits in line instead of being served at once. During the peak, switch off or reduce less important features.

**Follow-up:** *When is vertical scaling the right answer even at large scale?*

**Answer:** When a part holds data and is hard to split. Examples: a relational database with heavy writes, a single-leader coordination service, or software licensed per machine. A bigger machine (or Azure SQL Hyperscale) is often cheaper than the engineering work of sharding.

It is a fair answer, for a while or even for good, if you know its limit.

---

### Q9. What does it mean for a service to be stateless, and how do you handle user sessions?

> **The idea:** A **stateless** server keeps no user data between requests. Think of a bank where any counter can help you, because your record is in a shared system.

**Short answer:** A stateless service keeps no user data in its own memory or disk between requests. So any instance can serve any request. Session data moves to a shared store (Redis, a database) or into a signed token that the client keeps. This makes scale-out, rolling deploys and instance failures easy.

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

**The PulseStream crisis:** at 100K users, a viral video started autoscaling. New instances could not read the sessions kept in memory on the old ones. Users were logged out while scrolling.

"I didn't log out," said Raju to his phone. "You did."

The quick fix was **sticky sessions** (App Service "ARR affinity": each user stays on one server). This made it worse. One instance got all the old sessions and was overloaded, while new instances did nothing.

**Two good ways:**
1. **Server-side sessions in Redis.** The cookie holds only a random session ID. It is easy to cancel. Every request reads Redis.
2. **Self-contained tokens (JWT).** The token holds the user ID and claims (facts about the user). The identity provider signs it. No lookup is needed. It is harder to cancel before it expires.

**What great candidates add:**
- A .NET problem: ASP.NET Core encrypts cookies with **Data Protection keys**. If each instance has its own keys, one instance cannot read a cookie made by another. Save the key set (key ring) in a shared place.
- Turn off App Service ARR affinity for stateless apps.
- Stateless does not mean "no state anywhere". It means the state lives in a place built to hold it.

**Red flags:**
- Using sticky sessions as the long-term answer.
- Storing large objects in a session cookie.

**Follow-up:** *JWTs are stateless, so how do you log someone out immediately?*

**Answer:** Give access tokens a short life (minutes). Use longer-lived refresh tokens that you **can** cancel on the server. For instant cancel (a stolen account), keep a small block list of token IDs in Redis. Gateways check it. Each entry is needed only until that token would expire anyway.

**Follow-up:** *After every deploy, all users are logged out. The sessions are in Redis. What's wrong?*

**Answer:** The cookie encryption keys are probably the problem. ASP.NET Core Data Protection made a new key ring on the new instances. So they cannot decrypt cookies made by the old ones. Save the key ring to Blob Storage (protected with a Key Vault key) and give all instances the same application name.

**Follow-up:** *WebSocket servers hold connections. Aren't they stateful?*

**Answer:** The connection itself is state, and you cannot avoid it. But it should be **disposable** (safe to lose). If the server dies, the client reconnects to another server and continues from the last event ID.

Nothing important lived only on that server. Even better, give the connections to a managed service such as Web PubSub. Then app servers stay fully stateless.

---

## Data basics

### Q10. SQL vs NoSQL: how do you choose?

> **The idea:** Start from how you read and write the data, not from the product name. A relational database is the safe default. Pick another type when you have a clear need.

**Short answer:** Choose by **the shape of the data and how you read and write it**, not by fashion. Relational databases are the safe default: flexible queries, joins, transactions and constraints. NoSQL stores are better when you need:
- very large scale across many machines for simple, known queries;
- flexible data layouts;
- very high write rates;
- or a special shape (graph, time series, wide column).

**Full answer:**

| Need | Good fit | Azure |
|---|---|---|
| Money, orders, stock, data that must be correct | Relational | Azure SQL Database, PostgreSQL flexible server |
| Profiles and documents read by ID, flexible layout, global scale | Document | Cosmos DB for NoSQL |
| Very fast lookups by key, counters, sessions | Key-value | Azure Managed Redis, Table Storage |
| Huge numbers of writes by key and time | Wide-column | Cosmos DB for Apache Cassandra, Managed Instance for Apache Cassandra |
| The query is about links (followers of followers) | Graph | Cosmos DB for Apache Gremlin, or relational with careful design |
| Metrics, logs, events over time | Time series / analytics | Azure Data Explorer, Fabric |
| Text search | Search index | Azure AI Search |

**At PulseStream:**
- Orders and payments for Drops are in **Azure SQL**.
- User profiles and posts are in **Cosmos DB**. People all over the world read them by key, billions of times.
- Like counters and sessions are in **Redis**.
- Search over video details is in **AI Search**.

Each choice follows how the data is used. For example, a profile is always asked for in one way: "Give me Priya's." An order is asked for in many ways: by buyer, by day, by product.

**What great candidates add:**
- "Schema-less" NoSQL really means **schema-on-read**. The schema (data layout) still exists in your code, and you must manage its versions.
- Many NoSQL databases now support transactions inside one partition. Many SQL databases scale much further than people think. The difference is less clear than the names suggest.
- In NoSQL, design around your queries first. In Cosmos DB, the partition key (the field that splits the data) decides scale and cost.

**Red flags:**
- "NoSQL because it scales", without saying how the data is used.
- "SQL cannot scale."

**Follow-up:** *Cosmos DB has no joins. How do you show a post with the author's name and avatar?*

**Answer:** **Denormalise** (keep a copy of the data where you need it). Store the author's name and avatar URL inside each post document. When the author changes their name, update the old posts later, using the change feed.

A short delay is fine for display names. Or fetch authors in a second batched call and cache them. The join work moves from reads to writes and background jobs.

**Follow-up:** *Can a relational database handle 100 million users?*

**Answer:** Yes, with the right design: read replicas for heavy reading, a cache in front, careful indexes, and sharding by user or tenant (customer) when writes need it. Hyperscale-style designs raise the limit of one database a lot.

The real questions are how you use the data and how many writes you have, not the number of users.

**Follow-up:** *What is the cost of polyglot persistence (using several kinds of database)?*

**Answer:**
- More things to run, secure, back up and monitor.
- The team needs more skills.
- Keeping the stores **consistent** (matching) becomes your job. A search index or read model needs change feeds, outbox patterns and replays to stay in step.

Add a new store only when the way you use the data really needs it.

---

### Q11. How does a database index work, and what does it cost?

> **The idea:** An index is a sorted helper list, like the index at the back of a book. It makes reading faster. It makes writing slower, because the list must be kept up to date.

**Short answer:** An index is a sorted structure, usually a **B-tree**. It lets the database find rows in a few steps instead of reading the whole table. It makes reads on its columns faster. But every insert, update and delete must also update every index. Indexes also use disk and memory.

**Full answer:**

**How it works, in plain words.** Think of a phone book sorted by surname. To find "Rathore", you do not read every page. You open the middle, decide left or right, and repeat.

A B-tree does this with very wide nodes. So even a billion rows need only a few steps, and each step reads one page. The last level points to the rows.

In a **clustered** index, the last level *is* the rows.

Finding Rathore in a three-level B-tree needs three page reads:

```mermaid
flowchart TB
  root["Root page<br/>A to M, N to Z"] -->|"Rathore is in N to Z"| p2["Branch page<br/>N to P, Q to S, T to Z"]
  root -.-> p1["Branch page<br/>A to M"]
  p2 -->|"Rathore is in Q to S"| leaf["Leaf page<br/>Raj to Ray"]
  p2 -.-> p3["Other leaf pages"]
  leaf -->|"points to the row,<br/>or is the row if clustered"| row["Row for Rathore"]
```

**Composite indexes and column order.** An index on `(creator_id, created_at)` is sorted by creator first, then by time.
- It is perfect for "Priya's posts, newest first".
- It does not help with "all posts from last hour" for all creators, because time is not the first column.

This is the **leftmost prefix** rule.

**Covering indexes.** Sometimes the index holds every column the query needs (`INCLUDE (title, thumbnail_url)`). Then the database answers from the index alone and does not read the table.

**The costs:**

| Cost | Why |
|---|---|
| Slower writes | Every write updates the table **and** each index |
| Disk and memory | Each index is a copy of some columns |
| Lock contention (waiting for locks) | Each transaction must change more structures |
| Maintenance | Fragmentation (pages become untidy), statistics updates |

**On Azure:**
- Azure SQL's **Query Store** and automatic tuning can suggest (or create and check) missing indexes and remove unused ones.
- **Cosmos DB indexes every property by default.** Queries stay flexible, but every write costs more RUs (request units, the Cosmos DB price unit). Leave out paths you never query.

**What great candidates add:**
- Selectivity (how much a value narrows the search): an index on a column with only two values (`is_deleted`) rarely helps.
- Tables with many writes (events, likes) should have very few indexes.

**Red flags:**
- "Index every column."
- Not knowing that column order matters in a composite index.

**Follow-up:** *There's an index on `email`, but the query still scans the table. Why?*

**Answer:** Common reasons:
- a function on the column (`WHERE LOWER(email) = ...`);
- a wildcard at the start (`LIKE '%@pulsestream.app'`);
- a hidden type conversion (comparing an `nvarchar` column with a `varchar` parameter, or the other way round);
- low selectivity, so reading the whole table is cheaper;
- old statistics.

Check the actual execution plan (the steps the database really took).

**Follow-up:** *After adding six indexes for a new dashboard, like-writes slowed down a lot. What now?*

**Answer:** Each new like now updates seven structures. Move the dashboard away from the busy table. Serve it from a read replica with its own indexes, or from an analytics store fed by change data capture (a stream of table changes). Keep the OLTP table (the live app table) small.

**Follow-up:** *`(creator_id, created_at)` or `(created_at, creator_id)`?*

**Answer:** It depends on the query.
- For "a creator's posts by time", put creator first: the equals column first, the range column second.
- For "everything in the last hour", put time first.

If both queries matter, you may need both indexes. That is exactly the write cost trade-off.

---

## Caching basics

### Q12. Explain the main caching patterns.

> **The idea:** A cache pattern answers two questions. Who fills the cache when an item is missing? And what happens to the cache when data changes?

**Short answer:**
- **Cache-aside:** the app checks the cache. If the item is not there, it reads the database and fills the cache.
- **Read-through:** the cache itself loads from the database when the item is missing.
- **Write-through:** writes go to the cache and the database together.
- **Write-behind:** writes go to the cache and are saved to the database later.
- **Refresh-ahead:** popular items are reloaded before they expire.

**Full answer:**

| Pattern | Read path | Write path | Best for | Watch out |
|---|---|---|---|---|
| Cache-aside | App checks cache, then DB on a miss, then fills cache | App writes DB, then deletes the cache key | The default for most apps | Old data in small timing gaps; many requests hit the DB at once when a popular key is missing |
| Read-through | Cache loads from DB on a miss | Usually used with write-through | Simpler app code | Needs a cache that can call your loading code |
| Write-through | Reads find the data already cached | Write cache and DB together | Reading your new data right after writing | Write time includes both |
| Write-behind | Reads hit cache | Write cache now, DB later in batches | Very many writes (view counters) | Data is lost if the cache dies before saving |
| Refresh-ahead | Reads rarely miss | Reload in the background before expiry | Popular keys you can predict (trending lists) | Reloads things nobody reads any more |

For example, a view counter with write-behind loses the last few views when the cache dies, and nobody will ever know. Lose a few orders, and the customers call you.

**Cache-aside, step by step:**
1. Look up `profile:{id}` in Redis.
2. If it is there, return it.
3. If not, read it from the database.
4. Store it in Redis with a TTL (add a small random amount).
5. Return it.
6. On update: write the database, then **delete** the key (do not change it in the cache).

```csharp
// Cache-aside with HybridCache (shape only — check names against the package version you install)
public Task<Profile> GetProfileAsync(string id, CancellationToken ct) =>
    _cache.GetOrCreateAsync(
        $"profile:{id}",
        async token => await _db.LoadProfileAsync(id, token),
        new HybridCacheEntryOptions { Expiration = TimeSpan.FromMinutes(10) },
        cancellationToken: ct);
```

**Where caches live:** browser, CDN edge, gateway, memory inside the app process, distributed cache (Redis), and the database's own memory. Each layer gives more speed but possibly older data.

**What great candidates add:**
- On a write, delete the key instead of updating it. This stops a slow writer from replacing a newer value with an older one.
- A real cache-aside design protects against a stampede (many loads at once) by letting only one loader work per key. See [Q25](#sd-interview-tier2).

**Red flags:**
- Using write-behind for money or orders.
- No TTL "because we delete on writes". If one delete is missed, the old value stays for ever.

**Follow-up:** *A user updates their bio and still sees the old one. What went wrong?*

**Answer:** Possibly a race (the result depends on timing). A reader found nothing in the cache. It read the old value from a replica that was behind. It saved that old value in the cache just after the writer deleted the key.

Ways to reduce it:
- read your own writes from the primary (main database) for a short time;
- short TTLs;
- delete the key a second time after a delay;
- version numbers on cached items.

Tier 2's [Q26](#sd-interview-tier2) explains this in detail.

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

**Answer:** Every request missed at the same time and went to the database. This is a cold-cache stampede.

To prevent it:
- let only one request load each key (request coalescing);
- add a small in-memory cache in front of Redis;
- limit how many misses may reach the database;
- reload popular keys slowly after a failover;
- use replicas or geo-replication, so the backup does not start empty.

**Follow-up:** *What would you never cache?*

**Answer:**
- Permission decisions that must change at once (a removed permission).
- Money balances used to make decisions.
- Anything where an old value is worse than a slow answer.

Cache the *inputs* that are safe to be a little old. Do not cache the final yes/no for sensitive actions.

---

### Q13. What cache eviction policies do you know, and how do you pick one?

> **The idea:** A cache has limited memory, so something must go when it is full. An **eviction policy** is the rule that picks what to remove.

**Short answer:** When memory is full, the cache must remove something.
- **LRU** removes the least recently used key.
- **LFU** removes the least often used key.
- **FIFO** removes the oldest.
- **Random** removes any key.
- **TTL** ends a key after a set time in any case.

LRU fits most workloads. LFU fits workloads with steady popular keys and sometimes a large full read (scan).

**Full answer:**

| Policy | Keeps | Good for | Weakness |
|---|---|---|---|
| LRU | Recently used keys | General workloads | One big scan pushes out the popular keys |
| LFU | Often used keys | Steady popular items (Priya's profile) | Slow to forget yesterday's favourites |
| FIFO | Newest items | Simple caches | Ignores popularity |
| Random | Anything | Cheap, works better than you expect | You cannot predict it |
| TTL | Fresh keys | Limiting how old data gets | Not a memory policy on its own |

**In Redis:** Redis does not track every key exactly. It checks a few sample keys, so its LRU and LFU are approximate. The `maxmemory-policy` setting chooses the behaviour. Examples:
- `allkeys-lru`;
- `allkeys-lfu`;
- `volatile-lru` (only keys with a TTL can be removed);
- `noeviction` (writes fail when memory is full).

Check which default your Azure Managed Redis setup uses, and set it on purpose.

**At PulseStream:** the profile and post cache uses `allkeys-lfu`, because a few famous creators get most reads every day. Short-lived rate-limit counters use TTLs.

**What great candidates add:**
- Watch the **eviction rate** (keys removed) and the **hit ratio** (requests the cache answers). If evictions rise, the cache is too small or the TTLs too long.
- Use separate caches (or databases) for different policies. One setting rarely fits everything.

**Red flags:**
- Not knowing what happens when Redis memory is full with `noeviction`.

**Follow-up:** *A nightly job reads every user once and the hit ratio crashes each morning. Why?*

**Answer:** This is LRU pollution. The job read millions of rarely used keys. That made them "recently used" and pushed out the popular ones. Use LFU, keep batch jobs away from the main cache (or tell them not to fill it), or give the job its own cache.

**Follow-up:** *Redis is set to `noeviction` and memory hits the limit. What happens?*

**Answer:** Writes that need more memory fail with an out-of-memory error. Reads still work. For a cache, this usually means the app cannot add new items. Use an eviction policy for caches. `noeviction` is for data you must not lose without knowing (and then you plan the size and alerts carefully).

**Follow-up:** *Isn't a TTL enough?*

**Answer:** A TTL limits how old data can get. Eviction limits how much memory is used. You usually need both. TTLs make data refresh. An eviction policy stops a sudden flood of new keys from filling memory before the TTLs end.

---

## Replication and sharding basics

### Q14. What is database replication, and what are the main approaches?

> **The idea:** **Replication** means keeping copies of the same data. The main questions are who accepts writes and how quickly the copies catch up.

**Short answer:** Replication keeps copies of the same data on several machines. It helps with **more reads**, **staying up** during failures and **being near users**. The main models are:
- **single-leader:** one server takes writes, and followers copy them;
- **multi-leader:** several servers take writes and then sync;
- **leaderless:** clients write to and read from several replicas, using quorums (a minimum number of replies).

Copies can be updated synchronously (safe but slower) or asynchronously (fast, but copies can be behind, and a failover can lose recent writes).

**Full answer:**

| Model | Writes go to | Strength | Weakness | Azure examples |
|---|---|---|---|---|
| Single-leader | One primary | Simple, no write conflicts | Primary limits write speed; failover needed | Azure SQL with geo-replication and read replicas; PostgreSQL read replicas |
| Multi-leader | Several primaries | Fast local writes in each region | Write conflicts must be solved | Cosmos DB multi-region writes |
| Leaderless | Any replicas, by quorum | No failover step | Hard to reason about consistency | Cassandra-style systems |

**Sync vs async:**
- **Synchronous:** the write is confirmed only after a replica has it. No data is lost if the primary dies, but every write must wait.
- **Asynchronous:** the primary alone confirms the write. It is fast. But replicas can be behind, and a failover can lose the last few seconds of writes.

**At PulseStream** (the Chapter 4 crisis): adding async read replicas lowered database CPU. Then Raju posted a comment, refreshed the page, and did not see it. The read went to a replica that was behind. That is **replication lag**. The fix (read-your-writes) is in [Q20](#sd-interview-tier2).

**What great candidates add:**
- Inside one region, many managed databases copy synchronously across zones for high availability. Across regions they copy asynchronously for disaster recovery.
- Replicas add capacity for reads, not for writes.

**Red flags:**
- "Add a replica" as the fix when writes are the bottleneck.
- Not knowing that an async failover can lose data.

**Follow-up:** *The primary fails and an async replica is promoted. What's lost?*

**Answer:** You lose the writes that the old primary confirmed but had not yet copied to the replica. That is as much as the replication lag at that moment. In practice, it is your **RPO** (how much data you can lose).

If the old primary comes back, you must not let it keep taking writes (split brain). You may also need to merge the writes it never copied.

Here is the window where data is lost:

```mermaid
sequenceDiagram
  participant K as Raju's app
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

**Answer:** Track the lag for each replica, in seconds (or bytes or log position), and alert on it. When it grows, check:
- the replica's resources;
- long queries running on it;
- sudden bursts of writes on the primary.

Send reads that need fresh data to the primary. If a replica is very far behind, remove it from the read pool until it catches up.

**Follow-up:** *What is split brain?*

**Answer:** Two servers both think they are the leader, and both accept writes. So the data becomes different on each. It happens when a network partition (a broken link) makes a healthy leader look dead.

Prevent it with leader election based on consensus (agreement), fencing tokens and quorum checks. See [Q34 and Q35](#sd-interview-tier2) and [Chapter 9](#sd-coordination).

---

### Q15. What is sharding, and how do you choose a shard key?

> **The idea:** **Sharding** splits data so each database holds only a part. The **shard key** decides which part gets each row, so choose one that spreads the work.

**Short answer:** Sharding splits one big dataset across many databases (shards). Each one holds part of the data. So writes and storage can grow. The **shard key** decides where each row lives. A good key spreads data and traffic evenly, keeps the rows for one query together, and does not change over time.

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

**Choosing PulseStream's key for posts:** shard by `user_id` (the author). "All of Raju's posts" stays on one shard. "Raju's home feed" (posts from 300 people he follows) would be spread over many shards. That is why feeds are built in a different way ([Case study 3](#sd-case-news-feed)).

**On Azure:** Cosmos DB shards automatically by **partition key**. You choose the key, and it spreads logical partitions (groups of data) across physical partitions (real servers). For Azure SQL, you do the sharding yourself. The elastic database tools help with shard maps and routing. Or use PostgreSQL with Citus-style distribution where available (check current status).

**What great candidates add:**
- Sharding is very expensive to undo. Try bigger machines, replicas and caching first.
- Plan for **resharding** (changing how data is split) from day one ([Q22](#sd-interview-tier2)).
- Use only keys with many different values. "Country" has too few. "User id" has plenty.

**Red flags:**
- Choosing a key that changes (a user's city).
- Ignoring queries and transactions that cross shards.

**Follow-up:** *Priya's shard is at 100% while the others idle. Why, and what do you do?*

**Answer:** The key spreads **users** evenly, but not **traffic**. One famous user's activity all goes to one shard.
- Short term: cache her busy data a lot, and add read replicas for that shard.
- Bigger fixes: key salting (adding a small number to the key), splitting her data, or special handling for celebrities. See [Q19](#sd-interview-tier2).

**Follow-up:** *How do you run a query that needs data from every shard?*

**Answer:** Use scatter-gather: send the query to all shards at the same time and combine the results. It is slow, and it is only as reliable as the worst shard. So keep it away from the most used path.

Better: keep a separate index or read model made for that query (for example, a global "trending" store filled by events).

**Follow-up:** *When should you NOT shard?*

**Answer:** When a bigger machine, read replicas, caching or moving old data away would solve the problem. Sharding brings routing, hard cross-shard queries, harder transactions and harder operations, for ever. Shard only when writes or data size are really too big for one server.

---

## Theory and protection

### Q16. Explain the CAP theorem in one minute.

> **The idea:** CAP is about a moment when servers can't reach each other. You then choose between refusing some requests and answering with possibly old data.

**Short answer:** In a distributed system (many connected machines), network partitions will happen. A partition means some machines cannot talk to others. Then you must choose:
- keep answering (stay **available**, maybe with old data), or
- refuse some requests, so you never give wrong answers (stay **consistent**).

CAP is about this choice during a partition. It is not a menu where you pick two for ever.

**Full answer:**

- **C (consistency)** here means **linearizability**: every read sees the latest write, as if there were only one copy.
- **A (availability)**: every request to a working server gets an answer that is not an error.
- **P (partition tolerance)**: the system keeps working when messages between servers are lost.

Networks do fail, so you cannot skip P. So the real choice is:
- **CP:** during a partition, some requests fail instead of returning data that may be wrong.
- **AP:** all requests get answers, and some may be old or in conflict.

**PACELC** adds more. **If there is a Partition**, choose **A or C**. **Else** (normal running), choose **Latency or Consistency**. You live with that second part every day. Strong consistency needs extra round trips even when nothing is broken.

"So which two letters did we take?" asks Rajesh.

"We didn't take two," says Nisha, data engineer. "When the network breaks, we choose, and for each kind of data again. For the last sneakers, we say 'not now'. For the likes, we go on counting."

**At PulseStream:**

| Data | During a partition | Why |
|---|---|---|
| Drop stock count, payments | **CP**: refuse the purchase | Selling more than 1,000 limited sneakers is not acceptable |
| Like counts, view counts | **AP**: keep counting, correct later | A slightly wrong number is fine |
| Feed, profiles | **AP** | Data a few seconds old is fine |

Here is the PACELC choice as a decision, with PulseStream's answers:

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

**On Azure:** Cosmos DB has five consistency levels: strong, bounded staleness, session, consistent prefix, eventual. You choose one per account, and you can make it weaker per request. This is PACELC turned into a setting.

**What great candidates add:**
- Most systems are not fully CP or fully AP. Different data in one product gets different choices.
- "CA" is not a real option for a distributed system.

**Red flags:**
- "We picked CA."
- Saying C means ACID consistency (it is a different C).

**Follow-up:** *Is Cosmos DB CP or AP?*

**Answer:** It depends on the settings. With strong consistency (and writes in one region) it behaves as CP. With weaker levels and writes in many regions, it is closer to AP, and it solves conflicts later. That is the point: you can choose for each workload.

**Follow-up:** *Give me a real example where you would choose AP for money-related data.*

**Answer:** A dashboard that shows a creator's **estimated** earnings. It can be a few minutes old. But the real **payout** calculation and payment must read the official, up-to-date data. Same subject, different actions, different choices.

**Follow-up:** *Where does latency (delay) matter if there is no partition?*

**Answer:** That is the "else" part of PACELC. With strong consistency across regions, a write waits for far replicas to confirm. This adds tens to hundreds of milliseconds. Weaker consistency answers locally and fast. Most of the time, you trade delay against consistency, not availability.

---

### Q17. Why do we rate-limit, and how does it work at a basic level?

> **The idea:** A rate limiter is like a door guard who counts visitors. It stops one caller from using so much that others suffer.

**Short answer:** Rate limiting sets the maximum number of requests a client can make in a period. It protects the system from abuse, bots and accidental overload, and shares capacity fairly. The server counts requests per key (user, API key, IP). It rejects extra ones with `429 Too Many Requests` and a `Retry-After` header.

**Full answer:**

**Why PulseStream needs it:**
- Drops attract bots that send huge numbers of checkout requests.
- A bug in a client's retry loop can multiply traffic.
- A partner's system can flood you by mistake (like a DDoS attack).
- Costly endpoints (search, video upload) need stricter limits than cheap ones.

**The common algorithms** (more detail in [Chapter 8](#sd-resilience) and [Q29](#sd-interview-tier2)):

| Algorithm | The idea in one line |
|---|---|
| Fixed window | Count per minute; reset when the next minute starts |
| Sliding window log | Keep the time of each request; count those in the last minute |
| Sliding window counter | Mix this window's count with the last window's count |
| Token bucket | Tokens are added at a steady rate; each request uses one; short bursts are allowed up to the bucket size |
| Leaky bucket | Requests wait in a queue and leave at a steady rate |

**Where to set limits (layers):**
- The edge: Front Door WAF rate-limit rules, per IP, against floods.
- The gateway: API Management `rate-limit-by-key` and `quota-by-key`, per subscription or user.
- Inside services: ASP.NET Core's rate limiting middleware, per endpoint. Also limit how many requests run at once, to protect the process.

Take the numbers in this code: 20 tokens in the bucket, and 10 new ones each second. Raju's app sends 15 requests at once, and all of them pass. A bot sends 500 at once. It gets about 20 answers, and for the rest it hears "429 Too Many Requests".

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
- Different limits for different costs (a search is more costly than reading a profile).
- Tell clients the limits (`RateLimit-*` headers where supported, `Retry-After`), so good clients slow down.
- A limiter inside one process counts only for that instance. A global limit needs shared state ([Q30](#sd-interview-tier2)).

**Red flags:**
- Limiting only by IP.
- Returning 500 or 503 instead of 429.

**Follow-up:** *Your per-IP limit blocked an entire university's students. Why, and what do you change?*

**Answer:** Thousands of students share one public IP (NAT). Limit logged-in traffic by **user ID**. Keep IP limits high, and use them only against floods. Allow known large shared IPs if needed. Use IP limits alone only for requests without login, together with other signals.

**Follow-up:** *The rate limiter's Redis is down. Fail open (allow requests) or fail closed (block them)?*

**Answer:** Usually **fail open**, with a simple backup limit inside each process. It is better to serve real users a little over the limit than to reject everyone. For endpoints where abuse is serious (Drop checkout, login), a stricter local limit or fail closed may be right.

Decide for each endpoint in advance, and send an alert in both cases.

**Follow-up:** *A client keeps getting 429s and retries at once. What do you do?*

**Answer:** Send `Retry-After`. Document exponential backoff with jitter (wait longer each time, plus a random extra). Track clients that ignore it. Give that key stricter and stricter limits, and block it at the edge if it is abusive. Make your own SDKs wait correctly, so the default behaviour is polite.

---

## Estimation

### Q18. How do you do a back-of-the-envelope estimate in an interview?

> **The idea:** An estimate finds the rough size of a system before you design it. Use round numbers, say your assumptions and check that the result makes sense.

**Short answer:** Say your assumptions out loud and round the numbers a lot. Calculate the few numbers that shape the design:
- requests per second (average and peak);
- storage per day and for the whole keeping period;
- bandwidth;
- cache memory.

Use powers of ten. Check each result against something you know.

**Full answer:**

**The method:**
1. **Users and actions.** DAU (daily active users), and how often each user does each action per day.
2. **QPS** (queries per second). Requests per day ÷ 86,400 (round to 100,000 seconds). Multiply by a **peak factor** (2–3x normally, 10x+ for events like Drops).
3. **Storage.** Items per day × size of each item × how long you keep them.
4. **Bandwidth.** QPS × response size.
5. **Cache memory.** Often the most read 20% of one day's data.
6. **Sanity check** (does it make sense?). Does it fit on one machine? Ten? A thousand?

A candidate says: "200 million a day, divided by 86,400. One moment, that's 2,314.8 a second."

"And if it's 2,000?" asks the interviewer. "Do you draw anything different?"

No. So round early.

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

**What the numbers tell you:**
- There are 25 reads for every write. So at first, cache and replicas matter more than sharding writes.
- 180 TB over five years means old comments must move to cheaper storage.
- At peak there are 10,000 writes per second. That is too much to be comfortable on one relational primary for this table. So splitting by post is in the future plan.

The full reference (delay numbers, powers of two, units) is on [Numbers every engineer should know](#sd-numbers).

**What great candidates add:**
- They write assumptions on the board and ask the interviewer to correct them.
- They say what the numbers **change** in the design.

**Red flags:**
- Exact arithmetic with no rounding (this wastes time).
- Calculating numbers and then not using them.

**Follow-up:** *The interviewer says your DAU assumption is off by 10x. Does it matter?*

**Answer:** Calculate the key numbers again quickly. 10x more reads may change the design from "a few replicas plus cache" to "a split read model plus edge caching". Say what changes and what does not. Being wrong by 2x rarely changes a design. Being wrong by 10x often does.

**Follow-up:** *Estimate how many API servers you need for 250,000 reads per second.*

**Answer:** Assume one instance handles about 1,000–2,000 simple cached reads per second. In real life, measure this with a load test. That is about 125–250 instances at peak. Add 30–50% spare capacity for failures and spikes, spread across zones. Then say that edge caching could reduce traffic to the origin a lot.

**Follow-up:** *How much Redis memory for caching the home feed of every active user?*

**Answer:** Say each cached feed holds 500 post IDs × 8 bytes ≈ 4 KB. We cache only users who are active today (100M). That is about 400 GB, plus extra overhead (often 1.5–2x).

So it needs a cluster of cache servers, not one. Then improve it: cache full feeds only for the most active users, keep shorter lists, and build the rest when asked.

---

## Rapid-fire round

Cover the right side. One breath for each answer.

| Question | One-line answer |
|---|---|
| What does anycast do? | Announces one IP from many places, so users reach the nearest one |
| `no-cache` vs `no-store`? | `no-cache` stores but checks before use; `no-store` never stores |
| What is ARR affinity on App Service? | Sticky sessions; turn it off for stateless apps |
| Why can you not CNAME the zone apex? | DNS rules do not allow it; use an alias record |
| One reason to choose SSE over WebSockets? | Simpler, plain HTTP, built-in reconnect for one-way streams |
| What does a covering index avoid? | Reading the table rows at all |
| LRU's main weakness? | One large scan pushes out the popular keys |
| Async replication's main risk? | Losing recent writes on failover |
| Which HTTP status means "slow down"? | 429, with `Retry-After` |
| Seconds in a day, roughly? | 86,400, round to 100,000 |

## Summary

- Give the short answer first, then add detail if asked.
- Follow a request from name lookup to edge, servers, cache and database.
- Stateless services and shared stores make it possible to add servers.
- Choose data stores and shard keys by how you read and write.
- State your assumptions before any estimate.

## Next steps

- [Interview bank · Tier 2, scaling and distributed edge cases](#sd-interview-tier2)
- [The 45-minute system design interview](#sd-interview-framework)

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly): replication, partitioning, storage and consistency.
- Alex Xu, *System Design Interview – An Insider's Guide*, volumes 1 and 2: estimation, rate limiting, consistent hashing.
- Jeff Dean, "Numbers everyone should know" (latency numbers).
- Eric Brewer, "CAP twelve years later: how the 'rules' have changed" (IEEE Computer, 2012); Daniel Abadi, "Consistency Tradeoffs in Modern Distributed Database System Design" (PACELC, 2012).
- Michael Mitzenmacher, "The Power of Two Choices in Randomized Load Balancing".
- IETF RFC 9111 (HTTP caching) and RFC 9000 (QUIC); MDN Web Docs on Cache-Control, Server-Sent Events and WebSockets.
- Microsoft Learn:
  Azure Front Door caching; Azure DNS alias records; Azure Load Balancer distribution modes;
  Application Gateway overview; API Management rate-limit policies; Azure Web PubSub;
  Cosmos DB consistency levels and indexing policies; Azure SQL Query Store and automatic tuning;
  ASP.NET Core rate limiting middleware and Data Protection.

**Next:** [Interview bank · Tier 2, scaling and distributed edge cases](#sd-interview-tier2) (Q19–Q40).
