---
title: Ch 5 · HttpClient, resilience and caching
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath turned a peak-week carrier slowdown, a 64-fold retry storm, SNAT exhaustion on App Service and 41 duplicate slot bookings into one client contract per dependency, covering HttpClient and SocketsHttpHandler lifetimes, IHttpClientFactory, named and typed clients, the standard resilience handler's real defaults and validation rules, Retry-After and 429s, retry budgets, per-operation idempotency, hedging, HybridCache and its per-instance stampede protection, output caching for the public tracking endpoint, and Azure Managed Redis underneath.
---

## In short

Every ParcelPath service calls something else over HTTP: a carrier, another ParcelPath service, a retailer's webhook. How you make those calls decides whether one slow partner is a blip or an outage. This chapter covers three layers of that.

**1. The client itself.** An `HttpClient` is a thin front over a **handler** that owns a **connection pool**. The pool is what's expensive, and what must be shared.

- **Never create and dispose a client per call.** Each one opens fresh connections. Closed connections linger in `TIME_WAIT`, and on App Service each new outbound connection to the same address also takes a scarce **SNAT port**.
- **Use one of two lifetimes.**
  - A long-lived `static` or singleton client on a `SocketsHttpHandler` with `PooledConnectionLifetime` set, so DNS changes are picked up.
  - Short-lived clients from **`IHttpClientFactory`**, which pools and rotates handlers for you (the default handler lifetime is two minutes).
- **Prefer typed clients**, one per dependency. Never capture a typed client inside a singleton.

**2. Resilience: what happens when the other side is slow or failing.** `Microsoft.Extensions.Http.Resilience` adds a Polly v8 pipeline as a handler. The **standard resilience handler** chains five strategies, from outermost to innermost:

| # | Strategy | Default |
|---|---|---|
| 1 | Rate limiter | 1,000 concurrent permits, queue 0 |
| 2 | Total request timeout | 30 s |
| 3 | Retry | 3 retries, exponential backoff with jitter, 2 s base delay |
| 4 | Circuit breaker | Breaks at a 10% failure ratio, once there are at least 100 calls in a 30 s window; stays open 5 s |
| 5 | Attempt timeout | 10 s |

Some rules come with it:

- **Retry and breaker treat the same responses as failures:** 5xx, 408, 429, `HttpRequestException` and Polly's `TimeoutRejectedException`.
- **Retry honours `Retry-After` by default.**
- **Retry applies to every HTTP method unless you say otherwise.** So a `POST` that books a delivery slot gets retried. Turn that off with `DisableForUnsafeHttpMethods()`, or make the operation idempotent with a key.
- **Have one owner for retries in each call chain.** Retries at several layers multiply, and that's how ParcelPath sent up to **64** calls to a struggling carrier for one booking tap.
- **Hedging** races a second copy of a slow, read-only request. It's for tail latency, not for overload.

**3. Caching: the call you don't make can't fail.**

- **HybridCache** gives you an in-process L1 and an optional Redis L2. Concurrent misses for the same key share one call to the factory. It's GA since March 2025 (package 9.3.0) and runs on .NET 8, 9 and 10.
- **Its stampede protection stops at the instance.** Thirty replicas can still send thirty identical calls.
- **Tag invalidation is logical,** and it doesn't clear the in-memory copies on other servers.
- **Output caching** stores whole responses at the endpoint, with locking on by default. By default it doesn't cache authenticated requests, so a public tracking widget needs a deliberate policy.
- **Underneath both sits Azure Managed Redis,** because Azure Cache for Redis is retiring.

ParcelPath's rule after this chapter: **every outbound dependency has a written client contract.** It records the lifetime, timeouts, which operations may retry, the retry owner, the cache policy, and what users see when the dependency is down.

## The night the carriers slowed down

At 19:20 on the first evening of peak week, Devika's laptop pinged. An email from a retailer's operations desk, subject line in capitals: TWO DRIVERS BOOKED FOR ONE PARCEL. Three desks away, Tushar was staring at a tile on App Service's diagnostics blade that he had never seen red before. Carrier A had been slow for forty minutes, and nobody at ParcelPath had changed a line of code that week. To see how a slow partner turned into duplicate bookings and dead sockets, start with what was running.

### What ParcelPath was running

On Thursday 4 December, Shirish's list had two lines about outbound HTTP: "retries without a budget" and "`new HttpClient()` in two services". The tracking path was fixed before the peak change freeze began on Monday 8 December. Sumedha's team gave `tracking-api`'s carrier-ETA call an 800 ms attempt timeout, a 250 ms deadline of its own and a cached-ETA fallback, as part of the [Ch 2](#net-async-memory) clean-up. The booking path didn't make it in before the freeze. It was on the January list.

This is the booking path as it stood on the first evening of peak week. It crossed three retry layers, and nobody had ever drawn them on one page:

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

*One booking tap, three retry layers, and no single person who owned the total.*

The pieces:

- **`booking-api`** is where shoppers choose or change a delivery slot. It's one of the two older services on App Service. It asks `carrier-gateway` for a carrier's available slots, then books the chosen slot with a `POST`.
  - Years ago someone wrapped every call to the gateway in a hand-written loop: three retries, 200 ms apart, no jitter, no check of the method. It used `HttpClient`'s default 100-second timeout.
  - A helper written in 2022 by a contractor, `CarrierGatewayCaller`, did `using var client = new HttpClient();` on every call. The calls went out to the gateway's public ingress. Normally that was around 30 calls a second, and nobody noticed.
- **`carrier-gateway`** normalises the APIs of about a dozen carriers, for estimates, bookings and labels. It runs on Container Apps.
  - Its newer clients used `AddStandardResilienceHandler()` with every default: three retries, a 10-second attempt timeout and a 30-second total. That covered every method, `POST` included.
  - One older code path, for Carrier A's bookings, still created its own `HttpClient` per call.
  - Nothing was cached, so every slot lookup called the carrier.
- **`tracking-api`** had been fixed in week one, and that turned out to matter.

### Tuesday 15 December, 18:40: Carrier A slows down

Peak week began on Tuesday 15 December. That evening, retailers sent their "choose your delivery slot" emails for the last pre-Christmas deliveries, and shoppers tapped through in their hundreds of thousands. At 18:40 **Carrier A**, a national carrier and one of ParcelPath's largest, started answering its estimates and booking API in 6 to 9 seconds instead of about 400 ms (illustrative). Its own incident report later blamed its own peak load.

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
    19.31 : Tushar scales booking-api from 4 to 10 instances
    19.48 : Emergency change turns off booking-api retries
    20.10 : Carrier A recovers, load falls back to normal
```

*The carrier was slow for 90 minutes. ParcelPath made those minutes worse for everyone, including the carrier.*

By 18:47, `carrier-gateway` had 14 times its normal number of calls in flight to Carrier A (illustrative). Nothing was wrong with `carrier-gateway` itself. It was obeying **Little's law**: work in flight equals arrival rate times time in the system. If the arrival rate stays the same and each call takes 20 times longer, you hold 20 times as many open requests and connections. Then the retries raised the arrival rate as well.

At 18:49, Carrier A protected itself. It began returning **429 Too Many Requests** with `Retry-After: 20`. `carrier-gateway`'s standard handler honoured the header and waited. But `booking-api`'s hand-written loop had no idea a carrier was involved. It saw a slow gateway, gave up on nothing (its client waited 100 seconds), and every time a response did come back as an error, it tried again 200 ms later. The mobile app, seeing a spinner, retried too.

The tracking page held. `tracking-api`'s p99 stayed under 300 ms all evening, because the week-one fix showed the cached ETA with "updated 6 minutes ago" instead of waiting. That was the first sign that the week-one work had been worth it, and **Devika Menon** fielded only two retailer questions about stale delivery windows.

### 19:05: the booking service runs out of ports

At 19:05, `booking-api` started throwing `SocketException` on calls to the gateway. Calls failed after a few seconds even when the gateway would have answered. **Tushar Jadhav** opened App Service's *Diagnose and solve problems* blade and found the SNAT port exhaustion detector red on every instance.

Here's what happened, in plain terms:

1. Every `new HttpClient()` brought its own handler and connection pool, so every call opened a **new TCP connection**.
2. On multi-tenant App Service, outbound connections to public addresses go through **SNAT**. `booking-api` reached the gateway through its public ingress, so each instance had a small pre-allocated budget of ports for that destination (128 per instance in the App Service docs; check the current docs).
3. Normally, 30 short calls a second fit inside that budget.
4. At several seconds a call, with retries, each instance needed hundreds of concurrent connections to the same address. Closed ports also wait before they can be reused.
5. The budget ran out, and new connections failed.

Inside `carrier-gateway`, the older Carrier A booking path did the same thing on a smaller scale. Its replicas showed thousands of sockets in `TIME_WAIT` by 19:10.

The worse problem showed up at 19:20. Devika forwarded an email from a retailer: two delivery slots booked for one parcel, and a driver due twice. Some bookings had succeeded at Carrier A after `booking-api` had already given up waiting. The retry loop sent the `POST` again, and so did the gateway's standard handler, which retries every method by default. By the end of the evening there were **41 duplicate slot bookings** (illustrative), and Devika spent Wednesday morning with Carrier A's account team cancelling them.

The overnight mitigations were blunt:

- **19:31:** Tushar scaled `booking-api` from 4 to 10 instances. More instances meant more SNAT ports.
- **19:48:** **Sumedha Bhosle**, running the incident, pushed a configuration change through the approved `booking-api-prod` environment with an emergency approval ([Ch 9](#net-azure-devops) is why that road existed at all). It set `booking-api`'s retry count to zero.
- **20:10:** Carrier A recovered by itself. Its account manager later mentioned that ParcelPath had been among its top three callers by retry volume that evening.

### Counting the calls

On Wednesday morning, **Prachi Naik**, who had been pairing with Sumedha all week, did the arithmetic on a whiteboard. She was the one who found the second `new HttpClient()` in the gateway, after searching every repository for the pattern.

```text
Worst case calls to Carrier A for ONE booking tap

mobile app          1 + 3 retries   =   4
booking-api loop    1 + 3 retries   =   4
carrier-gateway     standard handler=   4

4 x 4 x 4                           =  64 calls
```

**Shirish Kamble** looked at it for a while and said, "So the carrier was slow, and we answered by calling it 64 times." Nobody had chosen 64. Each layer had made a reasonable local choice, and nobody owned the product of them. For a `POST`, every one of those calls could create a booking.

```mermaid
flowchart TB
  U["One booking tap"] --> L1["Mobile app<br/>x4"]
  L1 --> L2["booking-api loop<br/>x4"]
  L2 --> L3["carrier-gateway<br/>standard handler x4"]
  L3 --> C["Carrier A<br/>up to 64 calls"]
