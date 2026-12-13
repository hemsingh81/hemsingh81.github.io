---
title: The decision matrix, every pattern side by side
track: Architecture Patterns on Azure
date: 2026-12-06
summary: All 22 architecture patterns from the MelaPass story compared side by side on scalability, complexity, cost, latency and team size, with the best Azure tools, a problem-to-pattern lookup, the combinations that work and the ones that clash.
---

## In short

You've followed MelaPass from one App Service and one database to a two-region platform that sells out a festival in eleven minutes. Along the way you met 22 patterns. This page puts them all on one table so you can compare them quickly, the way you would before a design review or an interview.

The ratings here are **judgement calls**, not measurements. They are relative to each other, and they come from what each chapter's "Trade-offs (Pros & Cons)" section says. Your own numbers will depend on your scale, your team and your traffic. Use the matrix to narrow a choice to two or three patterns, then read those chapters.

**You will learn:**

- how all 22 patterns compare on scalability, complexity, cost, latency and team size;
- the best Azure tools for each one, and when to use or avoid it;
- how to go from a problem you have to the pattern that fixes it;
- which patterns belong together and which ones fight each other;
- the anti-patterns that catch beginners, and how to fix them.

> **In plain English:** a decision matrix doesn't make the decision for you. It stops you comparing a hammer with a recipe, and it reminds you what each choice will cost.

## The master comparison table

The matrix is split into two tables so it stays readable on a phone. The first gives the ratings. The second gives the best Azure tools and the "use it when" and "avoid it when" in one line each. The pattern names link to the exact section of the chapter that teaches it.

**The key.**

| Column | Low | Medium | High |
|---|---|---|---|
| **Scalability**: how much it helps the system carry more load | Little direct effect on load | Helps indirectly, or protects the system under load | It is one of the main ways the system grows |
| **Complexity**: how hard it is to build, test and run | Configuration or a few lines of code | A new idea to learn and something new to watch | New skills, new ways to fail and ongoing care |
| **Cost**: extra running cost compared with not using it | Close to nothing | One more paid service or some extra capacity | Significant always-on capacity or a duplicate system |

