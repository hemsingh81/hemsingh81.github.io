---
title: Chapter 2 · Load balancers, proxies and gateways
track: System Design
date: 2026-12-01
summary: Why one server is a single point of failure, how L4 and L7 load balancers decide where each request goes, which balancing algorithm fits which traffic, how health checks and TLS work at the balancer, and which Azure load balancer to pick.
---

## In short

The moment you have two servers, something has to decide **which one gets each request**. That something is a load balancer. It also notices when a server is sick and stops sending it work. Load balancers come in two flavours: **L4** sees only addresses and ports and is fast and simple; **L7** reads the HTTP request and can route by path, header or cookie. The algorithm matters more than people think, especially for **long-lived connections** like WebSockets. This chapter takes PulseStream from 1,000 to 10,000 users and from one server to many.

> **Related tracks:** [Azure Infrastructure: Ch 5 · Global and regional load balancing](#az-load-balancing); [Azure Services Field Guide: Ch 2 · Core networking, load balancing and hybrid connectivity](#azs-networking); [Kubernetes and AKS: Ch 5 · Ingress, Gateway API and TLS](#k8s-ingress-gateway).

## The scaling crisis

**Month 3. 4,000 users.**

PulseStream now sits behind Front Door ([Chapter 1](#sd-networking)), but behind Front Door there is still **one** VM in Central India.

**Saturday, 19:58 IST.** Anushka Rathore is two minutes from her biggest live stream yet: a live "Drop" of 300 limited-edition hoodies. 2,600 viewers are waiting. Her phone is propped on a paint tin, and the countdown on screen reads 00:02:00. In Pune, Sid has the dashboard open on his laptop and a samosa in the other hand. "Two thousand six hundred," he says. "Biggest crowd we've ever had." Nobody in the room is looking at the disk graph.

**19:59:40.** The VM's disk fills up. The video-processing job Sid wrote has been writing temporary files and never deleting them. PostgreSQL can't write its log. The app returns errors. Then Azure's planned maintenance reboots the host, which had been scheduled for that night, and nobody noticed the email.

**20:00 to 20:41.** PulseStream is **completely down**. Anushka moves her Drop to another app and tells her followers why. Kunal, who had his card ready for a hoodie, gets an error page.

On Monday, Ira says one sentence: "We will never again have **one** of anything that the user is waiting on."

**Month 7.** Sid moves the database to a managed service and puts **three** app VMs behind a load balancer, using the default setting, **round robin**. For a week everything is beautiful.

**Month 8, Sunday, 20:05.** Another live stream: 5,500 viewers, live comments over WebSockets. Sid deploys a small fix at 20:00 by restarting the VMs one at a time. App-1 restarts first, then app-2, then app-3.

Here's what happened to the WebSockets:

- When app-1 restarted, its 1,800 sockets reconnected, and the balancer spread them over app-2 and app-3.
- When app-2 restarted, its now-2,700 sockets reconnected over app-1 and app-3.
- When app-3 restarted last, **every** socket it held reconnected, and app-1 and app-2 split them.

At 20:05: **app-1 holds 3,900 sockets, app-2 holds 1,500, app-3 holds 100.** Round robin spreads **new connections** evenly, but WebSockets live for hours, so the imbalance never fixes itself. App-1's CPU sits at 95%; comments arrive 8 seconds late; app-3 is idle.

**Month 9.** Gauri finds that each VM terminates TLS with its own certificate, installed by hand. App-2's certificate **expired at midnight**. One in three API calls fails with a TLS error until someone notices at 9 a.m.

You write three problems on the board:

1. **One of anything** is a single point of failure.
2. **"Even" is not the same as "balanced"** when connections last for hours.
3. **TLS, health and routing** are being solved by hand on every server.

## The core mechanism in plain English

### Why a load balancer?

**In plain English:** once you have more than one server, something must stand in front of them, give the world one address, hand each request to a server that can take it, and quietly stop using a server that's broken. That's all a load balancer is. Everything else is detail about *how* it chooses.

A load balancer is a **traffic officer at a junction**: cars (requests) arrive on one road and the officer waves each one into one of several lanes (servers). Its four jobs:

1. **Spread the load**, so no single server is overwhelmed.
2. **Hide failures**: check each server's health and stop sending traffic to the sick ones.
3. **Give you one stable address** while servers come and go (deploys, autoscaling, failures).
4. **Offload shared work**: TLS, compression, request limits, routing rules.

Where the analogy breaks: a traffic officer can *see* the queue in each lane. A load balancer usually can't. It knows only what its probes and its own connection counts tell it, which is why the algorithm and the health check matter so much in the sections below.

```mermaid
flowchart TB
  C["Clients"] --> LB["Load balancer<br/>one stable address"]
  LB --> S1["app-1 healthy"]
  LB --> S2["app-2 healthy"]
  LB -.->|"no traffic"| S3["app-3 failing health checks"]
  HC["Health checker"] -.->|"probe every 5 s"| S1
  HC -.-> S2
  HC -.-> S3
```

> **Aha!** A load balancer doesn't make your servers faster. It makes your **system survive** one server being slow, sick or gone, and that's what Anushka's Drop needed.

#### Saturday 19:59, replayed with three servers

Same night, same full disk, but with a balancer in front of app-1, app-2 and app-3 (numbers illustrative):

| Time | What happens |
|---|---|
| 19:59:40 | app-1's disk fills; it starts returning errors |
| 19:59:45 | First failed probe on `/health/ready` |
| 19:59:50 | Second failed probe: app-1 is marked unhealthy and gets no new requests |
| 19:59:50 onwards | app-2 and app-3 carry everything. The Drop starts on time |

About ten seconds of errors for a third of the requests, instead of 41 minutes for everyone. Kunal gets his hoodie.

> **Boundary check:** a load balancer only hides failures that are **different on each server**. If all three run the same bad build, share the same full disk or call the same dead database, it faithfully spreads requests across three broken servers. It also adds no capacity: losing one of three means the other two each take 50% more.

**Edge cases and exceptions:**

- **N+1 that isn't.** Three servers at 70% CPU lose one, and the survivors need 105%. Size so that **N − 1** servers can carry the peak, or the "redundancy" fails at the exact moment it's needed.
- **The detection window.** Between the first error and the balancer acting, requests still reach the sick server. Probe interval × failure threshold is your floor; passive health checks (below) shorten it.

### L4 vs L7: what the balancer can see

**In plain English:** the difference is how much of the conversation the balancer reads. An L4 balancer reads the outside of the envelope and forwards the whole connection. An L7 balancer reads each HTTP request, so it can make a fresh, smarter decision for every one.

Networking is described in layers. Two matter here:

- **Layer 4 (transport)**: TCP and UDP. The balancer sees **source and destination IP and port**. It doesn't open the envelope.
- **Layer 7 (application)**: HTTP. The balancer **reads the request**: method, path, headers, cookies, even the body.

Think of a postal sorting office. An **L4** sorter looks only at the postcode on the envelope and drops it into a bin: very fast, and it never reads your letter. An **L7** sorter opens the envelope, reads it and decides: "This is a complaint, send it to the complaints team; this is an order, send it to sales." Where the analogy breaks: to open the envelope, the L7 sorter must hold the key. Reading HTTPS means terminating TLS at the balancer, which puts certificates and plaintext in one more place.

| | L4 load balancer | L7 load balancer |
|---|---|---|
| Sees | IPs, ports, protocol | Full HTTP request: path, host, headers, cookies |
| Routes by | A hash of the connection (5-tuple) or simple rules | Path (`/api/*`), host (`live.pulsestream.com`), header, cookie, weight |
| TLS | Passes encrypted bytes through (usually) | Terminates TLS so it can read the request |
| Speed and cost | Very fast, very cheap per connection, huge throughput | More CPU per request; still fast, but more expensive |
| Protocols | Any TCP or UDP: databases, MQTT, game traffic, gRPC as raw TCP | HTTP/1.1, HTTP/2, often WebSocket and gRPC |
| Balances | **Connections** | **Requests** (several requests on one connection can go to different servers) |
| Extras | None, which is a feature | WAF, rewrites, redirects, compression, auth offload, caching |
| Azure example | **Azure Load Balancer** | **Application Gateway**, **Front Door**, **API Management**, YARP |

> **Watch out!** An L4 balancer spreads **connections**, not requests. If one HTTP/2 or gRPC client sends thousands of requests down **one** connection, all of them land on **one** server. For gRPC and HTTP/2 between services, use an L7 balancer (or client-side balancing) so requests, not connections, are spread.

> **Boundary check:** L7 features cost CPU and latency on every request, and an L7 balancer understands only the protocols it speaks. Put a database, MQTT or a game server behind one and it either can't route the traffic or quietly treats it as opaque TCP.

**Edge cases and exceptions:**

- **Who is the client?** An L7 proxy opens its own connection to the server, so the server sees the proxy's IP. The real client IP arrives in a header such as `X-Forwarded-For`, which anyone can forge: trust only the value your own proxy added. Azure Load Balancer, being pass-through, keeps the original source IP.
- **Idle connections vanish.** L4 balancers drop flows that go quiet. Azure Load Balancer's idle timeout defaults to 4 minutes (configurable; check the current range), so a silent WebSocket or database connection can be cut without either end noticing. Send keep-alives more often than the timeout, and turn on TCP reset so clients learn about it.

### Forward proxy vs reverse proxy

Both sit in the middle; they face opposite directions.

**The everyday analogy:** a personal assistant and a company receptionist. Your assistant (forward proxy) makes calls **on your behalf**, and the people you call talk to the assistant, not you. A receptionist (reverse proxy) answers calls **for the company**, and callers never learn which desk actually picked up.

| | Forward proxy | Reverse proxy |
|---|---|---|
| Acts on behalf of | **Clients** | **Servers** |
| Who knows it's there | The client is configured to use it | The client thinks it's talking to the server |
| Typical jobs | Corporate web filtering, egress control, caching outbound requests, anonymity | Load balancing, TLS termination, caching, compression, WAF, routing |
| PulseStream example | Azure Firewall or a NAT Gateway controlling what servers can call **out** to | Front Door, Application Gateway, YARP in front of the APIs |

A load balancer that reads HTTP **is** a reverse proxy with a balancing algorithm. An API gateway **is** a reverse proxy with policies.

### The balancing algorithms

Here's every common algorithm, with the plain-English steps.

**The everyday analogy:** supermarket tills. **Round robin** is a member of staff pointing each shopper to the next till in turn. **Least connections** is joining the shortest queue. **Power of two choices** is glancing at two tills and picking the shorter. **Consistent hashing** is always going to the cashier who knows you. Where the analogy breaks: you can see how full each trolley is. A balancer counting connections can't tell a quick health check from a 4K upload.

**1. Round robin.** Take turns.

1. Keep a pointer to the last server used.
2. For each new request or connection, move the pointer to the next server in the list (wrap to the start at the end).
3. Skip servers marked unhealthy.

- Great when servers are identical and requests are short and similar. Blind to how busy each server actually is.

**2. Weighted round robin.** Take turns, but bigger servers get more turns.

1. Give each server a weight (a 16-core server gets 2, an 8-core server gets 1).
2. Hand out turns in proportion to weight, **spread out** rather than in clumps. The "smooth" version (used by NGINX) does this:
   1. Add each server's weight to its running score.
   2. Pick the server with the highest score.
   3. Subtract the total of all weights from the picked server's score.

- For weights A=5, B=1, C=1 this produces `A A B A C A A`, never `A A A A A B C`. Useful during canary releases (send 5% to the new version) and with mixed server sizes.

Here's that sequence worked by hand. Each step adds the weights, picks the highest score (the first one on a tie), and subtracts the total, 7, from the winner:

| Step | Scores after adding weights (A, B, C) | Pick | Scores after subtracting 7 |
|---|---|---|---|
| 1 | 5, 1, 1 | A | −2, 1, 1 |
| 2 | 3, 2, 2 | A | −4, 2, 2 |
| 3 | 1, 3, 3 | B | 1, −4, 3 |
| 4 | 6, −3, 4 | A | −1, −3, 4 |
| 5 | 4, −2, 5 | C | 4, −2, −2 |
| 6 | 9, −1, −1 | A | 2, −1, −1 |
| 7 | 7, 0, 0 | A | 0, 0, 0 |

After seven picks every score is back to zero, so the pattern repeats exactly: five As, one B, one C, never clumped.

**3. Least connections.** Send work to whoever is least busy **right now**.

1. Track the number of active connections per server.
2. Pick the server with the fewest (or the lowest connections ÷ weight).
3. Increment on open, decrement on close.

- The right default for **long-lived connections** (WebSockets, streaming, long polling). It would have fixed most of PulseStream's month-8 imbalance for new connections.

**4. Least response time** (or "least latency").

1. Track a moving average of each server's response time (often combined with active connections).
2. Pick the fastest (or the lowest latency × active requests).

- Adapts to a server that's slow because of noisy neighbours or garbage collection. Can **herd**: everyone rushes to the newly fast server and makes it slow.

**5. IP hash (source affinity).**

1. Hash the client's IP address (or IP and port).
2. Pick server = hash mod number of servers.

- The same client keeps landing on the same server, a cheap form of stickiness. But many users behind one corporate or mobile carrier NAT share an IP and land on one server, and changing the number of servers **reshuffles almost everyone** (because `mod N` changes).

**6. Random, and the power of two choices.**

1. **Random**: pick a server at random. Surprisingly decent with many servers, but noticeably uneven with few.
2. **Power of two choices**: pick **two** servers at random, then send the request to the **less loaded** of the two.

- Almost as good as checking every server, at a fraction of the cost, and it avoids the herding of "always pick the least loaded", because different balancers rarely pick the same two. It's the default in YARP and widely used in large systems.

> **Aha!** The power of two choices is a beautiful result from probability: going from **one** random choice to **two** dramatically shrinks the busiest server's load. Going from two to three adds little. You get most of the benefit of perfect knowledge for the price of comparing two numbers.

**7. Consistent hashing.**

1. Place servers on a **ring** of hash values (each server at many points, called **virtual nodes**).
2. Hash the request's key (user ID, video ID, cache key) onto the same ring.
3. Walk clockwise to the first server point: that's the owner.
4. When a server joins or leaves, **only the keys next to its points move**, roughly 1/N of them, not almost all of them as with `mod N`.

- Used when **the same key should keep reaching the same server**: cache nodes, sharded in-memory state, chat rooms. Deep dive in [Chapter 4](#sd-replication-sharding).

> **Boundary check:** every algorithm decides **where**, none decides **how much**. If the whole pool is overloaded, the cleverest algorithm just spreads the pain evenly. Shedding load is a different job ([Chapter 8](#sd-resilience/h-load-shedding-and-admission-control)).

**Edge cases and exceptions:**

- **Least connections floods the newcomer.** A server that has just started has zero connections, so every new connection goes to it at once, while its caches are cold. Pair least connections with slow start.
- **Many balancers, many counts.** Front Door and Application Gateway run as many instances, each counting only its own connections. "Least connections" is least **as this instance sees it**, which is approximate.
- **Mobile carrier NAT.** Thousands of phones can share one public IP. IP hash sends all of them to one server; it's not "one user per IP" on mobile networks.

> **Mini-challenge:** PulseStream's internal ranking service has only **two** instances, and ten YARP instances call it, all using power of two choices. Ishaan asks why one ranking instance is sometimes at 90% CPU while the other idles. What has the algorithm turned into, and what would you change?

<details><summary>Answer</summary>

With two healthy backends, "pick two at random" always picks both, so it becomes "always pick the less loaded", the very algorithm that herds. Each YARP instance sees only its own in-flight counts, so they all lean the same way at the same moment. Add a third instance (which also gives you N+1), or use round robin for such a tiny pool.

</details>

**When to use which:**

| Algorithm | Best for | Avoid when | PulseStream use |
|---|---|---|---|
| Round robin | Identical servers, short similar requests | Long-lived connections; mixed server sizes | Stateless REST API behind an L7 balancer |
| Weighted round robin | Mixed sizes; canary percentages | Load per request varies a lot | Canary: 5% to the new build |
| Least connections | WebSockets, streaming, long polling | Very short requests where counts are always ~0 | Live-comment socket servers |
| Least response time | Servers with uneven performance | Small server counts (herding) | Mixed VM generations during a migration |
| IP hash | Cheap stickiness without cookies | Big NATs; frequent scaling | Rarely: prefer making servers stateless ([Chapter 3](#sd-scaling)) |
| Random / power of two | Many balancers, many servers, need simplicity | Very few servers (plain random) | Default for internal service-to-service calls in YARP |
| Consistent hashing | Key affinity: caches, shards, rooms | You just want even spreading | Routing a live stream's chat room to one hub server |

### The long-lived connection problem (PulseStream's month 8)

Round robin and even least connections only decide where a connection goes **when it opens**. A WebSocket lives for hours. So:

**The everyday analogy:** a restaurant host seats diners evenly as they arrive. That works when people eat in 30 minutes. When some diners stay for three hours, the tables seated first stay full all evening, however fair the host was at the door.

- After a **rolling restart**, the last server restarted dumps all its sockets onto the others, and the earliest restarted servers end up overloaded.
- When autoscaling **adds** a server, it starts with **zero** sockets and gets only new ones. The old servers stay hot.

Here's the month-8 rolling restart, step by step:

```mermaid
sequenceDiagram
  participant LB as Round-robin balancer
  participant A1 as app-1
  participant A2 as app-2
  participant A3 as app-3
  Note over A1,A3: Before the deploy, sockets are spread evenly
  A1->>LB: app-1 restarts, its 1,800 sockets reconnect
  LB->>A2: some of them
  LB->>A3: the rest
  A2->>LB: app-2 restarts, its 2,700 sockets reconnect
  LB->>A1: some of them
  LB->>A3: the rest
  A3->>LB: app-3 restarts, every socket it held reconnects
  LB->>A1: some of them
  LB->>A2: the rest
  Note over A1,A3: app-1 3,900, app-2 1,500, app-3 100, and nothing rebalances
```

**Fixes, in order of preference:**

1. **Let a managed service hold the sockets** (Azure Web PubSub or SignalR Service, [Chapter 1](#sd-networking)). Your app servers handle short HTTP calls, and the imbalance problem becomes the service's problem.
2. Use **least connections** for socket traffic.
3. Give connections a **maximum age** with **jitter**: after 30–60 minutes (randomised), the server politely asks the client to reconnect, so load slowly rebalances.
4. **Drain gently** on deploys: stop accepting new sockets, then close existing ones over a few minutes rather than all at once, so you avoid a reconnect stampede.
5. Clients reconnect with **exponential backoff and jitter** ([Chapter 8](#sd-resilience)) so a mass disconnect doesn't become a synchronised mass reconnect.

> **Boundary check:** a maximum connection age rebalances slowly, over one connection lifetime, and every reconnect costs a TLS handshake, re-authentication and resubscription. Messages sent during the gap are lost unless the client can resume from a sequence number. Rebalancing is a trade, not a free lunch.

**Edge cases and exceptions:**

- **Scale-out doesn't help sockets.** A new instance gets only **new** connections, so autoscaling a socket tier under load barely moves the hot servers. Scale on connection count early, or let the managed service scale.
- **Silent sockets die.** Mobile networks and L4 balancers drop idle flows. Ping every 20 to 30 seconds (below any idle timeout in the path), and treat a missed pong as a disconnect.

> **Mini-challenge:** after the month-8 deploy, app-1 holds 3,900 sockets, app-2 1,500 and app-3 100. Sid ships a maximum connection age of 45 minutes with up to 15 minutes of random jitter, and switches new connections to least connections. Roughly how long until the three are close to even, and why does the jitter matter?

<details><summary>Answer</summary>

About one maximum lifetime: within 45 to 60 minutes almost every socket has reconnected once, and least connections steered each reconnect to the emptiest server. Without jitter, all 3,900 sockets opened in the same minute would expire in the same minute, reconnect together, and recreate the stampede you were trying to fix.

</details>

### Health checks, draining and slow start

**In plain English:** a balancer is only as good as its knowledge of which servers are fit to work. Health checks are how it finds out; draining and slow start are how it adds and removes servers without hurting anyone.

**The everyday analogy:** a hospital ward. **Active** checks are the nurse doing rounds every few minutes, whether or not anyone called. **Passive** checks are noticing that one patient keeps pressing the call button. Draining is not admitting new patients to a ward that's closing while those already there finish treatment. Where the analogy breaks: a nurse can tell "tired" from "critical". A probe gets one status code, and only for the path it checks.

**Active health checks.** The balancer sends a **probe** to every server every few seconds (`GET /health/ready`). After N failures in a row the server is marked **unhealthy** and gets no new traffic; after M successes it's healthy again.

**Passive health checks.** The balancer watches **real traffic**: if a server returns too many errors or connection failures, it's ejected for a while (called "outlier detection" in service meshes).

**Liveness vs readiness:**

| | Liveness ("am I alive?") | Readiness ("should I get traffic?") |
|---|---|---|
| Checks | The process isn't stuck | The process can do useful work: warmed up, dependencies reachable |
| On failure | Restart the process | Stop sending traffic; don't restart |
| Used by | Container platforms (Kubernetes, Container Apps) | Load balancers, Front Door, App Service health check |

> **Watch out!** Don't make the readiness check **depend on a shared dependency** like the database. If the database blips, **every** server fails its check at once, the balancer removes them all, and a 10-second database hiccup becomes a total outage. Check what's **local** to the server (it's started, its caches are warm, its thread pool isn't starved), and let request-level timeouts and circuit breakers ([Chapter 8](#sd-resilience)) handle dependencies. Many balancers have a "fail open" rule: if **all** servers look unhealthy, send traffic anyway.

> 🔗 **Deep dive:** How each Azure service probes, and how their probes differ, is in [Azure Infrastructure · Ch 5 · Global and regional load balancing — Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors).

**Connection draining (deregistration delay).** When a server is being removed (a deploy, scale-in), the balancer stops sending it **new** requests but lets **in-flight** requests finish, for up to a configured time (say 30 seconds). Without draining, every deploy drops a few requests mid-flight.

**Slow start.** A freshly started server has cold caches and an unwarmed runtime. Slow start ramps its share of traffic from a trickle up to normal over a minute or two, instead of hitting it with a full share immediately.

Put together, one backend's life as the balancer sees it:

```mermaid
stateDiagram-v2
  state "Slow start" as SlowStart
  [*] --> SlowStart: starts and passes readiness
  SlowStart --> Healthy: share ramps up over a minute or two
  Healthy --> Unhealthy: N failed probes in a row
  Unhealthy --> Healthy: M successful probes in a row
  Healthy --> Ejected: too many errors in real traffic
  Ejected --> Healthy: after the ejection period
  Healthy --> Draining: deploy or scale-in
  Draining --> [*]: in-flight requests finish or the drain time runs out
```

#### How long does a dead server keep getting traffic?

Take the Application Gateway probe later in this chapter: every 10 seconds, a 5-second timeout, unhealthy after 3 failures. A server that dies just after a successful probe is caught after about 3 × 10 = 30 seconds, plus up to one timeout. At 200 requests a second shared by three servers, the dead one is still offered about 67 a second, so roughly **2,000 requests fail** before probes alone remove it (illustrative). Passive checks, or a client that retries a failed idempotent request on another server, close most of that gap.

> **Boundary check:** a health check proves the **probe path** works, nothing more. A server can answer `/health/ready` with 200 while `/api/checkout` fails on a broken config value. Probes find dead and stuck servers; only per-endpoint error metrics and passive checks find the half-broken ones.

**Edge cases and exceptions:**

- **Probe storms.** Front Door probes each origin from many edge locations, so a 30-second interval can still mean many probes a second hitting your origin (check the current guidance). Keep the probe endpoint cheap and stop it touching the database.
- **Drains shorter than the work.** A 30-second drain cuts a 4-minute upload or an hour-long socket. Move long work off the request path, or give those pools a longer drain.

> **Mini-challenge:** in month 9, one in three API calls failed with a TLS error for nine hours. Why one in three, not all? And if Application Gateway had been re-encrypting to the servers and checking their certificates, what would users have seen instead?

<details><summary>Answer</summary>

Round robin across three VMs: only app-2's certificate had expired, so every third request hit it. With re-encryption, Application Gateway's HTTPS probe to app-2 would have failed the TLS handshake, marked it unhealthy and sent everything to app-1 and app-3. Users would have seen nothing; the on-call engineer would have seen an unhealthy backend alert at 00:01 instead of a flood of complaints at 9 a.m.

</details>

### Session persistence ("sticky sessions")

Some balancers can pin a user to one server, using a cookie (L7) or an IP hash (L4). It's tempting when the server keeps a user's session **in memory**. [Chapter 3](#sd-scaling) explains why that hurts (uneven load, lost sessions on restart, and autoscaling that doesn't help). The short version: **make servers stateless** and turn stickiness off.

### TLS at the balancer: termination, passthrough, re-encryption

**In plain English:** encryption has to end somewhere for anyone to read the request. The three modes are just three answers to "where does the balancer open the envelope, and does it seal a new one before passing it on?"

**The everyday analogy:** a company mailroom. **Termination** opens every letter and walks it to the right desk unsealed. **Passthrough** never opens anything; it reads only the building and floor on the outside. **Re-encryption** opens, reads, then puts the letter in a fresh sealed internal envelope for the desk.

| Mode | What happens | Pros | Cons | Use when |
|---|---|---|---|---|
| **Termination (offload)** | Balancer decrypts; plain HTTP to servers | L7 routing, WAF, one place for certificates, less CPU on servers | Traffic inside your network is unencrypted | Almost never alone today; at most inside a strictly private network |
| **Passthrough** | Balancer forwards encrypted bytes (L4) | End-to-end encryption; servers hold the keys | No L7 features at the balancer; certificates on every server | Non-HTTP protocols, strict "only the app sees plaintext" requirements |
| **Re-encryption (end-to-end TLS)** | Balancer decrypts, inspects, **re-encrypts** to servers | L7 features **and** encryption on every hop | Double TLS work; two sets of certificates | **The modern default** (zero trust: encrypt every hop) |

Where the traffic is encrypted in each mode:

```mermaid
flowchart TB
  subgraph TERM["Termination"]
    direction LR
    C1["Client"] -->|"TLS"| B1["Balancer decrypts"] -->|"plain HTTP"| S1["Server"]
  end
  subgraph PASS["Passthrough"]
    direction LR
    C2["Client"] -->|"TLS"| B2["L4 balancer forwards the bytes"] -->|"same TLS session"| S2["Server decrypts"]
  end
  subgraph REENC["Re-encryption"]
    direction LR
    C3["Client"] -->|"TLS"| B3["Balancer decrypts and inspects"] -->|"new TLS session"| S3["Server"]
  end
```

**Certificate management** is where outages hide (PulseStream's month 9). Rules:

- Keep certificates in **Key Vault** and let the balancer (Front Door, Application Gateway) pull them **automatically**; use **managed certificates** where available so renewal is automatic.
- Alert on **days to expiry** for every certificate, including internal ones.
- Never hand-install certificates on individual servers.

**Edge cases and exceptions:**

- **Name mismatches.** In re-encryption, the balancer checks the server's certificate against the host name it uses for the backend. A certificate for `api.pulsestream.com` on a backend addressed as `10.1.2.4` fails, and the backend shows as unhealthy. This is the most common "502 after enabling end-to-end TLS".
- **Renewal isn't instant.** Application Gateway picks up a renewed certificate from Key Vault on a polling schedule (every few hours; check the current docs), so renew well before expiry, not on the day.
- **Managed certificates have limits.** Front Door's managed certificates don't cover every case (wildcard domains, for example, need your own certificate; check the current docs). Those few custom certificates are exactly the ones to alert on.

### Who balances the balancer?

A single load balancer box is itself a single point of failure. The answers:

- **Active-passive pair** with a floating IP (classic on-premises): one handles traffic, the other takes over the IP if it dies.
- **Active-active with DNS or anycast**: several balancer instances all serve; routing or DNS spreads clients among them.
- **Managed, zone-redundant services** (Azure Load Balancer Standard, Application Gateway v2, Front Door): the provider runs a distributed fleet behind one address, spread across availability zones. This is why you rarely think about it on Azure, but **choose the zone-redundant option** explicitly where it's a choice.

> **Boundary check:** a managed, zone-redundant balancer removes the **box** as a single point of failure, not the **configuration**. One bad WAF rule or routing change is deployed to every instance at once. And zone-redundant isn't region-redundant: if the region is unavailable, so is the regional balancer ([Chapter 11](#sd-multi-region)).

### Global vs regional load balancing

| Layer | Decides | Azure |
|---|---|---|
| **Global** | Which **region** (Central India, West Europe, East US) | Front Door (HTTP), Traffic Manager (DNS), cross-region Load Balancer (L4) |
| **Regional** | Which **instance or zone** inside a region | Application Gateway, Load Balancer, Container Apps and App Service built-in balancing, AKS ingress |
| **In-process / client-side** | Which **instance** of a downstream service | YARP, gRPC client-side balancing, service mesh sidecars, Dapr |

### Gateways, meshes and BFFs

| | Load balancer | API gateway | Service mesh |
|---|---|---|---|
| Sits | At the edge or in front of a pool | At the edge of your APIs | Next to every service (sidecar or node proxy) |
| Main job | Spread traffic, health | **Policy**: auth, rate limits, quotas, transformation, aggregation, versioning, developer portal | Service-to-service: mTLS, retries, timeouts, traffic splitting, telemetry |
| Traffic | North-south (clients → you) | North-south | East-west (service → service) |
| Azure | Load Balancer, Application Gateway, Front Door | API Management | Istio-based service mesh add-on for AKS; Dapr |

**Backend for Frontend (BFF):** one thin backend **per client experience** (mobile app, web app, partner API), owned by that client's team, which aggregates and shapes calls for exactly that screen. The mobile home screen makes **one** call to the mobile BFF instead of nine calls to nine services. The full SwiftBite story of gateways, BFFs and APIM policies is in [Services Ch 7](#services-gateways); this chapter stays on the balancing side.

## Trade-offs and alternatives

### L4 vs L7

| | L4 | L7 |
|---|---|---|
| **Why** | Raw speed, any protocol, simplicity | Smart routing, security features, request-level balancing |
| **When to use** | Databases, MQTT, game servers, internal TCP, in front of an L7 tier | All public HTTP; gRPC and HTTP/2 between services |
| **When NOT to use** | When you need path routing, WAF or request-level spread | Non-HTTP protocols; ultra-low-latency paths where every microsecond counts |
| **Advantages** | Millions of connections, tiny overhead | Path/host routing, WAF, rewrites, retries, header-based canaries |
| **Disadvantages** | Blind to requests; connection-level imbalance with HTTP/2 | More CPU, more cost, TLS work |
| **Hidden costs** | Debugging "why is server 3 hot?" with no request visibility | Certificate management; per-request pricing at high volume |

> **Mini-challenge:** the feed service calls the ranking service over gRPC, about 3,000 calls a second, through an internal Azure Load Balancer in front of four ranking instances. Gauri sees one instance at 85% CPU and three at 10%. Nothing is broken. What's happening, and which two fixes would you consider?

<details><summary>Answer</summary>

gRPC uses long-lived HTTP/2 connections, and each feed instance multiplexes its calls down one connection. The L4 balancer balanced the **connections** once, and most of the busy ones happened to land on one instance. Fix with request-level balancing: an L7 proxy that speaks HTTP/2 (YARP, a mesh sidecar or the platform's ingress), or gRPC client-side balancing across the instance addresses.

</details>

### Algorithm choice

| | Round robin | Least connections | Power of two choices | Consistent hashing |
|---|---|---|---|---|
| **Why** | Simplest even spread | Tracks real busyness | Near-optimal, cheap, no herding | Key affinity with minimal reshuffling |
| **When NOT to use** | Long-lived or uneven work | Many independent balancers with stale counts | Two servers (degenerates) | When affinity isn't needed |
| **Hidden costs** | Silent imbalance with sockets | Needs accurate, shared counts | Needs a load signal per server | Hot keys still overload one owner ([Chapter 4](#sd-replication-sharding)) |

### TLS mode

**How to choose:** re-encrypt (end-to-end TLS) by default; passthrough when the balancer must not see plaintext or the protocol isn't HTTP; termination only inside a tightly controlled private segment, and even then prefer re-encryption.

### Sticky sessions

| | Sticky | Stateless |
|---|---|---|
| **Why** | Lets in-memory sessions work unchanged | Any server can serve anyone |
| **Disadvantages** | Uneven load, lost sessions on restart, autoscaling helps slowly | Session state must live elsewhere (Redis, token) |
| **Hidden costs** | Blocks blue-green and fast scale-in | One more dependency (the session store) |

**How to choose:** stateless, always, for HTTP APIs. Use affinity only for genuinely stateful connections, and then preferably via a managed service.

## The Azure blueprint and code

PulseStream's month-10 layout at 10,000 users:

```mermaid
flowchart TB
  U["Users"] --> FD["Front Door Premium<br/>global L7, WAF, TLS"]
  FD -->|"Private Link"| AGW["Application Gateway v2<br/>regional L7, zone-redundant<br/>path routing, end-to-end TLS"]
  AGW -->|"/api/*"| API["API pool<br/>3+ instances across zones"]
  AGW -->|"/live/negotiate"| LIVE["Live service<br/>issues Web PubSub tokens"]
  LIVE -.->|"clients connect directly"| WPS["Azure Web PubSub<br/>holds the sockets"]
  API --> ILB["Internal Load Balancer<br/>L4, zone-redundant"]
  ILB --> PG["Database proxies and<br/>internal TCP services"]
  KV["Key Vault<br/>certificates"] -.-> FD
  KV -.-> AGW
```

### Azure Load Balancer (Standard): L4

- **Public or internal** frontends; **zone-redundant** frontends spread across availability zones.
- **Health probes**: TCP, HTTP or HTTPS, with interval and threshold. HTTP probes check a path, which is better than "the port is open".
- **Distribution**: a **five-tuple hash** (source IP, source port, destination IP, destination port, protocol) by default, so each **connection** sticks to one backend; optional source-IP affinity (2- or 3-tuple).
- **HA ports** (internal Standard LB): balance all ports and protocols at once, typically for network virtual appliances.
- **Outbound rules / NAT Gateway**: control and scale outbound connections (prefer **NAT Gateway** for predictable outbound IPs and to avoid running out of source ports).
- **Cross-region (global) Load Balancer**: one global L4 frontend over regional load balancers, for non-HTTP global failover.

**Edge cases and exceptions:**

- **Probes come from a platform address.** Azure Load Balancer's probes come from `168.63.129.16` (the `AzureLoadBalancer` service tag). A network security group that blocks it marks every backend unhealthy, and the pool goes dark.
- **No hairpin.** A backend in an internal load balancer's pool that calls the balancer's own frontend can fail when the flow is sent back to itself (check the current docs). Call the service directly, or put callers and backends in different pools.

```bicep
// Shape only — check the API version and property names for your deployment.
resource lb 'Microsoft.Network/loadBalancers@2024-05-01' = {
  name: 'ilb-pulsestream-data'
  location: location
  sku: { name: 'Standard' }
  properties: {
    frontendIPConfigurations: [ {
      name: 'fe'
      zones: [ '1', '2', '3' ]                               // zone-redundant frontend
      properties: { subnet: { id: dataSubnetId }, privateIPAllocationMethod: 'Dynamic' }
    } ]
    backendAddressPools: [ { name: 'pgbouncers' } ]
    probes: [ {
      name: 'ready'
      properties: { protocol: 'Http', port: 8080, requestPath: '/ready', intervalInSeconds: 5, probeThreshold: 2 }
    } ]
    loadBalancingRules: [ {
      name: 'pg'
      properties: {
        frontendIPConfiguration: { id: resourceId('Microsoft.Network/loadBalancers/frontendIPConfigurations', 'ilb-pulsestream-data', 'fe') }
        backendAddressPool: { id: resourceId('Microsoft.Network/loadBalancers/backendAddressPools', 'ilb-pulsestream-data', 'pgbouncers') }
        probe: { id: resourceId('Microsoft.Network/loadBalancers/probes', 'ilb-pulsestream-data', 'ready') }
        protocol: 'Tcp'
        frontendPort: 6432
        backendPort: 6432
        idleTimeoutInMinutes: 30
        enableTcpReset: true                                 // tell clients when an idle flow is dropped
        loadDistribution: 'Default'                          // five-tuple hash
      }
    } ]
  }
}
```

### Application Gateway v2: regional L7

- **Path-based and multi-site routing** (`/api/*` to one pool, `/live/*` to another; `api.` vs `partners.` hosts).
- **WAF v2** with managed rule sets and custom rules.
- **Autoscaling** and **zone redundancy** (set minimum instances for predictable warm capacity).
- **End-to-end TLS** with certificates from **Key Vault** (renewal picked up automatically).
- **Health probes** (custom path, status codes, host header), **connection draining**, header rewrites, optional cookie-based affinity (keep it **off** for stateless APIs).
- **Application Gateway for Containers**: the newer L7 balancer built for AKS, driven by the Kubernetes Gateway API, with traffic splitting for canaries.

```bash
# Custom health probe on the API pool: readiness, not liveness; 200-399 is healthy
az network application-gateway probe create -g rg-app --gateway-name agw-pulsestream \
  -n api-ready --protocol Https --host-name-from-http-settings true \
  --path /health/ready --interval 10 --timeout 5 --threshold 3 --match-status-codes 200-399

# Turn connection draining on for the backend settings used by the API pool
az network application-gateway http-settings update -g rg-app --gateway-name agw-pulsestream \
  -n api-https --connection-draining-timeout 30 --cookie-based-affinity Disabled
```

### Which Azure load balancer?

```mermaid
flowchart TB
  Q1{"Is it HTTP or HTTPS?"}
  Q1 -->|"no: TCP or UDP"| Q2{"Global or one region?"}
  Q2 -->|"one region"| LB["Azure Load Balancer Standard"]
  Q2 -->|"global"| XLB["Cross-region Load Balancer<br/>or Traffic Manager"]
  Q1 -->|"yes"| Q3{"Public entry for users worldwide?"}
  Q3 -->|"yes"| FD["Front Door Standard or Premium"]
  Q3 -->|"no, regional or internal"| Q4{"Running on AKS?"}
  Q4 -->|"yes"| AGC["Application Gateway for Containers"]
  Q4 -->|"no"| AGW["Application Gateway v2"]
  FD --> Q5{"Need API policies: keys, quotas, JWT, versions?"}
  Q5 -->|"yes"| APIM["Add API Management behind it"]
```

| Service | Layer | Scope | Pick it for |
|---|---|---|---|
| **Front Door Standard/Premium** | L7 | Global | Every public HTTP entry: global edge, WAF, caching, regional failover |
| **Traffic Manager** | DNS | Global | Non-HTTP or DNS-level routing across regions |
| **Cross-region Load Balancer** | L4 | Global | Global TCP/UDP with a single static anycast IP |
| **Application Gateway v2** | L7 | Regional | Regional WAF, path routing, private APIs behind Front Door |
| **Application Gateway for Containers** | L7 | Regional (AKS) | Kubernetes ingress with Gateway API and traffic splitting |
| **Azure Load Balancer Standard** | L4 | Regional | VMs and VM scale sets, internal TCP services, very high throughput |
| **API Management** | L7 policy | Regional or multi-region | API keys, quotas, JWT validation, versioning, developer portal ([Services Ch 7](#services-gateways)) |
| **Built-in balancing** in App Service, Container Apps, AKS Services | L4/L7 | Inside the platform | You often need nothing else inside one app |

### Code: the algorithms in C#

**Smooth weighted round robin.** Plain English: add each server's weight to its current score; pick the highest; subtract the total weight from the winner.

```csharp
// Shape only — not thread-safe; wrap with a lock or use per-thread instances in real code.
public sealed class SmoothWeightedRoundRobin(IReadOnlyList<(string Server, int Weight)> servers)
{
    private readonly int[] _current = new int[servers.Count];
    private readonly int _total = servers.Sum(s => s.Weight);

    public string Next()
    {
        var best = 0;
        for (var i = 0; i < servers.Count; i++)
        {
            _current[i] += servers[i].Weight;
            if (_current[i] > _current[best]) best = i;
        }
        _current[best] -= _total;
        return servers[best].Server;
    }
}
// Weights A=5, B=1, C=1 → A A B A C A A (spread out, not clumped).
```

**Least connections.** Plain English: pick the healthy server with the fewest active connections relative to its weight; count up on open, down on close.

```csharp
public sealed class LeastConnections(IReadOnlyList<Backend> backends)
{
    public Lease Acquire()
    {
        var pick = backends.Where(b => b.Healthy)
                           .MinBy(b => (double)Volatile.Read(ref b.Active) / b.Weight)
                   ?? throw new InvalidOperationException("No healthy backend");
        Interlocked.Increment(ref pick.Active);
        return new Lease(pick);                                  // Dispose() decrements
    }

    public sealed class Lease(Backend b) : IDisposable
    {
        public Backend Backend => b;
        public void Dispose() => Interlocked.Decrement(ref b.Active);
    }
}

public sealed class Backend(string address, int weight = 1)
{
    public string Address { get; } = address;
    public int Weight { get; } = weight;
    public int Active;                                          // field so Interlocked can use it
    public volatile bool Healthy = true;
}
```

**Power of two choices.** Plain English: pick two different healthy servers at random; return the one with fewer active requests.

```csharp
public static Backend PowerOfTwo(IReadOnlyList<Backend> backends)
{
    var healthy = backends.Where(b => b.Healthy).ToArray();
    if (healthy.Length == 0) throw new InvalidOperationException("No healthy backend");
    if (healthy.Length == 1) return healthy[0];

    var i = Random.Shared.Next(healthy.Length);
    var j = Random.Shared.Next(healthy.Length - 1);
    if (j >= i) j++;                                            // ensure two different servers
    return Volatile.Read(ref healthy[i].Active) <= Volatile.Read(ref healthy[j].Active) ? healthy[i] : healthy[j];
}
```

### Code: YARP as a reverse proxy with health checks

YARP ("Yet Another Reverse Proxy") is Microsoft's .NET reverse-proxy library. PulseStream uses it inside the **mobile BFF** to call internal services with request-level balancing and health checks.

```json
{
  "ReverseProxy": {
    "Routes": {
      "feed": { "ClusterId": "feed", "Match": { "Path": "/feed/{**rest}" } }
    },
    "Clusters": {
      "feed": {
        "LoadBalancingPolicy": "PowerOfTwoChoices",
        "SessionAffinity": { "Enabled": false },
        "HealthCheck": {
          "Active": {
            "Enabled": "true",
            "Interval": "00:00:05",
            "Timeout": "00:00:02",
            "Policy": "ConsecutiveFailures",
            "Path": "/health/ready"
          },
          "Passive": {
            "Enabled": "true",
            "Policy": "TransportFailureRate",
            "ReactivationPeriod": "00:00:30"
          }
        },
        "HttpRequest": { "Version": "2", "VersionPolicy": "RequestVersionOrLower" },
        "Destinations": {
          "feed-1": { "Address": "https://feed-1.internal.pulsestream.com/" },
          "feed-2": { "Address": "https://feed-2.internal.pulsestream.com/" },
          "feed-3": { "Address": "https://feed-3.internal.pulsestream.com/" }
        }
      }
    }
  }
}
```

```csharp
// Shape only — check names against the YARP version you install.
builder.Services.AddReverseProxy()
       .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));

var app = builder.Build();
app.MapReverseProxy(proxy =>
{
    proxy.UseSessionAffinity();
    proxy.UseLoadBalancing();
    proxy.UsePassiveHealthChecks();       // needed for the Passive health check policy to see real failures
});
```

Other YARP policies include `RoundRobin`, `LeastRequests`, `Random` and `FirstAlphabetical` (useful for active-passive). On Container Apps or AKS you usually point YARP at **one** service name and let the platform balance; the per-destination list above is for when you balance yourself.

### Code: readiness that doesn't take everyone down

```csharp
// Shape only. Liveness = "process is running". Readiness = "this instance can serve" (local checks only).
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddCheck<WarmupHealthCheck>("warmup", tags: ["ready"])           // caches primed, startup work done
    .AddCheck<ThreadPoolHealthCheck>("threadpool", tags: ["ready"]);  // not starved

app.MapHealthChecks("/health/live",  new() { Predicate = r => r.Tags.Contains("live") });
app.MapHealthChecks("/health/ready", new() { Predicate = r => r.Tags.Contains("ready") });
// Deliberately NOT checking the shared database here: a DB blip must not eject every instance at once.
```

### Production guardrails

- [ ] **No single instance** of anything on the request path: at least **2–3 instances across availability zones**, and zone-redundant balancers.
- [ ] Readiness probes check **local** health only; a shared-dependency failure can't eject every instance.
- [ ] **Connection draining** is on (30–60 s), so deploys and scale-in don't drop in-flight requests.
- [ ] Long-lived connections use **least connections**, a **max connection age with jitter**, and clients that **reconnect with backoff and jitter**; ideally a managed socket service holds them.
- [ ] **Sticky sessions are off** for HTTP APIs (App Service "ARR affinity" off, App Gateway cookie affinity off).
- [ ] **End-to-end TLS**; certificates live in **Key Vault** with auto-renewal; expiry alerts at 30 and 7 days.
- [ ] HTTP/2 and gRPC traffic is balanced at **L7** or client-side, not by an L4 hash.
- [ ] Health probes **don't count** as user traffic in your metrics, and have their own timeouts shorter than the probe interval.
- [ ] You alert on **per-instance** request rate and CPU skew, not just averages; an average hides one hot server.
- [ ] Outbound connections from many instances go through a **NAT Gateway** to avoid source-port exhaustion.

## Back-of-the-envelope

**1. How many app instances for 10,000 users?**

```text
Peak concurrent users = 10% of 10,000   = about 1,000
Requests per user/min = about 12
  (feed scrolls, likes, profile views)
Peak RPS              = 1,000 x 12 / 60 = 200 req/s
One instance handles  = about 150 req/s at 60% CPU
  (measure with a load test!)
Instances needed      = ceil(200 / 150) = 2
Add N+1 for a zone failure and for deploys
  -> 3 instances across 3 zones
```

**2. How many WebSocket connections per socket server?** Memory is usually the first limit.

```text
Memory per idle socket (buffers + app state):
  tens of KB in a typical .NET app (measure yours)
Say 50 KB x 40,000 sockets = about 2 GB, just for sockets
CPU depends on messages per second, not idle sockets
A 5,500-viewer stream, 10 comments/s fanned out to all:
  outbound messages/s = 10 x 5,500 = 55,000 msg/s
  <- fan-out, not connections, is the real load
```

That last line is why PulseStream moved sockets to **Web PubSub**: fan-out at that rate is exactly what a managed service is built for.

**3. Imbalance cost.** With 3 servers and the month-8 split of 3,900 / 1,500 / 100 sockets, the busiest server carried **2.1×** its fair share. To stay under 70% CPU on the hottest server you'd need roughly 2.1× the capacity you actually need. Balancing well is literally a capacity multiplier.

## Production war stories

**1. The rolling restart that piled everything on app-1 (PulseStream, month 8).** Covered above. The fix: sockets moved to Web PubSub; app servers handle only short HTTP requests; deploys drain over 60 seconds; clients reconnect with jitter.

**2. The health check that killed the fleet (PulseStream, month 11).** Sid made the readiness check also run `SELECT 1` against the database "to be safe". During a 12-second managed-database failover, **every** API instance failed its readiness check, Application Gateway marked **all** backends unhealthy and returned 502 to everyone, and the outage lasted 70 seconds instead of 12. Readiness went back to local-only checks; database blips are now absorbed by retries with backoff and a circuit breaker ([Chapter 8](#sd-resilience)).

The same incident as a sequence:

```mermaid
sequenceDiagram
  participant AGW as Application Gateway
  participant API as Every API instance
  participant DB as Managed database
  Note over DB: A 12-second managed failover begins
  AGW->>API: GET /health/ready
  API->>DB: SELECT 1
  DB--xAPI: No answer during the failover
  API-->>AGW: Unhealthy
  Note over AGW: Every backend is unhealthy, 502 for everyone
  Note over DB: Failover finishes after 12 seconds
  AGW->>API: Keeps probing, needs several successes in a row
  API-->>AGW: Healthy again
  Note over AGW,DB: The outage lasts 70 seconds instead of 12
```

**3. The certificate nobody owned (PulseStream, month 9).** One VM's hand-installed certificate expired; one in three calls failed for nine hours. Certificates moved into Key Vault, TLS terminated and re-encrypted at Application Gateway with auto-renewing certificates, and an Azure Monitor alert now fires 30 days before any expiry. This class of outage is famously common across the industry, including at very large companies: expired certificates are a classic, entirely preventable cause of downtime.

## Interview corner

**Q: L4 vs L7 load balancing?**
L4 balances connections using IPs and ports, without reading the content: fast, protocol-agnostic. L7 reads HTTP and balances requests, routing by path, host or headers, with WAF and TLS features. → [Tier 1](#sd-interview-tier1)

**Q: Which algorithm for WebSockets?**
Least connections, plus max connection age with jitter and gentle draining, or better, a managed socket service so app servers stay stateless. Explain why round robin fails for long-lived connections.

**Q: Why is "power of two choices" so good?**
Checking two random servers and picking the less loaded one gets most of the benefit of checking all of them, at constant cost and without herding. → [Tier 2](#sd-interview-tier2)

**Q: What should a readiness probe check?**
Local readiness only. A shared dependency in the probe turns a dependency blip into a fleet-wide outage.

**Q: Who load-balances the load balancer?**
Managed, zone-redundant services (a distributed fleet behind one address), active-active with anycast or DNS, or active-passive pairs with a floating IP.

## Check your understanding

1. Three servers run at 75% CPU each at peak. One fails. What happens next?

<details><summary>Answer</summary>

The other two need about 112% each, so they slow down, time out, perhaps fail their own probes, and the "redundant" pool collapses. Size the pool so N − 1 servers can carry the peak.

</details>

2. Why does an L4 balancer leave one gRPC server hot while others idle?

<details><summary>Answer</summary>

It balances connections, and gRPC multiplexes many requests over one long-lived HTTP/2 connection. Use an L7 balancer or client-side balancing so requests are spread.

</details>

3. A brand-new instance joins a least-connections pool during a live stream. What goes wrong without slow start?

<details><summary>Answer</summary>

It has zero connections, so it wins every new connection at once, while its caches and runtime are cold. Slow start ramps its share up over a minute or two.

</details>

4. Should `/health/ready` check the database? What's the alternative?

<details><summary>Answer</summary>

No. A database blip would fail every instance at once and empty the pool (month 11). Check local readiness, and let timeouts, retries and circuit breakers handle the database.

</details>

5. Termination, passthrough or re-encryption for the public API behind Application Gateway?

<details><summary>Answer</summary>

Re-encryption: the gateway needs to read requests for routing and WAF, and every hop stays encrypted. Passthrough only if the gateway must never see plaintext or the protocol isn't HTTP.

</details>

## Key takeaways

- **Never have one** of anything the user waits on. A load balancer plus at least three instances across zones is the starting point.
- **L4** spreads connections and works for any protocol; **L7** reads requests and enables routing, WAF and request-level spreading. HTTP/2 and gRPC need L7 or client-side balancing.
- **Algorithms matter**: round robin for short, uniform requests; **least connections** for long-lived ones; **power of two choices** as a great default; **consistent hashing** for key affinity.
- **Readiness checks** must be local, or a dependency blip becomes a total outage. Drain connections on every deploy.
- **TLS**: re-encrypt end to end, keep certificates in Key Vault with auto-renewal, alert on expiry.
- On Azure: **Front Door** for global HTTP, **Application Gateway** (or Application Gateway for Containers) for regional L7, **Load Balancer** for L4, **API Management** for API policies.

## Sources

- Michael Mitzenmacher, "The Power of Two Choices in Randomized Load Balancing" (PhD thesis and IEEE TPDS, 2001).
- David Karger et al., "Consistent Hashing and Random Trees" (STOC 1997).
- NGINX documentation: "HTTP Load Balancing" (round robin, least connections, smooth weighted round robin).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly).
- Alex Xu, *System Design Interview*, volumes 1 and 2.
- Google, *Site Reliability Engineering*: "Load Balancing at the Frontend" and "Load Balancing in the Datacenter".
- Microsoft Learn: "What is Azure Load Balancer?", "Azure Load Balancer distribution modes", "Cross-region load balancer", "What is Azure Application Gateway v2?", "Application Gateway health monitoring", "What is Application Gateway for Containers?", "Load-balancing options" (Azure Architecture Center), "YARP: load balancing and health checks", "Health checks in ASP.NET Core".
