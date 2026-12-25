---
title: Ch 5 · HttpClient, resilience and caching
track: .NET & Azure
date: 2026-12-12
summary: A carrier slowed down in peak week at ParcelPath. The results were a 64-fold retry storm, SNAT exhaustion (no outgoing ports left) on App Service and 41 duplicate slot bookings. This page shows how that became one written client contract per dependency. Topics: HttpClient and SocketsHttpHandler lifetimes; IHttpClientFactory, named and typed clients; the standard resilience handler's real defaults and validation rules; Retry-After and 429s; retry budgets; idempotency per operation; hedging; HybridCache and its per-instance stampede protection; output caching for the public tracking endpoint; and Azure Managed Redis underneath.
---

A man calls the doctor's office. Nobody answers, so he calls again, and again, every ten seconds. Now the line is busy for everybody, and he's angry that nobody picks up. Software does the same, only faster. After this chapter, you can write HTTP calls that wait, stop and try again politely, so one slow partner stays a small problem.

## Learning objectives

After reading this page, you'll be able to:

- Explain why one `HttpClient` per call runs out of connections
- Choose a client lifetime that handles DNS changes
- Fix retry settings so calls don't multiply
- Choose between HybridCache, output caching and Redis

## In short

Every ParcelPath service calls something else over HTTP: a carrier, another ParcelPath service or a retailer's webhook. How you make those calls decides whether one slow partner is a small problem or an outage. This chapter covers three layers.

**1. The client itself.** An `HttpClient` is a thin front for a **handler**. The handler owns a **connection pool** (a set of open connections that are reused). The pool is the costly part, and it must be shared.

- **Never create and dispose a client for each call.** Each one opens new connections. Closed connections stay for a while in `TIME_WAIT` (a waiting state). On App Service, each new outgoing connection to the same address also takes a scarce **SNAT port**.
- **Use one of two lifetimes.**
  - A long-lived `static` or singleton client on a `SocketsHttpHandler` with `PooledConnectionLifetime` set, so DNS changes (new server addresses) are noticed.
  - Short-lived clients from **`IHttpClientFactory`**, which pools and replaces handlers for you (by default a handler lives two minutes).
- **Choose typed clients** (one class per dependency). Never keep a typed client inside a singleton.

**2. Resilience (surviving failures): what happens when the other side is slow or failing.** `Microsoft.Extensions.Http.Resilience` adds a Polly v8 pipeline as a handler. Polly is a library for retries and timeouts. The **standard resilience handler** chains five strategies, from the outside to the inside:

| # | Strategy | Default |
|---|---|---|
| 1 | Rate limiter | 1,000 concurrent permits, queue 0 |
| 2 | Total request timeout | 30 s |
| 3 | Retry | 3 retries, exponential backoff with jitter, 2 s base delay |
| 4 | Circuit breaker (stops calling for a while) | Breaks at a 10% failure ratio, once there are at least 100 calls in a 30 s window; stays open 5 s |
| 5 | Attempt timeout | 10 s |

Some rules come with it:

- **Retry and breaker treat the same results as failures:** 5xx, 408, 429, `HttpRequestException` and Polly's `TimeoutRejectedException`.
- **By default, retry obeys `Retry-After`** (the server says how long to wait).
- **Retry applies to every HTTP method unless you say otherwise.** So a `POST` that books a delivery slot gets retried. Turn that off with `DisableForUnsafeHttpMethods()`, or make the operation idempotent (safe to repeat) with a key.
- **In each chain of calls, only one layer should own retries.** Retries at several layers multiply. That is how ParcelPath sent up to **64** calls to a struggling carrier for one booking tap.
- **Hedging** sends a second copy of a slow, read-only request and uses the first answer. It helps with the slowest few requests, not with overload.

**3. Caching: a call you do not make cannot fail.**

- **HybridCache** gives you an L1 cache in memory and an optional L2 cache in Redis. If many requests miss the same key at once, they share one call to the factory (the code that loads the value). It has been GA (generally available) since March 2025 (package 9.3.0) and runs on .NET 8, 9 and 10.
- **Its stampede protection (stopping many identical loads at once) works inside one instance only.** Thirty replicas can still send thirty identical calls.
- **Tag invalidation is logical** (items are marked old, not deleted). It does not clear the memory copies on other servers.
- **Output caching** stores whole responses at the endpoint, with locking on by default. By default it does not cache authenticated requests. So a public tracking widget needs a policy chosen on purpose.
- **Under both of these is Azure Managed Redis,** because Azure Cache for Redis is being retired.

ParcelPath's rule after this chapter: **every outgoing dependency has a written client contract.** It records the lifetime, timeouts, which operations may retry and who owns retries. It also records the cache policy, and what users see when the dependency is down.

## Words you need

| Word | Simple meaning |
|---|---|
| Dependency | Another service that your code calls |
| Connection pool | Open connections that are kept and reused |
| Socket / port | A numbered end of a network connection |
| SNAT | Azure sharing a limited set of outgoing ports between connections |
| Timeout | The longest time you wait before giving up |
| Retry | Trying the same call again |
| Backoff and jitter | Waiting longer each time, with a small random change |
| Circuit breaker | Stops calls to a failing service for a while |
| Idempotent | Safe to repeat. Doing it twice gives the same result. |
| Hedging | Sending a second copy of a slow read |
| Cache | A saved copy of an answer, so you need not ask again |
| Stampede | Many requests loading the same missing item at once |
| TTL | Time to live: how long a saved value stays valid |
| Little's law | Work in progress = arrival rate × time each one takes |

## The night the carriers slowed down

At 19:20 on the first evening of peak week, Divya's laptop made a sound. It was an email from a retailer's operations desk. The subject was in capital letters: TWO DRIVERS BOOKED FOR ONE PARCEL.

"Two drivers for one parcel? Then who booked the second one?" Divya asked. Nobody answered. Three desks away, Manoj was looking at a box on App Service's diagnostics page that he had never seen red before. Carrier A had been slow for forty minutes. Nobody at ParcelPath had changed any code that week.

To see how a slow partner led to double bookings and dead sockets, start with what was running.

### What ParcelPath was running

On Friday 4 December, two lines on Vikram's list were about outgoing HTTP: "retries without a budget" and "`new HttpClient()` in two services". The tracking path was fixed before the change freeze (no changes allowed) began with peak week on Tuesday 15 December.

