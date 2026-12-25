---
title: Chapter 2 · Load balancers, proxies and gateways
track: System Design
date: 2026-12-01
summary: Why one server is a single point of failure, how L4 and L7 load balancers decide where each request goes, which balancing algorithm fits which traffic, how health checks and TLS work at the balancer, and which Azure load balancer to pick.
---

It's 19:58 on a Saturday evening. A phone leans against a paint tin, the countdown shows two minutes, and 2,600 people are waiting. In Pune, everybody looks at the number of viewers. Nobody asks how many servers there are. After this page, you'll ask that first. You can also choose how the work is shared, and notice a sick server before your users do.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a load balancer does and why you need more than one server.
- Compare L4 and L7 balancing.
- Choose a balancing algorithm, including for long-lived connections.
- Set up health checks and draining that don't cause an outage.
- Choose between the Azure load balancing services.

## In short

When you have two or more servers, something must decide **which server gets each request**. That part is a load balancer.

- It also notices when a server is sick (not working well) and stops sending it work.
- There are two types. **L4** sees only addresses and ports. It is fast and simple.
- **L7** reads the HTTP request. It can choose a server by path, header or cookie.
- The algorithm (the choosing method) matters more than people think. This is very true for **long-lived connections** (open for a long time), like WebSockets.

This chapter takes PulseStream from 1,000 to 10,000 users, and from one server to many.