**Latency impact** uses words instead: **Faster** (users get answers sooner), **Neutral**, **Small hit** (a local hop or a few milliseconds), **Bigger hit** (several network hops, or a deliberate wait) and **Mixed** (the user's answer is faster but some effects happen seconds later). Words in brackets qualify a rating.

### Part 1: the ratings

| Pattern | Scalability | Complexity | Cost | Latency impact | Team size it suits | Chapter |
|---|---|---|---|---|---|---|
| [Monolith and layered (N-tier)](#arch-monolith-layered/h-the-simple-concept) | Medium (scales as one unit) | Low | Low | Faster (in-process calls) | One small team, roughly 1–8 developers | [Ch 1](#arch-monolith-layered) |
| [Microservices](#arch-microservices/h-the-simple-concept) | High | High | High | Bigger hit (every call is a network hop) | Several teams, roughly 8–10 developers or more | [Ch 2](#arch-microservices) |
| [Event-driven architecture](#arch-event-driven/h-event-driven-architecture) | High | Medium | Medium | Mixed | Two or more teams | [Ch 3](#arch-event-driven) |
| [Publish/subscribe](#arch-event-driven/h-publish-subscribe) | High | Medium | Low (at low volume) | Mixed (reactions arrive seconds later) | Any team with several consumers of one event | [Ch 3](#arch-event-driven) |
| [Event sourcing](#arch-event-driven/h-event-sourcing) | Medium | High | Medium | Neutral (reads need a read model) | An experienced team with time to learn it | [Ch 3](#arch-event-driven) |
| [Serverless](#arch-serverless/h-the-simple-concept) | High | Low (Medium with Durable Functions) | Low (spiky work); High (steady load) | Small hit (cold starts) | Any; small teams gain most | [Ch 4](#arch-serverless) |
| [CQRS](#arch-cqrs/h-the-simple-concept) | High (for reads) | Medium | Medium | Faster reads, a second or two of lag | A team that can run and rebuild a read model | [Ch 5](#arch-cqrs) |
| [API gateway](#arch-gateway-bff/h-api-gateway) | Medium | Medium | Medium (you pay for idle units) | Small hit (a few milliseconds) | Any team with more than one client or outside callers | [Ch 6](#arch-gateway-bff) |
| [Backend for frontend (BFF)](#arch-gateway-bff/h-backend-for-frontend) | Medium | Medium | Low | Faster on phones (one round trip instead of many) | One team per kind of client app | [Ch 6](#arch-gateway-bff) |
| [Retry](#arch-resilience/h-retry) | Low | Low | Low | Small hit (waits between tries) | Any | [Ch 7](#arch-resilience) |
| [Timeout](#arch-resilience/h-timeout) | Medium (frees stuck threads) | Low (Medium to plan across hops) | Low | Faster worst case | Any | [Ch 7](#arch-resilience) |
| [Circuit breaker](#arch-resilience/h-circuit-breaker) | Medium | Medium | Low | Faster during failures | Any | [Ch 7](#arch-resilience) |
| [Bulkhead](#arch-resilience/h-bulkhead) | Medium | Medium | Low (in code); Medium (separate compute) | Neutral (protects everything else) | Any team with several dependencies | [Ch 7](#arch-resilience) |
| [Sidecar](#arch-resilience/h-sidecar) | Low | Medium | Low | Small hit (a local hop) | Several services, often in several languages | [Ch 7](#arch-resilience) |
| [Ambassador](#arch-resilience/h-ambassador) | Low | Low | Low | Small hit (a local hop) | Any team calling one awkward outside system | [Ch 7](#arch-resilience) |
| [Saga](#arch-data-workflow-patterns/h-saga) | Medium | High | Low (at low volume) | Mixed (eventually consistent) | A team that can learn one workflow tool well | [Ch 8](#arch-data-workflow-patterns) |
| [Transactional outbox](#arch-data-workflow-patterns/h-transactional-outbox) | Low | Low | Low | Small hit (milliseconds to seconds before publish) | Any | [Ch 8](#arch-data-workflow-patterns) |
| [Cache-aside](#arch-data-workflow-patterns/h-cache-aside) | High (for reads) | Low | Medium | Faster (a miss is slower) | Any team that will watch its hit ratio | [Ch 8](#arch-data-workflow-patterns) |
| [Claim check](#arch-data-workflow-patterns/h-claim-check) | Medium | Low | Low | Small hit (a second fetch) | Any | [Ch 8](#arch-data-workflow-patterns) |
| [Strangler fig](#arch-change-scale-patterns/h-strangler-fig) | Low | Medium | Medium (both systems run for months) | Small hit (the façade hop) | Any team replacing a system that still earns money | [Ch 9](#arch-change-scale-patterns) |
| [Queue-based load levelling](#arch-change-scale-patterns/h-queue-based-load-levelling) | High | Medium | Low | Bigger hit, by design (people wait their turn) | Any | [Ch 9](#arch-change-scale-patterns) |
| [Deployment stamps](#arch-change-scale-patterns/h-deployment-stamps) | High | High | High | Faster for users far from the first region | A team with infrastructure as code and on-call per stamp | [Ch 9](#arch-change-scale-patterns) |

### Part 2: tools, and when to use or avoid each one

| Pattern | Best Azure tools | Use it when | Avoid it when |
|---|---|---|---|
| **Monolith and layered** | Azure App Service, Azure SQL Database | You're starting out and don't know your boundaries yet | Several teams keep blocking each other, or one feature keeps crashing a critical one |
| **Microservices** | Azure Container Apps (AKS later), Azure Container Registry, one database per service | Team or scaling pain is real and you can name the boundaries | The team is small, or most changes touch several services at once |
| **Event-driven** | Service Bus, Event Grid, Event Hubs | One action has follow-up jobs nobody needs to wait for | The user needs the answer right now to carry on |
| **Pub/sub** | Service Bus topics and subscriptions, with filters | One fact needs several independent reactions | Only one consumer will ever care: use a plain queue |
| **Event sourcing** | Azure Cosmos DB for NoSQL with its change feed | The history is the business: money, seats, anything people dispute | The data is simple and nobody asks how it changed |
| **Serverless** | Azure Functions on Flex Consumption, Durable Functions | Work is spiky, short or scheduled | The path is latency-critical and busy all day, like checkout |
| **CQRS** | Azure Cosmos DB read model, Azure Managed Redis, a change-feed projector | Reads vastly outnumber writes and the reads hurt the writes | It's mostly simple CRUD screens with modest traffic |
| **API gateway** | Azure API Management (v2 tiers), Azure Front Door at the edge | You have several services, several clients or outside callers | You have one app and one API |
| **BFF** | Azure Container Apps (`web-bff`, `mobile-bff`), Entra External ID | Different clients need different shapes of data | There's one client, or the BFF would only pass calls through |
| **Retry** | `Microsoft.Extensions.Http.Resilience` (Polly v8), built-in Azure SDK retries | The fault is transient and the call is idempotent | The error is permanent, or the dependency is clearly down |
| **Timeout** | Standard resilience handler, `CancellationToken`, API Management and Front Door timeouts | Always, on every network call | You'd set one huge timeout "to be safe" |
| **Circuit breaker** | Standard resilience handler, Dapr resiliency policies | A remote dependency can be slow or down for minutes | The call is in-process, or traffic is too low for ratios to mean anything |
| **Bulkhead** | Concurrency limiters, one `HttpClient` per dependency, separate container apps | Dependencies differ in reliability, or some work matters more | You're tiny, or compartments would be too small to absorb a normal spike |
| **Sidecar** | Dapr on Azure Container Apps, extra containers in a container app | Several services need the same plumbing | You have one or two services in one language: a library is simpler |
| **Ambassador** | A second container in the same container app (YARP or Envoy), Key Vault | You call an old or awkward system you can't change | The remote system has a good modern SDK |
| **Saga** | Durable Functions as the orchestrator, Service Bus for choreography | One business action changes data in two or more services | All the data lives in one database: use a transaction |
| **Transactional outbox** | Azure SQL Database outbox table, Service Bus duplicate detection | You save data and must tell others, and a lost message costs money | The message is nice to have, or a change feed already does the job |
| **Cache-aside** | Azure Managed Redis | Data is read far more often than written, and a little staleness is fine | The data is money, permissions or live seat counts at decision time |
| **Claim check** | Blob Storage, Event Grid `BlobCreated` events, user delegation SAS | A message would carry a file bigger than a few hundred KB | The payload is a few KB |
| **Strangler fig** | Azure API Management or Front Door as the façade | An old system still earns money but is hard to change | It's small enough to rewrite and switch over safely in weeks |
| **Queue-based load levelling** | Service Bus queue, KEDA scale rules on Container Apps, Azure Managed Redis for passes | Bursts are far bigger than a downstream part can take, and people can wait | Every request needs an instant answer, or the load is steady |
| **Deployment stamps** | Azure Front Door, one resource group per stamp, Bicep with deployment stacks | Data residency, a hard limit or blast radius forces a second copy | One region, scaled out, still has plenty of room |

> **Watch out!** Read the two tables together. A pattern rated "Low" on cost can still be expensive in **people**: a saga costs little on Flex Consumption, but every step needs a compensation and every consumer must be idempotent. Complexity is a cost too; it's just paid in salaries and 3 a.m. pages instead of on the Azure bill.

## How to read the ratings

Four honest notes before you trust any cell in that table.

**1. Ratings are relative, not absolute.** "High complexity" for deployment stamps means "harder than a cache", not "too hard for you". Every rating compares the 22 patterns with each other, at roughly MelaPass's size.

**2. Cost depends on scale.** Serverless is the clearest example. At MelaPass, ticket PDFs burst for ten minutes and then sit idle, so scale to zero saves real money. A job that runs flat out all day pays per use for something that is always in use, and an always-on container is often cheaper. The same goes the other way: API Management units and Premium Service Bus namespaces cost the same on a quiet Tuesday as on drop day, because **you pay for idle capacity**. No prices appear in this track for that reason; check the Azure pricing calculator with your own numbers.

**3. "Scalability" means "helps you carry load", not "is good".** Retry is rated Low because it doesn't help you carry more load; it can even add load during an incident. That doesn't make it a bad pattern. It makes it a reliability pattern, not a scaling one.

**4. Latency cuts both ways.** Queue-based load levelling has a **Bigger hit** on purpose: fans wait in line. But the [year-two Diwali on the Common drop in Chapter 9](#arch-change-scale-patterns/h-queue-based-load-levelling) sold out with almost no errors, which no fan would trade for a faster error page. CQRS makes reads faster but lets the screen fall a second or two behind. Always ask "faster for whom, and slower for whom?"

> **Interview tip:** when you present a matrix like this, say "these are judgement calls" before anyone else does. Then explain one rating in depth, with the trade-off behind it. That shows you know the matrix is a summary of reasoning, not a replacement for it.

## Pick a pattern from your problem

Most people don't arrive at a pattern by name. They arrive with a pain. Find the row that sounds like your pain, then read the chapter.

| The problem you have | Reach for | What happened at MelaPass | Chapter |
|---|---|---|---|
| A new product, a small team and no idea where the boundaries are | Layered monolith, kept modular | Ganesh launched in six weeks | [Ch 1](#arch-monolith-layered) |
| One leaky feature crashes the critical path | Microservices, or at least a separate worker | The ticket-PDF leak restarted checkout | [Ch 2](#arch-microservices) |
| Many developers queue to deploy one app | Microservices, after a modular monolith | A one-line email fix waited five days | [Ch 2](#arch-microservices) |
| Checkout waits for jobs the fan doesn't care about | Event-driven architecture | Loyalty and analytics calls slowed checkout | [Ch 3](#arch-event-driven) |
| One fact needs several independent reactions | Pub/sub | `OrderPlaced` goes to tickets, email, loyalty and analytics | [Ch 3](#arch-event-driven) |
| "Who held this seat, and when?" has no answer | Event sourcing | The seat ledger in `seat-events` | [Ch 3](#arch-event-driven) |
| A huge stream of clicks floods the database | Event-driven, with a streaming service | Clickstream moved to Event Hubs | [Ch 3](#arch-event-driven) |
| Jobs that are spiky, short or run on a timer | Serverless | Ticket PDFs and nightly payouts | [Ch 4](#arch-serverless) |
| A long workflow must survive crashes and restarts | Serverless, with Durable Functions | 9,000 refunds after a cancelled show | [Ch 4](#arch-serverless) |
| Reads swamp writes during spikes | CQRS plus cache-aside | 50,000 event-page views a minute | [Ch 5](#arch-cqrs) |
| Every client calls every service, each with its own security | API gateway | Scanners in a retry loop nearly took down a sale | [Ch 6](#arch-gateway-bff) |
| Phones download big responses and make many calls per screen | BFF | The mobile event home went from six calls to one | [Ch 6](#arch-gateway-bff) |
| Calls fail now and then, and work a moment later | Retry, with backoff, jitter and an idempotency key | Brief blips from the card payment partner | [Ch 7](#arch-resilience) |
| Calls to a slow partner hang and hold threads | Timeout | The default 100-second `HttpClient` wait | [Ch 7](#arch-resilience) |
| A dependency is down, and calling it makes things worse | Circuit breaker | The Riverside T20 final drop | [Ch 7](#arch-resilience) |
| One slow dependency starves everything else | Bulkhead | Payment calls hogged shared connections, so the event page spun too | [Ch 7](#arch-resilience) |
| Every service copies the same plumbing code | Sidecar (Dapr) | Messaging and secrets code, slightly different everywhere | [Ch 7](#arch-resilience) |
| An old outside system needs fragile, special handling | Ambassador | The venue box-office system | [Ch 7](#arch-resilience) |
| One business action spans several services | Saga | Hold seat, take payment, issue ticket | [Ch 8](#arch-data-workflow-patterns) |
| Data is saved but the message about it gets lost | Transactional outbox | A fan paid and got no ticket | [Ch 8](#arch-data-workflow-patterns) |
| The same rarely-changing data is read thousands of times | Cache-aside | Event, venue and artist details | [Ch 8](#arch-data-workflow-patterns) |
| A message is too big for the broker | Claim check | 14 MB seat-map files | [Ch 8](#arch-data-workflow-patterns) |
| An old system must go, but a big-bang rewrite is too risky | Strangler fig | The last monolith routes, moved one by one | [Ch 9](#arch-change-scale-patterns) |
| The crowd is bigger than the door, for a few minutes | Queue-based load levelling | The virtual waiting room | [Ch 9](#arch-change-scale-patterns) |
| Customers in another region, a hard limit or too big a blast radius | Deployment stamps | The West Europe stamp | [Ch 9](#arch-change-scale-patterns) |

If you'd rather follow questions than scan a table, this flowchart covers the most common starting points. It asks one question: what hurts most right now?

```mermaid
flowchart TB
  start{"What hurts most<br/>right now?"}
  ms["Microservices<br/>after a modular monolith"]
  eda["Event-driven<br/>with pub/sub"]
  sls["Serverless"]
  cqrs["CQRS plus cache-aside"]
  gw["API gateway plus BFFs"]
  dep{"Brief blips<br/>or a long outage?"}
  retry["Retry with a timeout"]
  cb["Circuit breaker<br/>plus bulkhead"]
  saga["Saga plus outbox"]
  qbl["Queue-based load levelling"]
  sf["Strangler fig"]
  stamps["Deployment stamps"]
  start -->|"teams block each other"| ms
  start -->|"the user waits for side jobs"| eda
  start -->|"spiky or scheduled jobs"| sls
  start -->|"reads swamp writes"| cqrs
  start -->|"many clients, many services"| gw
  start -->|"a dependency misbehaves"| dep
  dep -->|"brief blips"| retry
  dep -->|"slow or down for minutes"| cb
  start -->|"one action spans services"| saga
  start -->|"a crowd bigger than the door"| qbl
  start -->|"an old system to retire"| sf
  start -->|"a region or blast-radius limit"| stamps
```

> **Aha!** Notice that "a dependency misbehaves" splits in two. Retry is for the blip that fixes itself in a second. A circuit breaker is for the outage that won't. Using a retry on a dead partner is how one problem becomes 27 calls.

## Patterns that work together and patterns that clash

Patterns are rarely used alone. Some pairs are so common they're almost one pattern. Others look sensible on their own and hurt badly together.

### Combinations that work

| Combination | Why they belong together | At MelaPass |
|---|---|---|
| **Saga + transactional outbox + idempotent consumers** | The saga needs every step's message to arrive. The outbox makes sure it's sent; idempotent consumers make "sent twice" harmless | The booking saga publishes `OrderPlaced` through the `Outbox` table in `sqldb-booking`, with duplicate detection on the `orders` topic and an inbox in each consumer |
| **API gateway + BFF** | The gateway handles who, how often and which version for everyone. Each BFF shapes data for one kind of screen | API Management in front of `web-bff` and `mobile-bff`; scanners use the "Venue Partners" API directly |
| **CQRS + event sourcing** | Events are the perfect source for read models, and an event store needs read models because folding events on every page view is slow | `seat-events` in Cosmos DB feeds the `event-page-view` read model through the change feed |
| **CQRS + cache-aside** | The read model makes reads cheap; a cache in front makes the hottest ones nearly free | Redis in front of `event-page-view` during drops |
| **Retry inside a circuit breaker, inside a timeout** | Retry handles blips; the breaker stops retrying once failure is clearly not a blip; the timeout caps the whole thing | `payments-api`: 2 s per attempt, 2 retries, 6 s total, and a breaker that opens when failures pile up |
| **Pub/sub + competing consumers** | Each subscription gets its own copy; several replicas share each subscription's work | `tickets-worker` replicas scale on their subscription's backlog |
| **Queue-based load levelling + cache-aside** | The queue protects booking; the cache protects the database from everyone refreshing while they wait | The waiting room keeps admission passes and "now serving" in Redis |
| **Strangler fig + API gateway** | The gateway is the natural façade that moves routes one at a time | API Management sent `/payouts/*`, `/vouchers/*`, `/account/*` and `/venues/*` to their new homes |
| **Serverless + claim check** | A new file triggers a function; only the file's address travels as a message | Seat-map uploads raise Event Grid events, and a function makes phone tiles |
| **Sidecar + bulkhead and breaker policies** | The sidecar applies the same resilience policies to every app, written once | Dapr resiliency policies on Container Apps |

### Combinations that clash

| Clash | Why it hurts | The fix |
|---|---|---|
| **Retries at every layer** | Three layers retrying three times each turns one failing call into 27, aimed at a partner that is already struggling | Pick one retry owner per call, inside a total time budget; the others only time out |
| **Event sourcing for simple CRUD** | You pay for projections, replays, snapshots and versioning on data nobody disputes | Event-source the few things people argue about; store profiles and settings in plain tables |
| **Microservices with a shared database** | Services can't change their own tables without breaking others: a distributed monolith | Each service owns its data; others use its API or its events |
| **Cache-aside on decision data** | A cached price or seat count can sell a seat twice or charge the wrong amount | Cache what's safe to be a little old; read money and seats from the source of truth |
| **Serverless with cold starts on the hot path** | The first fan after a quiet spell waits for a cold start, right at checkout | Keep checkout on always-on Container Apps with minimum replicas; give functions the background work |
| **Saga without idempotent steps** | A retried step charges twice or issues two tickets | Give every step an idempotency key and record what it has already done |
| **Unlimited serverless scale-out in front of a fragile system** | Functions scale so well they flood the database or partner | Cap the maximum instances, or put a queue in between |
| **Gateway with business rules** | The gateway becomes a new monolith that every team must change | Keep the gateway to cross-cutting chores; Milind's early-bird discount went into `booking-api` |
| **Retry without a breaker on a dead partner** | Every caller keeps knocking, threads fill and the whole app slows | Put a breaker in front of each remote dependency, behind a timeout |

> 🔗 **Deep dive:** for the strict boundaries between look-alike patterns, see [Boundary pairs people confuse](#dp-cheatsheet/h-boundary-pairs-people-confuse) in the Design Patterns cheat sheet, especially [Retry vs circuit breaker vs bulkhead](#dp-cheatsheet/h-retry-vs-circuit-breaker-vs-bulkhead) and [CQRS vs event sourcing](#dp-cheatsheet/h-cqrs-vs-event-sourcing).

## MelaPass from month 0 to year three

Here is the whole journey again, this time as a record of decisions. Each row is one moment when a pain became bad enough to pay for a pattern.

| When | Patterns added | The pain that forced them | Main Azure tools | Chapter |
|---|---|---|---|---|
| Month 0–2 | Layered monolith | A product to launch in six weeks with a tiny team | Azure App Service, one Azure SQL Database | [Ch 1](#arch-monolith-layered) |
| Month 9 | (the warning) | 12 developers in one codebase; the ticket-PDF leak took checkout down during the Diwali on the Common drop; one-line changes needed a full redeploy | — | [Ch 1](#arch-monolith-layered) |
| Month 10–14 | Microservices | One feature could crash everything, and teams blocked each other | Azure Container Apps, one database per service (AKS noted for later, not used) | [Ch 2](#arch-microservices) |
| Month 12 | Event-driven, pub/sub, event sourcing | Checkout waited on side jobs; nobody could explain who held a seat | Service Bus topic `orders`, Event Hubs, Cosmos DB `seat-events` | [Ch 3](#arch-event-driven) |
| Month 13 | Serverless | Ticket PDFs, refund batches and nightly payouts ran on always-on servers, and refunds broke halfway | Azure Functions on Flex Consumption, Durable Functions | [Ch 4](#arch-serverless) |
| Month 15 | CQRS | 50,000 event-page views a minute slowed the database bookings needed | Cosmos DB `event-page-view`, Azure Managed Redis | [Ch 5](#arch-cqrs) |
| Month 16 | API gateway, BFF | Web, mobile and scanners needed different data, and every service defended itself | Azure API Management, `web-bff` and `mobile-bff` on Container Apps | [Ch 6](#arch-gateway-bff) |
| Month 18 | Retry, timeout, circuit breaker, bulkhead, sidecar, ambassador | The card payment partner slowed during the Riverside T20 final drop, and threads piled up | `Microsoft.Extensions.Http.Resilience`, Dapr on Container Apps | [Ch 7](#arch-resilience) |
| Month 19–20 | Saga, transactional outbox, cache-aside, claim check | Bookings spanned three services with no clean undo; messages got lost; hot reads; seat maps too big for the broker | Durable Functions, an outbox table in Azure SQL, Azure Managed Redis, Blob Storage with Event Grid | [Ch 8](#arch-data-workflow-patterns) |
| Year two | Strangler fig, queue-based load levelling with competing consumers, deployment stamps | The last monolith routes; 40,000 fans in one minute; EU fans and one big blast radius | API Management as the façade, a Service Bus queue with KEDA, a second stamp in West Europe | [Ch 9](#arch-change-scale-patterns) |
| Year three | AI integration reference architecture: AI gateway, orchestration layer, grounding, safety layers, async generation | A model key in the app, an invented refund answer, 429s on a drop day and 40-second drafts | API Management AI gateway, Microsoft Foundry, Azure AI Search, Azure AI Content Safety, a Service Bus queue | [Ch 10](#arch-ai-integration) |

And here is where it ended up: the year-two platform from the [story page](#arch-story/h-the-final-architecture-at-a-glance).

```text
  Fans: web + app                 Venue scanners
        |                               |
        v (1)                           v (1)
+--------------------------------------------------+
| Front Door: one global entry  UK South + EU      |
+--------------------------------------------------+
                         | (2)
                         v
+--------------------------------------------------+
| API Management: keys  limits  routing            |
+--------------------------------------------------+
     | (3)                | (3)                | (3)
     v                    v                    |
+---------+         +------------+             |
| web-bff |         | mobile-bff |             |
+---------+         +------------+             |
     |                    |                    |
     v                    v                    v
+--------------------------------------------------+
| Container Apps    (every app has a Dapr sidecar) |
|  catalogue-api    booking-api    payments-api    |
+--------------------------------------------------+
     | (4)                | (5)                | (6)
     v                    v                    v
+----------+     +---------------+    +------------+
| Redis +  |     | Azure SQL     |    | card       |
| Cosmos   |     | bookings +    |    | payment    |
| DB views |     | outbox        |    | partner    |
+----------+     +---------------+    +------------+
                         | (7)
                         v
          +----------------------------------+
          | Service Bus: orders topic        |
          |   + waiting-room queue           |
          +----------------------------------+
              |            |             |
              v            v             v
       tickets-worker  notify-worker  Azure Functions
```

Read it as a list of the patterns in use. (1) Front Door routes fans to a **deployment stamp**. (2) API Management is the **API gateway** and the **strangler fig** façade. (3) The two **BFFs** shape data for each screen. (4) Reads come from the **CQRS** read model with **cache-aside** in Redis. (5) Writes go through the **saga** and the **outbox**, after the **waiting room** has levelled the crowd. (6) The partner call is wrapped in **timeout, retry, circuit breaker and bulkhead** in `payments-api`'s own code, while each app's Dapr **sidecar** handles messaging and secrets. (7) **Pub/sub** fans `OrderPlaced` out to **event-driven** workers and **serverless** functions.

> **Aha!** Count the patterns on that one diagram: almost all 22. Yet in month 2, the right number was one. Architecture isn't about using the most patterns. It's about adding the next one at the right time.

## Anti-patterns to avoid

These are the mistakes this track saw most often, at MelaPass or on the way there. Each one has a fix.

1. **Microservices on day one.** Splitting before you know the boundaries gives you all the costs of a distributed system and none of the benefits. **Fix:** start with a layered monolith, make it modular, and split only when you can name the pain the split will fix.
2. **The distributed monolith.** Services that share a database, or must all deploy together, are a monolith with network calls added. **Fix:** one owner per piece of data; other services use its API or its events.
3. **Chatty synchronous chains.** A request that calls five services in a row is as slow as the slowest and as fragile as all five together. **Fix:** make every synchronous call earn its place; announce events for anything the user doesn't wait for.
4. **No timeouts, or one huge timeout.** The default `HttpClient` timeout is 100 seconds. During the Riverside T20 drop, that's how threads piled up. **Fix:** give every call a timeout shorter than its caller's, set from real p99 data.
5. **Retry storms.** Retries at every layer multiply into 27 calls at a struggling partner. **Fix:** one retry owner per call, with backoff and jitter, a total time budget, and a circuit breaker in front.
6. **Money without idempotency.** A retried payment or a duplicate message charges a fan twice. **Fix:** an idempotency key on every money call, and idempotent consumers on every subscription.
7. **The dual write.** Saving to the database and then publishing to the broker loses the message whenever the second step fails. **Fix:** the transactional outbox, or a change feed that publishes for you.
8. **Event sourcing everything.** Profiles and venue addresses don't need a history, and their projections cost real effort. **Fix:** event-source the few things people argue about, such as seats and money.
9. **The gateway that grew a brain.** Business rules in gateway policies turn the gateway into a monolith every team has to change. **Fix:** keep the gateway to "who, how often, where and which version"; put rules in services.
10. **Stamps built by hand.** A second region copied click by click drifts from the first within weeks. **Fix:** build every stamp from the same Bicep template, with deployment stacks guarding against drift, and remove hard-coded names first.

> **War story:** before the West Europe stamp could be built, the team had to remove 11 hard-coded resource names from the code and pipelines, any one of which would have pointed the EU stamp at UK resources. The stamp took three weeks to build. The next one, from a clean template, should take far less.

## Your learning path from here

This track is the friendly front door. These pages take the same ideas further.

| Next step | Where | What you'll find |
|---|---|---|
| A stricter pattern matrix | [The pattern selection matrix](#dp-selection-matrix/h-the-selection-matrix) | The same decision, with stricter boundaries and more of Microsoft's catalogue |
| Look-alike patterns, side by side | [Boundary pairs people confuse](#dp-cheatsheet/h-boundary-pairs-people-confuse) and the [decision trees](#dp-cheatsheet/h-decision-trees) | Exactly where one pattern ends and the next begins |
| Before you add any pattern | [The 10 questions before adding any pattern](#dp-cheatsheet/h-the-10-questions-before-adding-any-pattern) | A checklist to stop pattern collecting |
| The monolith-to-microservices journey | [The SwiftBite story](#services-story) | Eleven chapters on splitting, data, gateways, deployments and scale |
| Choosing a message broker | [The five questions, in order](#messaging-choosing/h-the-five-questions-in-order) | Service Bus vs Event Hubs vs Kafka vs RabbitMQ, chosen by workload |
| Choosing an Azure service | [The master scenario table](#azs-chooser/h-the-master-scenario-table) and [Container Apps or AKS?](#azs-chooser/h-containers-container-apps-or-aks) | Which Azure product fits each scenario, and how to configure it |
| Knowing when it's broken | [The PulsePay story and cross-link map](#sre-story) | Tracing, SLOs, alerts and incident response for the systems these patterns build |

> 🔗 **Deep dive:** if interviews are your goal, pair this page with [the Design Patterns principal interview bank](#dp-interview-principal) and practise explaining one rating from the matrix out loud, with its trade-off.

## Key takeaways

- Every pattern fixes one specific pain and adds a cost somewhere else. Name both before you choose.
- Start with a layered monolith. MelaPass used one pattern in month 2 and nearly all 22 by year two, each earned by a real problem.
- Scalability patterns (microservices, CQRS, cache-aside, load levelling, stamps) and reliability patterns (retry, timeout, breaker, bulkhead) answer different questions. Don't mix them up.
- Cost depends on scale. Serverless is cheap for spiky work and can be dear for steady load; gateways and Premium brokers cost money even when idle.
- Complexity is a cost paid in people. Sagas, event sourcing, microservices and stamps are the most expensive in skills and operations.
- The strongest designs combine patterns: saga with outbox and idempotent consumers, gateway with BFFs, CQRS with a cache, retry inside a breaker inside a timeout.
- The worst designs combine them badly: retries at every layer, a shared database under microservices, event sourcing for simple CRUD.
- Use the matrix to narrow the choice to two or three patterns, then read those chapters. The trade-offs live in the detail.
- "It depends, and here's on what" is the answer. This page is the "here's on what".

## Sources

- Microsoft Learn, Azure Architecture Center, "Architecture styles": https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/
- Microsoft Learn, "Cloud design patterns": https://learn.microsoft.com/en-us/azure/architecture/patterns/
- Microsoft Learn, "Choose an Azure compute service": https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/compute-decision-tree
- Microsoft Learn, "Asynchronous messaging options": https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/messaging
- Microsoft Learn, "Saga distributed transactions pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/saga
- Microsoft Learn, "Cache-Aside pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside
- Microsoft Learn, "Claim-Check pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/claim-check
- Microsoft Learn, "Backends for Frontends pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends
- Microsoft Learn, "Bulkhead pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead
- Microsoft Learn, "Retry pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/retry
- Microsoft Learn, "Azure Well-Architected Framework": https://learn.microsoft.com/en-us/azure/well-architected/
- Microsoft Learn, "Azure pricing calculator": https://azure.microsoft.com/pricing/calculator/