```

*Retries multiply, they don't add. The general maths is in [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm).*

### What the review found

The Wednesday review ran blameless, as ParcelPath's reviews do. **Yatin Shirodkar** asked the question that framed it: "Which of these would a test have caught?" The answer was none, because no test had ever made a carrier slow.

1. **Retries at three layers,** with no owner of the total and no retry budget.
2. **One retry layer knew nothing about `Retry-After`.** The gateway listened to the carrier's polite "come back in 20 seconds". The loop above it didn't.
3. **No per-attempt timeout in `booking-api`.** `HttpClient.Timeout` was still the default **100 seconds**, so callers held connections far longer than any shopper would wait. The gateway used the 10-second default attempt timeout, which was 25 times Carrier A's normal p99.
4. **A client per call in two services,** which turned slowness into SNAT and socket exhaustion.
5. **Blind retries on a non-idempotent `POST`.** Timeouts aren't failures: the booking may have happened.
6. **No cache.** Carrier A's available slots change a few times an hour, but ParcelPath asked on every tap.
7. **No fallback on the booking path.** When the carrier was down, shoppers saw an error rather than "we'll confirm your slot by email".

What worked was just as instructive. The tracking path had a short deadline, no retries and a cached fallback, and it held its 300 ms p99 through the whole evening.

**Harshad Vyas** added one item from the security side. The January plan to cache the public tracking endpoint's output would also cache responses that differ by retailer API key. He asked that the cache-key design go through him.

### The target you agreed

It was peak week and the freeze was on, so every change had to be small and go through the approved road. You agreed this with Shirish:

- **Now (Wednesday and Thursday, emergency changes with approval):**
  - one retry layer per call chain, `carrier-gateway`, closest to the carrier;
  - reads retry once, and writes don't retry unless they carry an idempotency key the carrier honours;
  - attempt and total timeouts tuned to each carrier;
  - typed clients in place of both `new HttpClient()` sites;
  - HybridCache for carrier slots and estimates over the existing Redis cache, with a "confirm by email" fallback for bookings.
- **January:**
  - a written **client contract** for every outbound dependency: lifetime, timeouts, retry owner, cache policy and what users see when it's down;
  - the move to **Azure Managed Redis**;
  - output caching for the public tracking endpoint, after Harshad's review;
  - a fault-injection test that makes a carrier slow and rate-limited, as a pipeline gate.

## How it works under the hood

### HttpClient, handlers and the connection pool

**In plain English:** `HttpClient` is the cheap part. The expensive part sits underneath it: open, warmed-up connections to each server. Share those, and almost everything else in this section follows.

Think of a taxi rank outside a station. Each taxi is a **TCP connection**, already warmed up with its TLS handshake done. The **rank** is the connection pool. The **dispatcher** who sends people to taxis is the handler, `SocketsHttpHandler`. An `HttpClient` is just a booking form that hands passengers to a dispatcher.

Creating a client per call is like building a new rank, hiring a dispatcher and ordering fresh taxis for every passenger, then scrapping them all when the passenger arrives. Where the analogy breaks: a taxi carries one passenger at a time, and so does an HTTP/1.1 connection. An HTTP/2 connection carries many requests at once, so one "taxi" can serve a whole queue.

In .NET terms:

- **`HttpClient`** holds settings such as `BaseAddress`, default headers and `Timeout`, plus a chain of handlers.
- **`DelegatingHandler`s** are outgoing middleware: logging, auth headers, resilience. Each wraps the next.
- **The primary handler** is normally `SocketsHttpHandler`, and it owns the **connection pool**: one pool per scheme, host and port.
- **Disposing an `HttpClient` disposes its pool only if the client owns the handler.** A `new HttpClient()` owns its handler, so it does. Clients from `IHttpClientFactory` don't own theirs, so disposing them is harmless.

```mermaid
flowchart LR
  Code["Your code<br/>typed client"] --> HC["HttpClient<br/>BaseAddress, Timeout"]
  HC --> H1["Logging handler"]
  H1 --> H2["Resilience handler<br/>Polly pipeline"]
  H2 --> H3["Auth header handler"]
  H3 --> P["SocketsHttpHandler<br/>connection pool"]
  P --> Net["TCP plus TLS<br/>to carrier"]