> **Related tracks:** [Azure Infrastructure: Ch 5 · Global and regional load balancing](#az-load-balancing); [Azure Services Field Guide: Ch 2 · Core networking, load balancing and hybrid connectivity](#azs-networking); [Kubernetes and AKS: Ch 5 · Ingress, Gateway API and TLS](#k8s-ingress-gateway).

## Words you need

| Word | Simple meaning |
|---|---|
| Load balancer | A part that shares requests between servers |
| Single point of failure | One part that, if it breaks, stops everything |
| Algorithm | A fixed set of steps to make a choice |
| Health check | A test that asks a server "are you working?" |
| Probe | One health check request |
| WebSocket | A connection that stays open and sends data both ways |
| TLS | The encryption used by HTTPS |
| Certificate | A file that proves who a server is |
| Termination | The place where the encryption is opened |
| Draining | Letting running requests finish before a server stops |
| Deploy | Putting a new version of the code on servers |
| Latency | How long one request takes |
| Proxy | A server in the middle that passes requests on |
| Zone | A separate data centre building inside one region |

## The scaling crisis

**Month 6. 4,000 users.**

PulseStream now sits behind Front Door ([Chapter 1](#sd-networking)). But behind Front Door there is still **one** VM in Central India.

**Saturday, 19:58 IST.** Priya is two minutes from a special live stream. It is a live "Drop" of 300 limited-edition hoodies. 2,600 viewers are waiting. Her phone leans against a paint tin, and the countdown on screen shows 00:02:00.

In Pune, Amit has the dashboard open on his laptop and a samosa in his other hand. "Two thousand six hundred," he says. "And all of them want a hoodie." Nobody in the room is looking at the disk graph.

**19:59:40.** The VM's disk becomes full.

- The video-processing job that Amit wrote creates temporary files and never deletes them.
- PostgreSQL cannot write its log.
- The app returns errors.
- Then Azure restarts the machine for planned maintenance. It was planned for that night, and nobody noticed the email.

**20:00 to 20:41.** PulseStream is **completely down**. Priya moves her Drop to another app and tells her followers why. Raju had his card ready to buy a hoodie. He gets an error page.

On Monday, Meera says one sentence: "We will never again have **one** of anything that the user is waiting on."

**Month 7.** Amit moves the database to a managed service (Azure runs it). He puts **three** app VMs behind a load balancer with the default setting, **round robin** (servers take turns). For a week everything works very well.

**Month 8, Sunday, 20:05.** Another live stream: 5,500 viewers, with live comments over WebSockets. At 20:00, Amit releases a small fix. He restarts the VMs one at a time: first app-1, then app-2, then app-3.

This is what happened to the WebSockets:

- When app-1 restarted, its 1,800 sockets (open connections) connected again. The balancer shared them between app-2 and app-3.
- When app-2 restarted, it now had 2,700 sockets. They connected again to app-1 and app-3.
- When app-3 restarted last, **every** socket it held connected again. app-1 and app-2 shared them.

At 20:05: **app-1 holds 3,900 sockets, app-2 holds 1,500, app-3 holds 100.** Round robin shares **new connections** evenly. But WebSockets stay open for hours, so the gap never fixes itself. App-1's CPU stays at 95%. Comments arrive 8 seconds late. App-3 has nothing to do.

**Month 9.** Ritu finds that each VM does its own TLS termination with its own certificate, installed by hand. App-2's certificate **expired at midnight**. One in three API calls fails with a TLS error. Nobody notices until 9 a.m.

You write three problems on the board:

1. **One of anything** is a single point of failure.
2. **"Even" is not the same as "balanced"** when connections last for hours.
3. **TLS, health and routing** are handled by hand on every server.

## The core mechanism in plain English

Three questions lead through this part. What can a load balancer see? How does it choose? And how does it know that a server is well?

### Why a load balancer?

**In plain English:** when you have more than one server, something must stand in front of them. It gives the world one address. It gives each request to a server that can take it. It quietly stops using a broken server. That is all a load balancer is. Everything else is detail about *how* it chooses.

A load balancer is like a **traffic police officer at a junction**. Cars (requests) arrive on one road, and the officer sends each one into one of several lanes (servers). It has four jobs:

1. **Share the load**, so no single server gets too much.
2. **Hide failures**: check each server's health and stop sending traffic to sick ones.
3. **Give you one fixed address** while servers come and go (releases, autoscaling, failures).
4. **Take over shared work**: TLS, compression, request limits, routing rules.

A police officer can *see* the queue in each lane. A load balancer usually cannot. It only knows what its health checks and its own connection counts tell it. That is why the algorithm and the health check matter so much below.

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

"Three servers! So the app is three times as fast?" Rajesh asks.

"No," Amit says. "Just as fast as before. But at 20:00, it's still there."

> **Aha!** A load balancer does not make your servers faster. It helps your **system keep working** when one server is slow, sick or gone. Priya's Drop needed exactly that.

#### Saturday 19:59, replayed with three servers

The same night and the same full disk, but with a balancer in front of app-1, app-2 and app-3 (numbers illustrative):

| Time | What happens |
|---|---|
| 19:59:40 | app-1's disk fills; it starts returning errors |
| 19:59:45 | First failed probe on `/health/ready` |
| 19:59:50 | Second failed probe: app-1 is marked unhealthy and gets no new requests |
| 19:59:50 onwards | app-2 and app-3 do all the work. The Drop starts on time |

A third of the requests see errors for about ten seconds. Before, everyone had errors for 41 minutes. Raju gets his hoodie.

> **Boundary check:** (where this idea stops being true) a load balancer only hides failures that are **different on each server**. Suppose all three run the same bad code, share the same full disk or call the same dead database. Then it shares requests across three broken servers. It also adds no capacity: if one of three fails, the other two each take 50% more.

**Special cases:**

- **N+1 (one spare server) that is not really spare.** Three servers run at 70% CPU. One fails, and the other two would need 105%. Make sure **N − 1** servers can carry the peak. If not, the spare fails exactly when you need it.
- **The time to notice.** Between the first error and the balancer's action, requests still reach the sick server. The shortest possible time is the probe interval × the number of failures needed. Passive health checks (below) make it shorter.

### L4 vs L7: what the balancer can see

**In plain English:** the difference is how much the balancer reads. An L4 balancer reads only the outside of the envelope and passes on the whole connection. An L7 balancer reads each HTTP request, so it can make a new, smarter choice every time.

Networking is described in layers. Two layers matter here:

- **Layer 4 (transport)**: TCP and UDP. The balancer sees the **source and destination IP and port**. It does not open the envelope.
- **Layer 7 (application)**: HTTP. The balancer **reads the request**: method, path, headers, cookies, even the body (content).

Think of a post office that sorts letters.

- An **L4** sorter looks only at the postcode and puts the envelope into a box. It is very fast and never reads your letter.
- An **L7** sorter opens the envelope, reads it and decides: "This is a complaint, send it to the complaints team. This is an order, send it to sales."

But to open the envelope, the L7 sorter must have the key. To read HTTPS, the balancer must do TLS termination. So certificates and unencrypted text now exist in one more place.

| | L4 load balancer | L7 load balancer |
|---|---|---|
| Sees | IPs, ports, protocol | Full HTTP request: path, host, headers, cookies |
| Routes by | A hash (a number made from data) of the connection (5-tuple) or simple rules | Path (`/api/*`), host (`live.pulsestream.com`), header, cookie, weight |
| TLS | Passes encrypted data through (usually) | Ends TLS so it can read the request |
| Speed and cost | Very fast, very cheap per connection, very high volume | More CPU per request; still fast, but more expensive |
| Protocols | Any TCP or UDP: databases, MQTT, game traffic, gRPC as raw TCP | HTTP/1.1, HTTP/2, often WebSocket and gRPC |
| Balances | **Connections** | **Requests** (several requests on one connection can go to different servers) |
| Extras | None, and that is a good thing | WAF (web firewall), rewrites, redirects, compression, login checks, caching |
| Azure example | **Azure Load Balancer** | **Application Gateway**, **Front Door**, **API Management**, YARP |

> **Watch out!** An L4 balancer shares **connections**, not requests. Say one HTTP/2 or gRPC client sends thousands of requests down **one** connection. All of them go to **one** server. For gRPC and HTTP/2 between services, use an L7 balancer (or client-side balancing), so that requests are shared, not connections.

> **Boundary check:** L7 features cost CPU and time on every request. An L7 balancer only understands the protocols it knows. Put a database, MQTT or a game server behind one, and it either cannot route the traffic or treats it as plain TCP without telling you.

**Special cases:**

- **Who is the client?** An L7 proxy opens its own connection to the server. So the server sees the proxy's IP. The real client IP comes in a header such as `X-Forwarded-For`. Anyone can fake this header, so trust only the value that your own proxy added. Azure Load Balancer passes traffic straight through, so it keeps the original IP.
- **Idle (quiet) connections disappear.** L4 balancers drop connections that send nothing. Azure Load Balancer's idle timeout is 4 minutes by default (you can change it; check the current range). So a quiet WebSocket or database connection can be cut, and neither side notices. Send keep-alives (small "still here" messages) more often than the timeout. Turn on TCP reset so clients learn about it.

### Forward proxy vs reverse proxy

"Our NAT Gateway sits between the servers and the internet," Amit says. "So it's a reverse proxy."

"Who does it work for?" Ritu asks.

"For our servers, when they call somebody outside."

"Then they are the clients, and it's a forward proxy. Both kinds sit in the middle. Always ask which side they work for."

**An everyday example:** a personal assistant and a company receptionist.

- Your assistant (forward proxy) makes calls **for you**. The people you call talk to the assistant, not to you.
- A receptionist (reverse proxy) answers calls **for the company**. Callers never know which desk really answered.

| | Forward proxy | Reverse proxy |
|---|---|---|
| Acts for | **Clients** | **Servers** |
| Who knows it is there | The client is set up to use it | The client thinks it is talking to the server |
| Common jobs | Company web filtering, control of outgoing traffic, caching outgoing requests, hiding identity | Load balancing, TLS termination, caching, compression, WAF, routing |
| PulseStream example | Azure Firewall or a NAT Gateway controlling what servers can call **out** to | Front Door, Application Gateway, YARP in front of the APIs |

A load balancer that reads HTTP **is** a reverse proxy with a balancing algorithm. An API gateway **is** a reverse proxy with policies (rules).

### The balancing algorithms

Here is every common algorithm, with the steps in plain English.

**An everyday example:** supermarket checkout counters.

- **Round robin**: a staff member sends each shopper to the next counter in turn.
- **Least connections**: you join the shortest queue.
- **Power of two choices**: you look at two counters and pick the shorter one.
- **Consistent hashing**: you always go to the cashier who knows you.

In the shop, you can see how full each trolley is. A balancer that counts connections cannot tell a quick health check from a 4K video upload.

**1. Round robin.** Take turns.

1. Keep a pointer to the last server used.
2. For each new request or connection, move the pointer to the next server in the list (wrap to the start at the end).
3. Skip servers marked unhealthy.

- Good when servers are the same and requests are short and similar. It cannot see how busy each server really is.

**2. Weighted round robin.** Take turns, but bigger servers get more turns.

1. Give each server a weight (a 16-core server gets 2, an 8-core server gets 1).
2. Give turns in proportion to weight, **spread out** and not in groups. The "smooth" version (used by NGINX) does this:
   1. Add each server's weight to its current score.
   2. Choose the server with the highest score.
   3. Subtract the total of all weights from that server's score.

- For weights A=5, B=1, C=1 this gives `A A B A C A A`, never `A A A A A B C`. It is useful for canary releases (send 5% to the new version) and for servers of different sizes.

Here is that order worked by hand. Each step adds the weights, picks the highest score (the first one if two are equal), and subtracts the total, 7, from the winner:

| Step | Scores after adding weights (A, B, C) | Pick | Scores after subtracting 7 |
|---|---|---|---|
| 1 | 5, 1, 1 | A | −2, 1, 1 |
| 2 | 3, 2, 2 | A | −4, 2, 2 |
| 3 | 1, 3, 3 | B | 1, −4, 3 |
| 4 | 6, −3, 4 | A | −1, −3, 4 |
| 5 | 4, −2, 5 | C | 4, −2, −2 |
| 6 | 9, −1, −1 | A | 2, −1, −1 |
| 7 | 7, 0, 0 | A | 0, 0, 0 |

After seven choices every score is zero again, so the pattern repeats exactly: five As, one B, one C, never grouped together.

**3. Least connections.** Send work to whoever is least busy **right now**.

1. Track the number of active connections per server.
2. Pick the server with the fewest (or the lowest connections ÷ weight).
3. Add one when a connection opens, subtract one when it closes.

- The right default for **long-lived connections** (WebSockets, streaming, long polling). For new connections, it would have fixed most of PulseStream's month-8 problem.

**4. Least response time** (or "least latency").

1. Keep a moving average (an average of recent values) of each server's response time (often together with active connections).
2. Pick the fastest (or the lowest latency × active requests).

- It adjusts to a server that is slow because of other programs on the same machine or memory clean-up (garbage collection). But it can **herd**: everyone rushes to the newly fast server and makes it slow.

**5. IP hash (source affinity).**

1. Hash the client's IP address (or IP and port).
2. Choose server = hash mod number of servers (mod is the remainder after division).

- The same client keeps reaching the same server. This is a cheap form of stickiness. But many users behind one office or mobile network share one IP (NAT) and all reach one server. Also, if the number of servers changes, **almost everyone moves** (because `mod N` changes).

**6. Random, and the power of two choices.**

1. **Random**: pick a server at random. It works quite well with many servers, but it is clearly uneven with few.
2. **Power of two choices**: pick **two** servers at random. Send the request to the one with **less load**.

- It is almost as good as checking every server, and much cheaper. It also avoids the herding of "always pick the least loaded", because different balancers rarely pick the same two. It is the default in YARP and is common in large systems.

> **Aha!** This is a very nice result from probability maths. Going from **one** random choice to **two** makes the busiest server's load much smaller. Going from two to three adds little. You get most of the benefit of knowing everything, for the price of comparing two numbers.

**7. Consistent hashing.**

1. Place servers on a **ring** of hash values (each server at many points, called **virtual nodes**).
2. Hash the request's key (user ID, video ID, cache key) onto the same ring.
3. Walk clockwise to the first server point: that's the owner.
4. When a server joins or leaves, **only the keys next to its points move**, about 1/N of them. With `mod N`, almost all of them move.

- Use it when **the same key should keep reaching the same server**: cache servers, data split in memory, chat rooms. For example, all viewers of Priya's stream reach the same chat server. More detail in [Chapter 4](#sd-replication-sharding).

> **Boundary check:** every algorithm decides **where** a request goes, not **how many** are accepted. If all servers are overloaded, the smartest algorithm only shares the pain evenly. Refusing extra load is a different job ([Chapter 8](#sd-resilience/h-load-shedding-and-admission-control)).

**Special cases:**

- **Least connections sends everything to a new server.** A server that has just started has zero connections. So every new connection goes to it at once, while its caches are still empty. Use slow start together with least connections.
- **Many balancers, many counts.** Front Door and Application Gateway run as many copies, and each counts only its own connections. "Least connections" means least **as this copy sees it**, so it is only approximate.
- **Mobile network NAT.** Thousands of phones can share one public IP. IP hash sends all of them to one server. On mobile networks, one IP is not one user.

> **Mini-challenge:** PulseStream's internal ranking service has only **two** servers. Ten YARP copies call it, all using power of two choices. Rajesh asks why one ranking server is sometimes at 90% CPU while the other does nothing. What has the algorithm become, and what would you change?

<details><summary>Answer</summary>

With two healthy servers, "pick two at random" always picks both. So it becomes "always pick the less loaded one", which is the method that herds. Each YARP copy sees only its own running requests.

So they all choose the same server at the same moment. Add a third server (this also gives you N+1), or use round robin for such a small group.

</details>

**When to use which:**

| Algorithm | Best for | Avoid when | PulseStream use |
|---|---|---|---|
| Round robin | Same servers, short similar requests | Long-lived connections; different server sizes | REST API with no stored user data, behind an L7 balancer |
| Weighted round robin | Different sizes; canary percentages | Load per request differs a lot | Canary: 5% to the new build |
| Least connections | WebSockets, streaming, long polling | Very short requests where counts are always ~0 | Live-comment socket servers |
| Least response time | Servers with uneven speed | Few servers (herding) | Mixed old and new VM types during a move |
| IP hash | Cheap stickiness without cookies | Large NATs; frequent scaling | Rarely: better to keep no user data on servers ([Chapter 3](#sd-scaling)) |
| Random / power of two | Many balancers, many servers, need for simplicity | Very few servers (plain random) | Default for calls between internal services in YARP |
| Consistent hashing | Same key to same server: caches, shards, rooms | You only want even sharing | Sending a live stream's chat room to one hub server |

### The long-lived connection problem (PulseStream's month 8)

Round robin and even least connections only choose a server **when a connection opens**. A WebSocket stays open for hours.

"But the balancer was fair," Amit says. "One for you, one for you, one for you."

"At the door, yes," Ritu says. "Like the host in a restaurant. That works when people eat in 30 minutes. But some of them stay for three hours. Then the tables that were filled first are full all evening, and the new ones are empty."

So two things happen:

- After a **rolling restart** (restarting servers one by one), the last server moves all its sockets to the others. The servers restarted first end up with too much load.
- When autoscaling **adds** a server, it starts with **zero** sockets and gets only new ones. The old servers stay busy.

Here is the month-8 rolling restart, step by step:

```mermaid
sequenceDiagram
  participant LB as Round-robin balancer
  participant A1 as app-1
  participant A2 as app-2
  participant A3 as app-3
  Note over A1,A3: Before the deploy, sockets are shared evenly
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

1. **Let a managed service hold the sockets** (Azure Web PubSub or SignalR Service, [Chapter 1](#sd-networking)). Your app servers handle short HTTP calls. The service takes care of the uneven sockets.
2. Use **least connections** for socket traffic.
3. Give connections a **maximum age** with **jitter** (a random extra delay). After 30–60 minutes (random), the server politely asks the client to connect again. The load slowly becomes even.
4. **Drain gently** on releases: stop taking new sockets. Then close old ones over a few minutes, not all at once. This avoids everyone reconnecting together.
5. Clients reconnect with **exponential backoff** (wait longer after each try) **and jitter** ([Chapter 8](#sd-resilience)). Then a mass disconnect does not become a mass reconnect at the same second.

> **Boundary check:** a maximum connection age evens out the load slowly, over one connection lifetime. Every reconnect costs a TLS handshake (setup), a new login check and new subscriptions. Messages sent during the gap are lost, unless the client can continue from a message number. So you pay something to get balance.

**Special cases:**

- **Adding servers does not help sockets.** A new server gets only **new** connections. So autoscaling the socket servers under load hardly helps the busy ones. Scale early based on connection count, or let the managed service scale.
- **Silent sockets die.** Mobile networks and L4 balancers drop quiet connections. Send a ping every 20 to 30 seconds (less than any idle timeout on the way). If no pong (reply) comes, treat it as disconnected.

> **Mini-challenge:** after the month-8 release, app-1 holds 3,900 sockets, app-2 1,500 and app-3 100. Amit sets a maximum connection age of 45 minutes, with up to 15 minutes of random jitter. He also moves new connections to least connections. About how long until the three are close to even, and why does the jitter matter?

<details><summary>Answer</summary>

About one maximum lifetime. Within 45 to 60 minutes, almost every socket has reconnected once. Least connections sent each one to the emptiest server.

Without jitter, all 3,900 sockets opened in the same minute would expire in the same minute. They would reconnect together and create the same problem again.

</details>

### Health checks, draining and slow start

**In plain English:** a balancer is only as good as what it knows about which servers can work. Health checks tell it. Draining and slow start let it add and remove servers without hurting anyone.

**An everyday example:** a hospital ward.

- **Active** checks are a nurse visiting every few minutes, even if nobody called.
- **Passive** checks are noticing that one patient keeps pressing the call button.
- **Draining** means a closing ward takes no new patients, while the current ones finish treatment.

But a nurse can tell "tired" from "very ill". A probe gets only one status code, and only for the path it checks.

**Active health checks.** The balancer sends a **probe** to every server every few seconds (`GET /health/ready`). After N failures in a row, the server is marked **unhealthy** and gets no new traffic. After M successes, it is healthy again.

**Passive health checks.** The balancer watches **real traffic**. If a server returns too many errors or connection failures, it is removed for some time. In service meshes this is called "outlier detection".

**Liveness vs readiness:**

| | Liveness ("am I alive?") | Readiness ("should I get traffic?") |
|---|---|---|
| Checks | The process is not stuck | The process can do useful work: warmed up (caches and code are ready), needed services reachable |
| On failure | Restart the process | Stop sending traffic; do not restart |
| Used by | Container platforms (Kubernetes, Container Apps) | Load balancers, Front Door, App Service health check |

> **Watch out!** Do not make the readiness check **depend on a shared service** like the database. If the database has a short problem, **every** server fails its check at once. The balancer removes them all. A 10-second database problem becomes a full outage.
>
> - Check only what is **local** to the server: it has started, its caches are ready, its thread pool (set of workers) is not full.
> - Let timeouts and circuit breakers ([Chapter 8](#sd-resilience)) handle the other services.
> - Many balancers have a "fail open" rule: if **all** servers look unhealthy, send traffic anyway.

> 🔗 **Deep dive:** How each Azure service probes, and how their probes differ, is in [Azure Infrastructure · Ch 5 · Global and regional load balancing — Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors).

**Connection draining (deregistration delay).** When a server is being removed (a release, or scale-in, which means removing servers), the balancer stops sending it **new** requests. It lets **running** requests finish, for up to a set time (say 30 seconds). For example, Raju has just tapped "Pay". The server answers him first, and only then it stops. Without draining, every release loses some requests halfway.

**Slow start.** A server that has just started has empty caches and code that is not warmed up. Slow start gives it very little traffic first. It raises the share to normal over a minute or two.

Together, this is one server's life as the balancer sees it:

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

Take the Application Gateway probe later in this chapter:

- a probe every 10 seconds;
- a 5-second timeout;
- unhealthy after 3 failures.

A server dies just after a good probe. It is found after about 3 × 10 = 30 seconds, plus up to one timeout. Say three servers share 200 requests a second.

The dead one still gets about 67 a second. So about **2,000 requests fail** before probes alone remove it (illustrative). Passive checks help close most of this gap.

So does a client that retries a failed request on another server, when the request is safe to repeat (idempotent).

> **Boundary check:** a health check only proves that the **probe path** works. A server can answer `/health/ready` with 200 while `/api/checkout` fails because of a wrong setting. Probes find dead and stuck servers. Only error counts per endpoint and passive checks find half-broken ones.

**Special cases:**

- **Too many probes.** Front Door probes each of your servers (origins) from many edge locations. So a 30-second interval can still mean many probes a second (check the current guidance). Keep the probe endpoint cheap, and do not let it use the database.
- **Drain time shorter than the work.** A 30-second drain cuts off a 4-minute upload or a one-hour socket. Move long work away from the request path, or give those servers a longer drain.

> **Mini-challenge:** in month 9, one in three API calls failed with a TLS error for nine hours. Why one in three, and not all? Suppose Application Gateway had encrypted traffic to the servers again and checked their certificates. What would users have seen?

<details><summary>Answer</summary>

Round robin was sharing across three VMs. Only app-2's certificate had expired, so every third request reached it.

With re-encryption, Application Gateway's HTTPS probe to app-2 would have failed. It would have marked app-2 unhealthy and sent everything to app-1 and app-3. Users would have seen nothing. The on-call engineer would have seen an "unhealthy server" alert at 00:01, not many complaints at 9 a.m.

</details>

### Session persistence ("sticky sessions")

Some balancers can keep a user on one server, using a cookie (L7) or an IP hash (L4). It is tempting when the server keeps the user's session (login data) **in memory**. [Chapter 3](#sd-scaling) explains why this hurts: uneven load, lost sessions on restart, and autoscaling that does not help.

In short: **keep no user data on servers** and turn stickiness off.

### TLS at the balancer: termination, passthrough, re-encryption

**In plain English:** encryption must end somewhere so someone can read the request. The three modes answer one question. Where does the balancer open the envelope, and does it close a new one before passing it on?

**An everyday example:** a company mail room.

- **Termination** opens every letter and takes it to the right desk, open.
- **Passthrough** never opens anything. It only reads the building and floor on the outside.
- **Re-encryption** opens and reads, then puts the letter in a new closed envelope for the desk.

| Mode | What happens | Pros | Cons | Use when |
|---|---|---|---|---|
| **Termination (offload)** | Balancer decrypts; plain HTTP to servers | L7 routing, WAF, one place for certificates, less CPU on servers | Traffic inside your network is not encrypted | Almost never alone today; at most inside a fully private network |
| **Passthrough** | Balancer forwards encrypted data (L4) | Encrypted from client to server; servers hold the keys | No L7 features at the balancer; certificates on every server | Protocols that are not HTTP; strict "only the app may see the plain data" rules |
| **Re-encryption (end-to-end TLS)** | Balancer decrypts, checks, **encrypts again** to servers | L7 features **and** encryption on every step | TLS work done twice; two sets of certificates | **The modern default** (zero trust: trust no network, encrypt every step) |

Where traffic is encrypted in each mode:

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

**Certificate management** often causes outages (PulseStream's month 9). Rules:

- Keep certificates in **Key Vault** (Azure's safe store for secrets). Let the balancer (Front Door, Application Gateway) get them **automatically**. Use **managed certificates** where you can, so renewal is automatic.
- Alert on **days to expiry** for every certificate, including internal ones.
- Never install certificates by hand on each server.

**Special cases:**

- **Names that do not match.** In re-encryption, the balancer checks the server's certificate against the host name it uses for that server. A certificate for `api.pulsestream.com` on a server reached as `10.1.2.4` fails, and the server shows as unhealthy. This is the most common "502 after turning on end-to-end TLS" error.
- **Renewal is not instant.** Application Gateway checks Key Vault for a new certificate only every few hours (check the current docs). So renew well before expiry, not on the last day.
- **Managed certificates have limits.** Front Door's managed certificates do not cover every case. For example, wildcard domains (`*.` names) need your own certificate (check the current docs). Set alerts on exactly these custom certificates.

### TLS session ticket keys across many terminators

A TLS handshake is the secure introduction at the start of a connection. A full one includes a certificate signature, which costs a lot of CPU. A returning client can **resume** an earlier session and skip that signature. The server gives the client a session ticket, sealed with a key that only the server side knows.

The trouble starts when many gateways end TLS behind one balancer. If each has its own ticket key, a client can resume only when it happens to reach the same instance. With 20 instances spread evenly (for illustration), that is about one time in 20. So nearly every return is a full handshake, and CPU is used up, above all after a release or a network change when everyone reconnects.

The fix is to share the ticket keys between all terminators. Rotate them often, and keep the previous key for a while so fresh tickets still work. Protect them like a certificate key, because a stolen ticket key can weaken past sessions. Some managed gateways handle this for you, so check yours.

Then reduce handshakes at the source. Keep connections open (keep-alive) and use HTTP/2, and reuse one client object in the app instead of creating one per call. A cheaper certificate type, such as ECDSA instead of a long RSA key, lowers the cost of each full handshake.

To check it, chart the resumption ratio and new handshakes per second for each instance. After sharing the keys, resumption should rise sharply and CPU should fall.

### Who balances the balancer?

"You put a load balancer in front of three servers," Meera says. "How many load balancers?"

"One," Amit says. Then he hears it too.

One load balancer machine is also a single point of failure. The answers:

- **Active-passive pair** with a floating IP: one handles traffic, and the other takes the IP if it dies. A floating IP is an address that can move; it is common in your own datacentre.
- **Active-active with DNS or anycast**: several balancer copies all work. Routing or DNS shares clients between them.
- **Managed, zone-redundant services** (Azure Load Balancer Standard, Application Gateway v2, Front Door): Azure runs many machines behind one address, spread across availability zones. So you rarely think about it on Azure. But where there is a choice, **choose the zone-redundant option**.

> **Boundary check:** a managed, zone-redundant balancer removes the **machine** as a single point of failure, but not the **settings**. One bad WAF rule or routing change goes to every copy at once. For example, a rule that blocks `/api/*` by mistake blocks it in every zone. Also, zone-redundant is not region-redundant. If the region is down, its regional balancer is down too ([Chapter 11](#sd-multi-region)).

### Global vs regional load balancing

The choice is made in steps, from the world down to one server. For example, a viewer in London is first sent to a region. There, the next balancer picks one server.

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

**Backend for Frontend (BFF):** one small backend **for each type of app** (mobile app, web app, partner API). The team that owns that app owns it. It collects and shapes data for exactly that screen.

The mobile home screen makes **one** call to the mobile BFF, not nine calls to nine services. The full SwiftBite story about gateways, BFFs and APIM policies is in [Services Ch 7](#services-gateways). This chapter stays on balancing.

## Trade-offs and alternatives

Read the rows "Hidden costs" first. They're the ones that you notice only after some months.

> [!TIP]
> Keep servers **stateless** when you can, which means they keep no user data between requests. Then any server can serve any user.

### L4 vs L7

| | L4 | L7 |
|---|---|---|
| **Why** | Pure speed, any protocol, simple | Smart routing, security features, balancing each request |
| **When to use** | Databases, MQTT, game servers, internal TCP, in front of an L7 layer | All public HTTP; gRPC and HTTP/2 between services |
| **When NOT to use** | When you need path routing, WAF or per-request sharing | Protocols that are not HTTP; paths where every microsecond counts |
| **Advantages** | Millions of connections, very small extra cost | Path/host routing, WAF, rewrites, retries, canaries by header |
| **Disadvantages** | Cannot see requests; uneven load with HTTP/2 | More CPU, more cost, TLS work |
| **Hidden costs** | Hard to find "why is server 3 busy?" because you cannot see requests | Managing certificates; price per request at high volume |

> **Mini-challenge:** the feed service calls the ranking service over gRPC, about 3,000 calls a second. The calls go through an internal Azure Load Balancer in front of four ranking servers. Ritu sees one server at 85% CPU and three at 10%. Nothing is broken. What is happening, and which two fixes would you consider?

<details><summary>Answer</summary>

gRPC uses long-lived HTTP/2 connections. Each feed server sends all its calls down one connection (multiplexing). The L4 balancer shared the **connections** once, and most of the busy ones went to one server.

Fix it by balancing each request:

- an L7 proxy that understands HTTP/2 (YARP, a mesh sidecar or the platform's ingress); or
- gRPC client-side balancing across the server addresses.

</details>

### Algorithm choice

Ask how long the work stays on the server. For example, loading Raju's feed is over in a moment, so taking turns is fine. But 5,500 viewers stay for a whole stream, so count who is still there.

| | Round robin | Least connections | Power of two choices | Consistent hashing |
|---|---|---|---|---|
| **Why** | Simplest even sharing | Follows how busy servers really are | Almost the best, cheap, no herding | Same key to same server, with few moves |
| **When NOT to use** | Long or uneven work | Many separate balancers with old counts | Two servers (stops working as meant) | When you do not need the same server |
| **Hidden costs** | Uneven sockets that you do not notice | Needs correct, shared counts | Needs a load number for each server | Very popular keys still overload one server ([Chapter 4](#sd-replication-sharding)) |

### TLS mode

**How to choose:** use re-encryption (end-to-end TLS) by default. Use passthrough when the balancer must not see the plain data, or the protocol is not HTTP. Use termination only inside a tightly controlled private network, and even then re-encryption is better.

### Sticky sessions

| | Sticky | Stateless |
|---|---|---|
| **Why** | Sessions kept in memory keep working with no change | Any server can serve anyone |
| **Disadvantages** | Uneven load, lost sessions on restart, autoscaling helps slowly | Session data must be kept somewhere else (Redis, token) |
| **Hidden costs** | Blocks blue-green (two full copies, then switch) and fast scale-in | One more part to depend on (the session store) |

**How to choose:** always keep no user data on servers for HTTP APIs. Use stickiness only for connections that really hold state, and then best through a managed service.

## The Azure blueprint and code

> [!CAUTION]
> Keep readiness checks local. If every server checks a shared database, one short database problem can remove all servers at once.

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

> **Why Front Door with a gateway behind it, and not Front Door alone?** Front Door can also send `/api/*` and `/live/*` to different places, so for most apps it's enough. PulseStream adds the regional gateway for one reason: its servers have only private addresses, and the gateway encrypts and checks each connection to them. The price is one more part that can fail. **I'd change when** the servers become Container Apps, which Front Door reaches over Private Link itself. [Duel in detail](#why-network/h-front-door-or-application-gateway)

### Azure Load Balancer (Standard): L4

- **Public or internal** frontends (entry addresses). **Zone-redundant** frontends spread across availability zones.
- **Health probes**: TCP, HTTP or HTTPS, with interval and threshold. HTTP probes check a path, which is better than only "the port is open".
- **Distribution**: by default a **five-tuple hash** (source IP, source port, destination IP, destination port, protocol). So each **connection** stays on one server. You can also choose source-IP affinity (2- or 3-tuple).
- **HA ports** (internal Standard LB): balance all ports and protocols at once. This is usually for network virtual appliances (firewall software on VMs).
- **Outbound rules / NAT Gateway**: control and grow outgoing connections. Prefer **NAT Gateway**: the outgoing IPs stay the same, and you do not run out of source ports.
- **Cross-region (global) Load Balancer**: one global L4 entry over regional load balancers, for failover of traffic that is not HTTP.

**Special cases:**

- **Probes come from an Azure address.** Azure Load Balancer's probes come from `168.63.129.16` (the `AzureLoadBalancer` service tag). If a network security group blocks it, every server is marked unhealthy, and no traffic gets through.
- **No hairpin (loop back).** A server in an internal load balancer's group may call that balancer's own address. This can fail when the request is sent back to the same server (check the current docs). Call the service directly, or put callers and servers in different groups.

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

- **Routing by path and by site** (`/api/*` to one group, `/live/*` to another; `api.` vs `partners.` hosts).
- **WAF v2** with ready rule sets and your own rules.
- **Autoscaling** and **zone redundancy** (set a minimum number of copies so capacity is ready).
- **End-to-end TLS** with certificates from **Key Vault** (renewal is picked up automatically).
- **Health probes** (your own path, status codes, host header), **connection draining**, header changes, optional cookie stickiness (keep it **off** for APIs that store no user data).
- **Application Gateway for Containers**: the newer L7 balancer made for AKS. It is controlled by the Kubernetes Gateway API and can split traffic for canaries.

> **Why Application Gateway, and not Azure Load Balancer?** PulseStream sends `/api/*` and `/live/*` to different groups of servers. Load Balancer works at layer 4, so it sees an address and a port, but no path. Application Gateway opens the request and reads it. That costs some work for each call. **I'd change when** the traffic isn't HTTP, or when TLS must end only on the servers. [Duel in detail](#why-network/h-load-balancer-or-application-gateway)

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

"Eight names for one job?" Rajesh asks when he sees the table below.

"Start with two questions," Ritu says. "Is it HTTP? And is it for the whole world, or for one region? Then only one or two names are left."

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
| **Front Door Standard/Premium** | L7 | Global | Every public HTTP entry: global edge, WAF, caching, moving to another region on failure |
| **Traffic Manager** | DNS | Global | Traffic that is not HTTP, or routing by DNS across regions |
| **Cross-region Load Balancer** | L4 | Global | Global TCP/UDP with one fixed anycast IP |
| **Application Gateway v2** | L7 | Regional | Regional WAF, path routing, private APIs behind Front Door |
| **Application Gateway for Containers** | L7 | Regional (AKS) | Kubernetes entry point with Gateway API and traffic splitting |
| **Azure Load Balancer Standard** | L4 | Regional | VMs and VM scale sets, internal TCP services, very high volume |
| **API Management** | L7 policy | Regional or multi-region | API keys, quotas (usage limits), JWT (login token) checks, versions, developer portal ([Services Ch 7](#services-gateways)) |
| **Built-in balancing** in App Service, Container Apps, AKS Services | L4/L7 | Inside the platform | You often need nothing else inside one app |

### Code: the algorithms in C#

**Smooth weighted round robin.** In plain English: add each server's weight to its current score. Pick the highest. Subtract the total weight from the winner.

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

**Least connections.** In plain English: pick the healthy server with the fewest active connections for its weight. Count up when one opens and down when it closes.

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

**Power of two choices.** In plain English: pick two different healthy servers at random. Return the one with fewer active requests.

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

YARP ("Yet Another Reverse Proxy") is Microsoft's .NET library for reverse proxies. PulseStream uses it inside the **mobile BFF** to call internal services, balancing each request and checking health.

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

Other YARP policies include `RoundRobin`, `LeastRequests`, `Random` and `FirstAlphabetical` (useful for active-passive). On Container Apps or AKS you usually point YARP at **one** service name and let the platform share the load. The list of servers above is for when you balance yourself.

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

"Average CPU looks fine," Amit says.

"It would also have looked fine in month 8," Ritu says. "App-1 was at 95%, and app-3 was asleep."

That's why point 9 is on this list:

- [ ] **No single copy** of anything in the request path: at least **2–3 copies across availability zones**, and zone-redundant balancers.
- [ ] Readiness probes check **local** health only, so a shared service failure cannot remove every server.
- [ ] **Connection draining** is on (30–60 s), so releases and scale-in do not drop running requests.
- [ ] Long-lived connections use **least connections**, a **max connection age with jitter**, and clients that **reconnect with backoff and jitter**. Best is a managed socket service that holds them.
- [ ] **Sticky sessions are off** for HTTP APIs (App Service "ARR affinity" off, App Gateway cookie affinity off).
- [ ] **End-to-end TLS**. Certificates live in **Key Vault** with automatic renewal. Expiry alerts at 30 and 7 days.
- [ ] HTTP/2 and gRPC traffic is balanced at **L7** or by the client, not by an L4 hash.
- [ ] Health probes are **not counted** as user traffic in your metrics. Their timeouts are shorter than the probe interval.
- [ ] You alert on **differences between servers** in request rate and CPU, not only averages. An average hides one busy server.
- [ ] Outgoing connections from many servers go through a **NAT Gateway**, so you do not run out of source ports.

## Back-of-the-envelope

200 requests a second don't sound like much. See what one spare server does to the result, and then what uneven sharing costs.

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

That last line is why PulseStream moved sockets to **Web PubSub**. Sending so many messages to so many viewers is exactly what a managed service is built for.

**3. Cost of uneven load.** There are 3 servers, and month 8 split the sockets 3,900 / 1,500 / 100. The busiest server had **2.1×** its fair share. To keep the busiest one under 70% CPU, you need about 2.1× the capacity that you really need. So good balancing multiplies your capacity.

## Production war stories

In all three stories, the servers were running. Something else kept the users out.

**1. The rolling restart that put everything on app-1 (PulseStream, month 8).** Explained above. The fix:

- sockets moved to Web PubSub;
- app servers handle only short HTTP requests;
- releases drain over 60 seconds;
- clients reconnect with jitter.

**2. The health check that took down all the servers (PulseStream, month 11).** Amit made the readiness check also run `SELECT 1` on the database "to be safe". Then the managed database switched to its backup (failover), which took 12 seconds.

- **Every** API server failed its readiness check.
- Application Gateway marked **all** servers unhealthy and returned 502 to everyone.
- The outage lasted 70 seconds, not 12.

Readiness went back to local checks only. Short database problems are now handled by retries with backoff and a circuit breaker ([Chapter 8](#sd-resilience)).

The same incident, step by step:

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

**3. The certificate that nobody owned (PulseStream, month 9).** One VM's certificate, installed by hand, expired. One in three calls failed for nine hours.

The fix: certificates moved into Key Vault, and Application Gateway now does TLS termination and re-encryption with automatically renewed certificates. An Azure Monitor alert now fires 30 days before any expiry. This type of outage is very common, even at very large companies.

Expired certificates are a classic cause of downtime, and it is fully preventable.

## Interview corner

Say your answer aloud before you read the one given.

**Q: L4 vs L7 load balancing?**
L4 shares connections using IPs and ports, without reading the content. It is fast and works with any protocol. L7 reads HTTP and shares requests. It routes by path, host or headers, and has WAF and TLS features. → [Tier 1](#sd-interview-tier1)

**Q: Which algorithm for WebSockets?**
Least connections, plus a maximum connection age with jitter and gentle draining. Even better: a managed socket service, so app servers keep no user data. Explain why round robin fails for long-lived connections.

**Q: Why is "power of two choices" so good?**
Checking two random servers and picking the less loaded one gives most of the benefit of checking all of them. The cost stays the same as servers grow, and there is no herding. → [Tier 2](#sd-interview-tier2)

**Q: What should a readiness probe check?**
Only local readiness. A shared service in the probe turns a short problem there into an outage of all servers.

**Q: Who load-balances the load balancer?**
Managed, zone-redundant services (many machines behind one address), active-active with anycast or DNS, or active-passive pairs with a floating IP.

## Check your understanding

1. Three servers run at 75% CPU each at peak. One fails. What happens next?

<details><summary>Answer</summary>

The other two need about 112% each. So they slow down, time out and maybe fail their own probes. Then the "spare capacity" group also fails. Size the group so N − 1 servers can carry the peak.

</details>

2. Why does an L4 balancer leave one gRPC server busy while others do nothing?

<details><summary>Answer</summary>

It shares connections, and gRPC sends many requests over one long-lived HTTP/2 connection. Use an L7 balancer or client-side balancing, so requests are shared.

</details>

3. A new server joins a least-connections group during a live stream. What goes wrong without slow start?

<details><summary>Answer</summary>

It has zero connections, so it gets every new connection at once, while its caches and code are not ready. Slow start raises its share over a minute or two.

</details>

4. Should `/health/ready` check the database? What's the alternative?

<details><summary>Answer</summary>

No. A short database problem would fail every server at once and leave the group empty (month 11). Check local readiness. Let timeouts, retries and circuit breakers handle the database.

</details>

5. Termination, passthrough or re-encryption for the public API behind Application Gateway?

<details><summary>Answer</summary>

Re-encryption. The gateway must read requests for routing and WAF, and every step stays encrypted. Use passthrough only if the gateway must never see the plain data, or the protocol is not HTTP.

</details>

## Key takeaways

- **Never have only one** of anything that the user waits on. Start with a load balancer and at least three servers across zones.
- **L4** shares connections and works for any protocol. **L7** reads requests, so it can route, use a WAF and share each request. HTTP/2 and gRPC need L7 or client-side balancing.
- **Algorithms matter**: use round robin for short, similar requests, and **least connections** for long-lived ones. Use **power of two choices** as a very good default, and **consistent hashing** to keep a key on one server.
- **Readiness checks** must be local, or a short problem in a shared service becomes a full outage. Drain connections on every release.
- **TLS**: encrypt again from end to end, keep certificates in Key Vault with automatic renewal, and alert before expiry.
- On Azure: **Front Door** for global HTTP, **Application Gateway** (or Application Gateway for Containers) for regional L7, **Load Balancer** for L4, **API Management** for API policies.

## Next steps

- [Chapter 3 · Scaling out and statelessness](#sd-scaling)
- [Chapter 1 · Networking, DNS, CDNs and the edge](#sd-networking)

## Sources

- Michael Mitzenmacher, "The Power of Two Choices in Randomized Load Balancing" (PhD thesis and IEEE TPDS, 2001).
- David Karger et al., "Consistent Hashing and Random Trees" (STOC 1997).
- NGINX documentation: "HTTP Load Balancing" (round robin, least connections, smooth weighted round robin).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly).
- Alex Xu, *System Design Interview*, volumes 1 and 2.
- Google, *Site Reliability Engineering*: "Load Balancing at the Frontend" and "Load Balancing in the Datacenter".
- Microsoft Learn:
  "What is Azure Load Balancer?", "Azure Load Balancer distribution modes", "Cross-region load balancer",
  "What is Azure Application Gateway v2?", "Application Gateway health monitoring", "What is Application Gateway for Containers?",
  "Load-balancing options" (Azure Architecture Center), "YARP: load balancing and health checks", "Health checks in ASP.NET Core".