Kavita's team changed `tracking-api`'s call for the carrier ETA (estimated arrival time). It got an 800 ms timeout per attempt, a 250 ms deadline of its own and a cached ETA as a fallback. This was part of the [Ch 2](#net-async-memory) clean-up.

The booking path was not finished before the freeze. It was on the January list.

This is the booking path on the first evening of peak week. It had three retry layers, and nobody had ever drawn them on one page:

```mermaid
flowchart LR
  App["Mobile app<br/>3 retries, 4 attempts"]
  subgraph AppSvc["App Service, older"]
    BK["booking-api<br/>hand-written retry, 4 attempts,<br/>new HttpClient per call"]
  end
  subgraph ACA["Azure Container Apps"]
    CG["carrier-gateway<br/>standard handler defaults, 4 attempts,<br/>one older path with new HttpClient"]
    TA["tracking-api<br/>fixed in week one"]
  end
  CA["Carrier A API<br/>estimates and bookings"]
  CX["About a dozen<br/>other carriers"]
  App --> BK
  BK --> CG
  TA --> CG
  CG --> CA
  CG --> CX
```

*One booking tap, three retry layers, and nobody who owned the total.*

The parts:

- **`booking-api`** is where shoppers choose or change a delivery slot. It is one of the two older services on App Service. It asks `carrier-gateway` for a carrier's free slots, then books the chosen slot with a `POST`.
  - Years ago someone wrapped every call to the gateway in a handwritten loop: three retries, 200 ms apart, no jitter, and no check of the method. It used `HttpClient`'s default timeout of 100 seconds.
  - A helper called `CarrierGatewayCaller`, written by a contractor in 2022, ran `using var client = new HttpClient();` on every call. The calls went to the gateway's public ingress (entry point). Normally that was about 30 calls a second, and nobody noticed.
- **`carrier-gateway`** gives one common shape to the APIs of about a dozen carriers, for estimates, bookings and labels. It runs on Container Apps.
  - Its newer clients used `AddStandardResilienceHandler()` with every default: three retries, a 10-second attempt timeout and a 30-second total. This covered every method, `POST` included.
  - One older code path, for Carrier A's bookings, still created its own `HttpClient` for each call.
  - Nothing was cached, so every slot lookup called the carrier.
- **`tracking-api`** had been fixed in week one, and that turned out to be important.

### Tuesday 15 December, 18:40: Carrier A slows down

Peak week began on Tuesday 15 December. That evening, retailers sent their "choose your delivery slot" emails for the last deliveries before Christmas. Hundreds of thousands of shoppers tapped the link.

At 18:40, **Carrier A** started answering its estimates and booking API in 6 to 9 seconds, not about 400 ms (illustrative). Carrier A is a national carrier and one of ParcelPath's largest. Its own incident report later blamed its own peak load.

```mermaid
timeline
  title Tuesday 15 December 2026, the first evening of peak week
  section Slowdown
    18.40 : Carrier A latency rises from about 400 ms to 6 to 9 s
    18.47 : carrier-gateway in-flight calls to Carrier A up 14 times
    18.49 : Carrier A starts returning 429 with Retry-After 20
  section Spread
    18.52 : tracking-api p99 holds under 300 ms on cached ETAs
    19.05 : booking-api throws SocketException, SNAT detector red
    19.20 : A retailer reports two slots booked for one parcel
  section Recovery
    19.31 : Manoj scales booking-api from 4 to 10 instances
    19.48 : Emergency change turns off booking-api retries
    20.10 : Carrier A recovers, load falls back to normal
```

*The carrier was slow for 90 minutes. ParcelPath made those minutes worse for everyone, including the carrier.*

By 18:47, `carrier-gateway` had 14 times its normal number of calls waiting on Carrier A (illustrative). Nothing was wrong with `carrier-gateway` itself. It was following **Little's law**: work in progress equals arrival rate times time spent in the system.

If requests arrive at the same rate and each takes 20 times longer, you hold 20 times as many open requests and connections. Then the retries raised the arrival rate too.

At 18:49, Carrier A protected itself. It started returning **429 Too Many Requests** with `Retry-After: 20`. `carrier-gateway`'s standard handler obeyed the header and waited.

But `booking-api`'s handwritten loop had no idea a carrier was involved. It saw a slow gateway and did not give up (its client waited 100 seconds). Each time an error response did come back, it tried again 200 ms later. The mobile app showed a spinner and retried too.

The tracking page stayed up. `tracking-api`'s p99 stayed under 300 ms all evening. The week-one fix showed the cached ETA with "updated 6 minutes ago" and did not wait. It was the first sign that the week-one work had paid off. **Divya** got only two retailer questions about old delivery windows.

### 19:05: the booking service runs out of ports

At 19:05, `booking-api` started throwing `SocketException` on calls to the gateway. "Is the gateway down?" asked Neha. It wasn't. The calls never got out of the house. **Manoj** opened App Service's *Diagnose and solve problems* page. The SNAT port exhaustion check was red on every instance.

Here is what happened, in simple steps:

1. Every `new HttpClient()` brought its own handler and connection pool. So every call opened a **new TCP connection**.
2. On shared (multi-tenant) App Service, outgoing connections to public addresses go through **SNAT**. `booking-api` reached the gateway through its public entry point. So each instance had a small, fixed number of ports for that address (128 per instance in the App Service docs; check the current docs).
3. Normally, 30 short calls a second fit inside that number.
4. With several seconds per call, plus retries, each instance needed hundreds of connections to the same address at once. Closed ports also wait before they can be used again.
5. The ports ran out, and new connections failed.

Inside `carrier-gateway`, the older Carrier A booking path did the same on a smaller scale. By 19:10, its replicas had thousands of sockets in `TIME_WAIT`.

The worse problem appeared at 19:20. Divya passed on an email from a retailer: two delivery slots booked for one parcel, and a driver due twice. Some bookings had succeeded at Carrier A after `booking-api` had already stopped waiting.

The retry loop sent the `POST` again. So did the gateway's standard handler, which retries every method by default. By the end of the evening there were **41 duplicate slot bookings** (illustrative).

Divya spent Wednesday morning cancelling them with Carrier A's account team.

The fixes that night were rough:

- **19:31:** Manoj scaled `booking-api` from 4 to 10 instances. More instances meant more SNAT ports.
- **19:48:** **Kavita**, who was running the incident, pushed a settings change through the approved `booking-api-prod` environment with an emergency approval. ([Ch 9](#net-azure-devops) explains why that route existed at all.) It set `booking-api`'s retry count to zero.
- **20:10:** Carrier A recovered by itself. Its account manager later said that ParcelPath had been one of its top three callers by number of retries that evening.

### Counting the calls

On Wednesday morning, **Neha**, who had worked with Kavita all week, did the maths on a whiteboard. She had also found the second `new HttpClient()` in the gateway, by searching every repository for that text.

```text
Worst case calls to Carrier A for ONE booking tap

mobile app          1 + 3 retries   =   4
booking-api loop    1 + 3 retries   =   4
carrier-gateway     standard handler=   4

4 x 4 x 4                           =  64 calls
```

**Vikram** looked at it for a while and said, "So the carrier was slow, and we answered by calling it 64 times." Nobody had chosen 64. Each layer had made a sensible choice of its own, and nobody owned the multiplied total. For a `POST`, each of those calls could create a booking.

```mermaid
flowchart TB
  U["One booking tap"] --> L1["Mobile app<br/>x4"]
  L1 --> L2["booking-api loop<br/>x4"]
  L2 --> L3["carrier-gateway<br/>standard handler x4"]
  L3 --> C["Carrier A<br/>up to 64 calls"]
```

*Retries multiply, they do not add. The general maths is in [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm).*

### What the review found

The Wednesday review was blameless (it looked for system causes, not guilty people), as ParcelPath's reviews always are. **Deepak** asked the key question: "Which of these would a test have caught?" The answer was none, because no test had ever made a carrier slow.

1. **Retries at three layers,** with no owner of the total and no retry budget (a limit on extra calls).
2. **One retry layer knew nothing about `Retry-After`.** The gateway obeyed the carrier's polite "come back in 20 seconds". The loop above it did not.
3. **No timeout per attempt in `booking-api`.** `HttpClient.Timeout` was still the default **100 seconds**. So callers held connections far longer than any shopper would wait. The gateway used the default attempt timeout of 10 seconds, which was 25 times Carrier A's normal p99.
4. **A new client per call in two services,** which turned slowness into SNAT and socket exhaustion.
5. **Blind retries on a `POST` that is not safe to repeat.** A timeout does not mean failure: the booking may have happened.
6. **No cache.** Carrier A's free slots change a few times an hour, but ParcelPath asked on every tap.
7. **No fallback on the booking path.** When the carrier was down, shoppers saw an error, not "we'll confirm your slot by email".

What worked taught just as much. The tracking path had a short deadline, no retries and a cached fallback. It kept its 300 ms p99 all evening.

**Sanjay** added one security point. The January plan to cache the output of the public tracking endpoint would also cache responses that differ by retailer API key. He asked to review the cache key design.

### The target you agreed

It was peak week and the freeze was on. So every change had to be small and go through the approved route. You agreed this with Vikram:

- **Now (Wednesday and Thursday, emergency changes with approval):**
  - one retry layer per call chain, in `carrier-gateway`, closest to the carrier;
  - reads retry once, and writes do not retry unless they carry an idempotency key that the carrier respects;
  - attempt and total timeouts set for each carrier;
  - typed clients in place of both `new HttpClient()` places;
  - HybridCache for carrier slots and estimates over the existing Redis cache, with a "confirm by email" fallback for bookings.
- **January:**
  - a written **client contract** for every outgoing dependency: lifetime, timeouts, retry owner, cache policy and what users see when it is down;
  - the move to **Azure Managed Redis**;
  - output caching for the public tracking endpoint, after Sanjay's review;
  - a test that injects faults (makes a carrier slow and rate-limited), as a gate in the pipeline.

## How it works under the hood

The order is the order of that evening: first the connections that ran out, then the waiting and the retries, then the calls that nobody needed to make.

> [!IMPORTANT]
> In each chain of calls, give only one layer the job of retrying.

### HttpClient, handlers and the connection pool

**In plain English:** `HttpClient` is the cheap part. The costly part sits under it: open, ready connections to each server. Share those, and almost everything else in this section follows.

Think of a taxi stand outside a station. Each taxi is a **TCP connection** that is already set up, with its TLS handshake (security setup) done. The **stand** is the connection pool.

The **dispatcher** who sends people to taxis is the handler, `SocketsHttpHandler`. An `HttpClient` is only a booking form that hands passengers to a dispatcher.

"But `HttpClient` has a `Dispose`, so I dispose it," says Neha. "That's clean code, no?" It looks clean. But a client for each call is like building a new stand, hiring a dispatcher and ordering new taxis for every passenger. Then you scrap them all when the passenger arrives. Where this comparison fails: a taxi carries one passenger at a time, and so does an HTTP/1.1 connection.

An HTTP/2 connection carries many requests at once, so one "taxi" can serve a whole queue.

In .NET words:

- **`HttpClient`** holds settings such as `BaseAddress`, default headers and `Timeout`, plus a chain of handlers.
- **`DelegatingHandler`s** work like middleware for outgoing calls: logging, authentication headers, resilience. Each one wraps the next.
- **The primary handler** (the last one, which does the network work) is normally `SocketsHttpHandler`. It owns the **connection pool**: one pool per scheme, host and port.
- **Disposing of an `HttpClient` disposes of its pool only if the client owns the handler.** A `new HttpClient()` owns its handler, so it does. Clients from `IHttpClientFactory` do not own theirs, so disposing of them is harmless.

```mermaid
flowchart LR
  Code["Your code<br/>typed client"] --> HC["HttpClient<br/>BaseAddress, Timeout"]
  HC --> H1["Logging handler"]
  H1 --> H2["Resilience handler<br/>Polly pipeline"]
  H2 --> H3["Auth header handler"]
  H3 --> P["SocketsHttpHandler<br/>connection pool"]
  P --> Net["TCP plus TLS<br/>to carrier"]
```

*Resilience lives in the handler chain. The pool at the bottom is what you must share.*

An example from `carrier-gateway` (illustrative): about 240 requests a second to Carrier A per replica, at 400 ms each, means about 96 requests in progress. Over HTTP/1.1 that needs about 96 open connections per replica. Over HTTP/2 it fits on one or two. That is one reason the read client asks for HTTP/2.

> **Boundary check:** a pool is per scheme, host and port. A carrier with two hostnames means two pools. The first request to any host still pays the full DNS, TCP and TLS cost. Pooling makes the second request cheap, never the first.

**Edge cases and exceptions:**

- **HTTP/2 has a limit on streams.** By default `SocketsHttpHandler` opens one HTTP/2 connection per server. When the server's limit of streams at once is reached, extra requests wait in a queue. Set `EnableMultipleHttp2Connections` if a busy client reaches that limit.
- **A new `HttpClientHandler` per call is the same bug** with another name. Search for it as well as `new HttpClient(`.

### Why a client per call exhausts sockets and SNAT ports

**In plain English:** every new connection uses a numbered slot for a while after it closes. Open and close connections fast enough, and you run out of slots, even though the machine is almost idle.

**The everyday comparison:** an office phone system with a fixed number of outside lines per desk. Each call takes a line. After you hang up, the line stays busy for a minute before anyone can use it again.

One long call uses one line. Hundreds of short calls a minute keep every line busy, so the next call cannot get out. Where this comparison fails: a phone system has one shared limit.

Here there are two: the operating system's temporary ports (`TIME_WAIT`) and, on App Service, Azure's SNAT allowance per destination.

If each `new HttpClient()` has its own handler, each call does a DNS lookup, a TCP handshake and a TLS handshake, sends one request and closes. Two things then go wrong at high volume:

1. **`TIME_WAIT`.** The side that closes a TCP connection first keeps the socket in `TIME_WAIT` for a while, usually about 60 seconds on Linux. With hundreds of closes a second, you hold tens of thousands of dead sockets. In the end the operating system runs out of temporary ports, and you see `SocketException` while CPU is at 20%.
2. **SNAT.** In Azure, outgoing connections to public IPs have their source address translated (SNAT). On shared App Service, each instance has a small, fixed SNAT allowance. A port is reused for the same destination IP and port only after its connection has closed and a waiting time has passed. Constantly opening new connections uses up that allowance far faster than reusing pooled ones.

"CPU is at 20%, so the machine is fine," a developer had said that evening. Manoj now has an answer: "A phone with no free line is also not hot." The cure for both is the same: **reuse connections.** A shared pool keeps a few long-lived connections per carrier and sends thousands of requests through them. On App Service, add a **NAT Gateway** when you truly need more outgoing connections at once. Do not use it to hide a client-per-call bug.

The 15 December numbers, roughly (illustrative):

- `booking-api`'s four instances shared about 30 calls a second, about 7 or 8 each.
- At a normal half-second per call, that is 4 connections in use per instance.
- At 8 seconds per call, it is 60.
- The loop's retries and the app's retries then raised the arrival rate several times.
- Each instance needed a couple of hundred connections to one address, against an allowance of 128.

> **Boundary check:** SNAT applies to outgoing connections to public addresses. Calls to private addresses through VNet integration do not use the App Service SNAT allowance at all. `booking-api` used it because it called a sister service through that service's public entry point.

**Edge cases and exceptions:**

- **`TIME_WAIT` falls on whoever closes first.** If the server closes (for example with `Connection: close`), the dead sockets pile up on the server, not on your side.
- **The sign to look for is low CPU plus `SocketException`.** If CPU is high, look for a different problem first.

> 🔗 **Deep dive:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) explains how SNAT works. It also explains why NAT Gateway helps and how its idle timeout can cause trouble. Two real production cases are worth reading. They are [Q465. HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks) and [Q987. SNAT exhaustion despite IHttpClientFactory](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory).

> **Watch out!** Pooling fixes constant opening and closing, not the number of requests at once. Say a carrier slows from 400 ms to 8 s and you keep sending 1,500 requests a second. Little's law says you then need about 12,000 connections in use. No pool fixes that. A timeout, a limit on requests at once and a cache do. By default, `SocketsHttpHandler.MaxConnectionsPerServer` has no limit, so the pool will open as many connections as your traffic asks for.

### The DNS problem with one client forever

The opposite mistake is one `static HttpClient` that lives for the whole process, on a default handler. `HttpClient` looks up DNS only when it opens a connection, and it ignores the DNS record's TTL. On a default `SocketsHttpHandler`, `PooledConnectionLifetime` is infinite.

So a pooled connection lives for ever if it is used often enough. The idle timeout is 1 minute since .NET 6. So when a carrier moves its API to a new IP during a failover, a busy static client keeps talking to the old address.

**The everyday comparison:** a map app that looked up the restaurant's address once, years ago. The restaurant moved last week, and you keep driving to the old place, because you never asked again. Where this comparison fails: a driver will notice boarded-up windows.

A pooled connection to a server that is being removed may keep "working" for a while, so nothing tells you it is the wrong place.

The fix is one line: set `PooledConnectionLifetime`. Learn suggests a value "such as 2 minutes, depending on expected DNS changes". After that time, each connection is closed once its current request finishes. The next one looks up DNS again.

In a rehearsal, Carrier A moved to a new IP (illustrative). `carrier-gateway`'s connections moved over within about two minutes, one by one, as each reached its lifetime. The old static client in the label library would have stayed on the old address until a restart.

> **Boundary check:** `PooledConnectionLifetime` limits how old an address can get. It does not make DNS faster. The new lookup still goes through whatever DNS cache is underneath. So a failover can take a little longer than the lifetime.

**Edge cases and exceptions:**

- **Requests that never end never free the connection.** A connection is replaced only after its current request finishes. So a long-lived stream (server-sent events, a gRPC stream) stays on the old address. Reconnect these streams on a schedule.
- **Too short is also a bug.** A lifetime of a few seconds is the client-per-call problem in slow motion. Use minutes, not seconds.

> 🔗 **Deep dive:** the same failure seen from the server side, where a removed primary keeps getting traffic, is in [Q466. Static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary). The System Design track's version is [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns).

### Three lifetimes that work

```mermaid
flowchart TD
  Q1{"Do you use DI and want<br/>per-dependency config?"}
  Q1 -->|"Yes"| Q2{"Does the client need cookies?"}
  Q1 -->|"No: console, library, static helper"| S["Static or singleton HttpClient<br/>on SocketsHttpHandler<br/>with PooledConnectionLifetime"]
  Q2 -->|"No"| T["IHttpClientFactory<br/>typed client per dependency"]
  Q2 -->|"Yes"| S2["Long-lived client with its own<br/>CookieContainer, not the factory"]
  T --> Q3{"Injected into a singleton?"}
  Q3 -->|"No"| OK["Default: factory rotates<br/>handlers every 2 minutes"]
  Q3 -->|"Yes"| SH["UseSocketsHttpHandler with<br/>PooledConnectionLifetime,<br/>SetHandlerLifetime infinite"]
```

*Learn's guidance comes down to two choices: short-lived clients from the factory, or long-lived clients with `PooledConnectionLifetime`.*

**The everyday comparison:** a company car pool against a car you own. The factory is the car pool: you get a car for each trip, and the fleet manager quietly swaps old cars for serviced ones every two minutes.

The static client is your own car: always there, but you must arrange its service yourself (`PooledConnectionLifetime`). Where this comparison fails: pool cars cost money per trip. Factory clients are almost free. Only the handler underneath is shared and replaced.

1. **`IHttpClientFactory` with typed clients.** This is the default for ASP.NET Core services. The factory stores **handlers**, not clients. Each `CreateClient` or typed-client request gives you a new, cheap `HttpClient` around a pooled handler. Handlers are replaced after `HandlerLifetime`, which is **two minutes** by default, so DNS changes are noticed. You also get DI, logging, named settings and a place to plug in resilience.
2. **A static or singleton client on `SocketsHttpHandler` with `PooledConnectionLifetime`.** Learn recommends this when you do not need the factory's settings. Examples are libraries, console tools, or a busy path where you want full control. You add resilience by wrapping the handler in a `ResilienceHandler` yourself.
3. **Both together.** Use `UseSocketsHttpHandler` to set `PooledConnectionLifetime` on a client the factory manages. Set `HandlerLifetime` to `Timeout.InfiniteTimeSpan` so the factory stops replacing handlers. This is the safe choice when a typed client ends up in a singleton.

> **Watch out!** Learn says to avoid `IHttpClientFactory` if your client relies on **cookies**. Pooled handlers share their `CookieContainer`. So cookies can leak between unrelated callers, and all cookies are lost when the handler is replaced. ParcelPath's one integration that uses cookies, a scraper for an old retailer website, keeps its own long-lived client.

> **Boundary check:** all three lifetimes fix constant reconnecting and old DNS. None of them limits how many requests you send, or how long each one waits. For example, a perfect pool still waits 8 seconds for a carrier that needs 8 seconds. The next few sections do that.

### Named clients, typed clients and the singleton trap

**In plain English:** a named client is a recipe you look up by a name. A typed client is a small class that wraps one dependency, with the recipe attached. The factory builds either one. Trouble starts only when something keeps one for ever. "So the class is right, and the owner is wrong?" asks Neha. Exactly that.

- **Named clients** are set up under a string name and created with `factory.CreateClient("carrier-a")`. They help when one class needs several clients with different settings. Do not build the names from user input, because each name gets its own handler and pool.
- **Typed clients** are classes that take an `HttpClient` in their constructor, such as `CarrierAClient`. `AddHttpClient<CarrierAClient>()` registers them as **transient**, and each one gets a new client over the pooled handler. They are the best default: one class per dependency, with base address, headers, timeouts and resilience in one registration. For example, when Carrier A changes its address, you change one line and not twelve.
- **The singleton trap.** A typed client injected into a singleton is created once and never replaced. It escapes the factory's replacement cycle and keeps the handler it got at start-up. That is the same DNS problem as a simple static client. Either inject `IHttpClientFactory` and create clients when needed, or give the client a `SocketsHttpHandler` with `PooledConnectionLifetime`.

> **Watch out!** Handlers run in **their own DI scope**, which lasts as long as the handler, not the incoming request. A `DelegatingHandler` that takes a scoped service, such as the current retailer's context, can give that context to a different request two minutes later. Read request data from the `HttpRequestMessage` or an `IHttpContextAccessor` at the moment of sending. Never store it in a handler field. This is the outgoing version of the captured-scope bug in [Ch 3 · ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore).

**Edge cases and exceptions:**

- **Registering a typed client twice.** A later `AddSingleton<CarrierAReadClient>()` or `AddScoped` replaces the factory's transient registration. That quietly creates the singleton trap.
- **The typed client's name is its type name.** Settings aimed at the name `"carrier-a"` do not reach `CarrierAReadClient`. It is set up under its own type name unless you pass a name.

> **Mini-challenge:** a `BackgroundService` that refreshes carrier service notices every minute takes `CarrierAReadClient` in its constructor. It works for weeks. Then Carrier A moves its API to a new IP, and only this worker keeps failing. Why, and what are two fixes?
>
> <details><summary>Answer</summary>
>
> Hosted services are singletons. So the worker kept one typed client, and with it one handler, from start-up. The factory never replaces that handler. So the pooled connections, and the old address, live as long as the process. Fix one: inject `IHttpClientFactory` (or `IServiceScopeFactory`) and get a new client on each loop. Fix two: give that client a `SocketsHttpHandler` with `PooledConnectionLifetime`. Then connections are closed even though the handler never is.
>
> </details>

### Reset streams and sockets that never come back

Two connection faults look mysterious until you know what to measure.

**HTTP/2 stream resets.** HTTP/2 carries many requests, called streams, over one connection. A message named `RST_STREAM` ends one stream, and `GOAWAY` winds down the whole connection. Either side can send them, and so can a proxy or firewall in between that decrypts the traffic. So "the partner reset us" isn't proven yet. Your own cancelled request also sends a reset, for example when an attempt timeout fires. Read the HTTP/2 error code from the `HttpProtocolException` inside your `HttpRequestException`. Then capture the frames at your edge and at theirs, and see who sent the reset first. Retry a POST only when the call is safe to repeat. A refused stream wasn't processed, but most other resets leave the result unknown.

**Too many open files.** On Linux, every open socket uses a file handle, and each process has a limit. If connections keep rising while traffic is flat, something isn't returning them to the pool. A classic cause is a response or download stream that's never disposed. Code reads the first few bytes to check a label's file type, then stops. With HTTP/1.1, that connection is still busy and can't be reused. Only the garbage collector will close it, perhaps hours later. Put `await using` on every stream and `using` on every response. Restarting pods buys time but fixes nothing. To check the repair, watch the open connection count under steady load. It should level off and stay there.

### Big downloads: stream the body and time the stalls

By default, `HttpClient` reads the **whole answer into memory** before your code gets it. That's fine for a small JSON reply. It's a problem for a file of hundreds of megabytes.

Think of emptying a water tank. You can fill one huge bucket first, or you can run a hose straight to where the water must go.

Ask to continue as soon as the headers arrive, and then copy the body in small pieces.

```csharp
using var response = await client.GetAsync(
    url, HttpCompletionOption.ResponseHeadersRead, ct);
response.EnsureSuccessStatusCode();

await using var source = await response.Content.ReadAsStreamAsync(ct);
using var stall = CancellationTokenSource.CreateLinkedTokenSource(ct);
var buffer = new byte[81920];
while (true)
{
    stall.CancelAfter(TimeSpan.FromSeconds(30));   // fresh for each piece
    int read = await source.ReadAsync(buffer, stall.Token);
    if (read == 0) break;
    await target.WriteAsync(buffer.AsMemory(0, read), stall.Token);
}
```

There's a catch. With this option, `HttpClient.Timeout` covers only the wait **up to the headers**. Reading the body needs its own limit. The code above cancels when no data arrives for 30 seconds (for illustration). A slow but moving download goes on.

**Before you use the file,** check its size or a checksum against what the sender promised. Write to a temporary name first, and rename it only when the check passes. Dispose the response, or the connection stays busy.

**The common mistake** is to switch the timeout off after a few failures. Then a dead download can wait for ever. Set the right kind of limit instead.

### Redirects can change your POST into a GET

A **redirect** is an answer that says "ask at this other address". `HttpClient` follows it for you by default, so your code sees only the last answer.

Think of post that's sent on to a new address. It arrives, but on the way the parcel was swapped for an empty postcard.

The status code decides what happens to the request.

| Status | What happens to a POST |
|---|---|
| 301, 302, 303 | It's sent again as a GET, without the body |
| 307, 308 | It stays a POST with the same body |

So your service can post an update, be redirected, fetch a page with a GET, and receive **200**. Everything looks green, and nothing was saved. A move from `http` to `https` is a typical cause.

The `Authorization` header is also dropped on an automatic redirect.

For calls that write data, turn following off. Then a redirect shows up as a failure that you can see.

```csharp
services.AddHttpClient("depot")
    .ConfigurePrimaryHttpMessageHandler(() =>
        new SocketsHttpHandler { AllowAutoRedirect = false });
```

**To find this fault,** log `response.RequestMessage.RequestUri` and its method after the call. Compare them with what you sent. Then fix the configured address.

**Don't trust the status alone.** Check that the answer contains what a successful write returns, such as an ID. For important flows, compare counts on both sides each day.

### Timeouts: four clocks and a deadline

**In plain English:** a timeout is how long you are willing to wait. Every layer of a call has one. They only work if each inner one is shorter than the one around it.

**The everyday comparison:** the timetable at a wedding. The venue has the room until 17:00, so the speeches must end by 16:00, and each speaker gets ten minutes. Give one speaker a 30-minute slot inside a 20-minute speech block, and someone gets cut off mid-sentence, probably not the one you would choose.

Where this comparison fails: a cut-off speaker sits down. A cancelled HTTP call only stops *your* waiting. The carrier may carry on and finish the work.

There are four separate clocks on an outgoing call. On 15 December, `booking-api` had only one of them, set to 100 seconds:

| Clock | Where | Default | What ParcelPath set |
|---|---|---|---|
| `HttpClient.Timeout` | Whole `SendAsync`, including every retry inside the handler chain | 100 s | Infinite on clients managed by resilience, so the pipeline controls time (see below) |
| Attempt timeout | Standard handler, innermost | 10 s | 2 s for carrier reads (about five times Carrier A's normal p99) |
| Total request timeout | Standard handler, outermost but one | 30 s | 5 s for carrier reads, 20 s for bookings |
| Caller's deadline | The incoming request's `CancellationToken` | None | Passed into every call |

**The rule: inner clocks are shorter than outer clocks, and the outer one is shorter than the user's patience.**

- A shopper choosing a slot waits a few seconds at most. A 5-second total for the carrier read, behind a cache, is generous. `booking-api` gives the gateway 6 seconds and does not retry.
- `tracking-api` does not retry either. Its week-one deadline for adding the ETA is 250 ms, with the cached ETA as the fallback.
- Always pass on the incoming request's `CancellationToken`. When the user leaves, the call stops.

The 15 December version, in numbers. A shopper waited a few seconds and gave up. `booking-api`'s call to the gateway waited up to 100 seconds. For each abandoned tap, a connection and a request stayed busy for up to 95 seconds for nobody. Little's law turned that into hundreds of connections per instance.

> **Boundary check:** a timeout turns "slow" into "failed quickly". It does not make the dependency faster. It does not undo work already sent. On a `POST`, a timeout means "unknown". That is why the idempotency section exists.

**Edge cases and exceptions:**

- **Telling timeouts apart from cancellation.** When `HttpClient.Timeout` fires, you get a `TaskCanceledException` (with a `TimeoutException` inside, since .NET 5). The pipeline's timeouts throw `TimeoutRejectedException`. Check the caller's token to tell "we gave up" from "the user left", as the code in section 4 does.
- **Linked token sources hold timers.** If you build your own deadline with `CreateLinkedTokenSource` and `CancelAfter`, dispose of it with `using`. If not, every request leaves a timer behind.

> **Watch out!** `HttpClient.Timeout` covers the *whole* handler chain, including all retries. If you leave it at 100 seconds, it does no harm. If you set it to 2 seconds "to be safe" on a client with a 5-second total pipeline timeout, it silently cancels your retries. With the resilience handler, let the pipeline control time. Either keep `HttpClient.Timeout` above the total request timeout, or set it to `Timeout.InfiniteTimeSpan` and let `TotalRequestTimeout` do the job.

> 🔗 **Deep dive:** timeouts as a pattern, and passing deadlines between services, are in [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) and [Pattern: Timeout](#dp-resilience/h-pattern-timeout). How cancellation tokens move through async code is in [Ch 2 · Async, threads and memory](#net-async-memory).

### The standard resilience handler, strategy by strategy

**In plain English:** the standard resilience handler is five safety rules around every call, in a fixed order, with sensible general numbers. Your job is to replace those numbers with ones that fit your dependency.

**The everyday comparison:** airport security. A barrier limits how many people enter the hall (rate limiter). The gate closes at a fixed time, however many times you queued (total timeout).

A bag that fails the scanner goes through again (retry). If one lane's scanner keeps failing, staff close the lane for a few minutes (circuit breaker). Each bag gets only so long on the belt (attempt timeout).

Where this comparison fails: airport staff can see why a bag failed. The pipeline sees only status codes and exceptions. So a 429 "slow down" and a 500 "I broke" look the same unless you set it up.

`Microsoft.Extensions.Http.Resilience` puts a **Polly v8 resilience pipeline** inside a `DelegatingHandler`. `AddStandardResilienceHandler()` gives you five strategies with default values. These come from Learn's *Build resilient HTTP apps* page, checked on 12 December 2026:

| Order (outer to inner) | Strategy | Defaults | What it's for |
|---|---|---|---|
| 1 | Rate limiter | Permit 1,000, queue 0 | A **bulkhead** (a wall between parts): limits requests at once to this dependency |
| 2 | Total request timeout | 30 s | Limits the whole call, including retries and waits between them |
| 3 | Retry | 3 retries, exponential backoff, jitter on, 2 s base delay | Gets past temporary faults |
| 4 | Circuit breaker | Failure ratio 10%, minimum throughput 100, sampling 30 s, break 5 s | Stops calling a dependency that's clearly failing |
| 5 | Attempt timeout | 10 s | Caps each single try |

```mermaid
flowchart LR
  In["Request"] --> RL["1 Rate limiter<br/>1,000 permits"]
  RL --> TT["2 Total timeout<br/>30 s"]
  TT --> RT["3 Retry<br/>3 x, exp, jitter"]
  RT --> CB["4 Circuit breaker<br/>10 pct of 100 in 30 s"]
  CB --> AT["5 Attempt timeout<br/>10 s"]
  AT --> Out["SocketsHttpHandler"]
```

*The breaker sits inside the retry. So it sees every attempt, and an open breaker makes the next attempt fail at once.*

Things that surprise teams:

- **What counts as a failure.** Both retry and breaker treat HTTP **500 and above, 408 and 429** as failures, plus `HttpRequestException` and `TimeoutRejectedException`. So a carrier that rate-limits you with 429s can **open your breaker**. That is usually what you want: stop sending for a while.
- **Every method is retried by default.** Learn says so clearly and gives the reason: retrying a `POST` that inserts a record can create duplicates. `options.Retry.DisableForUnsafeHttpMethods()` turns off retries for `POST`, `PATCH`, `PUT`, `DELETE` and `CONNECT`. `DisableFor(...)` lets you choose the methods.
- **`Retry-After` is obeyed.** `HttpRetryStrategyOptions.ShouldRetryAfterHeader` is `true` by default. So a 429 or 503 with `Retry-After` sets the delay before the next try. The total timeout still applies. So a `Retry-After: 20` inside a 5-second total means "fail now". That is the right answer for a shopper waiting for a list of slots.
- **The settings are checked at start-up.** The attempt timeout must not be longer than the total timeout. The breaker's sampling duration (time window) must be at least **double** the attempt timeout, "in order to be effective", as the validator says. Set a 20-second attempt timeout and leave sampling at 30 seconds, and the app fails to start. That is a good thing.
- **Add one resilience handler per client.** Learn says not to stack them. ParcelPath's `carrier-gateway` had in effect stacked two retry layers by keeping the old Polly v7 policy. If a default applies to all clients and one named client needs a different pipeline, call `RemoveAllResilienceHandlers()` first, then add the new one.
- **Retry budgets are coming.** Recent package versions add `HttpRetryStrategyOptions.RetryBudget` and `UseBudgetedRetries()`. They limit the extra load that retries can add to a struggling dependency. They are marked **experimental** (diagnostic `EXTEXP0001`) and are off by default. Check the current docs and package version before you rely on them, or build the budget yourself (implementation section 3).

> **Boundary check:** the defaults are a starting point for an unknown dependency, not a design. A 10-second attempt timeout was 25 times Carrier A's normal p99. Defaults you did not choose are still choices. In ParcelPath's case they multiplied into 64.

> **Mini-challenge:** Neha adds a client for a slow carrier endpoint that creates customs PDFs. She sets only `o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(20)` and leaves everything else at the defaults. What happens when the service starts, and what is the smallest fix?
>
> <details><summary>Answer</summary>
>
> The service fails to start. The attempt timeout (20 s) is still under the 30-second total, so that rule passes. But the breaker's sampling duration must be at least double the attempt timeout, which is 40 s, and it is still 30 s. The smallest fix is `o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(40)` or more. Then think about the total. With 20-second attempts, a 30-second total leaves room for only one attempt and a short wait. So either raise it or turn retries off for this client.
>
> </details>

> 🔗 **Deep dive:** the patterns themselves (retry with jitter, breakers, bulkheads, fallback) are taught in [Ch 9 · Circuit breaker, bulkhead, timeout and retry](#dp-resilience). The order inside one Polly pipeline is in [The order inside one pipeline: Polly's rule](#dp-resilience/h-the-order-inside-one-pipeline-polly-s-rule). This chapter is about the .NET details and ParcelPath's choices.

### The circuit breaker in .NET

```mermaid
stateDiagram-v2
  [*] --> Closed
  Closed --> Open : 10 pct of at least 100 calls fail within 30 s
  Open --> HalfOpen : break duration passes, default 5 s
  HalfOpen --> Closed : probe call succeeds
  HalfOpen --> Open : probe call fails
```

*Polly v8's breaker works on a ratio. It needs enough traffic to judge, then judges a whole time window.*

**In plain English:** a circuit breaker stops calling something that is clearly failing, for a short time. So you fail fast, not slowly, and give the other side room to recover.

**The everyday comparison:** a shop that puts a "back in five minutes" sign on the door. Customers stop trying the handle, and the shopkeeper fixes the problem in peace. After five minutes, one customer tries the door.

If it opens, the sign comes down. Where this comparison fails: the sign is per shop door, and each ParcelPath replica has its own breaker. Eight replicas are eight doors with eight signs, which open and close on their own.

Three practical points:

1. **Minimum throughput (minimum number of calls) matters at low volume.** The default is 100 calls in 30 seconds. So a dependency you call 50 times a minute never trips the breaker. For `booking-api`'s rare carrier booking calls, ParcelPath set minimum throughput to 20 and accepted a more sensitive breaker.
2. **One breaker per client, not per endpoint.** The standard resilience handler has one breaker per named client. One client may reach several hosts, as `carrier-gateway`'s shared client once did. Then a failing Carrier A opens the breaker for Carrier B too. Give each carrier its own named client. The hedging handler is different: by default it keeps a breaker **per endpoint authority** (host and port).
3. **An open breaker is your signal to use a fallback.** It throws `BrokenCircuitException` at once. That is when you show the cached status with "last updated 4 minutes ago", not an error page.

A worked example for Carrier A reads (illustrative). At 240 requests a second per replica, a 10-second window holds about 2,400 calls, far above the minimum of 50. Once 10% of them fail (240 calls), the breaker opens for 15 seconds. During that time, the replica sends Carrier A nothing.

> **Boundary check:** a breaker protects the dependency and your threads. It does not help users by itself. With no fallback behind it, an open breaker is only a faster error page.

**Edge cases and exceptions:**

- **One unlucky test call.** In half-open (testing) state, one trial call decides. If that call is slow and times out, the breaker opens again for another full break, even if most calls would now succeed.
- **Breakers per replica give partial protection.** Some replicas open and others do not. So the carrier sees less load, not none. That is usually fine. Just do not treat one replica's breaker state as the whole service's.

### Retry-After and 429s: listening when the other side says slow down

**The everyday comparison:** a receptionist who says "come back at three". A polite visitor comes back at three. A rude one knocks every five minutes and gets the door shut for the afternoon.

Where this comparison fails: a receptionist can see who is knocking. A carrier only sees your API key. So one rude layer at ParcelPath gets every layer treated as rude.

A **429** means "you, in particular, are sending too much". A **503 with `Retry-After`** means "I am overloaded or in maintenance, come back later". Both mean a dependency is asking for less load. A retry that ignores them adds load at the worst moment.

```mermaid
sequenceDiagram
  participant BK as booking-api
  participant CG as carrier-gateway
  participant CA as Carrier A
  BK->>CG: GET slots, 6 s budget, no retry
  CG->>CA: GET slots, attempt 1
  CA-->>CG: 429 Retry-After 20
  Note over CG: 20 s is beyond the 5 s total, so fail fast
  CG-->>BK: 200 cached slots, 4 min old, header X-Data-Age 240
  Note over CG: rate limiter and breaker now shed load to Carrier A
  BK-->>BK: show slots, confirm the booking by email
```

*After the fix: the carrier's 429 ends the attempt. The shopper gets recent slots and a promise of confirmation, not an error.*

ParcelPath's rules:

- **Obey `Retry-After`** (the default) and **limit the wait** with the total timeout. If the header asks for longer than the caller can wait, fail fast and use the fallback.
- **Respect the contract when you send.** Carrier A's contract allows 2,000 requests a second per API key (illustrative). `carrier-gateway` uses a **token-bucket limiter** set just under that, shared between replicas through settings. Each of 8 replicas gets 240 a second, adjusted when the replica count changes. It replaces the standard handler's limit on requests at once. A limiter you control causes fewer 429s than the carrier's own limiter.
- **When ParcelPath says 429, it says when to come back.** The rate limiter on ParcelPath's public API sets `Retry-After` when it rejects. So well-built retailer integrations wait and do not keep hitting it. Rate limiting on the server side is in [Ch 3 · ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore).
- **Treat 429 as a capacity warning, not an error to hide.** Count 429s per carrier and alert on the trend. A rising 429 rate at peak means you need a contract change, a cache or both.

> **Boundary check:** `Retry-After` is advice. It only works if every layer that retries receives it. A layer higher up that only sees "the gateway was slow" cannot obey a header it never got.

**Edge cases and exceptions:**

- **Two formats.** `Retry-After` can be a number of seconds or an HTTP date. The date form needs both clocks to agree. A few seconds of difference changes the wait.
- **Very large values.** A `Retry-After: 3600` from a carrier in maintenance should not hold a request for an hour. The total timeout limits it, and the fallback takes over.
- **Your own 429s must be truthful.** Say ParcelPath's limiter says "come back in 1 second" but stays full for 30. Then well-built retailer integrations will hit you again on schedule.

> 🔗 **Deep dive:** the Databases track explains 429s from Cosmos DB in [Q38. How should a client handle 429s, and what does retry-after tell it?](#db-interview-tier2/h-q38-how-should-a-client-handle-429s-and-what-does-retry-after-tell-it). The RAG track's 09:00 storm against Azure OpenAI is the same problem in a different place: [429s, Retry-After and backoff with jitter](#rag-multimodal-latency/h-429s-retry-after-and-backoff-with-jitter).

### Retries multiply: one owner and a budget

**In plain English:** each layer that retries multiplies the calls from every layer above it. Three careful layers can create one reckless total.

**The everyday comparison:** a passing-the-message game where each person, unsure it got through, says it four times. By the third person, the last listener hears it 64 times. Where this comparison fails: in the game, the message gets muddled. In HTTP it arrives perfectly every time, which is exactly the problem for a `POST`.

You cannot make retries safe one layer at a time. Two rules apply to the whole chain:

1. **One retry owner per chain.** Retry at the layer closest to the failing dependency, because it knows most about what failed. Every layer above gets a timeout and a fallback, but no retries. For ParcelPath:
   - `carrier-gateway` retries Carrier A.
  - `tracking-api` does not retry `carrier-gateway`.
  - The mobile app retries only when the connection fails, not on a 5xx.
2. **A budget, not a count.** "Three retries" is per request. In a full outage, every request uses all three, and load becomes four times bigger. A **retry budget** says something else: retries may add at most 10% (for example) to the traffic this client sends. When failures are rare, every failure gets its retries. When everything fails, retries stop.

```text
Before: 4 x 4 x 4   = 64 calls per booking tap
After:  1 x 1 x 2   = 2 calls per slot read, worst case
        1 x 1 x 1   = 1 call per booking POST
With a 10% budget, during a full outage:
        about 1.1 calls per slot read on average
```

> **Boundary check:** a budget protects the dependency, not the user. When the budget runs out, requests fail without retrying. So the answer for the user must come from a fallback. Budgets are also per client per replica. If 30 replicas each allow 10%, the total is still 10%, but only if they all count the same way.

**Edge cases and exceptions:**

- **Hidden retry layers.** Azure SDK clients retry by default. Mobile networking libraries may too. An API Management policy can add another. Count every layer, not only the ones in your code.
- **Retries inside retries in one process.** An old Polly v7 policy left next to the standard handler is two layers in one service. That is what `carrier-gateway` had.

> **Mini-challenge:** in January someone adds an API Management `retry` policy with `count="2"` in front of `booking-api`, "for resilience". With the settings after the fix, what is the worst-case number of carrier calls for one slot read now, and what would you do?
>
> <details><summary>Answer</summary>
>
> API Management makes up to 3 attempts, `booking-api` 1 and the gateway 2. That is 3 x 1 x 2 = 6 per slot read. (The mobile app now retries only when the connection fails, so it does not multiply the 5xx case.) Remove the gateway policy. Or make it retry only on connection failures that never reached `booking-api`. The amplification audit (counting how much retries multiply) in Template 2 exists to catch exactly this pull request.
>
> </details>

> 🔗 **Deep dive:** budgets and the multiplication audit as general patterns: [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) and [Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit).

### Idempotency is per operation, not per client

**In plain English:** an operation is idempotent if doing it twice has the same result as doing it once. That property, not the HTTP library, decides if a retry is safe.

**The everyday comparison:** pressing a lift button twice does not call two lifts. Phoning a pizza order twice might bring two pizzas, unless you give an order number the shop knows. The idempotency key is that order number.

Where this comparison fails: the pizza shop remembers your number all evening. A carrier keeps keys only for a limited time. A retry after that time is a new booking.

The most important resilience decision is not in the handler. It is knowing, for each operation, **what happens if it runs twice**.

| ParcelPath operation | Method | Safe to run twice? | Policy |
|---|---|---|---|
| Get parcel status from carrier | `GET` | Yes, read-only | Retry and hedge allowed |
| Get available delivery slots | `GET` | Yes | Retry allowed; cache 60 s |
| Book a delivery slot | `POST` | **No**, unless it has a key | No retry. Send `Idempotency-Key`; if Carrier A respects it, retry with the same key |
| Cancel a booking | `DELETE` | Usually yes, but the second call may return 404 | Retry; treat 404 as success |
| Update delivery instructions | `PUT` | Yes, if it replaces the whole resource | Retry allowed with the same body |
| Retailer webhook delivery | `POST` | Receiver must remove duplicates by event ID | Retry with the same event ID; the outbox drives it |

The hard case is a **timeout on a call that is not safe to repeat**. A timeout does not mean failure. It means **unknown**: the booking might exist. You have three options:

1. **Idempotency key.** Create a key once for each booking intention (ParcelPath uses its own `bookingRequestId`). Send it on every attempt, and let the carrier return the first result for a repeat. This is only safe if the carrier's docs say it respects the key. Carrier A does. Carrier B does not.
2. **Check before you retry.** For Carrier B, after a timeout, `booking-api` searches by ParcelPath's client reference. If a booking exists, it uses it. If not, it books again.
3. **Do not retry during the request.** Record the intention with an outbox (saved message to send later). Return "booking pending" to the retailer, and let a background worker settle it.

> **Aha!** The standard handler's `DisableForUnsafeHttpMethods()` is a safety net, not a design. The design is a table like the one above, owned by the team, with each `POST` marked "keyed", "check then retry" or "never retry".

> **Boundary check:** an idempotency key makes *repeats* safe. It does not make a different request with the same key safe. It only works while the receiver still keeps the key. Read the partner's documentation for both points.

**Edge cases and exceptions:**

- **Same key, different body.** If a retry sends the same key with a different slot, the receiver should reject it, not silently return the old booking. The IETF draft suggests an error for this case. Check what your carrier does.
- **Two attempts at once.** A timeout followed by a quick retry can put two requests with the same key in progress together. The receiver must lock on the key, or both may succeed.
- **The background worker must use the same key.** A worker that finishes "pending" bookings with a new key destroys the whole design.

> 🔗 **Deep dive:** how an idempotency key works from start to end, including duplicates at the same time, is in [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) and [Q29. Design idempotency keys for a payments API that must handle concurrent duplicates](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates). The unknown-result pattern for money is in [2. Capture with an idempotency key and an unknown outcome](#fin-payments/h-2-capture-with-an-idempotency-key-and-an-unknown-outcome), and the outbox in [Ch 3 · The dual-write trap and the outbox](#messaging-outbox).

### Hedging: racing the slow request

**Retry** waits for a failure, then tries again. **Hedging** does not wait for failure. If the first attempt has not answered within a set delay, it starts a second attempt **at the same time**. It takes whichever answers first and cancels the other.

**The everyday comparison:** you phone one taxi firm. If no car is confirmed within a couple of minutes, you phone a second firm, take whichever arrives first and cancel the other. Where this comparison fails: a cancelled taxi never leaves the stand.

A cancelled HTTP request may already be running on the carrier's server, so the losing request still costs them work.

"Two calls at once? We just learned not to do that!" says Neha. Kavita agrees, almost: "Not when they're drowning. Only when they're fine, and one answer got stuck." So it helps with **tail latency** (the few very slow requests) on a dependency that is otherwise healthy. One example is a GC (memory clean-up) pause on one carrier server or one slow replica.

`AddStandardHedgingHandler()` chains:

- **Total request timeout:** 30 s.
- **Hedging:** minimum attempts 1, maximum attempts 10, delay 2 s.
- **Per endpoint:** a rate limiter, a circuit breaker and a 10 s attempt timeout. The pool of breakers is keyed by URL authority (scheme, host and port), so hedges avoid an endpoint whose breaker is open.

You can send hedges to different endpoints with ordered or weighted groups.

Where ParcelPath uses it: Carrier B has two regional read endpoints for tracking status. `carrier-gateway` sends a hedge for Carrier B status reads to the second endpoint after 800 ms, about Carrier B's p95 (illustrative).

In the load test, that cut Carrier B's p99 from 3.1 s to 1.2 s (illustrative), for about 5% extra read calls.

Where you must not use it:

- **Never on operations that are not safe to repeat.** Two booking `POST`s at the same time are two bookings.
- **Not during overload.** Hedging adds load exactly when a dependency is slow. If it is slow because it is overwhelmed, as Carrier A was, hedging is just a politer retry storm. Set the hedge delay near p95 so hedges stay rare. Keep the maximum attempts low, and let the breakers per endpoint stop hedges to a sick endpoint.
- **Not when the dependency charges per call or limits your rate tightly,** unless you count hedges in the budget.

> **Boundary check:** hedging helps only when slowness is random and independent. If both endpoints use the same slow database, the hedge is just as slow, and you have doubled the load on it.

**Edge cases and exceptions:**

- **Cancelled hedges still count.** The carrier's rate limiter counts the losing request too. Include hedges in the limiter and the budget.
- **Monitoring shows two attempts.** A dashboard that counts attempts as "retries" will report hedging as a retry storm. Tag hedged attempts separately.

> 🔗 **Deep dive:** the general pattern is in [Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency) and [Pattern: Hedging](#dp-resilience/h-pattern-hedging).

### Caching the answers: HybridCache

A parcel's tracking status changes perhaps five to ten times in its life. ParcelPath was asking the carrier on every page view. At peak that is up to 9 million lookups an hour (illustrative). Most were for parcels whose status had not changed since someone last asked.

**In plain English:** HybridCache keeps a copy of an answer in this process's memory and in Redis. When many requests want the same missing answer at once, only one of them goes to fetch it.

**The everyday comparison:** your desk drawer and the office records room. You check your drawer first (L1), then the records room (L2). If neither has the file, one clerk goes to the archive, and everyone else who asked for the same file waits for that clerk.

Where this comparison fails: there is one clerk per office floor, not per building. Each replica only coordinates its own callers. The next section is about that.

**HybridCache** is .NET's answer to "cache-aside (check the cache, else load and save), done properly":

- **Two levels.** **L1** is memory inside the process (`MemoryCache`). **L2** is any `IDistributedCache` you register, Redis for ParcelPath. A miss in L1 checks L2. A miss in both calls your factory and saves the result in both.
- **Stampede protection.** For one `HybridCache` instance, only **one** caller at a time runs the factory for a given key. All others wait for that result. The factory's cancellation token is only cancelled when *all* waiting callers have cancelled.
- **Serialisation (turning objects into bytes) is built in.** `string` and `byte[]` are handled directly, and everything else uses `System.Text.Json` by default. You can plug in protobuf or MessagePack serialisers. For Native AOT, use source-generated serialisation.
- **Object reuse.** By default each caller gets its own copy, built from the stored bytes, which is safe. Mark a cached type `sealed` and `[ImmutableObject(true)]`, and HybridCache may give the same object to many callers. That saves CPU and memory work.
- **Limits.** `MaximumPayloadBytes` defaults to **1 MB** and `MaximumKeyLength` to **1,024 characters**. Entries that are too big are logged and not cached. That is a quiet way for a cache to stop working.
- **Tags.** You can tag entries and call `RemoveByTagAsync`. Tag removal is **logical**: HybridCache notes "ignore anything with this tag created before now", and old values stay until they expire. `RemoveByTagAsync("*")` marks everything as old.

**Status, as of December 2026:** HybridCache became **GA on 12 March 2025** with `Microsoft.Extensions.Caching.Hybrid` 9.3.0. The base type is part of .NET 9's caching libraries. The package also supports older versions, including .NET 8 and .NET Framework 4.7.2.

So all 40 ParcelPath services can use it, not only those on .NET 10. Other libraries implement the same abstract `HybridCache` type. Learn names FusionCache.

> **Watch out!** Removing an item reaches the current server and L2, but **not the L1 on other servers**. Learn says this clearly. Say `carrier-gateway` runs 8 replicas and you remove a key on one. The other 7 keep serving their L1 copy until its `LocalCacheExpiration` passes. Keep L1 lifetimes short, seconds not minutes, for anything that changes. As of .NET 10, the Microsoft version has no backplane (a channel to tell other servers to drop items).

> **Boundary check:** HybridCache decides *how* to cache, not *whether* old data is acceptable. Every expiry time is a product decision about how old an answer a shopper may see.

**Edge cases and exceptions:**

- **Caching "not found".** A factory that returns `null` for a parcel the carrier does not know yet can cache that `null` like any other value. Then a brand-new parcel shows "not found" until the entry expires. Give these misses a short expiry, or do not save them (the entry flags control saving; check the current docs).
- **Errors are not cached.** If the factory throws, the next caller tries again. In an outage, that means every new request calls the carrier. That is why the breaker and the last-known-good copy sit behind the cache.
- **Two versions during a deployment.** Old and new replicas read the same L2 keys. If the shape of the cached type changes, put a version in the key prefix, so neither version reads the other's entries.

### A cached object is shared, so don't change it

An in-process cache such as `IMemoryCache` stores a reference to your object, not a copy. Every caller that reads the entry gets the very same object. If one request changes it, all later requests see the change.

Say a request reads the cached carrier price list. One retailer has a 10% discount (for illustration), so the code lowers each price in that list. Now other retailers see discounted prices until the entry expires. A second discounted request lowers them again. Each replica has its own memory, so only some answers are wrong, which makes the bug hard to reproduce. A plain `List` that's changed while others read it can also fail or give half-updated data.

Treat everything you cache as read-only. Use records with `init` properties and read-only collections. When a caller needs a different version, build a new object from the cached one, as here:

```csharp
var mine = cached.Prices
    .Select(p => p with { Amount = p.Amount * 0.9m })
    .ToList();
```

HybridCache gives each caller its own copy by default. It shares one instance only when the type is `sealed` and marked `[ImmutableObject(true)]`. That mark is your promise that nothing changes it, and the compiler doesn't check the promise for you.

To test this, read a value, apply the change for one retailer, then read again as another. The second read must show the original prices.

### Stampede protection, and where it stops

```mermaid
flowchart LR
  subgraph R1["Replica 1"]
    A1["500 callers"] --> F1["1 factory call"]
  end
  subgraph R2["Replica 2"]
    A2["500 callers"] --> F2["1 factory call"]
  end
  subgraph R8["Replica 8"]
    A8["500 callers"] --> F8["1 factory call"]
  end
  F1 --> L2["Azure Managed Redis L2<br/>miss"]
  F2 --> L2
  F8 --> L2
  L2 --> C["Carrier A<br/>8 calls, not 4,000"]
```

*HybridCache joins identical calls within each replica. Across replicas you still get one call per replica. That is usually fine, and sometimes it is not.*

**The everyday comparison:** one queue per shop, not one for the whole street. Each shop sends one assistant to the storeroom for the sold-out item. Eight shops send eight assistants.

Where this comparison fails: shops do not share a storeroom. Replicas do share L2. So most of the time, a replica's miss is answered by Redis and never reaches the carrier.

For ParcelPath, 8 calls instead of 4,000 is a good result. It is no longer enough when:

- **There are many replicas.** A service on 280 pods sends 280 identical rebuilds when a busy key expires. The real case is [Q518. HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod).
- **The rebuild is costly.** A 2-second carrier call made by 8 replicas is fine. An 18-second report is not.
- **Keys expire at the same time.** Status entries all cached at 18:00 all expire at 18:01.

The extra tools, best first:

1. **Add jitter to the TTL** (a small random extra time), so keys do not all expire together.
2. **Refresh early,** before expiry, for the busiest keys.
3. **Use a short distributed lock** (a lock shared by all servers) around rebuilds of truly costly keys.

These are taught in [6. Failure mode 1: the cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) and [Stampede fixes](#sd-caching/h-stampede-fixes). ParcelPath only needs jitter. Carrier status gets 60 seconds plus up to 15 seconds of random jitter in L2, and 5 seconds in L1.

> **Mini-challenge:** for peak week, `carrier-gateway` runs 24 replicas. One very busy parcel key expires from L2. About how many carrier calls follow, and does the 0 to 15 seconds of L2 jitter reduce that number?
>
> <details><summary>Answer</summary>
>
> Up to 24: one for each replica that gets a request for that key before the first rebuild reaches L2. In practice it is fewer, because replicas that check L2 after the first rebuild find the value there. Jitter does not help a single key, because the key has one L2 entry with one expiry time. Jitter spreads out the expiry of *many* keys cached at the same moment, so they are not all rebuilt in the same second. For one key that is truly busy and costly, refresh it early or lock the rebuild.
>
> </details>

**Serve old data on failure.** HybridCache has no built-in "return the expired value if the factory throws". ParcelPath keeps a second, longer-lived "last known good" entry per parcel (24 hours, in Redis only). When the carrier call fails, or the breaker is open, `carrier-gateway` returns that entry with its age.

It is the same idea that kept `tracking-api` calm on 15 December, now used for every carrier read.

### Output caching for the public tracking endpoint

**In plain English:** output caching remembers a whole response. It gives it straight back to the next caller who asks the same question, without running your code.

**The everyday comparison:** a station that prints the next hour's departures and hands out copies at the door, so travellers do not queue to ask the clerk. Where this comparison fails: everyone at a station wants the same timetable.

ParcelPath's responses differ by retailer. So each printed copy must be labelled per retailer, or retailer Y walks away with retailer X's sheet.

HybridCache caches **data** inside your code. **Output caching** caches whole **HTTP responses** at the endpoint, so a hit never runs your handler at all. ASP.NET Core's output caching middleware (`AddOutputCache`, `UseOutputCache`, then `.CacheOutput(...)` on each endpoint) has these defaults:

- **What's cached:** only `GET` and `HEAD` requests, and only **200** responses.
- **What's not:** responses that **set cookies**, and responses to **authenticated** requests.
- **Expiry:** 60 seconds by default. `SizeLimit` is 100 MB and `MaximumBodySize` is 64 MB.
- **Cache key:** by default the whole URL, including the query string. `SetVaryByQuery`, `SetVaryByHeader` and `VaryByValue` make it narrower or add to it.
- **Locking is on by default.** Requests at the same moment for the same uncached response wait for the first one. This is the middleware's own stampede protection. `SetLocking(false)` turns it off.
- **Tags and eviction (removal).** Tags plus `IOutputCacheStore.EvictByTagAsync` remove groups of entries.
- **Middleware order.** `UseOutputCache` must come after `UseCors`, after `UseRouting` in controller apps, and after `UseAuthentication` and `UseAuthorization`. If not, it can serve one user's cached content to another.
- **Shared storage.** For a cache shared by replicas, use `AddStackExchangeRedisOutputCache` from `Microsoft.AspNetCore.OutputCaching.StackExchangeRedis`. Learn advises against `IDistributedCache` for output caching, because it lacks the atomic (all-in-one-step) operations that tagging needs.

ParcelPath's public endpoint, `GET /v1/track/{trackingNumber}`, serves retailer tracking widgets. Sanjay's review found two traps:

1. **The API key makes the request "authenticated".** Retailer widgets send an API key, and ParcelPath's authentication handler turns it into a signed-in identity. So the default policy cached **nothing**, and the team almost shipped believing it worked. Load tests showed a 0% hit rate.
2. **Responses differ by retailer.** The branding and which events are shown depend on the retailer's plan. A policy that just allowed authenticated caching would have served retailer X's view to retailer Y.

The fix was a named policy that:

- allows caching for this endpoint only;
- **keeps a separate copy per retailer ID claim** with `VaryByValue`, never per raw API key, which must never be in a cache key;
- expires after 15 seconds;
- tags entries by tracking number, so a carrier webhook can remove a parcel's cached pages the moment its status changes.

Sanjay approved it on one condition: a test that proves two retailers never get each other's cached response.

> **Boundary check:** an output cache hit skips your handler completely, including any logging, auditing or counting per request inside it. If a retailer pays per lookup, count requests in middleware that runs before the cache, not in the handler.

**Edge cases and exceptions:**

- **Headers are cached with the body.** A header for one request, such as a correlation ID, is sent again to every caller who gets the cached copy. Add such headers in middleware after the cache, or not at all.
- **Anything that sets a cookie turns caching off.** An authentication method may refresh a cookie on the way out. This quietly gives a 0% hit rate, just like the API key trap.
- **Random query values.** Tracking links with random marketing parameters make a new cache key for every click. Vary only by the query keys you use, as the policy does with `lang`.

> **Why output caching, and not the cache of Front Door?** One tracking answer differs for each retailer, and it must disappear when the parcel's status changes. The output cache sees the retailer ID and deletes by tag at once. Removing a file from a worldwide edge takes a while. Front Door is better for logos, scripts and public pages. **I'd change when** the answer is the same for everybody and may be a minute old. [Duel in detail](#why-redis/h-redis-or-a-cdn)

> 🔗 **Deep dive:** output caching, Front Door and API Management caching as layers: [ASP.NET Core output caching](#sd-caching/h-asp-net-core-output-caching), [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) and [Q483. Random query parameters bust the output cache](#sa-m10/h-q483-random-query-parameters-bust-the-output-cache).

### Redis underneath: Azure Managed Redis

**In plain English:** Redis is the shared memory behind both caches. Moving it means moving a dependency that can fail in its own ways. It is not just changing a setting.

ParcelPath's L2 cache, and from January its output cache store, live in Redis. During peak week HybridCache used the existing Azure Cache for Redis instance as L2. In January the platform team moves it to **Azure Managed Redis**:

- **Retirement dates:** Azure Cache for Redis Enterprise retires on 31 March 2027, and Basic, Standard and Premium on 30 September 2028.
- **Connection changes:** Azure Managed Redis listens on TLS port **10000**, not 6380. So connection strings and firewall rules change.
- **Authentication:** it supports Microsoft Entra sign-in with managed identities through the `Microsoft.Azure.StackExchangeRedis` package. ParcelPath turns off access keys.

The cache design itself (tiers, clustering policy, eviction, saving to disk) is taught elsewhere. Start with [Azure Managed Redis](#sd-caching/h-azure-managed-redis) and [Azure Managed Redis](#azs-databases/h-azure-managed-redis). Then read the migration cases in [Q501. Sequencing 180 caches before two retirement dates](#sa-m11/h-q501-sequencing-180-caches-before-two-retirement-dates) and [Q508. Reconnect storm after a maintenance failover](#sa-m11/h-q508-reconnect-storm-after-a-maintenance-failover).

**Edge cases and exceptions:**

- **The new cache starts empty.** After the switch, the hit ratio starts at zero, and carrier traffic jumps until the cache fills again. Use the cache load formula below to size the jump. Switch at a quiet hour, never during peak.
- **Port and firewall changes.** Port 10000 must be open in every network rule between the services and Redis. If not, the switch fails with a connection timeout, which looks like a slow cache.

> **Watch out!** A cache is a dependency too. If Redis is slow, HybridCache's L2 read is slow. A cache that is slower than no cache is a real kind of failure ([Q522. A sick cache slower than no cache](#sa-m11/h-q522-a-sick-cache-slower-than-no-cache)). Give the Redis connection short timeouts. Make sure a Redis outage falls back to "L1 plus carrier calls within the rate limit", not "every request waits for Redis".

## Boundaries, trade-offs and anti-patterns

Every tool here can also make a bad evening worse. For example, a retry helps with one lost call, and hurts when the carrier is already too busy.

### When to use what

"Seven tools," says Divya. "Which one do I pay for first?" Kavita needs no time for this one: "The timeout. Without it, none of the others gets a chance." It comes with the standard resilience handler.

- **`IHttpClientFactory` with typed clients** for every outgoing HTTP dependency in an ASP.NET Core or worker service. One typed client per dependency, with its settings in one place.
- **A static `HttpClient` on `SocketsHttpHandler` with `PooledConnectionLifetime`** in libraries, command-line tools, Azure Functions helpers without DI, and anywhere a factory is too much.
- **The standard resilience handler** as the default on every typed client, set per dependency. Take the attempt timeout from the dependency's p99 and the total timeout from the caller's patience. Turn retries off for unsafe methods.
- **A custom pipeline (`AddResilienceHandler`)** when you need a token-bucket limiter, a fallback, a budget or different rules per operation.
- **Hedging** for read-only calls with some very slow requests and spare capacity, best across independent endpoints.
- **HybridCache** for data that is read far more often than it changes, with an L2 when you run more than one replica.
- **Output caching** for `GET` endpoints that are public, anonymous or separated per tenant, with a short freshness time.

### When NOT to use them

- **A new client for each call**, anywhere, ever. Not even "only in this helper".
- **Retries at several layers** of the same call chain, or retries without jitter. For example, 1,000 clients that all wait exactly 2 seconds come back at the same moment.
- **Retries on operations that are not safe to repeat**, without a key the other side respects, or a check-then-retry step.
- **Hedging** on writes, during overload, or against a dependency that limits you tightly.
- **A typed client captured in a singleton** without `PooledConnectionLifetime`.
- **`IHttpClientFactory` for cookie-based clients.**
- **HybridCache for data where a write must be seen at once on all replicas.** L1 on other replicas can be old until it expires.
- **Output caching keyed by raw secrets**, or on endpoints whose response depends on the user, unless the key changes with that user or tenant.
- **Raising `HttpClient.Timeout` to "fix" slowness.** It moves the queue from the dependency into your own memory.

### Hard boundaries and costs

- **Little's law always applies.** Calls in progress = rate × latency. If latency rises 40 times, connections, memory and SNAT ports must rise 40 times, unless a timeout, a limiter or a cache stops it.
- **SNAT allowances are limited** on App Service and on default outbound routes. Pooling reduces constant reconnecting. NAT Gateway raises the limit. Neither removes the need for timeouts.
- **Breakers need volume.** A ratio-based breaker on a client with little traffic may never open. Adjust `MinimumThroughput` and accept that it becomes more sensitive.
- **Validation rules:** the attempt timeout is at most the total timeout, and the sampling duration is at least double the attempt timeout. If not, start-up fails.
- **HybridCache joins calls within one instance only.** Its removal does not reach L1 on other replicas, and its tag removal is logical, not physical.
- **By default, output caching skips authenticated requests,** and `IDistributedCache` is not a supported store for it.
- **Retry budgets in `Microsoft.Extensions.Http.Resilience` are experimental** (`EXTEXP0001`) and off by default; check the current docs.

> **Mini-challenge:** Divya wants drivers' "parcel delivered" updates to show in the retailer's tracking widget at once. Retailers complain that the widget is behind their own systems. The widget path has a 15-second output cache and HybridCache with a 5-second L1. Which part do you change?
>
> <details><summary>Answer</summary>
>
> Neither expiry time, at first. The carrier webhook already removes both caches by tag, and the HybridCache removal reaches L2 and the local L1. The remaining delay is the L1 on other replicas, up to 5 seconds, plus any copy cached further out. That could be in the retailer's own widget or a CDN. If "at once" means "within a few seconds", you already meet it. Show the time of the update in the widget. If it truly means reading your own write at once, a per-replica L1 is wrong for this endpoint. Skip L1 for that read, and accept the extra Redis traffic.
>
> </details>

> **How to choose:** give every outgoing dependency one typed client from `IHttpClientFactory`, with the standard resilience handler set for that dependency. Set the attempt timeout near its p99 and the total timeout under the caller's patience. Allow retries only for operations that are safe to repeat or have a key, and only at the layer closest to the dependency. Use jitter, `Retry-After` and a budget. Put a limiter under the partner's contract and a breaker in front of a fallback. Cache reads in HybridCache over Azure Managed Redis, with short L1 lifetimes and jittered L2 lifetimes. Hedge only the slow tail of reads on healthy dependencies.

## Templates, formulas and runbooks

The first template is a promise on paper, the second is a small sum, and the runbook is for the evening when the box is red.

### Template 1: the client contract

Every outgoing dependency at ParcelPath now has one of these contracts. "Who fills in the line about what users see?" asks Neha. "I do," says Divya. "It's the only line that my retailers will ever notice." The contract is saved in the calling service's repository next to the typed client. Manoj's pipeline template fails the build if a typed client has none ([Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops) shows the check).

```yaml
# client-contracts/carrier-a.yaml
dependency: Carrier A tracking and booking API
owner: carrier integration team
client: CarrierAClient (typed, IHttpClientFactory)
lifetime: factory default handler rotation, 2 min
contract_limit_rps: 2000        # illustrative, from the carrier contract
client_limit_rps_per_replica: 240
timeouts:
  attempt: 2s                    # carrier p99 is about 400 ms (illustrative)
  total_read: 5s
  total_booking: 20s
retry:
  owner: carrier-gateway         # nobody above this retries
  reads: 1 retry, exponential, jitter, honour Retry-After
  booking_post: keyed, Idempotency-Key = bookingRequestId
  budget: 10% extra load
breaker: ratio 10%, min throughput 50, sampling 10s, break 15s
hedging: none for Carrier A (single endpoint)
cache:
  status: HybridCache L1 5s, L2 60s + 0-15s jitter
  last_known_good: 24h, Redis only
fallback: last known good with age; booking returns pending
alerts: 429 rate > 1% for 5 min; breaker open; p99 > 2s
```

> **Boundary check:** a contract file is a promise, not a mechanism. It is only true while the code matches it. Manoj's check confirms the file exists. Reviewers must still check that the numbers in the registration match the numbers in the file.

**Edge cases and exceptions:**

- **Two clients, one contract limit.** The read and booking clients each have their own limiter, but Carrier A's 2,000 a second is per API key. Divide the contract between them on paper, or one client can starve the other.
- **Replica counts change the maths.** 240 a second per replica is safe at 8 replicas. At 10, it is 2,400 against a limit of 2,000. Calculate again when scale settings change.

### Template 2: the retry amplification audit

Do this once for each call chain, and again every time someone adds a layer. Neha turned it into a short checklist in the pull request template:

```text
Call chain: ______________________________

Layer          Retries  Attempts  Timeout  Owner?
-------------  -------  --------  -------  ------
client app        __       __       __      y/n
edge/gateway      __       __       __      y/n
service A         __       __       __      y/n
service B         __       __       __      y/n
handler(s)        __       __       __      y/n

Product of attempts:        ____  (target 2 or 3)
Exactly one layer owns retries?   y/n
Every timeout shorter than the one above?   y/n
Unsafe methods excluded or keyed?   y/n
```

### Formulas

```text
Retry amplification
  A = product over layers of (1 + retries)

In-flight calls (Little's law)
  in_flight = arrival_rate x latency
  1,500 rps x 0.4 s =    600
  1,500 rps x 8 s   = 12,000

Connections needed per replica, HTTP/1.1
  about in_flight / replicas

Timeout ladder
  attempt x (retries + 1) + backoff < total
  total < caller timeout < user patience

Breaker sampling rule
  sampling_duration >= 2 x attempt_timeout

Cache load on the carrier
  carrier_rps = lookups x (1 - hit_ratio)
                + replicas x keys_expiring / s
```

A worked example for peak. 9 million lookups an hour is 2,500 a second (illustrative). With an 85% hit ratio across L1, L2 and output cache, the dozen carriers together get about 375 calls a second.

Each replica adds a few as keys expire. That is well inside the contracts. Without the cache, 2,500 a second would have broken Carrier A's contract on a normal evening.

> **Mini-challenge:** check the timeout steps for the booking client in section 1. There are 8-second attempts, the default 3 retries with a 2-second exponential base delay, and a 20-second total. Carrier A is so slow that every attempt times out. How many booking attempts really happen?
>
> <details><summary>Answer</summary>
>
> About two. Attempt 1 runs from 0 to 8 s. A wait of about 2 s follows, so attempt 2 runs from about 10 to 18 s. The next wait is about 4 s, which ends after the 20-second total. So the total timeout fires during the wait. The full ladder `8 x 4 + 2 + 4 + 8` is far above 20. So the "3 retries" in the settings can never all happen. That is safe here, because bookings have keys. But the contract should say "up to 2 attempts", not 4.
>
> </details>

### Runbook: socket or SNAT exhaustion

1. **Confirm the sign.** You see `SocketException` now and then, or timeouts while connecting, and CPU is low. The message may be "An attempt was made to access a socket in a way forbidden" or "Only one usage of each socket address".
   - On App Service, open *Diagnose and solve problems* and check **SNAT Port Exhaustion**.
   - On Container Apps or AKS, check `TIME_WAIT` counts inside the container with `ss -s`, if the image has a shell. Chiseled images don't, so use an ephemeral debug container.
2. **Find constant reconnecting.** Look for `new HttpClient(` without a shared handler, `HttpClientHandler` created per call, typed clients kept in singletons, and `PooledConnectionLifetime` set to seconds.
3. **Find slowness.** Check whether a dependency became slow. If it did, calls in progress grew by Little's law, even with perfect pooling.
4. **Reduce the damage.**
  - Add instances (more instances means more SNAT ports) as a short-term fix.
   - Shorten attempt timeouts.
  - Turn off retries in upper layers through settings.
   - Serve cached data.
5. **Fix.**
   - Move to factory-managed or static pooled clients.
  - Add a concurrency or rate limiter for each dependency.
  - On App Service that truly needs many outgoing connections at once, add a **NAT Gateway** through VNet integration.
6. **Prove it.** Run a load test with the dependency made slow (implementation section 8) and check that the number of connections stays flat.

### KQL: who is calling the carrier, and how often do they retry?

"Can we see the 64 without a whiteboard?" asks Vikram. Yes. Application Insights records each outgoing HTTP attempt as a dependency. A retry storm shows up as more dependency calls than incoming requests, grouped by the operation that caused them. The KQL chapter in the Observability and SRE track goes deeper ([#sre-kql](#sre-kql)).

```kusto
// Attempts per user operation to Carrier A, last hour
AppDependencies
| where TimeGenerated > ago(1h)
| where Target has "carrier-a"
| summarize attempts = count(),
            failures = countif(Success == false),
            p99 = percentile(DurationMs, 99)
            by OperationId, AppRoleName
| summarize ops = count(),
            avg_attempts = avg(attempts),
            max_attempts = max(attempts),
            p99_ms = max(p99)
            by AppRoleName
| order by avg_attempts desc
```

On 15 December this query would have shown `carrier-gateway` with an average of 11 attempts per operation (illustrative). After the fix, the same query shows 1.03.

> **Watch out!** Sampling (keeping only some records) changes the counts. The Azure Monitor OpenTelemetry Distro for .NET keeps 5 traces a second by default, so `count()` shows too few dependency calls. Add up the `ItemCount` column for totals. Averages per operation only make sense when whole traces are kept or dropped together.

## Azure and code implementation

Short of time? Read section 4 first. It's the code that ends the second driver at the door.

> [!CAUTION]
> By default, retry applies to every HTTP method, including `POST`. A retried booking can happen twice.

All code targets **.NET 10 and C# 14**. ParcelPath standardises on the LTS release, not .NET 11 (an STS release, out since 10 November 2026). [Ch 1](#net-modern-dotnet) explains why.

The packages are `Microsoft.Extensions.Http.Resilience` and `Microsoft.Extensions.Caching.Hybrid` from the .NET 10 set. Option names below match Learn as of December 2026. Where a name is newer or experimental, it is marked "shape only — check the current docs".

### 1. The carrier client: typed, factory-managed, one resilience owner

```csharp
// carrier-gateway/Program.cs
using System.Net;
using Microsoft.Extensions.Http.Resilience;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddOptions<CarrierOptions>("carrier-a")
    .BindConfiguration("Carriers:A")
    .ValidateDataAnnotations()
    .ValidateOnStart();

// Reads: retries allowed, short timeouts.
builder.Services
    .AddHttpClient<CarrierAReadClient>(c =>
    {
        c.BaseAddress = new Uri(builder.Configuration["Carriers:A:BaseUrl"]!);
        c.Timeout = Timeout.InfiniteTimeSpan;        // the pipeline owns time
        c.DefaultRequestVersion = HttpVersion.Version20;
        c.DefaultVersionPolicy = HttpVersionPolicy.RequestVersionOrLower;
    })
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(2);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(5);

        o.Retry.MaxRetryAttempts = 1;                // jitter and Retry-After stay on
        o.Retry.Delay = TimeSpan.FromMilliseconds(200);

        o.CircuitBreaker.FailureRatio = 0.10;
        o.CircuitBreaker.MinimumThroughput = 50;
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(10); // >= 2 x attempt
        o.CircuitBreaker.BreakDuration = TimeSpan.FromSeconds(15);
    });

// Bookings: a separate client, so read retries never touch a POST.
builder.Services
    .AddHttpClient<CarrierABookingClient>(c =>
    {
        c.BaseAddress = new Uri(builder.Configuration["Carriers:A:BaseUrl"]!);
        c.Timeout = Timeout.InfiniteTimeSpan;
    })
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(8);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(20);
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(30);
        o.CircuitBreaker.MinimumThroughput = 20;     // low-volume client
        // Retries stay ON for this client, but only because every booking
        // carries an Idempotency-Key that Carrier A documents it honours.
        // For Carrier B, which doesn't, we call DisableForUnsafeHttpMethods().
    });

var app = builder.Build();
app.Run();
```

Why two clients for one carrier? The resilience pipeline belongs to the client, and reads and bookings need opposite rules. Two typed clients with the same base address share only settings. Each gets its own handler, pool and breaker. So a breaker opened by slow reads does not block bookings, and the other way round.

The read client itself is short:

```csharp
public sealed class CarrierAReadClient(HttpClient http)
{
    public async Task<CarrierStatus?> GetStatusAsync(string trackingNumber, CancellationToken ct)
    {
        using var response = await http.GetAsync(
            $"v2/parcels/{Uri.EscapeDataString(trackingNumber)}/status", ct);

        if (response.StatusCode == HttpStatusCode.NotFound) return null;
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<CarrierStatus>(ct);
    }
}
```

> **Try this yourself:** register a typed client against a local endpoint that waits 0 to 3 seconds at random. It returns 429 with `Retry-After: 5` one time in ten. Start with the standard defaults. Then set the total timeout to 4 seconds. Watch the 429s turn into fast failures, not 5-second waits. Then set `SamplingDuration` to 2 seconds and see start-up fail the check.

### 2. The static-client variant, for libraries and Functions helpers

The label-printing Functions app uses a small shared library to call Carrier B's label endpoint. Libraries should not force DI on their callers. So it uses Learn's static-client pattern:

```csharp
using Microsoft.Extensions.Http.Resilience;
using Polly;

public static class CarrierBLabels
{
    private static readonly HttpClient s_http = Create();

    private static HttpClient Create()
    {
        var pipeline = new ResiliencePipelineBuilder<HttpResponseMessage>()
            .AddTimeout(TimeSpan.FromSeconds(10))                // total
            .AddRetry(new HttpRetryStrategyOptions
            {
                MaxRetryAttempts = 2,
                BackoffType = DelayBackoffType.Exponential,
                UseJitter = true,
                // Labels are fetched by GET with our own label ID: safe to retry.
            }.DisableForUnsafeHttpMethods())
            .AddTimeout(TimeSpan.FromSeconds(3))                 // per attempt
            .Build();

        var sockets = new SocketsHttpHandler
        {
            PooledConnectionLifetime = TimeSpan.FromMinutes(2),  // pick up DNS changes
            PooledConnectionIdleTimeout = TimeSpan.FromMinutes(1),
            MaxConnectionsPerServer = 64                         // a ceiling, illustrative
        };

        return new HttpClient(new ResilienceHandler(pipeline) { InnerHandler = sockets })
        {
            BaseAddress = new Uri("https://labels.carrier-b.example/"),
            Timeout = Timeout.InfiniteTimeSpan
        };
    }

    public static Task<byte[]> GetLabelAsync(string labelId, CancellationToken ct) =>
        s_http.GetByteArrayAsync($"v1/labels/{Uri.EscapeDataString(labelId)}", ct);
}
```

*Shape only — check the current docs: `DisableForUnsafeHttpMethods` is an extension on `HttpRetryStrategyOptions`. If it does not chain in your version, call it on the options object before you pass it in.*

### 3. Honouring the contract: a token-bucket limiter and a simple retry budget

The standard handler's first strategy is a **concurrency** limiter, with 1,000 permits by default. It counts how many people are in the shop. Carrier A's contract is a **rate** (requests per second): how many come through the door. So `carrier-gateway` uses a token bucket instead. It also adds its own retry budget, until ParcelPath is willing to depend on the experimental `RetryBudget`.

```csharp
using System.Threading.RateLimiting;
using Polly;

builder.Services
    .AddHttpClient<CarrierAReadClient>(/* as above */)
    .AddStandardResilienceHandler(o =>
    {
        // Rate, not concurrency: about 240 requests per second per replica (illustrative).
        var bucket = new TokenBucketRateLimiter(new TokenBucketRateLimiterOptions
        {
            TokenLimit = 240,
            TokensPerPeriod = 240,
            ReplenishmentPeriod = TimeSpan.FromSeconds(1),
            QueueLimit = 0,                       // shed, don't queue
            AutoReplenishment = true
        });
        o.RateLimiter.RateLimiter = args => bucket.AcquireAsync(1, args.Context.CancellationToken);

        // A crude budget: only retry while retries are under 10% of recent calls.
        o.Retry.ShouldHandle = args => ValueTask.FromResult(
            HttpClientResiliencePredicates.IsTransient(args.Outcome) &&         // shape only
            RetryBudget.Shared.TryTakeRetry());

        o.Retry.OnRetry = _ => { RetryBudget.Shared.RecordRetry(); return default; };
    });
```

*Shape only — check the current docs: the delegate shape of `o.RateLimiter.RateLimiter` and the name of the built-in transient predicate (`HttpClientResiliencePredicates.IsTransient`) may differ in your package version. Recent versions also offer `options.Retry.UseBudgetedRetries()` and `RetryBudget` (experimental, `EXTEXP0001`). If your version has them, use them and not a home-made budget.*

The budget is a few lines of code. It keeps a moving count of calls and retries. It refuses a retry once retries go above 10% of calls in the last 10 seconds. The exact code does not matter much. What matters is that **in a full outage, retries stop**.

### 4. Booking with an idempotency key, and the unknown outcome

```csharp
public sealed class CarrierABookingClient(HttpClient http, ILogger<CarrierABookingClient> log)
{
    public async Task<BookingResult> BookAsync(BookingRequest request, CancellationToken ct)
    {
        using var message = new HttpRequestMessage(HttpMethod.Post, "v2/slot-bookings")
        {
            Content = JsonContent.Create(request)
        };
        // Same key on every attempt: generated once, when the retailer asked to book.
        message.Headers.Add("Idempotency-Key", request.BookingRequestId.ToString());

        try
        {
            using var response = await http.SendAsync(message, ct);
            if (response.StatusCode == HttpStatusCode.Conflict)
                return await GetExistingAsync(request.BookingRequestId, ct); // carrier saw the key
            response.EnsureSuccessStatusCode();
            return (await response.Content.ReadFromJsonAsync<BookingResult>(ct))!;
        }
        catch (Exception ex) when (ex is TimeoutRejectedException or TaskCanceledException
                                   && !ct.IsCancellationRequested)
        {
            // Unknown outcome. Never "book again"; ask first.
            log.LogWarning(ex, "Booking {Id} timed out, checking carrier", request.BookingRequestId);
            return await GetExistingAsync(request.BookingRequestId, ct)
                   ?? BookingResult.Pending(request.BookingRequestId);       // reconciler finishes it
        }
    }

    private async Task<BookingResult?> GetExistingAsync(Guid id, CancellationToken ct) =>
        await http.GetFromJsonAsync<BookingResult?>($"v2/slot-bookings?clientReference={id}", ct);
}
```

*Carrier A's API documentation says how it signals a repeated key (409, or 200 with the original body). The shape above is illustrative.*

What changed for the retailer: a booking now returns **booked** or **pending**, never "failed, please try again". A background worker (the reconciler) finishes "pending" bookings. It reads them from the outbox ([Ch 3 · The dual-write trap and the outbox](#messaging-outbox)). In the staging fault test, there were zero duplicates.

**Edge cases and exceptions:**

- **The check can time out too.** If `GetExistingAsync` fails while Carrier A is still sick, the booking is still unknown. Return "pending" and let the reconciler try later. Never go on to a new `POST`.
- **The carrier may not have listed it yet.** A booking created a second ago can be missing from Carrier A's search for a short time. The reconciler waits and checks again before it decides the booking never happened.

### 5. Hedging Carrier B's read-only status call

```csharp
builder.Services
    .AddHttpClient<CarrierBReadClient>(c => c.Timeout = Timeout.InfiniteTimeSpan)
    .AddStandardHedgingHandler(routing =>
    {
        routing.ConfigureOrderedGroups(o =>
        {
            o.Groups.Add(new UriEndpointGroup
            {
                Endpoints = { new() { Uri = new("https://uk-south.track.carrier-b.example/") } }
            });
            o.Groups.Add(new UriEndpointGroup
            {
                Endpoints = { new() { Uri = new("https://uk-west.track.carrier-b.example/") } }
            });
        });
    })
    .Configure(o =>
    {
        o.Hedging.Delay = TimeSpan.FromMilliseconds(800);        // about Carrier B's p95
        o.Hedging.MaxHedgedAttempts = 1;                         // one hedge, never a fan-out
        o.Endpoint.Timeout.Timeout = TimeSpan.FromSeconds(2);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(5);
    });
```

*Shape only — check the current docs. The hedging options type exposes hedging, per-endpoint and total-timeout settings. But property paths such as `o.Endpoint.Timeout` and the `Configure` call vary between versions.*

This client is **only ever used for `GET`s.** The read and booking clients are separate types exactly so that nobody can hedge a booking by mistake.

### 6. HybridCache over Azure Managed Redis with Entra authentication

```csharp
using Azure.Identity;
using Microsoft.Extensions.Caching.Hybrid;
using StackExchange.Redis;

var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]!));

var redisOptions = await ConfigurationOptions
    .Parse(builder.Configuration["Redis:Endpoint"]!)       // e.g. amr-parcelpath-prod-uks.uksouth.redis.azure.net:10000
    .ConfigureForAzureWithTokenCredentialAsync(credential);  // Microsoft.Azure.StackExchangeRedis, shape only
redisOptions.ConnectTimeout = 2_000;
redisOptions.SyncTimeout = 500;
redisOptions.AbortOnConnectFail = false;

var mux = await ConnectionMultiplexer.ConnectAsync(redisOptions);
builder.Services.AddSingleton<IConnectionMultiplexer>(mux);

builder.Services.AddStackExchangeRedisCache(o =>
{
    o.ConnectionMultiplexerFactory = () => Task.FromResult<IConnectionMultiplexer>(mux);
    o.InstanceName = "carrier-gateway:";
});

builder.Services.AddHybridCache(o =>
{
    o.MaximumPayloadBytes = 256 * 1024;     // status payloads are small; fail loudly if not
    o.DefaultEntryOptions = new HybridCacheEntryOptions
    {
        LocalCacheExpiration = TimeSpan.FromSeconds(5),
        Expiration = TimeSpan.FromSeconds(60)
    };
});
```

*Shape only — check the current docs: `ConfigureForAzureWithTokenCredentialAsync` comes from `Microsoft.Azure.StackExchangeRedis`. The credential setup belongs to [Ch 6 · The Azure SDK, passwordless identity and configuration](#net-azure-sdk-identity). Managed identity ideas are in [Ch 4 · Eliminating secrets](#sec-managed-identity).*

This is the service that connects cache, client and fallback:

```csharp
using System.ComponentModel;

[ImmutableObject(true)]
public sealed record CarrierStatus(string TrackingNumber, string Code, DateTimeOffset At, string Text);

public sealed class TrackingStatusService(
    HybridCache cache, CarrierAReadClient carrier, LastKnownGoodStore lastKnown, TimeProvider clock)
{
    public async Task<StatusView> GetAsync(string trackingNumber, CancellationToken ct)
    {
        try
        {
            var status = await cache.GetOrCreateAsync(
                $"status:a:{trackingNumber}",
                async token => await carrier.GetStatusAsync(trackingNumber, token),
                new HybridCacheEntryOptions
                {
                    Expiration = TimeSpan.FromSeconds(60 + Random.Shared.Next(0, 16)), // jitter
                    LocalCacheExpiration = TimeSpan.FromSeconds(5)
                },
                tags: [$"parcel:{trackingNumber}"],
                cancellationToken: ct);

            if (status is not null) await lastKnown.SaveAsync(status, ct);
            return StatusView.Fresh(status);
        }
        catch (Exception ex) when (ex is BrokenCircuitException or TimeoutRejectedException
                                       or HttpRequestException or RateLimiterRejectedException)
        {
            var stale = await lastKnown.GetAsync(trackingNumber, ct);
            return stale is null
                ? StatusView.Unavailable()
                : StatusView.Stale(stale, age: clock.GetUtcNow() - stale.At);
        }
    }
}
```

Three details matter:

- **The key uses ParcelPath's own carrier code and the tracking number.** Learn warns against raw user input in keys. The tracking number is checked against each carrier's format before it gets here, so random strings cannot fill the cache.
- **Saving last-known-good on every hit** costs one Redis write per lookup. In production, ParcelPath saves only when the status code changes. That cuts those writes by more than 90% (illustrative).
- **When a carrier webhook says a parcel moved,** the webhook handler calls `cache.RemoveByTagAsync($"parcel:{trackingNumber}")` and removes the output cache tag (next section). L1 copies on other replicas expire within 5 seconds, which ParcelPath accepted.

> **Boundary check:** `AbortOnConnectFail = false` means a Redis outage at start-up does not stop the service. The connection object keeps trying to reconnect in the background. That is what you want. But it also means a missing firewall rule will not fail the deployment. Watch the connection state in monitoring after every release.

### 7. Output caching on the public tracking endpoint

```csharp
builder.Services.AddStackExchangeRedisOutputCache(o =>
{
    o.ConnectionMultiplexerFactory = () => Task.FromResult<IConnectionMultiplexer>(mux);
    o.InstanceName = "tracking-api-oc:";
});

builder.Services.AddOutputCache(o =>
{
    o.AddPolicy("PublicTracking", b => b
        .AddPolicy<AllowRetailerKeyCachingPolicy>()        // lets API-key callers be cached
        .VaryByValue(ctx => new("retailer", ctx.User.FindFirst("retailer_id")?.Value ?? "none"))
        .SetVaryByQuery("lang")                            // only the query keys we use
        .Expire(TimeSpan.FromSeconds(15))
        .Tag("tracking"), excludeDefaultPolicy: true);
});

var app = builder.Build();

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.UseOutputCache();                                       // after auth: never serve across callers

app.MapGet("/v1/track/{trackingNumber}", async (
        string trackingNumber, TrackingStatusService svc, HttpContext http, CancellationToken ct) =>
    {
        http.Response.Headers.Append("X-Status-Source", "carrier-gateway");
        var view = await svc.GetAsync(trackingNumber, ct);
        return Results.Ok(view);
    })
    .RequireAuthorization("RetailerApiKey")
    .CacheOutput("PublicTracking")
    .CacheOutput(b => b.Tag($"parcel:{{trackingNumber}}"));  // shape only: see note

app.MapPost("/internal/carrier-events", async (
        CarrierEvent e, HybridCache cache, IOutputCacheStore oc, CancellationToken ct) =>
    {
        await cache.RemoveByTagAsync($"parcel:{e.TrackingNumber}", ct);
        await oc.EvictByTagAsync($"parcel:{e.TrackingNumber}", ct);
        return Results.Accepted();
    });
```

*Shape only — check the current docs: tags that change per entry need a small custom `IOutputCachePolicy`. It adds `parcel:{trackingNumber}` to `context.Tags` from the route value. `AllowRetailerKeyCachingPolicy` is ParcelPath's own policy, based on Learn's "override the default policy" example.

It sets `AllowCacheLookup` and `AllowCacheStorage` for API key identities only. It still refuses responses that set cookies or are not 200.*

The test Sanjay asked for runs with the integration tests. It calls the endpoint as retailer X, then as retailer Y with the same tracking number. It checks that the two bodies differ in branding, and that the second response did not come from X's cache entry.

### 8. Proving it before peak: fault injection in tests

"All our fake carriers are friendly," said **Deepak** after the review. "They answer at once and never say no." So now there is an unfriendly one. A test must fail if any claim above stops being true. There are two layers:

1. **Integration tests with a fake carrier.** A `WebApplicationFactory` test host replaces Carrier A's base address with a local stub (fake server). The stub can be made slow, full of 429s or unreliable. The tests check that:
  - one slot read causes at most 2 carrier calls, and one booking at most 1 `POST` per idempotency key;
  - a 429 with `Retry-After: 20` gives a cached response within 5 seconds;
  - a booking that times out never sends a second `POST` without the same `Idempotency-Key`;
  - 500 lookups for one key at the same time cause one carrier call per test host.

  The test setup is described in [Ch 10 · Testing and quality gates for .NET services](#net-testing).
2. **A load test with added delay, before the emergency change shipped.** On Wednesday 16 December, Manoj's team ran a load test in staging. It ran at 1.2 times that evening's peak (illustrative). The carrier stub was set to 8 seconds, and then to 100% 429s:
  - `carrier-gateway`'s calls in progress stayed under its limiter;
  - `booking-api`'s connection count stayed flat;
  - slot reads answered in under 300 ms on cache hits. During the 429 phase, cold misses took about 4.2 s, served from the cached fallback.

  Only then did Vikram approve the change for production. In January the same test became a gate in the pipeline.

  Chaos tools (causing failures on purpose) and experiment design are covered in [Q956. Zone shutdown chaos misses grey failure](#sa-m20/h-q956-zone-shutdown-chaos-misses-grey-failure) and [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio).

> **Mini-challenge:** after the fix, `booking-api` has no retries and a 6-second limit for `carrier-gateway`. The gateway's slot-read client has a 2-second attempt timeout, 1 retry with a 200 ms base delay and jitter, and a 5-second total. Carrier A answers every call in exactly 2.5 seconds. What does the shopper see, and how many calls reach Carrier A for each slot read?
>
> <details><summary>Answer</summary>
>
> Each attempt hits the 2-second attempt timeout, which counts as a failure, so the pipeline retries. Attempt 1 runs from 0 to 2 s. A wait of around 200 ms follows. Attempt 2 runs from about 2.2 s to 4.2 s and times out too. No retries are left. So the pipeline throws `TimeoutRejectedException` at about 4.2 s, inside the 5-second total and the 6-second limit.
>
> Carrier A gets **2 calls** and answers neither in time, although it would have answered both 0.5 s later. `carrier-gateway` returns the cached slots with their age. The shopper books a slot that is confirmed by email.
>
> The real lesson: an attempt timeout shorter than the dependency's *current* latency turns every call into the maximum number of retries. Alert when most failures are attempt timeouts. Let the breaker open (it needs 50 calls in 10 s, so at peak it opens within a second or two). That stops the waste.
>
> </details>

### 9. Seeing it: resilience telemetry

Polly v8 sends out metrics on the **`Polly`** meter:

- `resilience.polly.strategy.events`: retries, breaker openings, timeouts and rate-limiter rejections, tagged with `pipeline.name`, `strategy.name` and `event.name`;
- `resilience.polly.strategy.attempt.duration`: for each attempt, with `attempt.number` and `attempt.handled`;
- `resilience.polly.pipeline.duration`.

ParcelPath adds the `Polly` meter to its OpenTelemetry setup, next to the HTTP client instrumentation. "Ring before the retailer does," is Divya's only wish. So the team builds three alerts per carrier: breaker opened, 429 rate above 1% for 5 minutes, and average attempts per operation above 1.2.

```csharp
builder.Services.AddOpenTelemetry()
    .WithMetrics(m => m
        .AddMeter("Polly")
        .AddMeter("System.Net.Http")
        .AddMeter("Microsoft.Extensions.Caching.Hybrid"));   // shape only: check the meter name
```

> 🔗 **Deep dive:** see the Observability and SRE track's [Chapter 2 · OpenTelemetry end to end](#sre-otel). It covers connecting OpenTelemetry to Azure Monitor, sampling and getting the dependency records right.

### Production checklist

- [ ] No `new HttpClient(` outside a static field or a factory. An analyser rule or a text search in the pipeline enforces it.
- [ ] Every outgoing dependency has a typed client and a client contract file.
- [ ] Typed clients are never kept in singletons, or they use `SocketsHttpHandler` with `PooledConnectionLifetime`.
- [ ] On clients managed by resilience, `HttpClient.Timeout` is infinite, or above the pipeline's total timeout.
- [ ] The attempt timeout comes from the dependency's p99, and the total timeout from the caller's limit. The breaker's sampling is at least double the attempt timeout.
- [ ] Exactly one retry owner per call chain. The multiplied total is written down and is 3 or less.
- [ ] Unsafe methods do not retry without a key. Every `POST` is marked keyed, check-then-retry or never-retry.
- [ ] `Retry-After` is obeyed and limited by the total timeout. A limiter sits under each partner's contract.
- [ ] Hedging is only on read-only clients, with the delay near p95 and at most one hedge.
- [ ] HybridCache L1 lifetimes are seconds. L2 lifetimes have jitter. Payload and key limits are chosen on purpose.
- [ ] Every read that users see has a last-known-good fallback, and the screen shows its age.
- [ ] Output caching runs after authentication, keeps a separate copy per tenant, never uses secrets as keys, and has a test across tenants.
- [ ] Redis is Azure Managed Redis on port 10000 with Entra sign-in. Redis timeouts are short, and an outage reduces service gently.
- [ ] Polly, `System.Net.Http` and cache metrics are exported, with breaker and 429 alerts for each dependency.
- [ ] A fault test with slowness and 429s runs in the pipeline before every peak.

## War stories

In all three stories, the settings looked careful on paper. Look for the number that nobody had checked.

> **War story:** *The 64-fold evening.* This is ParcelPath's own 15 December, the first evening of peak week. A national carrier slowed from about 400 ms to 8 seconds. Three layers each made a sensible retry choice, and one of them knew nothing about `Retry-After`. The result was up to 64 calls per booking tap to a partner that was already struggling. A four-year-old `new HttpClient()` in an App Service app turned the slowness into SNAT exhaustion, and blind `POST` retries booked 41 duplicate delivery slots. The tracking path, fixed a week earlier with a short deadline and a cached fallback, kept its p99 all evening. **Lesson:** retries belong to the whole call chain, not to one client. Name one owner, budget the rest, and give every `POST` a plan for being repeated.

> **War story:** *The cache that cached nothing.* A team added output caching to a public API, passed code review and moved on. Weeks later, a load test showed a 0% hit rate. Every caller sent an API key, the authentication handler turned it into a signed-in identity, and the default output cache policy never caches authenticated requests. Then someone proposed a "fix": cache everything. That would have sent one tenant's responses to another. **Lesson:** measure the hit rate before you rely on a cache. Separate tenants in the cache key on purpose, and never by putting the secret itself in the key.

> **War story:** *The breaker that never opened.* A service called a payment partner about 40 times a minute through the standard handler with default settings. The partner failed for 20 minutes, and the breaker never opened. The default minimum of 100 calls in a 30-second window was never reached. Every request paid the full retry cost, and users waited for the whole 30-second total timeout. **Lesson:** the defaults suit busy clients. For dependencies with little traffic, lower `MinimumThroughput`, shorten the total timeout and test the breaker on purpose.

## Interview corner

Use this section to practise. Each question comes with a model answer, so try your own answer first.

**Q1. Why is creating an `HttpClient` per request a problem, and what are the correct lifetimes?**

Each `new HttpClient()` has its own new handler and connection pool. So every call pays for DNS, TCP and TLS setup, and every close leaves a socket in `TIME_WAIT`. At high volume you run out of temporary ports.

On App Service you also use up the SNAT allowance per instance. It shows up as `SocketException` while CPU is low. There are two correct lifetimes:

- short-lived clients from `IHttpClientFactory`, which pools handlers and replaces them every two minutes by default;
- a long-lived static or singleton client on `SocketsHttpHandler` with `PooledConnectionLifetime` set, so DNS changes are noticed.

In services I would use typed clients from the factory, and in libraries the static pattern. When a typed client ends up in a singleton, I use `UseSocketsHttpHandler` with `PooledConnectionLifetime`. Clients that use cookies stay off the factory, because pooled handlers share their `CookieContainer`.

**Q2. What does `AddStandardResilienceHandler()` actually do, and what would you change?**

It chains five Polly v8 strategies, from the outside in:

1. a concurrency limiter, 1,000 permits and no queue;
2. a 30-second total timeout;
3. a retry, 3 attempts, exponential with jitter, 2-second base delay, obeying `Retry-After`;
4. a ratio-based breaker, 10% failures over at least 100 calls in 30 seconds, open for 5 seconds;
5. a 10-second attempt timeout.

Retry and breaker treat 5xx, 408, 429, `HttpRequestException` and timeouts as failures. By default, retry applies to all methods. I would set these for each dependency:

- the attempt timeout near the dependency's p99;
- the total under the caller's limit;
- `HttpClient.Timeout` infinite, so the pipeline controls time;
- `DisableForUnsafeHttpMethods()` unless the operation has a key;
- a lower minimum throughput for clients with little traffic;
- a token bucket, not the concurrency limiter, when the partner's contract is a rate.

I would also remember the start-up check: the breaker's sampling duration must be at least double the attempt timeout.

**Q3. A partner slows down and your retries make it worse. Walk me through the fix.**

First the maths. Retries multiply across layers, so I draw the chain and calculate the total. ParcelPath's booking path was 4 × 4 × 4 = 64. Then:

1. Pick one retry owner, the layer closest to the partner. Every other layer gets a timeout and a fallback, but no retries.
2. Add jitter, obey `Retry-After`, and limit waits with a total timeout.
3. Add a budget, so retries stop when everything fails. In .NET that is the new experimental `RetryBudget`, or a small custom check.
4. Put a limiter under the partner's contract so we produce fewer 429s.
5. Put a breaker in front of a last-known-good fallback.
6. Cache reads so most lookups never reach the partner.

Then prove it with a test that makes the partner slow and rate-limited, and alert on attempts per operation.

**Q4. When is retrying a `POST` safe, and what do you do on a timeout?**

When the operation is safe to repeat by design. The request carries an idempotency key, created once per intention and sent on every attempt. The receiver's docs say it returns the first result for a repeated key.

Without that, a timeout means "unknown", not "failed". The booking may exist. So I would either search by our own client reference before trying again, or record the intention in an outbox.

Then I return "pending" and let a background worker finish it. The standard handler's `DisableForUnsafeHttpMethods()` is a safety net. The real design is a table per operation that marks each write as keyed, check-then-retry or never-retry. Hedging a `POST` is never acceptable.

**Q5. HybridCache: what does it give you, and what doesn't it do?**

It gives you:

- an in-process L1 and an optional `IDistributedCache` L2 such as Azure Managed Redis behind one `GetOrCreateAsync`;
- stampede protection: one factory call per key per instance, and callers waiting at the same time share the result;
- built-in serialisation, object reuse for sealed types that never change, and removal by tag.

It became GA in March 2025 with package 9.3.0, and supports .NET 8 and older versions.

What it does not do:

- **Join calls across instances.** Thirty replicas still mean thirty factory calls.
- **Clear other servers' L1.** Removal reaches only the local L1 and L2, so L1 lifetimes must be short.
- **Delete data on tag removal.** It is logical: entries created before the call are ignored.
- **Return old data when the factory fails.** You build last-known-good yourself.
- **Cache big items by default.** Entries over 1 MB, or keys over 1,024 characters, are logged and skipped.

## Check your understanding

1. **Recall.** What does an `HttpClient` share with other clients, and what does it own?

<details><summary>Answer</summary>

A factory client holds little more than settings. The factory pools and shares the handler chain and its connection pool. A `new HttpClient()` owns its own handler and pool, so creating one per call means constant reconnecting.

</details>

2. **What happens if** you set `HttpClient.Timeout` to 2 seconds on a client whose resilience pipeline has a 5-second total and one retry?

<details><summary>Answer</summary>

The client's own timeout covers the whole pipeline, so it cancels everything at 2 seconds. The retry never happens. The error is a `TaskCanceledException`, not the pipeline's `TimeoutRejectedException`. Set it to infinite and let the pipeline control time.

</details>

3. **Which would you choose** for Carrier B's booking `POST`, which does not respect idempotency keys: retries off, retries with a key, or check-then-retry?

<details><summary>Answer</summary>

Check-then-retry. On a timeout, search Carrier B by ParcelPath's client reference. Use an existing booking if there is one, and only book again if there is none. A key that Carrier B ignores protects nothing, and plain retries risk duplicates.

</details>

4. **What happens if** Carrier A returns `429` with `Retry-After: 20` to a read whose total timeout is 5 seconds?

<details><summary>Answer</summary>

The retry would have to wait 20 seconds, which is longer than the total. So the call fails fast, and the fallback serves last-known-good data with its age. The 429s also count as failures for the breaker. It may open and reduce the load on Carrier A.

</details>

5. **Recall.** Name two things HybridCache does not do for you.

<details><summary>Answer</summary>

Any two of these. It does not join misses across replicas, clear other replicas' L1 or delete data on tag removal. It does not return old data when the factory fails, or cache entries over the size limit.

</details>

6. **Which would you choose** for Carrier B's status reads, where some are very slow: a second retry or a hedge?

<details><summary>Answer</summary>

A hedge, because the calls are read-only and Carrier B has two independent endpoints. A retry waits for a failure first. A hedge starts a second attempt at the same time after about the p95, so it fixes the slow tail without waiting. Use only one hedge, and count hedges in the limiter.

</details>

## Key takeaways

1. **Share the pool, not the client.** Use typed clients managed by the factory, or a static client with `PooledConnectionLifetime`. Never one client per call.
2. **Little's law controls your outage.** Latency times rate is your number of calls in progress. Timeouts, limiters and caches limit it. Pooling alone does not.
3. **Know the standard handler's defaults.** They are 1,000 permits, 30 s total, and 3 retries with jitter starting at 2 s. Add a 10%/100/30 s/5 s breaker and a 10 s attempt timeout. Then set them for each dependency.
4. **Let the pipeline control time.** Inner clocks are shorter than outer ones, and `HttpClient.Timeout` stays out of the way.
5. **One retry owner per chain, with jitter, `Retry-After` and a budget.** Retries multiply, and ParcelPath's multiplied to 64.
6. **Idempotency is per operation.** Reads can retry. Writes need a key or a check before retrying, or they do not retry. A timeout is "unknown", not "failed".
7. **Hedge only the slow tail of reads,** never writes and never during overload.
8. **HybridCache joins calls within one instance, and removes items only locally and in L2.** Keep L1 short, add jitter to L2, and build last-known-good for failures.
9. **By default, output caching skips authenticated requests.** Separate tenants on purpose, never by secret, and test it across tenants.
10. **Put Redis on Azure Managed Redis with Entra sign-in,** and treat it as a dependency with its own timeouts.

## Next steps

- [Ch 6 · The Azure SDK, passwordless identity and configuration](#net-azure-sdk-identity)
- [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot)

## Sources

- Microsoft Learn: [Build resilient HTTP apps: key development patterns](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience) (standard resilience and hedging handler defaults, `DisableForUnsafeHttpMethods`, `RemoveAllResilienceHandlers`) and [Introduction to resilient app development](https://learn.microsoft.com/en-us/dotnet/core/resilience/)
- Microsoft Learn API reference: [HttpRetryStrategyOptions](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.http.resilience.httpretrystrategyoptions), [ShouldRetryAfterHeader](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.http.resilience.httpretrystrategyoptions.shouldretryafterheader), [RetryBudget](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.http.resilience.httpretrystrategyoptions.retrybudget) and [HttpStandardResilienceOptions](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.http.resilience.httpstandardresilienceoptions)
- dotnet/extensions on GitHub: `HttpStandardResilienceOptionsCustomValidator.cs` (timeout and sampling-duration validation rules)
- Microsoft Learn: [HttpClient guidelines for .NET](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines) and [Use the IHttpClientFactory](https://learn.microsoft.com/en-us/dotnet/core/extensions/httpclient-factory)
- Microsoft Learn API reference: [HttpClient.Timeout](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.httpclient.timeout) and [SocketsHttpHandler.PooledConnectionIdleTimeout](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.pooledconnectionidletimeout)
- Polly: [Hedging resilience strategy](https://www.pollydocs.org/strategies/hedging), [Circuit breaker](https://www.pollydocs.org/strategies/circuit-breaker) and [Telemetry](https://www.pollydocs.org/advanced/telemetry.html)
- Microsoft Learn: [HybridCache library in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid?view=aspnetcore-10.0) and [Caching overview](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/overview)
- .NET Blog: [Hybrid Cache is now GA](https://devblogs.microsoft.com/dotnet/hybrid-cache-is-now-ga/) (12 March 2025)
- Microsoft Learn: [Output caching middleware in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/output?view=aspnetcore-10.0)
- Microsoft Learn: [Troubleshoot intermittent outbound connection errors in Azure App Service](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/troubleshoot-intermittent-outbound-connection-errors) and [Azure NAT Gateway](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-overview)
- Microsoft Learn: [Azure Managed Redis overview](https://learn.microsoft.com/en-us/azure/redis/overview) and the [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/retirement-faq)
- IETF: [RFC 9110 HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110) (safe and idempotent methods, `Retry-After`) and [RFC 6585](https://www.rfc-editor.org/rfc/rfc6585) (429 Too Many Requests)
- IETF draft: [The Idempotency-Key HTTP header field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)