```

*The handler chain is where resilience lives. The pool at the bottom is what you must share.*

A worked example from `carrier-gateway` (illustrative): about 240 requests a second to Carrier A per replica, at 400 ms each, is about 96 requests in flight. Over HTTP/1.1 that needs about 96 open connections per replica. Over HTTP/2 it fits on one or two, which is one reason the read client asks for HTTP/2.

> **Boundary check:** a pool is per scheme, host and port. A carrier with two hostnames means two pools, and the first request to any host still pays the full DNS, TCP and TLS cost. Pooling makes the second request cheap, never the first.

**Edge cases and exceptions:**

- **HTTP/2 has a stream limit.** By default `SocketsHttpHandler` opens one HTTP/2 connection per server. When the server's limit on concurrent streams is reached, extra requests queue. Set `EnableMultipleHttp2Connections` if a busy client hits that ceiling.
- **`HttpClientHandler` per call is the same bug** under a different name. Search for it alongside `new HttpClient(`.

### Why a client per call exhausts sockets and SNAT ports

**In plain English:** every new connection uses up a numbered slot for a while after it closes. Open and close connections fast enough and you run out of slots, even though the machine is nearly idle.

**The everyday analogy:** an office switchboard with a fixed number of outside lines per desk. Each call grabs a line, and after you hang up the line stays engaged for a minute before anyone can use it again. Make one long call and you use one line. Make hundreds of short calls a minute and the whole desk is engaged, so the next call can't get out. Where the analogy breaks: a switchboard is one shared limit. Here there are two: the operating system's ephemeral ports (`TIME_WAIT`) and, on App Service, Azure's SNAT budget per destination.

Each `new HttpClient()` with its own handler means each call does a DNS lookup, a TCP handshake, a TLS handshake, sends one request and closes. Two things then go wrong at volume:

1. **`TIME_WAIT`.** The side that closes a TCP connection first keeps the socket in `TIME_WAIT` for a while, typically about 60 seconds on Linux. At hundreds of closes a second, you hold tens of thousands of dead sockets. Eventually the OS runs out of ephemeral ports, and you see `SocketException` at 20% CPU.
2. **SNAT.** In Azure, outbound connections to public IPs are source-NATed. On multi-tenant App Service, each instance has a small pre-allocated SNAT budget. A port is reused for the same destination IP and port only after its connection has closed and a cool-down has passed. New connection churn burns through that budget far faster than reused, pooled connections do.

The cure is the same for both: **reuse connections.** A shared pool keeps a handful of long-lived connections per carrier and sends thousands of requests down them. For App Service, add a **NAT Gateway** when you genuinely need more outbound concurrency. Don't use it to hide a client-per-call bug.

The 15 December numbers, roughly (illustrative): `booking-api`'s four instances shared about 30 calls a second, about 7 or 8 each. At a normal half-second that's 4 connections in flight per instance. At 8 seconds it's 60. Add the loop's retries and the app's retries pushing the arrival rate up several times, and each instance needed a couple of hundred connections to one address against a budget of 128.

> **Boundary check:** SNAT applies to outbound connections to public addresses. Calls to private addresses through VNet integration don't spend the App Service SNAT budget at all. `booking-api` spent it because it called a sibling service through that service's public ingress.

**Edge cases and exceptions:**

- **`TIME_WAIT` lands on whoever closes first.** If the server closes (for example with `Connection: close`), the dead sockets pile up on the server, not on you.
- **The fingerprint is low CPU plus `SocketException`.** If CPU is high, look for a different problem first.

> 🔗 **Deep dive:** How SNAT works, why NAT Gateway helps and how its idle timeout bites are in [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access). Two production forensics cases are worth reading: [Q465. HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks) and [Q987. SNAT exhaustion despite IHttpClientFactory](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory).

> **Watch out!** Pooling fixes connection churn, not concurrency. If a carrier slows from 400 ms to 8 s and you keep sending 1,500 requests a second, Little's law says you need about 12,000 connections in flight. No pool fixes that. A timeout, a concurrency limit and a cache do. `SocketsHttpHandler.MaxConnectionsPerServer` is unlimited by default, so the pool will happily open as many connections as your traffic asks for.

### The DNS problem with one client forever

The opposite mistake is one `static HttpClient` that lives for the whole process, on a default handler. `HttpClient` resolves DNS only when it opens a connection, and it ignores the DNS record's TTL. A pooled connection on a default `SocketsHttpHandler` lives forever (`PooledConnectionLifetime` is infinite by default), as long as it's used often enough not to hit the idle timeout (1 minute since .NET 6). So when a carrier moves its API behind a new IP during a failover, a busy static client keeps talking to the old address.

**The everyday analogy:** a sat-nav that looked up the restaurant's address once, years ago. The restaurant moved last week, and you keep driving to the old one, because you never asked again. Where the analogy breaks: a driver eventually notices the boarded-up windows. A pooled connection to a drained server may keep "working" for a while, so nothing tells you it's the wrong place.

The fix is one line: set `PooledConnectionLifetime`. Learn's guidance suggests a value "such as 2 minutes, depending on expected DNS changes". After that time, each connection is retired once its current request finishes, and the next one does a fresh DNS lookup.

When Carrier A failed over to a new IP in a rehearsal (illustrative), `carrier-gateway`'s connections moved within about two minutes, one by one as each reached its lifetime. The old static client in the label library would have stayed on the old address until a restart.

> **Boundary check:** `PooledConnectionLifetime` bounds how stale an address can get; it doesn't make DNS faster. The new lookup still goes through whatever resolver cache sits under it, so a failover can take a little longer than the lifetime.

**Edge cases and exceptions:**

- **Never-ending requests never retire.** A connection is replaced only after its current request finishes, so a long-lived stream (server-sent events, a gRPC stream) stays on the old address. Reconnect such streams on a schedule.
- **Too short is its own bug.** A lifetime of a few seconds is client-per-call churn in slow motion. Minutes, not seconds.

> 🔗 **Deep dive:** The same failure from the server side, where a drained primary keeps receiving traffic, is [Q466. Static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary). The System Design track's version is [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns).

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

*Learn's guidance boils down to two strategies: short-lived clients from the factory, or long-lived clients with `PooledConnectionLifetime`.*

**The everyday analogy:** a company car pool versus a car you own. The factory is the pool: you get a car for each trip, and behind the scenes the fleet manager swaps old cars for serviced ones every two minutes. The static client is your own car: always there, but you must book its service yourself (`PooledConnectionLifetime`). Where the analogy breaks: pool cars cost money per trip. Factory clients are nearly free; only the handler underneath is shared and rotated.

1. **`IHttpClientFactory` with typed clients.** This is the default for ASP.NET Core services. The factory caches **handlers**, not clients. Each `CreateClient` or typed-client resolution gives you a new, cheap `HttpClient` wrapped around a pooled handler. Handlers are recycled after `HandlerLifetime`, which defaults to **two minutes**, so DNS changes are picked up. You get DI, logging, named configuration and a place to plug in resilience.
2. **A static or singleton client on `SocketsHttpHandler` with `PooledConnectionLifetime`.** Learn recommends this when you don't need the factory's configurability: libraries, console tools, or a hot path where you want full control. You add resilience by wrapping the handler in a `ResilienceHandler` yourself.
3. **Both together.** Use `UseSocketsHttpHandler` to set `PooledConnectionLifetime` on a factory-managed client, and set `HandlerLifetime` to `Timeout.InfiniteTimeSpan` so the factory stops rotating handlers. This is the safe choice when a typed client ends up in a singleton.

> **Watch out!** Learn says to avoid `IHttpClientFactory` if your client relies on **cookies**. Pooled handlers share their `CookieContainer`, which can leak cookies between unrelated callers, and all cookies are lost when the handler is recycled. ParcelPath's one cookie-based integration, an old retailer portal scraper, keeps its own long-lived client.

> **Boundary check:** all three lifetimes fix connection churn and stale DNS. None of them limits how many requests you send, or how long each one waits. That's the job of the next few sections.

### Named clients, typed clients and the singleton trap

**In plain English:** a named client is a recipe looked up by a string. A typed client is a small class that wraps one dependency, with the recipe attached. Either way the factory builds it. Trouble starts only when something keeps one for ever.

- **Named clients** are configured under a string name and created with `factory.CreateClient("carrier-a")`. They're useful when one class needs several differently configured clients. Don't derive the names from input: each name gets its own handler and pool.
- **Typed clients** are classes that take an `HttpClient` in their constructor, such as `CarrierAClient`. `AddHttpClient<CarrierAClient>()` registers them as **transient**, and each instance gets a fresh client over the pooled handler. They're the best default: one class per dependency, with the base address, headers, timeouts and resilience in one registration.
- **The singleton trap.** A typed client injected into a singleton is created once and never refreshed. It escapes the factory's rotation and pins whatever handler it got at start-up. That's the same DNS problem as a naive static client. Either inject `IHttpClientFactory` and create clients when you need them, or give the client a `SocketsHttpHandler` with `PooledConnectionLifetime`.

> **Watch out!** Handlers run in **their own DI scope**, tied to the handler's lifetime, not to the incoming request. A `DelegatingHandler` that takes a scoped service, such as the current retailer's context, can serve that context to a different request two minutes later. Read request data from the `HttpRequestMessage` or an `IHttpContextAccessor` at send time, and never cache it in a handler field. This is the outbound twin of the captured-scope bug in [Ch 3 · ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore).

**Edge cases and exceptions:**

- **Registering a typed client twice.** A later `AddSingleton<CarrierAReadClient>()` or `AddScoped` overrides the factory's transient registration, quietly turning it into the singleton trap.
- **The typed client's name is its type name.** Configuration aimed at the name `"carrier-a"` doesn't reach `CarrierAReadClient`, which is configured under its own type name unless you pass a name.

> **Mini-challenge:** a `BackgroundService` that refreshes carrier service notices every minute takes `CarrierAReadClient` in its constructor. It works for weeks. Then Carrier A moves its API behind a new IP, and only this worker keeps failing. Why, and what are two fixes?
>
> <details><summary>Answer</summary>
>
> Hosted services are singletons, so the worker captured one typed client, and with it one handler, at start-up. The factory never rotates that handler, so the pooled connections, and the old address, live as long as the process. Fix one: inject `IHttpClientFactory` (or `IServiceScopeFactory`) and resolve a fresh client on each loop. Fix two: give that client a `SocketsHttpHandler` with `PooledConnectionLifetime`, so connections retire even though the handler never does.
>
> </details>

### Timeouts: four clocks and a deadline

**In plain English:** a timeout is how long you're willing to wait. Every layer of a call has one, and they only work if each inner one is shorter than the one around it.

**The everyday analogy:** the running order at a wedding. The venue has the room until 17:00, so the speeches must finish by 16:00, and each speaker gets ten minutes. Give the best man a 30-minute slot inside a 20-minute speeches block and someone gets cut off mid-sentence, and it won't be the person you'd choose. Where the analogy breaks: a cut-off speaker sits down. A cancelled HTTP call stops *your* waiting, but the carrier may carry on and finish the work.

There are four separate clocks on an outbound call. On 15 December, `booking-api` had only one of them, set to 100 seconds:

| Clock | Where | Default | What ParcelPath set |
|---|---|---|---|
| `HttpClient.Timeout` | Whole `SendAsync`, including every retry inside the handler chain | 100 s | Infinite on resilience-managed clients, so the pipeline owns time (see below) |
| Attempt timeout | Standard handler, innermost | 10 s | 2 s for carrier reads (about five times Carrier A's normal p99) |
| Total request timeout | Standard handler, outermost but one | 30 s | 5 s for carrier reads, 20 s for bookings |
| Caller's deadline | The incoming request's `CancellationToken` | None | Passed into every call |

**The rule: inner clocks are shorter than outer clocks, and the outermost is shorter than the user's patience.**

- A shopper choosing a slot waits a few seconds at most. A 5-second total for the carrier read, behind a cache, is generous; `booking-api` gives the gateway 6 seconds and doesn't retry.
- `tracking-api` doesn't retry either. Its week-one deadline for the ETA enrichment is 250 ms, with the cached ETA as the fallback.
- Always pass the incoming request's `CancellationToken`. When the user goes away, the call stops.

The 15 December version, in numbers: a shopper waited a few seconds and gave up. `booking-api`'s call to the gateway waited up to 100 seconds. For every abandoned tap, a connection and a request stayed busy for up to 95 seconds on behalf of nobody. Little's law turned that into hundreds of connections per instance.

> **Boundary check:** a timeout turns "slow" into "failed fast". It doesn't make the dependency faster, and it doesn't undo work already sent. On a `POST`, a timeout means "unknown", which is why the idempotency section exists.

**Edge cases and exceptions:**

- **Telling timeouts from cancellation.** When `HttpClient.Timeout` fires you get a `TaskCanceledException` (with a `TimeoutException` inside, since .NET 5). The pipeline's timeouts throw `TimeoutRejectedException`. Check the caller's token to tell "we gave up" from "the user left", as section 4's code does.
- **Linked token sources hold timers.** If you build your own deadline with `CreateLinkedTokenSource` and `CancelAfter`, dispose it with `using`, or every request leaves a timer behind.

> **Watch out!** `HttpClient.Timeout` wraps the *whole* handler chain, including all retries. If you leave it at 100 seconds, it's harmless. If you set it to 2 seconds "to be safe" on a client that has a 5-second total pipeline timeout, it silently cancels your retries. With the resilience handler, let the pipeline own time. Either leave `HttpClient.Timeout` above the total request timeout, or set it to `Timeout.InfiniteTimeSpan` and let `TotalRequestTimeout` do the job.

> 🔗 **Deep dive:** Timeouts as a pattern, and deadline propagation across services, are in [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) and [Pattern: Timeout](#dp-resilience/h-pattern-timeout). How cancellation tokens flow through async code is in [Ch 2 · Async, threads and memory](#net-async-memory).

### The standard resilience handler, strategy by strategy

**In plain English:** the standard resilience handler is five safety rules wrapped around every call, in a fixed order, with sensible general-purpose numbers. Your job is to replace those numbers with ones that fit your dependency.

**The everyday analogy:** airport security. A barrier limits how many people enter the hall (rate limiter). The gate closes at a fixed time however many times you queued (total timeout). A bag that fails the scanner goes through again (retry). If one lane's scanner keeps failing, staff close the lane for a few minutes (circuit breaker). And each bag gets only so long on the belt (attempt timeout). Where the analogy breaks: airport staff can see why a bag failed. The pipeline sees only status codes and exceptions, so a 429 "slow down" and a 500 "I broke" look alike unless you configure it.

`Microsoft.Extensions.Http.Resilience` puts a **Polly v8 resilience pipeline** inside a `DelegatingHandler`. `AddStandardResilienceHandler()` gives you five strategies with defaults. These are taken from Learn's *Build resilient HTTP apps* page, checked on 12 December 2026:

| Order (outer to inner) | Strategy | Defaults | What it's for |
|---|---|---|---|
| 1 | Rate limiter | Permit 1,000, queue 0 | A **bulkhead**: caps concurrent requests to this dependency |
| 2 | Total request timeout | 30 s | Caps the whole call, including retries and backoff |
| 3 | Retry | 3 retries, exponential backoff, jitter on, 2 s base delay | Rides out transient faults |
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

*The breaker sits inside the retry, so it sees every attempt, and an open breaker fails the next attempt instantly.*

Things that catch teams out:

- **What counts as a failure.** Both retry and breaker handle HTTP **500 and above, 408 and 429**, plus `HttpRequestException` and `TimeoutRejectedException`. A carrier that rate-limits you with 429s can therefore **open your breaker**. That's usually what you want: stop sending for a while.
- **Every method retries by default.** Learn says so plainly, and gives the reason: retrying a `POST` that inserts a record can duplicate data. `options.Retry.DisableForUnsafeHttpMethods()` turns retries off for `POST`, `PATCH`, `PUT`, `DELETE` and `CONNECT`. `DisableFor(...)` lets you pick the methods.
- **`Retry-After` is honoured.** `HttpRetryStrategyOptions.ShouldRetryAfterHeader` defaults to `true`, so a 429 or 503 carrying `Retry-After` sets the delay before the next try. The total timeout still applies, so a `Retry-After: 20` inside a 5-second total means "fail now". That's the right answer for a shopper waiting on a slot list.
- **The options are validated at start-up.** The attempt timeout must not exceed the total timeout. The breaker's sampling duration must be at least **double** the attempt timeout, "in order to be effective", in the validator's words. Set a 20-second attempt timeout and leave sampling at 30 seconds, and the app fails to start. That's a feature.
- **Add one resilience handler per client.** Learn says not to stack them. ParcelPath's `carrier-gateway` had effectively stacked two retry layers by keeping the v7 policy. If you need a different pipeline for one named client while a default applies to all, call `RemoveAllResilienceHandlers()` first and then add the new one.
- **Retry budgets are arriving.** Recent package versions add `HttpRetryStrategyOptions.RetryBudget` and `UseBudgetedRetries()`. They cap the extra load retries can add to a degraded dependency. They're marked **experimental** (diagnostic `EXTEXP0001`) and default to off. Check the current docs and package version before relying on them, or build the budget yourself (implementation section 3).

> **Boundary check:** the defaults are a starting point for an unknown dependency, not a design. A 10-second attempt timeout was 25 times Carrier A's normal p99. Defaults you didn't choose are still choices, and in ParcelPath's case they multiplied into 64.

> **Mini-challenge:** Prachi adds a client for a slow carrier endpoint that renders customs PDFs. She sets only `o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(20)` and leaves everything else at the defaults. What happens when the service starts, and what's the smallest fix?
>
> <details><summary>Answer</summary>
>
> The service fails to start. The attempt timeout (20 s) is still under the 30-second total, so that rule passes, but the breaker's sampling duration must be at least double the attempt timeout: 40 s, and it's still 30 s. The smallest fix is `o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(40)` or more. Then think about the total: with 20-second attempts, a 30-second total leaves room for only one attempt and a short backoff, so either raise it or turn retries off for this client.
>
> </details>

> 🔗 **Deep dive:** The patterns themselves (retry with jitter, breakers, bulkheads, fallback) are taught in [Ch 9 · Circuit breaker, bulkhead, timeout and retry](#dp-resilience), and the order inside one Polly pipeline in [The order inside one pipeline: Polly's rule](#dp-resilience/h-the-order-inside-one-pipeline-polly-s-rule). This chapter is about the .NET specifics and ParcelPath's choices.

### The circuit breaker in .NET

```mermaid
stateDiagram-v2
  [*] --> Closed
  Closed --> Open : 10 pct of at least 100 calls fail within 30 s
  Open --> HalfOpen : break duration passes, default 5 s
  HalfOpen --> Closed : probe call succeeds
  HalfOpen --> Open : probe call fails
```

*Polly v8's breaker is ratio-based: it needs enough traffic to judge, then judges a whole window.*

**In plain English:** a circuit breaker stops calling something that's clearly failing, for a short while, so you fail fast instead of slowly and give the other side room to recover.

**The everyday analogy:** a shop that puts a "back in five minutes" sign on the door. Customers stop trying the handle, and the shopkeeper deals with the problem in peace. After five minutes one customer tries the door; if it opens, the sign comes down. Where the analogy breaks: the sign is per shop door, and each ParcelPath replica has its own breaker. Eight replicas are eight doors with eight signs, which open and close independently.

Three practical points:

1. **Minimum throughput matters at low volume.** The default of 100 calls in 30 seconds means a dependency you call 50 times a minute never trips the breaker. For `booking-api`'s low-volume carrier booking calls, ParcelPath set minimum throughput to 20 and accepted a noisier breaker.
2. **One breaker per client, not per endpoint.** The standard resilience handler has one breaker per named client. If one client reaches several hosts, as `carrier-gateway`'s generic client once did, a failing Carrier A opens the breaker for Carrier B too. Give each carrier its own named client. The hedging handler is different: it keeps a breaker **per endpoint authority** by default.
3. **An open breaker is a signal for a fallback.** It throws `BrokenCircuitException` immediately, and that's your cue to serve the cached status with "last updated 4 minutes ago", not an error page.

Worked through for Carrier A reads (illustrative): at 240 requests a second per replica, a 10-second window holds about 2,400 calls, well above the minimum of 50. Once 10% of them fail (240 calls), the breaker opens for 15 seconds, and during that time the replica sends Carrier A nothing.

> **Boundary check:** a breaker protects the dependency and your threads. It doesn't serve users. Without a fallback behind it, an open breaker is a faster error page.

**Edge cases and exceptions:**

- **One unlucky probe.** In half-open, one trial call decides. If that call happens to be slow and times out, the breaker opens again for another full break, even if most calls would now succeed.
- **Per-replica breakers give partial protection.** Some replicas open, others don't, so the carrier sees reduced load, not zero. That's usually fine; just don't read one replica's breaker state as the whole service's.

### Retry-After and 429s: listening when the other side says slow down

**The everyday analogy:** a receptionist who says "come back at three". A polite visitor comes back at three. An impolite one knocks every five minutes and gets the door shut for the afternoon. Where the analogy breaks: a receptionist can see who's knocking. A carrier sees only your API key, so one impolite layer at ParcelPath gets every layer treated as impolite.

A **429** means "you, specifically, are sending too much". A **503 with `Retry-After`** means "I'm overloaded or in maintenance, come back later". Both are a dependency asking for less load. A retry that ignores them adds load at the worst moment.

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

*After the fix: the carrier's 429 ends the attempt, and the shopper gets recent slots and a promise of confirmation, not an error.*

ParcelPath's rules:

- **Honour `Retry-After`** (the default) and **cap the wait** with the total timeout. If the header asks for longer than the caller can wait, fail fast and fall back.
- **Respect the contract on the way out.** Carrier A's contract allows 2,000 requests a second per API key (illustrative). `carrier-gateway` uses a **token-bucket limiter** set just under that, shared by every replica through configuration. Each of 8 replicas gets 240 a second, adjusted when the replica count changes. It replaces the standard handler's concurrency limiter. A limiter you control produces fewer 429s than a limiter the carrier enforces.
- **When ParcelPath says 429, it says when to come back.** The rate limiter on ParcelPath's public API sets `Retry-After` in its rejection callback, so well-behaved retailer integrations back off rather than hammer. Rate limiting on the server side is in [Ch 3 · ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore).
- **Treat 429 as a capacity signal, not an error to hide.** Count 429s per carrier and alert on the trend. A rising 429 rate during peak means you need a contract change, a cache, or both.

> **Boundary check:** `Retry-After` is advice, and it only works if every layer that retries hears it. A layer above that sees only "the gateway was slow" can't honour a header it never received.

**Edge cases and exceptions:**

- **Two formats.** `Retry-After` can be a number of seconds or an HTTP date. The date form depends on both clocks agreeing; a few seconds of skew changes the wait.
- **Huge values.** A `Retry-After: 3600` from a carrier in maintenance shouldn't park a request for an hour. The total timeout caps it, and the fallback takes over.
- **Your own 429s must be honest.** If ParcelPath's limiter says "come back in 1 second" but stays full for 30, well-behaved retailer integrations will hammer you on schedule.

> 🔗 **Deep dive:** The Databases track explains 429s from Cosmos DB in [Q38. How should a client handle 429s, and what does retry-after tell it?](#db-interview-tier2/h-q38-how-should-a-client-handle-429s-and-what-does-retry-after-tell-it). The RAG track's 09:00 storm against Azure OpenAI is the same disease in a different organ: [429s, Retry-After and backoff with jitter](#rag-multimodal-latency/h-429s-retry-after-and-backoff-with-jitter).

### Retries multiply: one owner and a budget

**In plain English:** each layer that retries multiplies the calls from every layer above it. Three cautious layers can produce one reckless total.

**The everyday analogy:** a game of telephone in which every person, unsure the message got through, says it four times. By the third person, the last listener hears it 64 times. Where the analogy breaks: in telephone the message gets garbled. In HTTP it arrives perfectly every time, which for a `POST` is exactly the problem.

You can't make retries safe one layer at a time. Two rules hold for the whole chain:

1. **One retry owner per chain.** Retry at the layer closest to the failing dependency, because it knows the most about what failed. Every layer above gets a timeout and a fallback, but no retries. For ParcelPath:
   - `carrier-gateway` retries Carrier A.
   - `tracking-api` doesn't retry `carrier-gateway`.
   - The mobile app retries only on connection failure, not on a 5xx.
2. **A budget, not a count.** "Three retries" is per request. Under a full outage, every request uses all three, and load quadruples. A **retry budget** says something different: retries may add at most 10% (for example) to the traffic this client sends. When failures are rare, every failure gets its retries. When everything fails, retries stop.

```text
Before: 4 x 4 x 4   = 64 calls per booking tap
After:  1 x 1 x 2   = 2 calls per slot read, worst case
        1 x 1 x 1   = 1 call per booking POST
With a 10% budget, during a full outage:
        about 1.1 calls per slot read on average
```

> **Boundary check:** a budget protects the dependency, not the user. When the budget runs out, requests fail without retrying, so the user-facing answer must come from a fallback. And budgets are per client per replica: 30 replicas each allowing 10% is still 10% overall, but only if they all count the same way.

**Edge cases and exceptions:**

- **Hidden retry layers.** Azure SDK clients retry by default, mobile networking libraries may too, and an API Management policy can add another. Count every layer, not just the ones in your code.
- **Retries inside retries in one process.** A Polly v7 policy left in place next to the standard handler is two layers in one service, which is what `carrier-gateway` had.

> **Mini-challenge:** in January someone adds an API Management `retry` policy with `count="2"` in front of `booking-api`, "for resilience". With the post-fix settings, what's the worst-case number of carrier calls for one slot read now, and what would you do?
>
> <details><summary>Answer</summary>
>
> API Management makes up to 3 attempts, `booking-api` 1, and the gateway 2: 3 x 1 x 2 = 6 per slot read. (The mobile app now retries only on connection failure, so it doesn't multiply the 5xx case.) Remove the gateway policy, or set it to retry only on connection failures that never reached `booking-api`. The amplification audit in Template 2 exists to catch exactly this pull request.
>
> </details>

> 🔗 **Deep dive:** Budgets and the multiplication audit as general patterns: [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) and [Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit).

### Idempotency is per operation, not per client

**In plain English:** an operation is idempotent if doing it twice has the same effect as doing it once. That property, not the HTTP library, decides whether a retry is safe.

**The everyday analogy:** pressing a lift button twice doesn't call two lifts. Phoning a pizza order through twice might bring two pizzas, unless you quote an order number the shop recognises. The idempotency key is that order number. Where the analogy breaks: the pizza shop remembers your order number all evening. A carrier keeps keys only for a limited time, so a retry after that window is a brand-new booking.

The most important resilience decision isn't in the handler. It's knowing, for each operation, **what happens if it runs twice**.

| ParcelPath operation | Method | Safe to run twice? | Policy |
|---|---|---|---|
| Get parcel status from carrier | `GET` | Yes, read-only | Retry and hedge allowed |
| Get available delivery slots | `GET` | Yes | Retry allowed; cache 60 s |
| Book a delivery slot | `POST` | **No**, unless keyed | No retry. Send `Idempotency-Key`; if Carrier A honours it, retry with the same key |
| Cancel a booking | `DELETE` | Usually yes, but the second call may return 404 | Retry; treat 404 as success |
| Update delivery instructions | `PUT` | Yes, if it replaces the whole resource | Retry allowed with the same body |
| Retailer webhook delivery | `POST` | Receiver must dedupe on event ID | Retry with the same event ID; the outbox drives it |

The hard case is a **timeout on a non-idempotent call**. A timeout doesn't mean failure. It means **unknown**: the booking might exist. You have three options:

1. **Idempotency key.** Generate a key once per booking intent (ParcelPath uses its own `bookingRequestId`), send it on every attempt, and let the carrier return the original result for a repeat. This is only safe if the carrier documents that it honours the key. Carrier A does. Carrier B doesn't.
2. **Check before you retry.** For Carrier B, after a timeout, `booking-api` queries by ParcelPath's client reference. If a booking exists, it adopts it. If not, it books again.
3. **Don't retry inline.** Record the intent with an outbox, return "booking pending" to the retailer, and let a background worker reconcile.

> **Aha!** The standard handler's `DisableForUnsafeHttpMethods()` is a safety net, not a design. The design is a table like the one above, owned by the team, with each `POST` marked "keyed", "check then retry" or "never retry".

> **Boundary check:** an idempotency key makes *repeats* safe. It doesn't make a different request with the same key safe, and it only works inside the receiver's retention window. Read the partner's documentation for both.

**Edge cases and exceptions:**

- **Same key, different body.** If a retry sends the same key with a changed slot, the receiver should reject it, not silently return the old booking. The IETF draft suggests an error for this case; check what your carrier does.
- **Two attempts in flight at once.** A timeout followed by a quick retry can put two requests with the same key in flight together. The receiver must lock on the key, or both may succeed.
- **The reconciler must use the same key.** A background worker that finishes "pending" bookings with a fresh key undoes the whole design.

> 🔗 **Deep dive:** How an idempotency key works end to end, including concurrent duplicates, is in [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) and [Q29. Design idempotency keys for a payments API that must handle concurrent duplicates](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates). The unknown-outcome pattern for money is in [2. Capture with an idempotency key and an unknown outcome](#fin-payments/h-2-capture-with-an-idempotency-key-and-an-unknown-outcome), and the outbox in [Ch 3 · The dual-write trap and the outbox](#messaging-outbox).

### Hedging: racing the slow request

**Retry** waits for a failure, then tries again. **Hedging** doesn't wait for failure. If the first attempt hasn't answered within a delay, it starts a second attempt **in parallel** and takes whichever answers first, cancelling the other.

**The everyday analogy:** you ring one taxi firm, and if no car is confirmed within a couple of minutes you ring a second firm and take whichever arrives first, cancelling the other. Where the analogy breaks: a cancelled taxi never leaves the rank. A cancelled HTTP request may already be running on the carrier's server, so the losing hedge still costs them work.

It's a tool for **tail latency**: the occasional slow request on an otherwise healthy dependency, such as a GC pause on one carrier node or one slow replica.

`AddStandardHedgingHandler()` chains:

- **Total request timeout:** 30 s.
- **Hedging:** minimum attempts 1, maximum attempts 10, delay 2 s.
- **Per endpoint:** a rate limiter, a circuit breaker and a 10 s attempt timeout. The pool of breakers is keyed by URL authority (scheme, host and port), so hedges avoid an endpoint whose breaker is open.

You can route hedges to different endpoints with ordered or weighted groups.

Where ParcelPath uses it: Carrier B offers two regional read endpoints for tracking status. `carrier-gateway` hedges Carrier B status reads to the second endpoint after 800 ms, roughly Carrier B's p95 (illustrative). That cut Carrier B's p99 from 3.1 s to 1.2 s in the load test (illustrative), for about 5% extra read calls.

Where it must not be used:

- **Never on non-idempotent operations.** Two parallel booking `POST`s are two bookings.
- **Not during overload.** Hedging adds load exactly when a dependency is slow. If the slowness is the dependency being overwhelmed, as Carrier A was, hedging is a retry storm with better manners. Set the hedge delay near p95 so hedges stay rare, keep the maximum attempts low, and let the per-endpoint breakers stop hedges to a sick endpoint.
- **Not when the dependency charges per call or rate-limits you tightly,** without counting hedges in the budget.

> **Boundary check:** hedging helps only when slowness is random and independent. If both endpoints sit in front of the same slow database, the hedge is just as slow, and you've doubled the load on it.

**Edge cases and exceptions:**

- **Cancelled hedges still count.** The carrier's rate limiter counts the losing request too. Include hedges in the limiter and the budget.
- **Telemetry shows two attempts.** Dashboards that count attempts as "retries" will report hedging as a retry storm. Tag hedged attempts separately.

> 🔗 **Deep dive:** The pattern in general is in [Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency) and [Pattern: Hedging](#dp-resilience/h-pattern-hedging).

### Caching the answers: HybridCache

A parcel's tracking status changes perhaps five to ten times in its life. ParcelPath was asking the carrier on every page view, and at peak that's up to 9 million lookups an hour (illustrative). Most were for parcels whose status hadn't changed since the last time someone asked.

**In plain English:** HybridCache keeps a copy of an answer in this process's memory and in Redis, and makes sure that when many requests want the same missing answer at once, only one of them goes to fetch it.

**The everyday analogy:** a desk drawer and the office records room. You check your drawer first (L1), then the records room (L2). If neither has the file, one clerk goes to the archive while everyone else who asked for the same file waits for that clerk. Where the analogy breaks: there's one clerk per office floor, not per building. Each replica coordinates only its own callers, which is the next section's subject.

**HybridCache** is .NET's answer to "cache-aside, done properly":

- **Two levels.** **L1** is in-process memory (`MemoryCache`), and **L2** is any `IDistributedCache` you register, Redis for ParcelPath. A miss in L1 checks L2. A miss in both calls your factory and stores the result in both.
- **Stampede protection.** For one `HybridCache` instance, only **one** concurrent caller for a given key runs the factory. Everyone else awaits that result. The factory's cancellation token is cancelled only when *all* the waiting callers have cancelled.
- **Serialisation built in.** `string` and `byte[]` are handled natively, and everything else uses `System.Text.Json` by default. You can plug in protobuf or MessagePack serialisers. For Native AOT, use source-generated serialisation.
- **Object reuse.** By default each caller gets its own deserialised copy, which is safe. Mark a cached type `sealed` and `[ImmutableObject(true)]`, and HybridCache may hand the same instance to many callers, which saves CPU and allocations.
- **Limits.** `MaximumPayloadBytes` defaults to **1 MB** and `MaximumKeyLength` to **1,024 characters**. Oversized entries are logged and not cached, which is a quiet way for a cache to stop working.
- **Tags.** You can tag entries and call `RemoveByTagAsync`. Tag invalidation is **logical**: HybridCache records "ignore anything with this tag created before now", and old values stay until they expire. `RemoveByTagAsync("*")` invalidates everything.

**Status, as of December 2026:** HybridCache went **GA on 12 March 2025** with `Microsoft.Extensions.Caching.Hybrid` 9.3.0. The abstraction is part of .NET 9's caching abstractions, and the package supports older runtimes, including .NET 8 and .NET Framework 4.7.2, so all 40 ParcelPath services can use it, not just those on .NET 10. Other implementations of the same abstract `HybridCache` exist; Learn names FusionCache.

> **Watch out!** Invalidation reaches the current server and L2, **not other servers' L1**. Learn says so explicitly. If `carrier-gateway` runs 8 replicas and you remove a key on one, the other 7 serve their L1 copy until its `LocalCacheExpiration` passes. Keep L1 lifetimes short, seconds rather than minutes, for anything that changes. The Microsoft implementation has no backplane to broadcast invalidations, as of .NET 10.

> **Boundary check:** HybridCache decides *how* to cache, not *whether* the data may be stale. Every expiry is a product decision about how old an answer a shopper may see.

**Edge cases and exceptions:**

- **Caching "not found".** A factory that returns `null` for a parcel the carrier doesn't know yet can cache that `null` like any other value, so a brand-new parcel shows "not found" until the entry expires. Give misses a short expiry, or skip writing them (the entry flags control writes; check the current docs).
- **Exceptions aren't cached.** If the factory throws, the next caller tries again. Under an outage that means every new request calls the carrier, which is why the breaker and last-known-good sit behind the cache.
- **Two versions during a deployment.** Old and new replicas read the same L2 keys. If the cached type's shape changes, put a version in the key prefix so neither version reads the other's entries.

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

*HybridCache coalesces within each replica. Across replicas you still get one call per replica, which is usually fine, and sometimes isn't.*

**The everyday analogy:** one queue per shop, not one per high street. Each shop sends one assistant to the stockroom for the sold-out item; eight shops send eight assistants. Where the analogy breaks: shops don't share a stockroom. Replicas do share L2, so most of the time a replica's miss is answered by Redis and never reaches the carrier.

For ParcelPath, 8 calls instead of 4,000 is a good result. It stops being enough when:

- **The replica count is large.** A service on 280 pods sends 280 identical rebuilds when a hot key expires. The forensics case is [Q518. HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod).
- **The rebuild is expensive.** A 2-second carrier call held by 8 replicas is fine. An 18-second report isn't.
- **Keys expire together.** Status entries cached in a burst at 18:00 all expire at 18:01.

The extra tools, in order of preference:

1. **Jitter the TTL** so keys don't expire in lockstep.
2. **Refresh early,** before expiry, for the hottest keys.
3. **Use a short distributed lock** around rebuilds of genuinely expensive keys.

These are taught in [6. Failure mode 1: the cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) and [Stampede fixes](#sd-caching/h-stampede-fixes). ParcelPath needs only jitter: carrier status gets 60 seconds plus up to 15 seconds of random jitter in L2, and 5 seconds in L1.

> **Mini-challenge:** for peak week, `carrier-gateway` runs 24 replicas. One very hot parcel key expires from L2. Roughly how many carrier calls follow, and does the 0 to 15 seconds of L2 jitter reduce that number?
>
> <details><summary>Answer</summary>
>
> Up to 24: one per replica that gets a request for that key before the first rebuild lands in L2, and in practice fewer, because replicas that check L2 after the first rebuild find it there. Jitter doesn't help a single key, because the key has one L2 entry with one expiry time. Jitter spreads the expiry of *many* keys cached at the same moment, so they don't all rebuild in the same second. For one key that's truly hot and expensive, refresh it early or lock the rebuild.
>
> </details>

**Serve stale on failure.** HybridCache has no built-in "return the expired value if the factory throws". ParcelPath keeps a second, longer-lived "last known good" entry per parcel (24 hours, in Redis only). When the carrier call fails, or the breaker is open, `carrier-gateway` returns that entry with its age. It's the same idea that kept `tracking-api` calm on 15 December, now applied to every carrier read.

### Output caching for the public tracking endpoint

**In plain English:** output caching remembers a whole response and hands it straight back to the next caller who asks the same question, without running your code at all.

**The everyday analogy:** a station that prints the next hour's departures and hands copies out at the door, instead of every traveller queuing to ask the clerk. Where the analogy breaks: everyone at a station wants the same timetable. ParcelPath's responses differ by retailer, so the printed copy must be labelled per retailer, or retailer Y walks away with retailer X's sheet.

HybridCache caches **data** inside your code. **Output caching** caches whole **HTTP responses** at the endpoint, so a hit never runs your handler at all. ASP.NET Core's output caching middleware (`AddOutputCache`, `UseOutputCache`, then `.CacheOutput(...)` per endpoint) has defaults worth knowing:

- **What's cached:** only `GET` and `HEAD` requests, and only **200** responses.
- **What's not:** responses that **set cookies**, and responses to **authenticated** requests.
- **Expiry:** 60 seconds by default. `SizeLimit` is 100 MB and `MaximumBodySize` is 64 MB.
- **Cache key:** the whole URL by default, including the query string. `SetVaryByQuery`, `SetVaryByHeader` and `VaryByValue` narrow or extend it.
- **Locking is on by default.** Concurrent requests for the same uncached response wait for the first one, which is the middleware's own stampede protection. `SetLocking(false)` turns it off.
- **Tags and eviction.** Tags plus `IOutputCacheStore.EvictByTagAsync` evict groups of entries.
- **Middleware order.** `UseOutputCache` must come after `UseCors`, after `UseRouting` in controller apps, and after `UseAuthentication` and `UseAuthorization`. Otherwise it can serve content cached for one user to another.
- **Shared storage.** For cache shared across replicas, use `AddStackExchangeRedisOutputCache` from `Microsoft.AspNetCore.OutputCaching.StackExchangeRedis`. Learn recommends against `IDistributedCache` for output caching because it lacks the atomic operations tagging needs.

ParcelPath's public endpoint, `GET /v1/track/{trackingNumber}`, serves retailer tracking widgets. Two traps came out of Harshad's review:

1. **The API key makes the request "authenticated".** Retailer widgets send an API key, which ParcelPath's auth handler turns into an authenticated principal. The default policy therefore cached **nothing**, and the team almost shipped believing it worked. Load tests showed a 0% hit rate.
2. **Responses differ by retailer.** Branding and which events are shown depend on the retailer's plan. A policy that simply allowed authenticated caching would have served retailer X's view to retailer Y.

The fix was a named policy that:

- allows caching for this endpoint only;
- **varies by the retailer ID claim** with `VaryByValue`, never by the raw API key, which must not end up in a cache key;
- expires after 15 seconds;
- tags entries by tracking number, so a carrier webhook can evict a parcel's cached pages the moment its status changes.

Harshad signed it off with one condition: a test proving that two retailers never get each other's cached response.

> **Boundary check:** an output cache hit skips your handler entirely, including any logging, auditing or per-request accounting inside it. If a retailer is billed per lookup, count requests in middleware that runs before the cache, not in the handler.

**Edge cases and exceptions:**

- **Headers are cached with the body.** A per-request header such as a correlation ID is replayed to every caller who gets the cached copy. Add those headers in middleware after the cache, or not at all.
- **Anything that sets a cookie switches caching off.** An authentication scheme that refreshes a cookie on the way out quietly gives a 0% hit rate, just like the API-key trap.
- **Query noise.** Tracking links with random marketing parameters create a new cache key per click. Vary only by the query keys you use, as the policy does with `lang`.

> 🔗 **Deep dive:** Output caching, Front Door and API Management caching as layers: [ASP.NET Core output caching](#sd-caching/h-asp-net-core-output-caching), [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) and [Q483. Random query parameters bust the output cache](#sa-m10/h-q483-random-query-parameters-bust-the-output-cache).

### Redis underneath: Azure Managed Redis

**In plain English:** Redis is the shared memory behind both caches, and moving it is moving a dependency, with its own outage modes, not flipping a setting.

ParcelPath's L2 cache, and from January its output cache store, live in Redis. Through peak week HybridCache used the existing Azure Cache for Redis instance as L2. In January the platform team moves it to **Azure Managed Redis**:

- **Retirement dates:** Azure Cache for Redis Enterprise retires on 31 March 2027, and Basic, Standard and Premium on 30 September 2028.
- **Connection changes:** Azure Managed Redis listens on TLS port **10000**, not 6380, so connection strings and firewall rules change.
- **Authentication:** it supports Microsoft Entra authentication with managed identities through the `Microsoft.Azure.StackExchangeRedis` package. ParcelPath disables access keys.

The cache design itself (tiers, clustering policy, eviction, persistence) is taught elsewhere. Start with [Azure Managed Redis](#sd-caching/h-azure-managed-redis) and [Azure Managed Redis](#azs-databases/h-azure-managed-redis), then the migration cases in [Q501. Sequencing 180 caches before two retirement dates](#sa-m11/h-q501-sequencing-180-caches-before-two-retirement-dates) and [Q508. Reconnect storm after a maintenance failover](#sa-m11/h-q508-reconnect-storm-after-a-maintenance-failover).

**Edge cases and exceptions:**

- **The new cache starts cold.** After cutover, the hit ratio starts at zero and carrier traffic jumps until it refills. Use the cache-load formula below to size the spike, and cut over at a quiet hour, never during peak.
- **Port and firewall changes.** Port 10000 must be open in every network rule between the services and Redis, or the cutover fails as a connection timeout, which looks like a slow cache.

> **Watch out!** A cache is a dependency too. If Redis is slow, HybridCache's L2 read is slow, and a cache slower than no cache is a real failure mode ([Q522. A sick cache slower than no cache](#sa-m11/h-q522-a-sick-cache-slower-than-no-cache)). Give the Redis connection short timeouts, and make sure a Redis outage degrades to "L1 plus carrier calls within the rate limit", not to "every request waits for Redis".

## Boundaries, trade-offs and anti-patterns

### When to use what

- **`IHttpClientFactory` with typed clients** for every outbound HTTP dependency in an ASP.NET Core or worker service. One typed client per dependency, with configuration in one place.
- **A static `HttpClient` on `SocketsHttpHandler` with `PooledConnectionLifetime`** in libraries, CLIs, Azure Functions helpers without DI, and anywhere a factory is overkill.
- **The standard resilience handler** as the default on every typed client, tuned per dependency: attempt timeout from the dependency's p99, total timeout from the caller's patience, and retries off for unsafe methods.
- **A custom pipeline (`AddResilienceHandler`)** when you need a token-bucket limiter, a fallback, a budget or different rules per operation.
- **Hedging** for read-only calls with a heavy latency tail and spare capacity, ideally across independent endpoints.
- **HybridCache** for data read far more often than it changes, with an L2 when you run more than one replica.
- **Output caching** for public, anonymous or per-tenant-varied `GET` endpoints with a short freshness window.

### When NOT to use them

- **A client per call**, anywhere, ever. Not even "just in this helper".
- **Retries at several layers** of the same call chain, or retries without jitter.
- **Retries on non-idempotent operations** without a key the other side honours, or a check-then-retry step.
- **Hedging** on writes, during overload, or against a dependency that limits you tightly.
- **A typed client captured in a singleton** without `PooledConnectionLifetime`.
- **`IHttpClientFactory` for cookie-based clients.**
- **HybridCache for data that must be read-your-writes across replicas.** L1 on other replicas can be stale until it expires.
- **Output caching keyed by raw credentials**, or on endpoints whose response depends on the user, unless the key varies by that user or tenant.
- **Raising `HttpClient.Timeout` to "fix" slowness.** It moves the queue from the dependency into your memory.

### Hard boundaries and costs

- **Little's law isn't optional.** In-flight calls = rate × latency. A 40-fold latency rise needs a 40-fold rise in connections, memory and SNAT ports unless a timeout, a limiter or a cache stops it.
- **SNAT budgets are finite** on App Service and on default outbound paths. Pooling cuts churn; NAT Gateway raises the ceiling. Neither removes the need for timeouts.
- **Breakers need volume.** A ratio-based breaker on a low-traffic client may never open. Tune `MinimumThroughput` and accept the noise.
- **Validation rules:** attempt timeout at most the total timeout, and sampling duration at least double the attempt timeout, or start-up fails.
- **HybridCache coalesces per instance only.** Its invalidation doesn't reach other replicas' L1, and its tag removal is logical, not physical.
- **Output caching's defaults skip authenticated requests,** and `IDistributedCache` isn't a supported store for it.
- **Retry budgets in `Microsoft.Extensions.Http.Resilience` are experimental** (`EXTEXP0001`) and off by default; check the current docs.

> **Mini-challenge:** Devika wants drivers' "parcel delivered" updates to appear in the retailer's tracking widget immediately, because retailers have complained that the widget lags their own systems. The widget path has a 15-second output cache and HybridCache with 5-second L1. Which piece do you change?
>
> <details><summary>Answer</summary>
>
> Neither expiry, at first. The carrier webhook already evicts both caches by tag, and the HybridCache removal reaches L2 and the local L1. The remaining lag is other replicas' L1, up to 5 seconds, plus any copy cached further out, such as in the retailer's own widget or a CDN. If "immediately" means "within a few seconds", that's already met; show the timestamp in the widget. If it truly means read-your-writes, this endpoint is the wrong place for a per-replica L1: skip L1 for that read, and accept the extra Redis traffic.
>
> </details>

> **How to choose:** give every outbound dependency one typed client from `IHttpClientFactory`, with the standard resilience handler tuned to that dependency. Set an attempt timeout near its p99 and a total timeout under the caller's patience. Allow retries only for idempotent or keyed operations, and only at the layer nearest the dependency, with jitter, `Retry-After` and a budget. Put a limiter under the partner's contract and a breaker in front of a fallback. Cache reads in HybridCache over Azure Managed Redis with short L1 lifetimes and jittered L2 lifetimes. Hedge only read-only tail latency on healthy dependencies.

## Templates, formulas and runbooks

### Template 1: the client contract

Every outbound dependency at ParcelPath now has one of these, checked into the calling service's repository next to the typed client. Tushar's pipeline template fails the build if a typed client exists without one ([Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops) shows the check).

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

> **Boundary check:** a contract file is a promise, not a mechanism. It's only true while the code matches it. Tushar's check verifies the file exists; reviewers still have to check that the numbers in the registration match the numbers in the file.

**Edge cases and exceptions:**

- **Two clients, one contract limit.** The read and booking clients each have their own limiter, but Carrier A's 2,000 a second is for the API key. Split the contract between them on paper, or one client can starve the other.
- **Replica counts change the arithmetic.** 240 a second per replica is safe at 8 replicas. At 10, it's 2,400 against a 2,000 limit. Recalculate when scale settings change.

### Template 2: the retry amplification audit

Run this once per call chain, and again whenever someone adds a layer. Prachi turned it into a short checklist in the pull request template:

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

Worked through for peak: 9 million lookups an hour is 2,500 a second (illustrative). With an 85% hit ratio across L1, L2 and output cache, the dozen carriers together see about 375 calls a second, plus a few per replica as keys expire. That's comfortably under contract. Without the cache, 2,500 a second would have exceeded Carrier A's contract on a normal evening.

> **Mini-challenge:** check the timeout ladder for the booking client in section 1: 8-second attempts, the default 3 retries with a 2-second exponential base delay, and a 20-second total. If Carrier A is slow enough that every attempt times out, how many booking attempts actually happen?
>
> <details><summary>Answer</summary>
>
> About two. Attempt 1 runs from 0 to 8 s. A backoff of about 2 s follows, so attempt 2 runs from about 10 to 18 s. The next backoff is about 4 s, which ends after the 20-second total, so the total timeout fires during the wait. The ladder `8 x 4 + 2 + 4 + 8` is far over 20, so the "3 retries" in the configuration can never all happen. That's safe here, because bookings are keyed, but the contract should say "up to 2 attempts", not 4.
>
> </details>

### Runbook: socket or SNAT exhaustion

1. **Confirm the symptom.** You see intermittent `SocketException`, "An attempt was made to access a socket in a way forbidden", or "Only one usage of each socket address", or timeouts on connect while CPU is low.
   - On App Service, open *Diagnose and solve problems* and check **SNAT Port Exhaustion**.
   - On Container Apps or AKS, check `TIME_WAIT` counts inside the container with `ss -s`, if the image has a shell. Chiseled images don't, so use an ephemeral debug container.
2. **Find connection churn.** Look for `new HttpClient(` without a shared handler, `HttpClientHandler` created per call, typed clients captured in singletons, and `PooledConnectionLifetime` set to seconds.
3. **Find latency.** Check whether a dependency got slow. If so, in-flight calls grew by Little's law even with perfect pooling.
4. **Mitigate.**
   - Scale out (more instances means more SNAT ports) as a stopgap.
   - Shorten attempt timeouts.
   - Turn off upper-layer retries through configuration.
   - Serve cached data.
5. **Fix.**
   - Move to factory-managed or static pooled clients.
   - Add a concurrency or rate limiter per dependency.
   - On App Service with genuine high outbound concurrency, add a **NAT Gateway** through VNet integration.
6. **Prove it.** Run a load test with the dependency made slow (implementation section 8) and watch connections stay flat.

### KQL: who is calling the carrier, and how often do they retry?

Application Insights records each outbound HTTP attempt as a dependency. A retry storm shows up as more dependency calls than incoming requests, grouped by the operation that caused them. The Observability and SRE track's KQL chapter goes deeper ([#sre-kql](#sre-kql)).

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

On 15 December this query would have shown `carrier-gateway` averaging 11 attempts per operation (illustrative). After the fix, the same query shows 1.03.

> **Watch out!** Sampling changes the counts. The Azure Monitor OpenTelemetry Distro for .NET samples at 5 traces a second by default, so `count()` undercounts dependency calls. Sum the `ItemCount` column for totals; averages per operation stay meaningful only when whole traces are kept or dropped together.

## Azure and code implementation

All code targets **.NET 10 and C# 14**. ParcelPath standardises on the LTS release, not .NET 11 (an STS release, out since 10 November 2026); [Ch 1](#net-modern-dotnet) explains that choice. The packages are `Microsoft.Extensions.Http.Resilience` and `Microsoft.Extensions.Caching.Hybrid` from the .NET 10 wave. Option names below match Learn as of December 2026. Where a name is newer or experimental, it's marked "shape only — check the current docs".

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

Why two clients for one carrier? The resilience pipeline belongs to the client, and reads and bookings need opposite rules. Two typed clients over the same base address share nothing but configuration, and each gets its own handler, pool and breaker. A breaker opened by slow reads doesn't block bookings, and the other way round.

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

> **Try this yourself:** register a typed client against a local endpoint that sleeps 0 to 3 seconds at random and returns 429 with `Retry-After: 5` one time in ten. Start with the standard defaults, then set the total timeout to 4 seconds and watch the 429s turn into fast failures instead of 5-second waits. Then set `SamplingDuration` to 2 seconds and see start-up fail validation.

### 2. The static-client variant, for libraries and Functions helpers

The label-printing Functions app uses a small shared library to call Carrier B's label endpoint. Libraries shouldn't force DI on their callers, so it uses Learn's static-client pattern:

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

*Shape only — check the current docs: `DisableForUnsafeHttpMethods` is an extension on `HttpRetryStrategyOptions`. If it doesn't chain fluently in your version, call it on the options object before passing it in.*

### 3. Honouring the contract: a token-bucket limiter and a simple retry budget

The standard handler's first strategy is a **concurrency** limiter, 1,000 permits by default. Carrier A's contract is a **rate** (requests per second). So `carrier-gateway` swaps in a token bucket, and adds a home-made budget until the experimental `RetryBudget` is something ParcelPath is willing to depend on.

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

*Shape only — check the current docs: the delegate shape of `o.RateLimiter.RateLimiter` and the name of the built-in transient predicate (`HttpClientResiliencePredicates.IsTransient`) may differ in your package version. Recent versions also offer `options.Retry.UseBudgetedRetries()` and `RetryBudget` (experimental, `EXTEXP0001`). If your version has them, prefer them to a home-made budget.*

The budget is a few lines: a sliding count of calls and retries, refusing a retry once retries exceed 10% of calls in the last 10 seconds. The point isn't the implementation. It's that **under a full outage, retries stop**.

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

*How Carrier A signals a repeated key (409, or 200 with the original body) is in its API documentation; the shape above is illustrative.*

What changed for the retailer: a booking now returns **booked** or **pending**, never "failed, please try again". "Pending" bookings are finished by a reconciler that reads from the outbox ([Ch 3 · The dual-write trap and the outbox](#messaging-outbox)). The duplicate count in the staging fault test was zero.

**Edge cases and exceptions:**

- **The check can time out too.** If `GetExistingAsync` fails while Carrier A is still sick, the booking is still unknown. Return "pending" and let the reconciler try later; never fall through to a fresh `POST`.
- **The carrier may not have indexed it yet.** A booking created a second ago can be missing from Carrier A's lookup for a short time. The reconciler waits and checks again before it decides the booking never happened.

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

*Shape only — check the current docs: the hedging options type exposes hedging, per-endpoint and total-timeout settings, but property paths such as `o.Endpoint.Timeout` and the `Configure` call vary between versions.*

This client is **only ever used for `GET`s.** The read and booking clients are separate types precisely so nobody can accidentally hedge a booking.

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

*Shape only — check the current docs: `ConfigureForAzureWithTokenCredentialAsync` comes from `Microsoft.Azure.StackExchangeRedis`, and the credential setup belongs to [Ch 6 · The Azure SDK, passwordless identity and configuration](#net-azure-sdk-identity). Managed identity concepts are in [Ch 4 · Eliminating secrets](#sec-managed-identity).*

The service that ties cache, client and fallback together:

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

- **The key uses ParcelPath's own carrier code and the tracking number.** Learn warns against raw user input in keys. The tracking number is validated against each carrier's format before it gets here, so random strings can't flood the cache.
- **Saving last-known-good on every hit** costs one Redis write per lookup. In production, ParcelPath saves only when the status code changes, which cuts those writes by more than 90% (illustrative).
- **When a carrier webhook says a parcel moved,** the webhook handler calls `cache.RemoveByTagAsync($"parcel:{trackingNumber}")` and evicts the output cache tag (next section). Other replicas' L1 copies expire within 5 seconds, which ParcelPath accepted.

> **Boundary check:** `AbortOnConnectFail = false` means a Redis outage at start-up doesn't stop the service; the multiplexer keeps reconnecting in the background. That's what you want, but it also means a missing firewall rule won't fail the deployment. Watch the connection state in telemetry after every release.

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

*Shape only — check the current docs: per-entry dynamic tags need a small custom `IOutputCachePolicy` that adds `parcel:{trackingNumber}` to `context.Tags` from the route value. `AllowRetailerKeyCachingPolicy` is ParcelPath's own policy, modelled on Learn's "override the default policy" example. It sets `AllowCacheLookup` and `AllowCacheStorage` for API-key principals only, and still refuses responses that set cookies or aren't 200.*

The test Harshad asked for runs in the integration suite. It calls the endpoint as retailer X, then as retailer Y with the same tracking number, and asserts that the bodies differ in branding and that the second response wasn't served from X's cache entry.

### 8. Proving it before peak: fault injection in tests

**Yatin Shirodkar** wanted every claim above to fail a test if it stopped being true. Two layers:

1. **Integration tests with a fake carrier.** A `WebApplicationFactory` test host replaces Carrier A's base address with a local stub that can be made slow, 429-happy or flaky. The tests assert:
   - one slot read causes at most 2 carrier calls, and one booking at most 1 `POST` per idempotency key;
   - a 429 with `Retry-After: 20` produces a cached response within 5 seconds;
   - a timed-out booking never sends a second `POST` without the same `Idempotency-Key`;
   - 500 concurrent lookups for one key cause one carrier call per test host.

   The harness is described in [Ch 10 · Testing and quality gates for .NET services](#net-testing).
2. **A load test with injected latency, before the emergency change shipped.** On Wednesday 16 December, Tushar's team ran a load test at 1.2 times that evening's peak (illustrative) in the staging environment, with the carrier stub set to 8 seconds and then to 100% 429s:
   - `carrier-gateway`'s in-flight calls stayed under its limiter;
   - `booking-api`'s connection count stayed flat;
   - slot reads answered under 300 ms on cache hits, and in about 4.2 s on cold misses during the 429 phase, from the cached fallback.

   Only then did Shirish approve the change for production. In January the same test became a pipeline gate.

   Chaos tooling and experiment design are covered in [Q956. Zone shutdown chaos misses grey failure](#sa-m20/h-q956-zone-shutdown-chaos-misses-grey-failure) and [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio).

> **Mini-challenge:** after the fix, `booking-api` has no retries and a 6-second budget for `carrier-gateway`. The gateway's slot-read client has a 2-second attempt timeout, 1 retry with a 200 ms base delay and jitter, and a 5-second total. Carrier A is answering every call in exactly 2.5 seconds. What does the shopper see, and how many calls reach Carrier A per slot read?
>
> <details><summary>Answer</summary>
>
> Each attempt hits the 2-second attempt timeout, which counts as a failure, so the pipeline retries. Attempt 1 runs 0 to 2 s. A backoff of around 200 ms follows. Attempt 2 runs from about 2.2 s to 4.2 s and times out too. There are no retries left, so the pipeline throws `TimeoutRejectedException` at about 4.2 s, inside the 5-second total and the 6-second budget. Carrier A receives **2 calls** and answers neither in time, even though it would have answered both 0.5 s later. `carrier-gateway` returns the cached slots with their age, and the shopper books a slot that's confirmed by email. The real lesson: an attempt timeout below the dependency's *current* latency turns every call into maximum retries. Alert when attempt timeouts dominate, and let the breaker open (it needs 50 calls in 10 s, so at peak it opens within a second or two), which stops the waste.
>
> </details>

### 9. Seeing it: resilience telemetry

Polly v8 emits metrics on the **`Polly`** meter:

- `resilience.polly.strategy.events`: retries, breaker opens, timeouts and rate-limiter rejections, tagged with `pipeline.name`, `strategy.name` and `event.name`;
- `resilience.polly.strategy.attempt.duration`: per attempt, with `attempt.number` and `attempt.handled`;
- `resilience.polly.pipeline.duration`.

ParcelPath adds the `Polly` meter to its OpenTelemetry setup next to the HTTP client instrumentation, and builds three alerts per carrier: breaker opened, 429 rate above 1% for 5 minutes, and average attempts per operation above 1.2.

```csharp
builder.Services.AddOpenTelemetry()
    .WithMetrics(m => m
        .AddMeter("Polly")
        .AddMeter("System.Net.Http")
        .AddMeter("Microsoft.Extensions.Caching.Hybrid"));   // shape only: check the meter name
```

> 🔗 **Deep dive:** Wiring OpenTelemetry into Azure Monitor, sampling, and getting the dependency spans right is the Observability and SRE track's [Chapter 2 · OpenTelemetry end to end](#sre-otel).

### Production checklist

- [ ] No `new HttpClient(` outside a static field or a factory; an analyser rule or a grep in the pipeline enforces it.
- [ ] Every outbound dependency has a typed client and a client contract file.
- [ ] Typed clients are never captured in singletons, or they use `SocketsHttpHandler` with `PooledConnectionLifetime`.
- [ ] `HttpClient.Timeout` is infinite, or above the pipeline's total timeout, on resilience-managed clients.
- [ ] The attempt timeout is set from the dependency's p99, the total timeout from the caller's budget, and the breaker's sampling is at least double the attempt timeout.
- [ ] Exactly one retry owner per call chain; the amplification product is written down and is 3 or less.
- [ ] Unsafe methods don't retry unless keyed; every `POST` is marked keyed, check-then-retry or never-retry.
- [ ] `Retry-After` is honoured and capped by the total timeout; a limiter sits under each partner's contract.
- [ ] Hedging only on read-only clients, with the delay near p95 and at most one hedge.
- [ ] HybridCache L1 lifetimes are seconds; L2 lifetimes are jittered; payload and key limits are set deliberately.
- [ ] A last-known-good fallback exists for every user-facing read, and the UI shows its age.
- [ ] Output caching runs after authentication, varies by tenant, never keys on credentials, and has a cross-tenant test.
- [ ] Redis is Azure Managed Redis on port 10000 with Entra auth; Redis timeouts are short and an outage degrades gracefully.
- [ ] Polly, `System.Net.Http` and cache metrics are exported, with breaker and 429 alerts per dependency.
- [ ] A slow-and-429 fault-injection test runs in the pipeline before every peak.

## War stories

> **War story:** *The 64-fold evening.* ParcelPath's own 15 December, the first evening of peak week. A national carrier slowed from about 400 ms to 8 seconds. Three layers each made a reasonable retry choice, one of them knew nothing about `Retry-After`, and the product was up to 64 calls per booking tap against a partner that was already struggling. A four-year-old `new HttpClient()` in an App Service app turned the slowness into SNAT exhaustion, and blind `POST` retries booked 41 duplicate delivery slots. The tracking path, fixed a week earlier with a short deadline and a cached fallback, held its p99 all evening. **Lesson:** retries are a property of the call chain, not of a client. Name one owner, budget the rest, and give every `POST` an idempotency story.

> **War story:** *The cache that cached nothing.* A team added output caching to a public API, saw the code review pass and moved on. Weeks later, a load test showed a 0% hit rate. Every caller sent an API key, the auth handler turned it into an authenticated principal, and the default output-cache policy never caches authenticated requests. The "fix" someone proposed next, caching everything, would have served one tenant's responses to another. **Lesson:** measure the hit rate before you rely on a cache, and design tenant variation into the cache key, never by including the credential itself.

> **War story:** *The breaker that never opened.* A service called a payment partner about 40 times a minute through the standard handler with default settings. When the partner failed for 20 minutes, the breaker never opened, because the default minimum throughput of 100 calls in a 30-second window was never reached. Every request paid the full retry cost, and users waited the full 30-second total timeout. **Lesson:** defaults are tuned for busy clients. For low-volume dependencies, lower `MinimumThroughput`, shorten the total timeout and test the breaker deliberately.

## Interview corner

**Q1. Why is creating an `HttpClient` per request a problem, and what are the correct lifetimes?**

Each `new HttpClient()` owns a new handler and connection pool, so every call pays DNS, TCP and TLS setup, and every close leaves a socket in `TIME_WAIT`. At volume you exhaust ephemeral ports, and on App Service you also burn the per-instance SNAT budget, which shows up as `SocketException` at low CPU. The two correct lifetimes:

- short-lived clients from `IHttpClientFactory`, which pools handlers and rotates them every two minutes by default;
- a long-lived static or singleton client on `SocketsHttpHandler` with `PooledConnectionLifetime` set, so DNS changes are picked up.

I'd use typed clients from the factory in services, the static pattern in libraries, and `UseSocketsHttpHandler` with `PooledConnectionLifetime` when a typed client ends up in a singleton. Cookie-based clients stay off the factory because pooled handlers share their `CookieContainer`.

**Q2. What does `AddStandardResilienceHandler()` actually do, and what would you change?**

It chains five Polly v8 strategies, outermost first:

1. a concurrency limiter, 1,000 permits and no queue;
2. a 30-second total timeout;
3. a retry, 3 attempts, exponential with jitter, 2-second base delay, honouring `Retry-After`;
4. a ratio breaker, 10% failures over at least 100 calls in 30 seconds, open for 5 seconds;
5. a 10-second attempt timeout.

Retry and breaker treat 5xx, 408, 429, `HttpRequestException` and timeouts as failures, and retry applies to all methods by default. I'd tune per dependency:

- the attempt timeout near the dependency's p99;
- the total under the caller's budget;
- `HttpClient.Timeout` infinite so the pipeline owns time;
- `DisableForUnsafeHttpMethods()` unless the operation is keyed;
- a lower minimum throughput for low-volume clients;
- a token bucket instead of the concurrency limiter when the partner's contract is a rate.

I'd also remember the start-up validation: the breaker's sampling duration must be at least double the attempt timeout.

**Q3. A partner slows down and your retries make it worse. Walk me through the fix.**

First the arithmetic. Retries multiply across layers, so I'd draw the chain and compute the product: ParcelPath's booking path was 4 × 4 × 4 = 64. Then:

1. Pick one retry owner, the layer nearest the partner. Every other layer gets a timeout and a fallback, but no retries.
2. Add jitter, honour `Retry-After`, and cap waits with a total timeout.
3. Add a budget so retries stop when everything fails. In .NET that's either the new experimental `RetryBudget` or a small custom predicate.
4. Put a limiter under the partner's contract so we produce fewer 429s.
5. Put a breaker in front of a last-known-good fallback.
6. Cache reads so most lookups never reach the partner.

Then prove it with a test that makes the partner slow and rate-limited, and alert on attempts per operation.

**Q4. When is retrying a `POST` safe, and what do you do on a timeout?**

When the operation is idempotent by design: the request carries an idempotency key, generated once per intent and sent on every attempt, and the receiver documents that it returns the original result for a repeated key. Without that, a timeout means "unknown", not "failed". The booking may exist. So I'd either query by our own client reference before trying again, or record the intent in an outbox, return "pending" and let a reconciler finish it. The standard handler's `DisableForUnsafeHttpMethods()` is a safety net. The real design is a per-operation table marking each write as keyed, check-then-retry or never-retry. Hedging a `POST` is never acceptable.

**Q5. HybridCache: what does it give you, and what doesn't it do?**

It gives you:

- an in-process L1 and an optional `IDistributedCache` L2 such as Azure Managed Redis behind one `GetOrCreateAsync`;
- stampede protection, where one factory call per key per instance and concurrent callers share the result;
- built-in serialisation, object reuse for sealed immutable types, and tag-based invalidation.

It went GA in March 2025 with package 9.3.0 and supports .NET 8 and older runtimes.

What it doesn't do:

- **Coalesce across instances.** Thirty replicas still mean thirty factory calls.
- **Invalidate other servers' L1.** Removal reaches the local L1 and L2 only, so L1 lifetimes must be short.
- **Delete physically on tag removal.** It's logical: entries created before the call are ignored.
- **Serve stale data on factory failure.** You build last-known-good yourself.
- **Cache big things by default.** Entries over 1 MB, or keys over 1,024 characters, are logged and skipped.

## Check your understanding

1. **Recall.** What does an `HttpClient` share with other clients, and what does it own?

<details><summary>Answer</summary>

A factory client holds little more than settings; the handler chain and its connection pool are pooled by the factory and shared. A `new HttpClient()` owns its own handler and pool, which is why creating one per call churns connections.

</details>

2. **What happens if** you set `HttpClient.Timeout` to 2 seconds on a client whose resilience pipeline has a 5-second total and one retry?

<details><summary>Answer</summary>

The client's own timeout wraps the whole pipeline, so it cancels everything at 2 seconds. The retry never happens, and the error is a `TaskCanceledException`, not the pipeline's `TimeoutRejectedException`. Set it to infinite and let the pipeline own time.

</details>

3. **Which would you choose** for Carrier B's booking `POST`, which doesn't honour idempotency keys: retries off, retries with a key, or check-then-retry?

<details><summary>Answer</summary>

Check-then-retry: on a timeout, query Carrier B by ParcelPath's client reference, adopt an existing booking, and only book again if there isn't one. A key Carrier B ignores protects nothing, and plain retries risk duplicates.

</details>

4. **What happens if** Carrier A returns `429` with `Retry-After: 20` to a read whose total timeout is 5 seconds?

<details><summary>Answer</summary>

The retry would have to wait 20 seconds, which is beyond the total, so the call fails fast and the fallback serves last-known-good data with its age. The 429s also count as failures for the breaker, which may open and shed load from Carrier A.

</details>

5. **Recall.** Name two things HybridCache doesn't do for you.

<details><summary>Answer</summary>

Any two of: coalesce misses across replicas, invalidate other replicas' L1, physically delete on tag removal, serve stale data when the factory fails, or cache entries over the payload limit.

</details>

6. **Which would you choose** for Carrier B's status reads with a heavy latency tail: a second retry or a hedge?

<details><summary>Answer</summary>

A hedge, because the calls are read-only and Carrier B has two independent endpoints. A retry waits for a failure first; a hedge starts a parallel attempt after about the p95, so it fixes the tail without waiting. Keep it to one hedge and count hedges in the limiter.

</details>

## Key takeaways

1. **Share the pool, not the client.** Use factory-managed typed clients, or a static client with `PooledConnectionLifetime`. Never one client per call.
2. **Little's law runs your outage.** Latency times rate is your in-flight load. Timeouts, limiters and caches bound it; pooling alone doesn't.
3. **Know the standard handler's defaults.** It's 1,000 permits, 30 s total, 3 retries with jitter from 2 s, a 10%/100/30 s/5 s breaker and a 10 s attempt timeout. Then tune them per dependency.
4. **Let the pipeline own time.** Inner clocks shorter than outer ones, with `HttpClient.Timeout` out of the way.
5. **One retry owner per chain, with jitter, `Retry-After` and a budget.** Retries multiply, and ParcelPath's multiplied to 64.
6. **Idempotency is per operation.** Reads retry. Writes carry a key, check before retrying, or don't retry. A timeout is "unknown", not "failed".
7. **Hedge only read-only tail latency,** never writes and never during overload.
8. **HybridCache coalesces per instance and invalidates locally plus L2.** Keep L1 short, jitter L2, and build last-known-good for failures.
9. **Output caching skips authenticated requests by default.** Vary by tenant on purpose, never by credential, and test it across tenants.
10. **Put Redis on Azure Managed Redis with Entra auth,** and treat it as a dependency with its own timeouts.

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
