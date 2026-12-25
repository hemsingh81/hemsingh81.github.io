---
title: The ParcelPath story and cross-link map
track: .NET & Azure
date: 2026-12-12
summary: The setting, the people, the problem list and the .NET systems for a .NET 10 and Azure course told as a story, for a developer moving into a principal role. Also reading paths, key words and a map of where related topics live on this site.
---

It's 12:14 on your first day, and you don't know yet where the coffee is. Then Divya's phone rings: a large fashion retailer, and its customers see nothing but a loading spinner. By 12:20, four more have called. After this page, you know ParcelPath, its people and its problems, and you can find the chapter that solves each one.

## Learning objectives

After reading this page, you'll be able to:

- Explain what problem ParcelPath meets in its first week
- Explain why a quiet CPU graph can hide a starving thread pool
- Find the chapter that solves each problem
- Choose a reading path that fits what you need now

## In short

This track teaches **modern .NET on Azure at principal level**. It covers:

- C# 14 and .NET 10, async and memory
- ASP.NET Core minimal APIs and dependency injection
- EF Core 10, `HttpClient` and resilience
- the Azure SDK with passwordless identity (sign-in with no stored password)
- containers, Native AOT and Aspire
- Azure DevOps multi-stage YAML pipelines
- testing that catches the bugs that mocks (fake stand-ins) hide

It teaches all of this through one story. You are the new principal engineer at **ParcelPath**, a UK company for tracking parcels and booking deliveries. You arrive on 1 December 2026. This is two weeks before the busiest two weeks of its year.

At 12:10 on your first day, the tracking API gets very slow. Its p99 reaches **14 seconds**, but the target is 300 ms. CPU is at only 18%. Nothing has crashed. One small change caused this. It was reviewed and well meant, but it blocks threads that the whole service needs.

This page is the map for the rest of the track. It:

- tells the week-one story
- introduces the people
- lists the problem that each chapter solves
- draws ParcelPath's .NET systems before and after
- shows where related topics already live on this site

So this track can focus on .NET and not repeat those topics.

Every chapter follows the same steps: a ParcelPath incident, how it works inside, the limits and bad patterns, templates and code, and the Azure setup.

At the end, you can:

- explain why a quiet CPU graph can hide a starving thread pool (no free worker threads)
- pick a hosting model and a credential (a way to sign in) for a .NET service in a minute
- defend both choices in a design review or a senior interview

## Words you need

| Word | Simple meaning |
|---|---|
| p99 | 99 out of 100 requests are faster than this time |
| SLO | The service level objective: the target you promise to meet |
| Thread | A worker that runs code |
| Thread pool | A shared set of threads that .NET reuses |
| Async | The thread is free to do other work while it waits |
| Sync-over-async | Code that stops a thread until async work finishes |
| Thread-pool starvation | All threads are busy waiting, so new work cannot start |
| Replica | One running copy of a service |
| Container image | A packaged copy of the app and what it needs to run |
| DI (dependency injection) | The framework creates objects and hands them to your code |
| Lifetime | How long one DI object lives: singleton, scoped or transient |
| Pipeline | Automatic steps that build, test and deploy code |
| Managed identity | An identity Azure gives your app, with no password to store |
| LTS / STS | Long-term support / standard-term support releases |

## Week one: two weeks to peak

This is your first week as the new principal engineer. Read it as a story. Each problem you meet becomes a chapter later.

> [!TIP]
> Don't try to learn every term now. Each chapter explains its own.

### Tuesday 1 December, 09:00: the badge and the inventory

You meet Vikram, the CTO, in reception. He has a laptop for you and a short message. "Peak starts on the fifteenth. I don't want heroes in peak week. By Friday, I want a list of what could hurt us and what we will do about it."

ParcelPath runs about **40 .NET services**. Retailers use it in three ways:

- They put its tracking widget (a small page part) on their order pages.
- They call its API from their own sites.
- They send its links in mobile push notifications.

In December, all three get busy at the same time. At the highest point of last year's peak, the platform answered **9 million tracking lookups an hour** (illustrative). That is about 2,500 a second.

By 10:30 you have read access to the Azure DevOps organisation. You also have a spreadsheet of every service, kept by Manoj, the platform lead. One column worries you. Eleven services still target **.NET 8**.

.NET 8 support ended on 10 November 2026, three weeks ago. .NET 9 support ended on the same day. They get no more security fixes. The label-printing Azure Functions app is one of the eleven.

It also still uses the in-process model (your code runs inside the Functions host). Support for that model also ended on 10 November 2026.

You write "11 on .NET 8" at the top of Vikram's list. It is the first of many items that week.

### 10:40: a feature for peak

Divya is the product manager for retailer integrations. She promised retailers a new feature for peak. The tracking page will show a **delivery window**, such as "Arriving between 10:00 and 12:00". The time comes from the carrier's (delivery company's) own estimate.

Neha, a developer in her first year, built it. A mapper (code that builds the response) creates the tracking response. The mapper has always been synchronous.

So she added the new data as a synchronous method in the shared `ParcelPath.Common` library. Inside that method, the carrier client and the cache client are both async. This is the shape of the code that went live:

```csharp
// What shipped: shape only, simplified from ParcelPath.Common
public DeliveryWindow? GetWindow(Parcel parcel)
{
    // Blocks a thread-pool thread until the carrier answers.
    var eta = _carrierEta
        .GetEtaAsync(parcel.CarrierCode, parcel.TrackingNumber)
        .GetAwaiter().GetResult();

    return eta is null ? null : DeliveryWindow.From(eta);
}
```

A senior engineer reviewed and approved it. Thirty-one unit tests passed. In those tests, the carrier client was a mock that returned an already finished task.

So `.GetAwaiter().GetResult()` never had to wait. The pipeline had no load test and no approval gate for Azure Container Apps. At 10:40 a new revision (version) of `tracking-api` received 100% of traffic.

For an hour, nothing happened. There was little traffic in the morning. The delivery window looked great, and Divya sent a screenshot to three retailers.

### 12:10: 14 seconds, and an 18% CPU graph

People check their parcels at lunch time. By 11:55, traffic is rising towards about **4 million lookups an hour** (illustrative). Some delivery windows are not in the cache yet. Each of those lookups now holds a thread-pool thread while it waits for a carrier.

This is one lookup at 12:10:

```mermaid
sequenceDiagram
  autonumber
  participant R as Retailer tracking page
  participant T as tracking-api replica
  participant P as Thread pool
  participant C as Carrier ETA API
  R->>T: GET tracking for one parcel, 10 second timeout
  T->>P: Queue the request work item
  Note over P: Every worker thread is blocked in GetResult. The work item waits.
  P->>T: A new thread is added after a delay
  T->>C: GetEtaAsync, the thread now blocks too
  C-->>T: ETA arrives in 240 ms
  Note over T,P: The continuation needs a free thread to run. It waits in the same queue.
  T-->>R: 200 OK after about 11 seconds
  R->>R: Many retailer pages have already given up
```

The thread pool cannot keep up, because the threads are waiting, not working.

- Blocked threads use no CPU, so the CPU graph goes *down*.
- The pool adds threads when it sees starvation, but slowly, only a few each second.
- Each new thread also gets blocked.
- A continuation (the rest of the code after a wait) could free a thread. But it waits in the queue behind new requests, which block threads again.

Azure Container Apps does what it is set up to do. Each replica now has more requests at the same time. So it scales `tracking-api` from 12 replicas to its maximum of 30.

This does not help at all. Each new replica downloads a **900 MB image**. It then takes about **40 seconds** to start, while it gets its credentials and loads its settings. Then it starves like the others.

At 12:14 Divya's phone rings. A large fashion retailer's tracking page only shows loading spinners. Its customers tap push notifications and see nothing. By 12:20, four more retailers have called.

```mermaid
timeline
  title Tuesday 1 December, the stall
  10.40 : New tracking-api revision takes all traffic : delivery window live
  11.55 : Lunch traffic rises : p99 passes 2 seconds
  12.10 : p99 reaches 14 seconds : CPU 18 percent
  12.12 : Container Apps scales 12 to 30 replicas : new replicas starve too
  12.14 : First retailer calls Divya
  12.20 : Kavita opens dotnet-counters on one replica
  12.27 : Thread-pool queue in the thousands : the cause is named
  12.31 : Manoj moves traffic to the previous revision
  12.38 : p99 back under 300 ms
```

### 12:20: the queue nobody was graphing

Kavita is on call. She is the staff engineer who owns the tracking API. She does not start with the dashboards, because everything on them is green except latency (response time). She opens a console on one replica and runs `dotnet-counters` (a live .NET metrics tool).

Two numbers explain the problem:

- The thread-pool queue length is in the thousands and rising.
- The thread count goes up by a few every second.

CPU is low. Memory is normal. Azure SQL Database is hardly busy, and Azure Cache for Redis answers in under a millisecond.

"It's starving," she says on the call. "Something on the request path is blocking on async." The deployment history shows only one change since the morning. At 12:31 Manoj turns the previous revision back on and moves all traffic to it. By 12:38 the p99 is back under 300 ms.

The service was over its SLO for about 43 minutes in total. This was the worst possible time of the year for it.

> **Aha!** Starvation is a *waiting* problem. A starving .NET service has low CPU, normal memory and healthy dependencies, and it is still slow. If you look at CPU first, you see the one graph that says everything is fine. [Chapter 2](#net-async-memory) teaches the counters, the dump commands and the fix. The first outage in the Observability track teaches the same lesson from the monitoring side: [Observability Ch 1 · What the review found](#sre-pillars/h-what-the-review-found).

> 🔗 **Deep dive:** The Solution Architect encyclopedia explains how to take a dump (a memory snapshot) of a hung .NET process and read it. See [Q401 · Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) and [Q977 · dumpasync and the 100-second reservations hang](#sa-m20/h-q977-dumpasync-and-the-100-second-reservations-hang).

### Tuesday afternoon: Neha

Neha comes to you at 15:00. She has read the incident channel three times. She has written a draft apology to the retailer team. She also asks if she should leave the peak on-call list.

You ask her three questions.

- Did a reviewer approve the change? Yes.
- Did anything in the pipeline run the code with realistic load, or with a carrier that took real time to answer? No.
- Could anything warn her at build time that `.GetAwaiter().GetResult()` on a request path is dangerous? No. There is no analyzer rule (automatic code check) for it, and the shared library has forty other calls like it.

"Then the system released it," you tell her. "You wrote a sensible line inside a synchronous method that you did not design. A reviewer agreed with you. The tests could not see it, because mocks never make you wait. The pipeline sent it to every user at once, with no canary (a small first group of users). We are going to fix the system. Don't send the apology. Help me make it impossible for this to happen again."

She does. By January, Neha owns the analyzer rules that stop the build at blocking calls in every ParcelPath repository. She also wrote the first load-test gate on the tracking API's pipeline.

> **Watch out!** Do not end an incident review with a person's name. End it with a control (a check that stops the mistake). Without it, the same incident happens next month to another person. Neha is in this track because she made the change. She is never shown as the cause.

### Wednesday: three more surprises

Wednesday does not wait for you to finish with Tuesday.

- **10:05, a retailer sees another retailer's branding.** For a few minutes, one retailer's tracking page shows another retailer's logo and return address. Sanjay, the security engineer, treats it as a data incident. The cause is a lifetime bug: a singleton cache (one shared copy) in `retailer-config-api` kept hold of a scoped `DbContext` (a per-request database object). See [Chapter 3](#net-aspnetcore).
- **11:30, 120 queries for one page.** Kavita profiles (measures) one tracking-page request and counts **120 SQL queries**. There is one for the parcel, one for each scan event, and one for each event's depot. Another endpoint loads five collections with `Include`. It returns 40,000 rows to build a 30-line response. See [Chapter 4](#net-efcore).
- **16:40, the emergency fix that nobody approved.** The fix for the morning's branding leak reaches production through an old **classic release pipeline**. That pipeline still has rights to production and no approval step. It works, and that is the scary part. See [Chapter 9](#net-azure-devops).

### Thursday: three days to run it locally

On Thursday afternoon, you run `tracking-api` and its six dependencies on your laptop for the first time. It took you three days. The reasons:

- a wiki page last edited two years ago
- a shared development database
- a Service Bus namespace that someone has to add you to
- a Redis connection string pasted in a chat
- a `launchSettings.json` that works only on one engineer's machine

Every new hire before you lost the same three days. See [Chapter 8](#net-aspire).

At the same time, Manoj ran a practice scale-out for peak. It took over four minutes to start 20 extra replicas of `tracking-api`. The images are built on the SDK image (with build tools), not the smaller runtime image.

In production, the app tries a chain of credentials before it reaches its managed identity. It first finds an old service principal (an app login) in its environment variables. It spends about 40 seconds on credential and configuration calls before it can answer a request. See [Chapter 6](#net-azure-sdk-identity) and [Chapter 7](#net-hosting-aot).

### Friday 4 December, 09:00: Vikram's list

Vikram books a room for Friday morning. He invites you, Kavita, Manoj, Sanjay, Divya and Deepak, the test and quality lead.

Divya starts. "Retailers loved the delivery window for the hour it was live. Two of them use it in their peak marketing. I need it back before the fifteenth."

Kavita shakes her head. "Not on the tracking API, and not before peak. We almost lost lunch time on Tuesday. And I want a change freeze (no new changes) for all of peak week."

Deepak has a number too. "Every service shows green. `booking-api` alone has 2,000 unit tests. On Tuesday, the tracking path passed all of its tests. They will all pass next time too. I no longer know what a green build means."

Vikram lets them talk, then turns to you. "Peak is in eleven days. What is on the list, and in what order?"

You write your week on the whiteboard, with six lines under it.

> 1. **Async all the way, and the build checks it.** No blocking on async on any request path. Analyzers make it a warning today and an error in January.
> 2. **Only LTS in production.** Eleven services move from .NET 8 to .NET 10, in groups, starting with the ones on the tracking path.
> 3. **One way to production.** Every service is released through a multi-stage YAML pipeline with environments, approvals and checks. Classic releases lose their production rights today.
> 4. **No secrets, one credential per environment.** Managed identity in Azure, developer credentials on laptops, and nothing in between.
> 5. **Tests that run the real thing.** The busiest paths get integration tests against real SQL and Redis in containers. A load test must also pass before production.
> 6. **Small images, fast starts.** Runtime images, not SDK images, and a measured time limit for start-up for each service.

"And the delivery window?" Divya asks.

"It goes live," you say. "It will be an async call with a timeout, behind a feature flag (an on/off switch), and cached. A load test on Wednesday the ninth must prove it at twice peak traffic. If the test fails, it waits until January. Kavita decides from the evidence, not from who argues louder."

Kavita nods. Divya nods more slowly. Vikram writes "the ninth" on his own notepad.

Then Manoj raises his hand. "One more for the list: the scale-out practice. If Tuesday had happened at peak, we would have needed fifty replicas. We could not have started them fast enough."

You add a seventh line, smaller, in the corner: **peak capacity depends on start-up time as much as on the number of replicas.**

Deepak then sorted the week's incidents and findings by where each one could have been caught:

```mermaid
pie showData
  title Where week one's problems could have been caught, illustrative
  "A build analyzer" : 3
  "An integration test with real dependencies" : 4
  "A load test in the pipeline" : 2
  "A pipeline approval or check" : 2
  "A support-lifecycle review" : 2
  "Only in production" : 1
```

> **Aha!** Of fourteen problems, only one could be found only in production. All the others could be caught earlier and more cheaply, but ParcelPath had no gate (check) there. Most of this track is about putting the gate where the problem is cheapest to find.

## The premise

Here you learn what ParcelPath does, which dates matter, and what this track does and doesn't cover.

### What ParcelPath is

ParcelPath is a UK platform for tracking parcels and booking deliveries.

- Retailers send it parcels when they ship them.
- Carriers send it scan events while parcels move.
- Shoppers ask it where their parcel is.
- Shoppers can also book a new time for a missed delivery.
- Retailers can print labels.

It is ten years old. It started as a monolith (one big application) and is now about 40 services. It has never had a principal engineer.

| Part of the estate | What it is | Why it matters in this track |
|---|---|---|
| **Tracking** | `tracking-api`, an ASP.NET Core minimal API on Azure Container Apps, plus the retailer widget and the mobile deep links | The busiest path. The p99 target is 300 ms. The week-one stall happened here |
| **Scan ingestion** | `scan-ingest-worker`. It reads carrier scan events from Service Bus and writes to Azure SQL Database | Throughput and batching. Async and EF Core meet here |
| **Carrier integration** | `carrier-gateway`. It calls about a dozen carrier APIs for estimates, bookings and labels | Every lesson on outgoing HTTP: timeouts, retries, sockets, caching |
| **Delivery booking** | `booking-api`, where shoppers choose or change a delivery time slot | Concurrency tokens, idempotency (safe to repeat) and the one path with heavy writes |
| **Retailer integrations** | `retailer-config-api`, `webhook-dispatcher` and the retailer portal | Divya's area. Each retailer's data must never leak |
| **Labels** | `label-print`, an Azure Functions app on the in-process model | No support since 10 November 2026. Must move to the isolated worker model |
| **Legacy** | Two older ASP.NET Core APIs on Azure App Service, both on .NET 8 | Used to compare hosting. The hardest upgrades |
| **Data** | Azure SQL Database, Service Bus, and Azure Cache for Redis, which is moving to Azure Managed Redis | Every place where a request can wait |
| **Delivery** | Azure DevOps for code, work boards and pipelines. A mix of YAML pipelines and classic releases | Manoj's area, and Wednesday's unapproved fix |

> **Why Azure SQL, and not Cosmos DB, for parcels?** Cosmos DB would be a good home for one lookup by tracking number. But a booking checks a slot, the parcel and other bookings together, and SQL does that in one transaction. The peak of about 2,500 small lookups a second is possible in Azure SQL too. **I'd change when** one server can't take the writes, or a second region must write. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

These are ParcelPath's numbers. All are illustrative unless the table says so:

| Measure | Value |
|---|---|
| Services | About 40: 37 on Container Apps, 2 on App Service, 1 Functions app |
| Services on .NET 8 at the start | 11 (a fact of the story, not illustrative) |
| Peak tracking lookups | About 9 million an hour, about 2,500 a second |
| Tracking API p99 target | 300 ms |
| Tracking API p99 at the week-one stall | 14 seconds |
| Retailers | About 1,200, from corner shops to national chains |
| Carriers integrated | About a dozen |
| Engineers | About 70, in nine teams |

> **Why Container Apps, and not AKS, for 37 services?** With 37 services, AKS is a serious candidate. ParcelPath needs HTTP, queues, scaling and revisions, and Container Apps has all four. Nobody has to upgrade a cluster every few months. The price: no Kubernetes API, no operators and no special nodes. **I'd change when** an important tool comes only as an operator and a platform team can run it. [Duel in detail](#why-container-apps/h-container-apps-or-aks)

### The dates that frame the story

On Friday, Divya looks at the first date. "Support ended in November. But everything still runs. So what has ended?"

"The repairs," you say. "If somebody finds a security hole in .NET 8 tomorrow, for example, nobody fixes it for us."

"Like a parcel without insurance," Divya says. "All is well, until it's lost."

| Date | What it means |
|---|---|
| 10 November 2026 | Support ends for .NET 8 and .NET 9. Support for the Azure Functions in-process model ends the same day. .NET 11 is released, as an STS version |
| 1 December 2026 | You start. The tracking API stalls at lunchtime |
| 4 December 2026 | Vikram's list |
| 9 December 2026 | The load test for the delivery window, and the decision: go or no-go |
| 15 December 2026 | Peak week begins |
| 14 November 2028 | End of support for .NET 10 (LTS) and, as it happens, .NET 11 (STS) |
| 30 September 2028 | Azure Cache for Redis Basic, Standard and Premium tiers retire |

> **Aha!** STS releases now get 24 months of support. So .NET 11 (STS, released November 2026) and .NET 10 (LTS, released November 2025) both reach end of support on 14 November 2028. The choice between LTS and STS is no longer mainly about how long you get support. It is about how mature the release and its tools are when you start to use it, and when your next forced upgrade comes. [Chapter 1](#net-modern-dotnet) explains ParcelPath's choice. Check the support policy page before you quote these dates. They are correct as of December 2026.

### Why .NET needs its own track on this site

.NET appears all over this site:

- The Services track writes its examples in C#.
- The Security track checks tokens with `Microsoft.Identity.Web`.
- The Observability track adds OpenTelemetry (standard monitoring data) to .NET.
- The Solution Architect encyclopedia has a hundred answers on the .NET runtime, web APIs and data access.

Each one is right for its own topic. But none of them teaches the platform as one connected thing: runtime, framework, data layer, Azure SDK, host and pipeline, in one service that you own. For example, one slow lookup at 12:10 touches the runtime's threads, a shared library, a carrier client and the pipeline that released the change.

That is the job of this track. It owns the **.NET how**: which lifetime, which API, which package, which publish option, which credential, which pipeline feature, and why. It does not own the general ideas behind them.

Resilience patterns, caching, identity protocols, observability and schema (database structure) migration are each taught elsewhere. This page tells you where.

### What this track is not

- **Not a C# course for beginners.** It expects that you have put ASP.NET Core into production before. It teaches what changes when you are responsible for forty services.
- **Not a tour of every Azure service.** ParcelPath uses only a few. The [Azure Services Field Guide](#azs-story) covers the others.
- **Not a security, observability or Kubernetes course.** Those topics get one sentence and a link to the track that owns them.

## Meet the cast

The same people appear on every page, each with one fixed role. Read the last column first, because it tells you who will argue with whom. For example, Divya wants the delivery window back before peak, and Kavita wants no new change at all.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Vikram** | CTO, who hired you | Asks for the list. Signs the upgrade plan ([Ch 1](#net-modern-dotnet)) and the policy of one way to production ([Ch 9](#net-azure-devops)) | A calm peak, and decisions he can explain to the board |
| **Kavita** | Staff engineer, owns the tracking API and its speed | Finds the starvation on day one ([Ch 2](#net-async-memory)). Finds the 120 queries ([Ch 4](#net-efcore)). Runs the carrier slowdown ([Ch 5](#net-http-resilience)) | A p99 under 300 ms at 2,500 lookups a second, and evidence before opinions |
| **Manoj** | Platform lead, owns Azure DevOps, the pipelines and the Container Apps environments | Rolls back on day one. Makes the images smaller ([Ch 7](#net-hosting-aot)). Removes classic releases ([Ch 9](#net-azure-devops)). Builds the Aspire app host with you ([Ch 8](#net-aspire)) | One way to production that nobody can skip, and replicas that start in seconds |
| **Neha** | Developer in her first year | Wrote the delivery-window change. Later owns the async analyzers ([Ch 2](#net-async-memory)) and the first load-test gate ([Ch 10](#net-testing)) | Never again releasing something that the tools could have warned her about |
| **Sanjay** | Security engineer | Leads the retailer data incident ([Ch 3](#net-aspnetcore)). Removes the old service principal ([Ch 6](#net-azure-sdk-identity)). Moves pipelines to workload identity federation (sign-in with short-lived tokens) ([Ch 9](#net-azure-devops)) | No secrets anywhere, and no data moving between retailers |
| **Divya** | Product manager for retailer integrations | The delivery window. The retailer who saw another's logo. The carrier estimates that retailers depend on ([Ch 5](#net-http-resilience)) | Retailers who trust ParcelPath enough to put it on their own pages |
| **Deepak** | Test and quality lead | The 2,000 unit tests with mocks that all passed ([Ch 10](#net-testing)). The quality gates in the pipeline ([Ch 9](#net-azure-devops)) | A green build that means something |
| **You** | ParcelPath's new principal engineer | Every chapter | Systems where the right way is also the easy way |

"Why does your row have so many chapters?" you ask Manoj.

"Every change goes through my pipelines," Manoj says. "Or around them. That's the problem."

These are the people outside ParcelPath, described by role:

| Who | Role in the story |
|---|---|
| **A large fashion retailer's e-commerce lead** | The first caller on day one. Later, the first retailer to test the delivery window at twice peak |
| **A national carrier's API team** | Their estimate API gets slow under its own peak load. This starts ParcelPath's retry storm (many repeated calls) ([Ch 5](#net-http-resilience)) |
| **The next new hire** | Joins in January, and runs the whole system on their own machine in under an hour ([Ch 8](#net-aspire)) |
| **An external load-testing partner** | Helps Deepak build the twice-peak test before the ninth |

## The crisis map

Every chapter starts with an incident, a problem that almost happened, or a hard deadline. Read the third column as a list of phone calls that you don't want to get. For example, chapter 3 is the call from a retailer who sees another retailer's logo.

| Ch | When it surfaces | The crisis | What it forces |
|---|---|---|---|
| [1](#net-modern-dotnet) | Week 1 | 11 services still on .NET 8, without support since 10 November 2026. The label-printing Functions app on the retired in-process model | The support policy, LTS vs STS, an upgrade plan in waves (groups), and what you gain: C# 14, and runtime, ASP.NET Core and speed changes in .NET 10 |
| [2](#net-async-memory) | Week 1, day 1 | The tracking API stalls at lunch time. Sync-over-async starves the thread pool, and the p99 reaches 14 s while CPU is at 18% | `Task` and `ValueTask`, cancellation, `Span<T>`, pooling (reuse), GC (garbage collection) modes and container memory limits |
| [3](#net-aspnetcore) | Week 1 | A singleton holds a scoped `DbContext`, so one retailer's data appears on another's tracking page | Middleware order, DI lifetimes, options and validation, problem details, rate limiting and OpenAPI |
| [4](#net-efcore) | Week 1 | The tracking page runs 120 queries per request. Another endpoint causes a cartesian explosion (far too many joined rows) | Query shapes, split queries, compiled queries, bulk updates, concurrency tokens and migrations in pipelines |
| [5](#net-http-resilience) | Peak week | A carrier's API gets slow, ParcelPath's retries make it a storm, and the service runs out of sockets | `IHttpClientFactory`, `Microsoft.Extensions.Http.Resilience`, timeouts vs retries, HybridCache, output caching and stampede protection |
| [6](#net-azure-sdk-identity) | Week 1 | Production picks the wrong credential, and start-up takes 40 s | Azure SDK client lifetimes, credential chains, managed identity, and Key Vault and App Configuration from .NET |
| [7](#net-hosting-aot) | Week 1 | Scaling out is slow: 900 MB images and long cold starts (first start-up) | Chiseled (very small) images, publish options, trimming and Native AOT, ReadyToRun, and App Service vs Container Apps vs Functions (isolated worker) vs AKS |
| [8](#net-aspire) | Week 1 | A new hire (you) needs three days to run the system on a laptop | The Aspire app host, service defaults, integrations, the dashboard, deploying with `aspire deploy`, and what Aspire is not |
| [9](#net-azure-devops) | Week 1 | An emergency fix reaches production without approval through a classic release | Multi-stage YAML, templates, environments, approvals and checks, workload identity federation, Managed DevOps Pools and secrets |
| [10](#net-testing) | Week 2 | A new bug passes 2,000 unit tests that use mocks | A test pyramid for services, xUnit v3, MSTest and Microsoft.Testing.Platform, `WebApplicationFactory`, Testcontainers, contract tests, control of flaky (randomly failing) tests and pipeline gates |
| [I–III](#net-interview-tier1) | Any time | The interviews for ParcelPath's next senior hire, and for yours | Fifty-six questions in three levels, with model answers and the interviewer's next questions |

Neha finds her change in the second row and goes quiet.

"Now look at the column next to it," you say. "Eight rows say week 1. Seven of them have nothing to do with you."

The same problems, in time order:

```mermaid
timeline
  title ParcelPath from day one to a calm peak
  1 December : The tracking API stalls : 11 services on .NET 8
  2 December : A retailer sees another retailer's logo : 120 queries per page : The unapproved hotfix
  3 December : Three days to run it locally : 900 MB images and 40 second starts
  4 December : Vikram's list
  9 December : The delivery window's twice-peak load test
  Week 2 : 2,000 green mocked tests miss a regression
  15 December : Peak week begins : A carrier slowdown becomes a retry storm
  January : Upgrade waves to .NET 10 : Classic releases switched off
```

On Friday afternoon, you and Kavita put every finding on one chart. The two axes are your estimates: how much each one could hurt during peak, and how much work it needs to fix. Everything in the top-left quarter gets done before the fifteenth.

Everything on the right waits for January, unless a one-line change can reduce the risk.

Sanjay doesn't like that. "Eleven services with no security fixes, and we wait?"

"We wait with a plan," you say. "A new runtime in peak week could stop the same services that we want to protect."

```mermaid
quadrantChart
  title ParcelPath findings in week one, illustrative
  x-axis Low effort to fix --> High effort to fix
  y-axis Low peak impact --> High peak impact
  quadrant-1 Mitigate now, fix in January
  quadrant-2 Fix before the fifteenth
  quadrant-3 Batch with other work
  quadrant-4 Question whether it matters
  Blocking calls on hot paths: [0.3, 0.95]
  Captive DbContext in a singleton: [0.15, 0.8]
  N plus 1 on the tracking page: [0.35, 0.82]
  Retries without a budget: [0.25, 0.85]
  Classic release with prod rights: [0.1, 0.7]
  Leftover service principal: [0.12, 0.6]
  900 MB SDK-based images: [0.3, 0.65]
  Eleven services on .NET 8: [0.8, 0.6]
  In-process Functions app: [0.55, 0.4]
  Three days to run locally: [0.6, 0.3]
  Mock-only test suites: [0.75, 0.7]
```

> **Aha!** The cheapest fixes protected peak the most. Removing a classic release's production rights is one setting. Changing a singleton to scoped is one line. Changing from an SDK base image to a runtime one is one line in a Dockerfile. The .NET 8 upgrade matters more for the whole year than for these two weeks. So it goes in January with a plan, not in peak week with only hope.

## ParcelPath's .NET estate, before and after

This is Friday's whiteboard, made tidy. Every warning sign on it becomes a chapter.

### Before: forty services, three ways to ship, one blocking call

```mermaid
flowchart LR
  shop["Shoppers and retailer pages"]
  afd["Azure Front Door"]
  subgraph aca["Azure Container Apps, 37 services"]
    trk["tracking-api<br/>blocking call on the hot path"]
    rest["booking, carrier, retailer<br/>and worker services"]
  end
  app["Azure App Service<br/>two older APIs on .NET 8"]
  fn["Azure Functions<br/>label-print, in-process model"]
  sql["Azure SQL Database<br/>120 queries per tracking page"]
  redis["Azure Cache for Redis"]
  sb["Service Bus"]
  kv["Key Vault<br/>plus secrets in app settings"]
  carr["Carrier APIs<br/>retries with no budget"]
  ado["Azure DevOps<br/>YAML and classic releases,<br/>no approvals on Container Apps"]
  shop --> afd --> aca
  afd --> app
  trk --> sql
  trk --> redis
  rest --> sb
  rest --> carr
  fn --> sb
  aca -.->|"leftover service principal"| kv
  ado -.->|"three ways to production"| aca
```

Vikram stops at the words "three ways to production". "Which one is the right one?"

"That depends on who you ask," Manoj says. "And that's the finding."

Read it as a list of findings. Three of them aren't in the drawing at all, because nobody draws what is missing:

| Finding | Where you can see it | Chapter |
|---|---|---|
| 11 services on a runtime with no support. Functions on the retired in-process model | The App Service and Functions boxes, and eight of the Container Apps services | [Ch 1](#net-modern-dotnet) |
| Blocking on async in a shared library on the busiest path. No analyzer rule | The `tracking-api` box | [Ch 2](#net-async-memory) |
| A singleton that holds a scoped `DbContext`. Middleware in the wrong order | Inside `retailer-config-api`, not drawn | [Ch 3](#net-aspnetcore) |
| N+1 queries, five-way `Include`, change tracking on read-only paths | The Azure SQL Database arrow | [Ch 4](#net-efcore) |
| `new HttpClient()` in two services, retries with no limit, no timeout per attempt | The carrier arrow | [Ch 5](#net-http-resilience) |
| A credential chain that finds an old service principal. Azure SDK clients created on every request | The Key Vault arrow | [Ch 6](#net-azure-sdk-identity) |
| SDK-based images of about 900 MB. 40-second start-up | Every Container Apps replica | [Ch 7](#net-hosting-aot) |
| Three days to run on a laptop. No shared way to start the services locally | Not drawn, and that is the problem | [Ch 8](#net-aspire) |
| Classic releases with production rights. No approvals on Container Apps environments | The Azure DevOps box | [Ch 9](#net-azure-devops) |
| 2,000 unit tests with mocks in `booking-api`, flaky integration tests on a shared dev database, no load-test gate | Not drawn at all | [Ch 10](#net-testing) |

### After: one road, one credential, real tests

By the end of January, the same systems look like this:

```mermaid
flowchart LR
  shop["Shoppers and retailer pages"]
  afd["Azure Front Door"]
  subgraph aca["Azure Container Apps"]
    trk["tracking-api on .NET 10<br/>async end to end, output cache"]
    rest["38 services on .NET 10<br/>chiseled runtime images"]
  end
  fn["Azure Functions<br/>label-print, isolated worker"]
  sql["Azure SQL Database<br/>shaped queries, Entra auth"]
  amr["Azure Managed Redis<br/>behind HybridCache"]
  sb["Service Bus"]
  kv["Key Vault and App Configuration<br/>read with managed identity"]
  carr["Carrier APIs<br/>standard resilience handler"]
  ado["Azure DevOps<br/>multi-stage YAML, environments,<br/>approvals, federated connections"]
  pools["Managed DevOps Pools<br/>fresh agent per job"]
  shop --> afd --> aca
  trk --> sql
  trk --> amr
  rest --> sb
  rest --> carr
  fn --> sb
  aca -->|"managed identity"| kv
  ado -->|"one road"| aca
  pools -.-> ado
```

In the January upgrade, the two App Service APIs moved to Container Apps. So the Container Apps box grows from 37 to 39 services. [Chapter 7](#net-hosting-aot) explains why this was right for those two, and why it is not right for every App Service app.

"One road for everybody," Kavita says. "And if something burns at night?"

"Then the approval comes at night, too," Manoj says. "That costs us some minutes. Since Wednesday, I know what the quick way costs."

The changes, in one table. Start with the row that you know from your own work. For example, "Local development": from three days and a wiki page to under an hour.

| Concern | Before | After | Taught in |
|---|---|---|---|
| Runtime | 29 services on .NET 10, 11 on .NET 8 | Every service on .NET 10 LTS, with a written policy for when to move to the next LTS | [Ch 1](#net-modern-dotnet) |
| Async | Blocking calls in shared code. No analyzers | Async all the way on request paths. Blocking calls fail the build. Cancellation is passed on from the request | [Ch 2](#net-async-memory) |
| Request pipeline | Hand-written error JSON, captive dependencies (long-lived objects holding short-lived ones), middleware order by accident | Problem details, checked options, scope validation on in every environment, rate limiting for each retailer | [Ch 3](#net-aspnetcore) |
| Data access | 120 queries per tracking page | Three, using a compiled query that reads only the needed fields, with no tracking | [Ch 4](#net-efcore) |
| Outbound HTTP | `new HttpClient()` and retries with no limit | `IHttpClientFactory`, a timeout per attempt, a retry budget (limit) and a circuit breaker (stops calls after many failures) for each carrier | [Ch 5](#net-http-resilience) |
| Caching | Hand-written Redis calls, no stampede protection | HybridCache over Azure Managed Redis, and output caching for public tracking pages | [Ch 5](#net-http-resilience) |
| Identity and configuration | An old service principal, secrets in app settings | `ManagedIdentityCredential` in Azure, developer credentials on laptops, Key Vault and App Configuration read once at start-up | [Ch 6](#net-azure-sdk-identity) |
| Images and start-up | About 900 MB, about 40 s to first request | Chiseled runtime images; ReadyToRun on the hot APIs; Native AOT for two small workers | [Ch 7](#net-hosting-aot) |
| Local development | Three days and a wiki page | One Aspire app host. The new hire's first run takes under an hour | [Ch 8](#net-aspire) |
| Delivery | YAML, classic releases and manual emergency fixes | One multi-stage YAML template. Environments with approvals and checks. Workload identity federation. Managed DevOps Pools | [Ch 9](#net-azure-devops) |
| Testing | 2,000 unit tests with mocks | A test pyramid with integration tests on real SQL and Redis in containers, contract tests with carriers, and a load-test gate | [Ch 10](#net-testing) |

### The numbers that changed

All these numbers are illustrative. Two weeks of focus plus one January can produce changes like these. For example, the tracking page asked the database 120 questions for one parcel. Now it asks three.

| Measure | Week one | End of January |
|---|---|---|
| Tracking API p99 at lunchtime load | 14 s during the stall; about 280 ms on a good day | About 120 ms, and under 300 ms through all of peak week |
| SQL queries per tracking-page request | 120 | 3 |
| `tracking-api` image size | About 900 MB | About 120 MB |
| Time from replica start to first request served | About 40 s | Under 4 s |
| Services on an unsupported runtime | 11 | 0 |
| Ways to reach production | Three: YAML, classic release, manual | One |
| Secrets in app settings or pipeline variables | 23 | 0 (two carrier API keys remain, in Key Vault) |
| A new hire's first local run | Three days | Under an hour |
| Tests that run against a real database | 0 | About 300, in under six minutes |

### How the pieces of one service fit

Almost every argument in week one happened because people mixed up which part of a service owns what. The chapters build on this model:

```mermaid
erDiagram
  SERVICE ||--|| HOST : "runs in"
  HOST ||--o{ MIDDLEWARE : "pipes requests through"
  HOST ||--|| DI_CONTAINER : "builds"
  DI_CONTAINER ||--o{ REGISTRATION : "holds"
  REGISTRATION }o--|| LIFETIME : "has"
  REGISTRATION ||--o| DB_CONTEXT : "may be"
  REGISTRATION ||--o| HTTP_CLIENT : "may be"
  REGISTRATION ||--o| AZURE_SDK_CLIENT : "may be"
  AZURE_SDK_CLIENT }o--|| CREDENTIAL : "authenticates with"
  SERVICE ||--|| PIPELINE : "ships through"
  PIPELINE ||--o{ ENVIRONMENT : "deploys to"
  LIFETIME {
    string kind
    string rule
  }
  ENVIRONMENT {
    string name
    string checks
  }
```

Read it from the top.

- A **service** runs in a **host**.
- The host sends every request through **middleware** (steps in the request pipeline) and builds a **DI container** (the object factory).
- Each **registration** in the container has a **lifetime**: singleton, scoped or transient.
- A `DbContext` should be scoped. An `HttpClient` should come from a factory.
- An Azure SDK client should usually be a singleton, and it signs in with one **credential**.
- The service is released through one **pipeline** into **environments** that have approvals and checks.

In week one, at least one link broke in every row of that diagram. For example, the wrong logo on Wednesday: a cache with the lifetime singleton held a `DbContext` that should have been scoped.

### Your first local run, before and after

The best test of how easy a platform is for developers is the next new hire's first day. Here is yours, and theirs in January:

```mermaid
journey
  title A new hire's first local run, December and January
  section December
    Find the wiki page for tracking-api: 2: New hire
    Ask in chat for a Redis connection string: 1: New hire
    Wait two days for Service Bus access: 1: New hire
    Fix launchSettings for this laptop: 2: New hire
    Run tracking-api on day three: 3: New hire
  section January
    Clone the repo and install the SDK: 4: New hire
    Run the Aspire app host: 5: New hire
    See every service on one dashboard: 5: New hire
    Call tracking-api with a test parcel: 5: New hire
    Ship a first change through the pipeline: 4: New hire
```

> **Mini-challenge:** At 12:10 on day one, `tracking-api` was handling about 1,100 lookups a second (4 million an hour) with a p99 of 14 seconds. The *average* latency was about 6 seconds. Using Little's Law, about how many requests were in progress at once across all replicas? And why did scaling from 12 to 30 replicas not fix it?

<details><summary>Answer</summary>

Little's Law says:

number in the system = arrival rate × average time in the system

1,100 × 6 ≈ 6,600 requests in progress.

At 30 replicas, that is a little over 200 per replica.

Scaling out did not help, because the number of replicas was not the problem. Each replica's thread pool was starving. Requests blocked the threads.

The continuations that would free the threads waited in the queue behind the same requests that were waiting for them. More replicas only added more pools that starved in the same way. Also, each new replica took about 40 seconds to start on a 900 MB image before it could even begin to starve.

The fix was to stop blocking, not to add capacity. [Chapter 2](#net-async-memory) does this maths with the thread-pool counters. The Observability track explains Little's Law for any pool in [Observability Ch 1 · Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool).

</details>

## The 5-step loop

Every chapter teaches with the same steps, in the same order. So you can jump. For example, if your design review starts in ten minutes, read only step 3:

```mermaid
flowchart LR
  s1["1 · The ParcelPath incident<br/>what broke, with numbers"]
  s2["2 · Under the hood<br/>runtime and framework mechanics"]
  s3["3 · Boundaries and anti-patterns<br/>when, when not, what it costs"]
  s4["4 · Practical templates<br/>code, configs, commands"]
  s5["5 · Azure and code<br/>Azure SDK, Bicep, YAML, az CLI"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next incident"| s1
```

| Step | Section in each chapter | The question it answers | What you get |
|---|---|---|---|
| **1 · The incident** | The story section that opens each chapter | Why would anyone need this? | A ParcelPath incident with times, numbers and the people involved |
| **2 · Under the hood** | How it works under the hood | What does the runtime, the framework or the platform really do? | First a comparison from daily life, then sequence and flow diagrams of the real process: the thread pool, the DI container, the EF Core query pipeline, the credential chain |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and how does it fail? | The traps that catch senior engineers, and one rule for choosing |
| **4 · Practical** | Templates, code and commands | What can I copy into my own work on Monday? | Checklists, analyzer settings, `dotnet` CLI commands, Dockerfiles, YAML templates |
| **5 · Implementation** | Azure and code implementation | How do I build it on Azure? | C# 14 on .NET 10, the Azure SDK, Bicep, Azure Pipelines YAML and `az` CLI |

Every chapter then ends with war stories, an interview corner, key points and sources.

Step 3 is the most valuable part of this track. Most .NET guides show you how an API works. But design reviews and senior interviews are decided by knowing when you *should not* use it. Examples:

- the `ValueTask` that you awaited twice
- the split query that returned a total that did not match
- the retry that sent a carrier three times the load
- the Native AOT build that returned empty JSON

You will see these note boxes in the track:

> 🔗 **Deep dive:** Another track covers the topic in full. This track explains how it fits a .NET service, then links to the exact section.

> **Aha!** The moment an idea becomes clear.

> **Watch out!** A trap that catches experienced teams.

> **Interview tip:** How to say it in a senior or principal .NET interview, and what the interviewer is really testing.

> **Try this yourself:** A small exercise for your own machine or subscription.

> **Mini-challenge:** A design or maths question, with the answer hidden below it.

> **War story:** A short incident and what it taught.

The ParcelPath incidents are illustrative. They are the kinds of failure that happen on real .NET systems, told through one company. The runtime, frameworks, packages and Azure services are real, and they change. As of December 2026:

- .NET 10 is the current LTS and .NET 11 the current STS.
- C# 14 ships with .NET 10, and C# 15 with .NET 11.
- Aspire has removed ".NET" from its name and has its own release schedule. Its documentation is at aspire.dev.
- The Azure Functions in-process model has no support any more.
- Azure Cache for Redis is being retired, and Azure Managed Redis replaces it.

Code in this track targets .NET 10 and C# 14 unless a chapter says something else. Check the current docs before you build.

> **Interview tip:** An interviewer may ask "which .NET version would you use for a new service?". Do not only name one. Say which support type it has and when its support ends. Say what that means for how often you upgrade forty services. Say what would make you choose differently. The version number is the least interesting part of the answer.

## The cross-link map

Some ideas are taught elsewhere on this site. These tables show where, and what this track adds.

This track has one rule above all others: **teach .NET once, here, and link to the general ideas where they are taught.** Sometimes a chapter touches something that another track already teaches. Then it does three things:

1. It repeats the idea in one or two sentences.
2. It teaches the .NET and Azure SDK details that only this track covers.
3. It adds a note box with a link to the exact section, like this:

> 🔗 **Deep dive:** To learn what a managed identity is and how it gets a token without a secret, see [Security Ch 4 · What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is).
> [Chapter 6](#net-azure-sdk-identity) covers what your .NET code does with one.

This shows which tracks support which parts of this one:

```mermaid
flowchart LR
  subgraph here[".NET and Azure track"]
    c12["Chapters 1 and 2<br/>runtime, async, memory"]
    c35["Chapters 3 to 5<br/>APIs, data, outbound calls"]
    c68["Chapters 6 to 8<br/>identity, hosting, Aspire"]
    c910["Chapters 9 and 10<br/>pipelines and tests"]
  end
  sa["Solution Architect encyclopedia<br/>Modules 9, 10, 11 and 20"]
  sec["Security track<br/>identity, tokens, supply chain"]
  sre["Observability and SRE track<br/>OpenTelemetry, KQL, SLOs"]
  pat["Patterns and System Design<br/>resilience and caching"]
  db["Databases track<br/>plans and migrations"]
  k8s["Kubernetes and AKS track<br/>containers, AKS vs ACA"]
  infra["Azure Infrastructure track<br/>IaC and federation"]
  sa -.->|"production debugging"| c12
  sa -.->|"web API answers"| c35
  pat -.->|"patterns behind the code"| c35
  db -.->|"engine detail"| c35
  sec -.->|"identity concepts"| c68
  k8s -.->|"container internals"| c68
  infra -.->|"IaC and deployment"| c910
  sre -.->|"telemetry and SLOs"| c910
```

The tables below list every topic that this track links to, the exact sections, and what this track teaches instead. If you have already read the linked section, go to the right-hand column in the chapter.

### Production debugging: the Solution Architect encyclopedia

| Topic | Where the full answer is | What this track teaches |
|---|---|---|
| **Thread-pool starvation and sync-over-async** | [Q401 · Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool); [Q402 · Lazy token fetch stalls new App Service instances](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances); [Q407 · Task.Run and 2,000 threads for a sync MES port](#sa-m09/h-q407-task-run-and-2-000-threads-for-a-sync-mes-port) | How the pool adds threads, the counters that show starvation, and the analyzer rules that stop it at build time ([Ch 2](#net-async-memory)) |
| **Cancellation and `ValueTask` traps** | [Q409 · Flowing cancellation through a supplier fan-out](#sa-m09/h-q409-flowing-cancellation-through-a-supplier-fan-out); [Q410 · WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call); [Q412 · Reviewing a blanket Task to ValueTask SDK switch](#sa-m09/h-q412-reviewing-a-blanket-task-to-valuetask-sdk-switch) | When `ValueTask` helps, the rule of awaiting it only once, and passing `CancellationToken` from the request to every call ([Ch 2](#net-async-memory)) |
| **GC modes and container memory** | [Q426 · Disabling DATAS sizes the GC to the node](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node); [Q428 · OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap); [Q435 · Two-vCPU or eight-vCPU pods for a .NET API](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api) | Server GC, DATAS (GC that adjusts its own heap count) and container limits for ParcelPath's replica sizes ([Ch 2](#net-async-memory)) |
| **Pooled buffers and hosted services** | [Q436 · Rented buffers leak contract text between tenants](#sa-m09/h-q436-rented-buffers-leak-contract-text-between-tenants); [Q447 · Cache warm-up no longer blocks start-up in .NET 10](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10); [Q449 · Captive scoped tariff rules in a hosted service](#sa-m09/h-q449-captive-scoped-tariff-rules-in-a-hosted-service) | Safe use of `ArrayPool<T>`, `BackgroundService` start-up and captive dependencies in workers ([Ch 2](#net-async-memory), [Ch 3](#net-aspnetcore)) |
| **Captive `DbContext` and pooled contexts** | [Q463 · Singleton rules cache captures a DbContext](#sa-m10/h-q463-singleton-rules-cache-captures-a-dbcontext); [Q464 · Pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant) | DI lifetimes, scope validation and the retailer data leak ([Ch 3](#net-aspnetcore)) |
| **EF Core query shape** | [Q451 · Lazy-loading proxies turn a statement into 900 queries](#sa-m10/h-q451-lazy-loading-proxies-turn-a-statement-into-900-queries); [Q452 · Five Includes and a cartesian explosion](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion); [Q453 · Split queries tear order totals during an on-sale](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale); [Q456 · Compiled queries for six hot search queries](#sa-m10/h-q456-compiled-queries-for-six-hot-search-queries) | Projections, split vs single queries, compiled queries and bulk updates on the tracking page ([Ch 4](#net-efcore)) |
| **Migrations at start-up** | [Q473 · Start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas) | Migration bundles and idempotent scripts as a pipeline stage, never inside `Program.cs` ([Ch 4](#net-efcore)) |
| **`HttpClient` and sockets** | [Q465 · HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks); [Q466 · Static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary); [Q987 · SNAT exhaustion despite IHttpClientFactory](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory) | `IHttpClientFactory`, handler lifetimes and connection limits for carrier calls ([Ch 5](#net-http-resilience)) |
| **HybridCache stampedes** | [Q518 · HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod); [Q517 · Homepage stampede on a 1.8-second rebuild](#sa-m11/h-q517-homepage-stampede-on-a-1-8-second-rebuild) | HybridCache configuration and output caching for public tracking pages ([Ch 5](#net-http-resilience)) |
| **Native AOT in practice** | [Q479 · Native AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed); [Q480 · Native AOT as a mandate versus service by service](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service) | Trimming warnings, source-generated JSON and choosing AOT one service at a time ([Ch 7](#net-hosting-aot)) |
| **Isolated worker cold starts** | [Q23 · Isolated worker cold start regression](#sa-m01/h-q23-isolated-worker-cold-start-regression) | Moving `label-print` off the in-process model ([Ch 7](#net-hosting-aot)) |
| **Dumps, hangs and logging stalls** | [Q974 · Crash dump from .NET 10 pods restarting on AKS](#sa-m20/h-q974-crash-dump-from-net-10-pods-restarting-on-aks); [Q976 · Weekly hang with an empty sync-block table](#sa-m20/h-q976-weekly-hang-with-an-empty-sync-block-table); [Q977 · dumpasync and the 100-second reservations hang](#sa-m20/h-q977-dumpasync-and-the-100-second-reservations-hang); [Q984 · Threads blocked on console logging after a log agent swap](#sa-m20/h-q984-threads-blocked-on-console-logging-after-a-log-agent-swap) | The tools for the first five minutes on a .NET replica: `dotnet-counters`, `dotnet-trace`, `dotnet-dump` and what each can prove ([Ch 2](#net-async-memory), [cheat sheet](#net-cheatsheet)) |

### Security and identity

| Topic | Where the idea is taught | What this track teaches |
|---|---|---|
| **Managed identities** | [Security Ch 4 · What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is); [Security Ch 4 · App Service, Functions and Container Apps: the identity endpoint](#sec-managed-identity/h-app-service-functions-and-container-apps-the-identity-endpoint) | Which `TokenCredential` to create in which environment, and how to make the chain fail quickly ([Ch 6](#net-azure-sdk-identity)) |
| **`DefaultAzureCredential` in production** | [Security Ch 4 · DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential); [Security Ch 4 · Tokens are cached: what that means for role changes](#sec-managed-identity/h-tokens-are-cached-what-that-means-for-role-changes) | ParcelPath's 40-second start-up, Azure SDK client lifetimes and the start-up budget ([Ch 6](#net-azure-sdk-identity)) |
| **Passwordless data access** | [Security Ch 4 · Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings); [Security Ch 4 · C#: one credential, every data service](#sec-managed-identity/h-1-c-one-credential-every-data-service) | `SqlClient`, Service Bus and Redis clients with Entra auth in a real ASP.NET Core host ([Ch 6](#net-azure-sdk-identity)) |
| **Key Vault** | [Security Ch 4 · Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist); [Solution Architect Q901 · Key Vault 429s during a checkout on-sale](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale) | Reading secrets once into configuration, refreshing without being throttled (slowed down by Azure), and using App Configuration with it ([Ch 6](#net-azure-sdk-identity)) |
| **JWT validation in ASP.NET Core** | [Security Ch 1 · JWT bearer validation with Microsoft.Identity.Web](#sec-tokens/h-2-jwt-bearer-validation-with-microsoft-identity-web); [Security Ch 1 · The validation order, step by step](#sec-tokens/h-the-validation-order-step-by-step) | Where authentication goes in the middleware order, and what breaks when it moves ([Ch 3](#net-aspnetcore)) |
| **Service-to-service flows** | [Security Ch 2 · Client credentials: when there's no user](#sec-oauth-flows/h-client-credentials-when-there-s-no-user); [Security Ch 2 · On-Behalf-Of: APIs calling APIs for a user](#sec-oauth-flows/h-on-behalf-of-apis-calling-apis-for-a-user) | Typed clients that add tokens through a delegating handler (a step in the outgoing call) ([Ch 5](#net-http-resilience)) |
| **Workload identity federation** | [Security Ch 4 · Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else); [Azure Infrastructure Ch 6 · Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) | Azure DevOps service connections with federation, and the issuer change you must plan for ([Ch 9](#net-azure-devops)) |
| **Supply chain and build isolation** | [Security Ch 9 · The secure SDLC gates](#sec-devsecops/h-the-secure-sdlc-gates-and-what-each-one-actually-catches); [Security Ch 9 · Build isolation](#sec-devsecops/h-build-isolation-the-control-that-would-have-made-monday-boring); [Security Ch 9 · npm and NuGet configuration](#sec-devsecops/h-3-npm-and-nuget-configuration) | NuGet lock files, package source mapping (which feed each package comes from) and Managed DevOps Pools in ParcelPath's pipeline template ([Ch 9](#net-azure-devops)) |

### Observability and SRE

| Topic | Where it lives | What this track teaches |
|---|---|---|
| **OpenTelemetry in .NET** | [Observability Ch 2 · The pipeline in one picture](#sre-otel/h-the-pipeline-in-one-picture); [Observability Ch 2 · Getting it into Azure: the distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp); [Observability Ch 2 · .NET: payments-svc on the OpenTelemetry SDK](#sre-otel/h-1-net-payments-svc-on-the-opentelemetry-sdk-with-a-migration-propagator) | Where to set up telemetry in a service-defaults project, so every ParcelPath service gets it once ([Ch 8](#net-aspire)) |
| **Azure Monitor and its cost** | [Observability Ch 6 · Application Insights is a lens on a workspace](#sre-azure-monitor/h-application-insights-is-a-lens-on-a-workspace); [Observability Ch 6 · Sampling: in the SDK or in the Collector](#sre-azure-monitor/h-sampling-in-the-sdk-or-in-the-collector) | Logging levels, `LoggerMessage` source generation and what a .NET service should send at all ([Ch 3](#net-aspnetcore)) |
| **KQL and percentiles** | [Observability Ch 7 · Averages hide, percentiles show](#sre-kql/h-averages-hide-percentiles-show); [Observability Ch 7 · The forensics funnel](#sre-kql/h-the-forensics-funnel) | Reading the breakdown of `tracking-api` dependencies when the p99 rises ([Ch 2](#net-async-memory), [Ch 4](#net-efcore)) |
| **SLOs and the p99 target** | [Observability Ch 4 · The latency SLI is a threshold, not an average](#sre-slos/h-the-latency-sli-is-a-threshold-not-an-average); [Observability Ch 4 · .NET: put the SLO threshold on a bucket boundary](#sre-slos/h-1-net-put-the-slo-threshold-on-a-bucket-boundary) | The 300 ms target as a load-test pass condition in the pipeline ([Ch 10](#net-testing)) |
| **The Aspire dashboard, first pass** | [Services Ch 4 · Step 10: Aspire dashboard for local development](#services-observability/h-step-10-aspire-dashboard-for-local-development) | The whole Aspire app host, integrations and deployment, not just the dashboard ([Ch 8](#net-aspire)) |

### Resilience and caching patterns

| Topic | Where the pattern lives | What this track teaches |
|---|---|---|
| **Timeouts, retries, circuit breakers and bulkheads** | [Architecture Patterns Ch 7 · How the patterns stack together](#arch-resilience/h-how-the-patterns-stack-together); [Design Patterns Ch 9 · Pattern: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter); [Design Patterns Ch 9 · Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker); [Design Patterns Ch 9 · Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) | The default settings of the standard resilience handler, what each strategy really does in `Microsoft.Extensions.Http.Resilience`, and the order they run in ([Ch 5](#net-http-resilience)) |
| **Retry storms** | [System Design Ch 8 · Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets); [System Design Ch 8 · How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm); [Design Patterns Ch 9 · How these patterns combine](#dp-resilience/h-how-these-patterns-combine) | The carrier slowdown that ParcelPath's own retries turned into an outage ([Ch 5](#net-http-resilience)) |
| **Idempotency** | [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works); [Services Ch 5 · Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience) | Which carrier calls are safe to retry, and the booking endpoint's idempotency filter ([Ch 5](#net-http-resilience)) |
| **Rate limiting** | [System Design Ch 8 · Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers); [System Design Ch 8 · Service: ASP.NET Core's four built-in limiters](#sd-resilience/h-service-asp-net-core-s-four-built-in-limiters) | Per-retailer partitioned limiters and their place in the middleware order ([Ch 3](#net-aspnetcore)) |
| **Caching strategy and stampedes** | [System Design Ch 6 · The five caching patterns](#sd-caching/h-3-the-five-caching-patterns); [System Design Ch 6 · Failure mode 1: the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd); [System Design Ch 6 · .NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default); [System Design Ch 6 · ASP.NET Core output caching](#sd-caching/h-asp-net-core-output-caching) | HybridCache and output caching configured for the tracking API, with tags for invalidation ([Ch 5](#net-http-resilience)) |
| **Azure Managed Redis** | [Azure Services Ch 4 · Azure Managed Redis](#azs-databases/h-azure-managed-redis); [System Design Ch 6 · Azure Managed Redis](#sd-caching/h-azure-managed-redis); [Solution Architect Q501 · Sequencing 180 caches before two retirement dates](#sa-m11/h-q501-sequencing-180-caches-before-two-retirement-dates) | The .NET side of the move: connection setup with Entra auth and clustering behind HybridCache ([Ch 5](#net-http-resilience), [Ch 6](#net-azure-sdk-identity)) |

### Databases and messaging

| Topic | Where the engine detail lives | What this track teaches |
|---|---|---|
| **Execution plans and parameter sniffing** | [Databases Ch 3 · Parameter sniffing, step by step](#db-execution-plans/h-parameter-sniffing-step-by-step); [Databases Ch 3 · Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder) | How the SQL EF Core generates reaches the plan cache, and when to hand over from the trace to Query Store ([Ch 4](#net-efcore)) |
| **Zero-downtime migrations** | [Databases Ch 9 · Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases); [Databases Ch 9 · EF Core 10: safe migrations](#db-schema-migrations/h-9-ef-core-10-safe-migrations) | Migrations as a gated pipeline stage with bundles and idempotent scripts ([Ch 4](#net-efcore), [Ch 9](#net-azure-devops)) |
| **Concurrency and blocking** | [Databases Ch 4 · Blocking vs deadlock](#db-concurrency/h-blocking-vs-deadlock) | Concurrency tokens on booking slots and handling `DbUpdateConcurrencyException` ([Ch 4](#net-efcore)) |
| **Service Bus from .NET** | [Messaging Ch 4 · Receiving: Processor vs Receiver](#messaging-service-bus/h-4-receiving-processor-vs-receiver-and-settling-on-every-path); [Messaging Ch 4 · Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes) | Client lifetimes and the hosted-service shape for `scan-ingest-worker` ([Ch 2](#net-async-memory), [Ch 6](#net-azure-sdk-identity)) |
| **The outbox** | [Messaging Ch 3 · Write the order and the message in one SaveChanges](#messaging-outbox/h-2-write-the-order-and-the-message-in-one-savechanges); [Messaging Ch 3 · The relay: a single-leader BackgroundService](#messaging-outbox/h-3-the-relay-a-single-leader-backgroundservice) | Not re-taught; booking events use the Messaging track's outbox as is ([Ch 4](#net-efcore)) |

### Hosting, containers and delivery

| Topic | Where it lives | What this track teaches |
|---|---|---|
| **What a container is** | [Kubernetes Ch 1 · A container is a process in a costume](#k8s-containers/h-a-container-is-a-process-in-a-costume); [Kubernetes Ch 1 · cgroups v2: what a process can use](#k8s-containers/h-cgroups-v2-what-a-process-can-use) | How the .NET runtime reads cgroup limits for GC and thread-pool sizing ([Ch 2](#net-async-memory), [Ch 7](#net-hosting-aot)) |
| **Small images** | [Kubernetes Ch 1 · Building small images: multi-stage .NET 10](#k8s-containers/h-building-small-images-multi-stage-net-10); [Kubernetes Ch 1 · Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images) | SDK container publishing, trimming, ReadyToRun and Native AOT, and measuring start-up ([Ch 7](#net-hosting-aot)) |
| **CPU limits and throttling** | [Kubernetes Ch 3 · CFS throttling: why a CPU limit hurts when the node is idle](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle) | Why a starving thread pool and a limited CPU look different in the counters ([Ch 2](#net-async-memory)) |
| **Container Apps vs AKS** | [Kubernetes Ch 11 · The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook); [Kubernetes Ch 11 · What an ACA environment is made of](#k8s-aks-vs-aca/h-what-an-aca-environment-is-made-of) | The .NET view: App Service vs Container Apps vs Functions isolated worker vs AKS for each ParcelPath service ([Ch 7](#net-hosting-aot)) |
| **Choosing compute** | [Services Ch 8 · The decision tree](#services-compute/h-the-decision-tree); [Azure Services Ch 1 · Azure Functions](#azs-compute/h-azure-functions) | Where `label-print` and the two App Service APIs end up, and why ([Ch 7](#net-hosting-aot)) |
| **Deployment strategies** | [Services Ch 9 · Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green); [Services Ch 9 · Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting); [Services Ch 9 · Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code) | Container Apps revisions and traffic weights driven from an Azure DevOps stage, and the delivery-window flag ([Ch 9](#net-azure-devops)) |
| **Infrastructure as code** | [Azure Infrastructure Ch 6 · Bicep: a better pen for ARM](#az-iac/h-bicep-a-better-pen-for-arm); [Azure Infrastructure Ch 6 · Azure Pipelines: Bicep with what-if and a Deployment Stack](#az-iac/h-azure-pipelines-bicep-with-what-if-and-a-deployment-stack) | Application pipelines that use the platform's Bicep and do not rewrite it ([Ch 9](#net-azure-devops)) |
| **App Configuration and feature flags** | [Azure Services Ch 7 · Azure App Configuration](#azs-observability-devops/h-azure-app-configuration); [Design Patterns interview · Q54 Governing configuration and flags across forty services](#dp-interview-principal/h-q54-how-do-you-govern-external-configuration-and-feature-flags-across-forty-services) | The .NET configuration provider, refresh and `IOptionsMonitor<T>` ([Ch 6](#net-azure-sdk-identity)) |
| **Azure DevOps or GitHub Actions** | [Azure Services Ch 7 · Azure DevOps vs GitHub Actions](#azs-observability-devops/h-azure-devops-vs-github-actions) | Why ParcelPath stays on Azure DevOps for now, and how to build pipelines there properly ([Ch 9](#net-azure-devops)) |
| **Testing asynchronous systems** | [Services Ch 6 · Testing asynchronous systems](#services-messaging/h-testing-asynchronous-systems); [Messaging Ch 10 · Testing a system you can't see](#messaging-schemas/h-testing-a-system-you-can-t-see) | Integration tests for the worker services with Testcontainers ([Ch 10](#net-testing)) |

## Master table of contents

This is the list of every page in the track, with one line about each.

| # | Page | One line |
|---|---|---|
| — | [The ParcelPath story and cross-link map](#net-story) | The setting, people, problem list, systems and every link out of this track (you are here) |
| — | [Cheat sheet and .NET on Azure decision matrix](#net-cheatsheet) | LTS or STS, hosting, data access, caching, identity, pipelines, test types and diagnostics commands on one page |
| 1 | [Ch 1 · What's new in .NET 10 and C# 14](#net-modern-dotnet) | Eleven services out of support; the upgrade plan and what you gain |
| 2 | [Ch 2 · Async, threads and memory](#net-async-memory) | The day-one stall: starvation, `ValueTask`, cancellation, `Span<T>`, pooling and the GC in containers |
| 3 | [Ch 3 · ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore) | The captive `DbContext`, middleware order, options, problem details, rate limiting and OpenAPI |
| 4 | [Ch 4 · EF Core 10 data access and performance](#net-efcore) | 120 queries per page, cartesian explosions, compiled queries, bulk updates and migrations |
| 5 | [Ch 5 · HttpClient, resilience and caching](#net-http-resilience) | The carrier retry storm, `IHttpClientFactory`, the resilience handler, HybridCache and output caching |
| 6 | [Ch 6 · The Azure SDK, passwordless identity and configuration](#net-azure-sdk-identity) | The wrong credential and the 40-second start-up; client lifetimes, Key Vault and App Configuration |
| 7 | [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot) | 900 MB images and slow scale-out; chiseled images, AOT, ReadyToRun and choosing a host |
| 8 | [Ch 8 · Aspire for local development and deployment](#net-aspire) | Three days to run locally; the app host, service defaults, dashboard and `aspire deploy` |
| 9 | [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops) | The unapproved hotfix; templates, environments, checks, federation and Managed DevOps Pools |
| 10 | [Ch 10 · Testing and quality gates for .NET services](#net-testing) | 2,000 green mocked tests; the pyramid, Testcontainers, contract tests and gates |
| I | [Interview · Tier 1, C#, async, ASP.NET Core and EF Core basics](#net-interview-tier1) | Q1 to Q18 |
| II | [Interview · Tier 2, performance, resilience, identity and pipelines](#net-interview-tier2) | Q19 to Q38 |
| III | [Interview · Tier 3, principal scenarios on .NET at scale](#net-interview-tier3) | Q39 to Q56 |

The whole track on one page:

```mermaid
mindmap
  root((.NET and Azure))
    Modern .NET
      LTS and STS
      C# 14
      Upgrade waves
    Runtime
      Async and the thread pool
      Cancellation
      Span and pooling
      GC in containers
    Building APIs
      Minimal APIs
      Middleware and DI
      EF Core 10
      HttpClient and resilience
      HybridCache
    On Azure
      Azure SDK clients
      Managed identity
      Containers and Native AOT
      Aspire
    Shipping safely
      Multi-stage YAML
      Environments and checks
      Testcontainers
      Quality gates
```

This is the plan, as Manoj tracked it on the team board:

```mermaid
gantt
  title ParcelPath plan from the first week to the end of January, illustrative
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Before peak
  Remove blocking calls on hot paths      :done, a1, 2026-12-02, 6d
  Scope fixes and query shaping           :done, a2, 2026-12-03, 6d
  Classic releases lose production rights :done, a3, 2026-12-04, 1d
  Runtime images and credential fix       :done, a4, 2026-12-04, 5d
  Twice-peak load test and go decision    :done, a5, 2026-12-07, 3d
  section Peak
  Change freeze and peak watch            :active, b1, 2026-12-15, 14d
  section January
  Upgrade waves to .NET 10                :c1, 2027-01-04, 21d
  label-print to the isolated worker      :c2, 2027-01-04, 10d
  One YAML template for every service     :c3, 2027-01-06, 18d
  Aspire app host and integration tests   :c4, 2027-01-11, 15d
```

## Choose your reading path

You don't have to read everything in order. Pick the path that matches your goal.

Start with what you need this month:

```mermaid
flowchart TB
  q{"What do you need first?"}
  p1["Upgrade to .NET 10 this sprint<br/>1, 7, 9, 10,<br/>then the cheat sheet"]
  p2["Fix a slow .NET service<br/>2, 4, 5,<br/>then 3"]
  p3["Moving to Azure<br/>6, 7, 8, 9,<br/>then 5"]
  p4["Senior or principal interview<br/>cheat sheet, then<br/>the three banks"]
  p5["New to leading a .NET estate<br/>this page, 1, 9, 10,<br/>then Tier 3"]
  q -->|"I have an upgrade deadline"| p1
  q -->|"I have a p99 problem"| p2
  q -->|"I am moving services to Azure"| p3
  q -->|"I have an interview"| p4
  q -->|"I just became the principal"| p5
```

| You are | Read in this order | Why |
|---|---|---|
| **Upgrading to .NET 10 this sprint** | This page → [1](#net-modern-dotnet) → [7](#net-hosting-aot) → [9](#net-azure-devops) → [10](#net-testing) → [cheat sheet](#net-cheatsheet) | Chapter 1 gives you the plan and the breaking changes to look for. Chapter 7 covers images, hosts and the Functions isolated worker. Chapters 9 and 10 make it safe to release the upgrade in waves |
| **Fixing a slow .NET service** | [2](#net-async-memory) → [4](#net-efcore) → [5](#net-http-resilience) → [3](#net-aspnetcore) → the diagnostics half of the [cheat sheet](#net-cheatsheet) | Most p99 problems are waiting, not working: on the thread pool, the database or another service. The chapters follow the order in which ParcelPath found them |
| **Moving services to Azure** | [6](#net-azure-sdk-identity) → [7](#net-hosting-aot) → [8](#net-aspire) → [9](#net-azure-devops) → [5](#net-http-resilience) | First identity and configuration, because they decide your start-up time and your secrets. Then where it runs, how developers run it locally, and how it is released |
| **Preparing for a senior .NET interview** | [Cheat sheet](#net-cheatsheet) → [Tier 1](#net-interview-tier1) → [Tier 2](#net-interview-tier2) → [Tier 3](#net-interview-tier3), and read a chapter when an answer feels weak | Interviewers test the pairs that people mix up: `Task` vs `ValueTask`, scoped vs singleton, split vs single query, retry vs timeout, `DefaultAzureCredential` vs `ManagedIdentityCredential`, ReadyToRun vs Native AOT |
| **New to leading a .NET estate** | This page → [1](#net-modern-dotnet) → [9](#net-azure-devops) → [10](#net-testing) → [Tier 3](#net-interview-tier3) → then the chapters behind each Tier 3 answer | Your job is the system that keeps forty services up to date, releases them safely and fails clearly in test. Start with support dates, pipelines and gates. Then go deep where your systems hurt |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's version and hosting tables | Explain the day-one stall: why CPU went down while latency went up, and the one counter that shows it |
| 2 | Chapter 1 | Defend LTS vs STS for forty services. Explain what C# 14 extension members and the `field` keyword change in real code |
| 3 | Chapter 2 | Draw the thread pool under sync-over-async from memory. Say when `ValueTask` is worth it and when it is a bug |
| 4 | Chapters 3 and 4 | Explain captive dependencies and scope validation. Rewrite an N+1 as one query that reads only the needed fields |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 5 and 6 | Explain why a retry without a timeout per attempt makes things worse. Choose a credential for laptop, pipeline and production |
| 7 | Chapters 7 and 8 | Choose between App Service, Container Apps, Functions and AKS for three ParcelPath services. Say what Aspire is not |
| 8 | Tier 2 bank | Three minutes per answer, trade-offs first |
| 9 | Chapters 9 and 10 | Design the pipeline that would have stopped Wednesday's emergency fix. Design the test pyramid that would have caught Tuesday's change |
| 10 | Tier 3 bank | One full case: forty services, two weeks to peak and eleven without support, explained as if to Vikram |

> **Try this yourself:** Create a minimal API with one endpoint that calls `Task.Delay(200).GetAwaiter().GetResult()`. Run it in a container limited to two CPUs, and send it a few hundred requests at the same time. Watch the thread-pool queue length and thread count with `dotnet-counters monitor`. Then change the endpoint to `await Task.Delay(200)` and run the same load. This is day one at ParcelPath, on your laptop, in fifteen minutes.

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **LTS and STS** | Long-term support and standard-term support releases. Both now get 24 months or more; even-numbered releases are LTS with 36 months | [Ch 1](#net-modern-dotnet) |
| **Target framework moniker (TFM)** | The `net10.0` style string that says which .NET a project builds for | [Ch 1](#net-modern-dotnet) |
| **Extension members** | C# 14's extension blocks, which add extension properties and static members as well as methods | [Ch 1](#net-modern-dotnet) |
| **Thread pool** | The shared set of worker threads that runs your request code and async continuations | [Ch 2](#net-async-memory) |
| **Thread-pool starvation** | Work waits in the pool's queue because every thread is blocked. Latency goes up while CPU goes down | [Ch 2](#net-async-memory) |
| **Sync-over-async** | Blocking a thread on an async operation with `.Result`, `.Wait()` or `.GetAwaiter().GetResult()` | [Ch 2](#net-async-memory) |
| **`ValueTask`** | A return type that avoids creating a new object when the result is often ready at once. Await it exactly once | [Ch 2](#net-async-memory) |
| **`CancellationToken`** | The signal that tells work to stop. It is passed from the request to every call that the request makes | [Ch 2](#net-async-memory) |
| **`Span<T>`** | A view of one block of memory without copying it. It lives only on the stack | [Ch 2](#net-async-memory) |
| **Server GC and DATAS** | The garbage collector mode for server work, and its automatic change of the number of heaps | [Ch 2](#net-async-memory) |
| **Minimal API** | Endpoints declared as lambdas or methods on the app, without controllers | [Ch 3](#net-aspnetcore) |
| **Middleware** | Parts that each handle a request and pass it on, in the order you register them | [Ch 3](#net-aspnetcore) |
| **DI lifetimes** | Singleton (one per app), scoped (one per request) and transient (one per resolution) | [Ch 3](#net-aspnetcore) |
| **Captive dependency** | A short-lived service held by a long-lived one, such as a scoped `DbContext` inside a singleton | [Ch 3](#net-aspnetcore) |
| **Problem details** | The standard JSON error shape for HTTP APIs, produced by ASP.NET Core's problem details service | [Ch 3](#net-aspnetcore) |
| **N+1 queries** | One query for a list, then one more per item; 120 queries for one tracking page | [Ch 4](#net-efcore) |
| **Cartesian explosion** | Several collection `Include`s in one query multiply the rows. Fix it by reading only needed fields or with split queries | [Ch 4](#net-efcore) |
| **Split query** | EF Core loading related collections in separate SQL statements instead of one join | [Ch 4](#net-efcore) |
| **Compiled query** | A LINQ query turned into SQL once and reused, so it is not translated on every call | [Ch 4](#net-efcore) |
| **Concurrency token** | A column EF Core checks on update so two writers can't silently overwrite each other | [Ch 4](#net-efcore) |
| **Migration bundle** | A single program file that applies EF Core migrations, run as a pipeline step | [Ch 4](#net-efcore) |
| **`IHttpClientFactory`** | A factory that shares and renews `HttpClient` handlers, so you do not run out of sockets or keep old DNS addresses | [Ch 5](#net-http-resilience) |
| **Resilience pipeline** | An ordered set of strategies (timeout, retry, circuit breaker, rate limiter) around an outbound call | [Ch 5](#net-http-resilience) |
| **Retry storm** | Retries from many callers that multiply the load on a service that is already slow | [Ch 5](#net-http-resilience) |
| **HybridCache** | .NET's two-level cache API: memory inside the process plus a shared cache, with stampede protection in each process | [Ch 5](#net-http-resilience) |
| **Output caching** | Caching whole HTTP responses in the ASP.NET Core server, with tags for invalidation | [Ch 5](#net-http-resilience) |
| **`TokenCredential`** | The Azure SDK base type that gives access tokens to every client | [Ch 6](#net-azure-sdk-identity) |
| **`DefaultAzureCredential`** | A chain that tries several credentials in order. Easy on laptops, risky in production | [Ch 6](#net-azure-sdk-identity) |
| **Managed identity** | An Entra identity for an Azure resource, with no secret for you to store | [Ch 6](#net-azure-sdk-identity) |
| **Azure App Configuration** | A managed store for settings and feature flags, read through a .NET configuration provider | [Ch 6](#net-azure-sdk-identity) |
| **Chiseled image** | A very small Ubuntu-based .NET container image. It has no shell or package manager and does not run as root | [Ch 7](#net-hosting-aot) |
| **ReadyToRun** | Code compiled in advance and shipped with IL (.NET's middle code), so there is less compiling at start-up | [Ch 7](#net-hosting-aot) |
| **Trimming** | Removing unused code when you publish. Native AOT needs it, and it can cause surprises at run time | [Ch 7](#net-hosting-aot) |
| **Native AOT** | Compiling the whole app to machine code in advance: fast start, low memory, real limits | [Ch 7](#net-hosting-aot) |
| **Isolated worker model** | Azure Functions running your .NET code in its own process; the only supported model since 10 November 2026 | [Ch 7](#net-hosting-aot) |
| **Aspire app host** | A C# project that describes your services and their dependencies, and runs them together locally | [Ch 8](#net-aspire) |
| **Service defaults** | A shared project that gives every service the same telemetry, health checks and resilience setup | [Ch 8](#net-aspire) |
| **`azd`** | The Azure Developer CLI, which can provision and deploy an Aspire app to Azure | [Ch 8](#net-aspire) |
| **Multi-stage YAML pipeline** | An Azure Pipelines definition in the repository with build, test and deploy stages | [Ch 9](#net-azure-devops) |
| **Environment, approvals and checks** | An Azure DevOps target that holds the rules a deployment must pass, such as approval by a person or an exclusive lock (one run at a time) | [Ch 9](#net-azure-devops) |
| **Workload identity federation** | A service connection that trusts a short-lived token from the pipeline instead of a stored secret | [Ch 9](#net-azure-devops) |
| **Managed DevOps Pools** | Microsoft-managed build agents in your own subscription, by default a fresh agent for every job | [Ch 9](#net-azure-devops) |
| **`WebApplicationFactory`** | A test host that runs your real ASP.NET Core app in memory for integration tests | [Ch 10](#net-testing) |
| **Testcontainers** | A library that starts real dependencies such as SQL Server or Redis in containers for a test run | [Ch 10](#net-testing) |
| **Microsoft.Testing.Platform** | The newer, lightweight test runner platform that xUnit v3 and MSTest can run on | [Ch 10](#net-testing) |
| **Quality gate** | A pipeline check that must pass before a stage can run: tests, coverage, a load-test limit | [Ch 10](#net-testing) |

## A promise before you begin

This section says what you can expect from the track, including the mistakes ParcelPath makes on the way.

This track will not only tell you that async is good and blocking is bad. It will show you exactly which thread waits, which counter proves it, which analyzer catches it, and which test would have failed.

It also will not pretend that ParcelPath does everything right.

- The first fix for the slow tracking page adds a cache, and causes a stampede (many requests rebuild it at once) on the first cold morning.
- The first resilience pipeline retries a booking call that was not idempotent.
- The first Native AOT build returns empty JSON for one endpoint that every unit test said was fine.

This is what running forty services looks like from the inside.

The goal is not to memorise every API in .NET 10. The goal is to look at any .NET service and ask:

- Where can it wait?
- What does it hold?
- How does it prove who it is?
- How fast does it start?
- How does it reach production?
- What must be true for a test to fail before a retailer notices?

Go back to 12:10 on day one. A p99 of 14 seconds, CPU at 18% and eleven days to peak. Let us start with what is new, and then look at why the threads stopped.

**Next:** [Ch 1 · What's new in .NET 10 and C# 14](#net-modern-dotnet)

## Check your knowledge

**1. At 12:10 the tracking API is very slow. Why is the CPU at only 18%?**

<details><summary>Show answer</summary>

Threads are blocked while they wait for carriers. A blocked thread uses no CPU. This is thread pool starvation.

</details>

**2. Why did scaling from 12 to 30 replicas not help?**

<details><summary>Show answer</summary>

The number of replicas was not the problem. Each new replica's thread pool starved in the same way. New replicas were also slow to start.

</details>

**3. All the unit tests passed. Why did they miss the problem?**

<details><summary>Show answer</summary>

The mock carrier client returned an already finished task. So the blocking call never had to wait in a test.

</details>

## Summary

- ParcelPath is a UK platform for tracking parcels and booking deliveries, with about 40 .NET services.
- One blocking call starved the thread pool and pushed p99 to 14 seconds.
- Starvation is a waiting problem: CPU looks low while the service is slow.
- Fix the system, not the person. End an incident review with a control that stops the mistake.
- Each problem from week one is solved in its own chapter.

## Next steps

- [Ch 1 · What's new in .NET 10 and C# 14](#net-modern-dotnet)
- [Cheat sheet and .NET on Azure decision matrix](#net-cheatsheet)
- [Ch 2 · Async, threads and memory](#net-async-memory)

## Sources

- Microsoft, .NET and .NET Core support policy: release types, release dates and end-of-support dates for .NET 8, 9, 10 and 11 (dotnet.microsoft.com/platform/support/policy/dotnet-core).
- Microsoft Learn: What's new in C# 14 (learn.microsoft.com/dotnet/csharp/whats-new/csharp-14).
- Microsoft Learn: What's new in .NET 11, general availability, and C# 15 (learn.microsoft.com/dotnet/core/whats-new/dotnet-11/overview).
- Microsoft Learn: What's new in .NET 10 and ASP.NET Core 10 (learn.microsoft.com/dotnet/core/whats-new/dotnet-10/overview, learn.microsoft.com/aspnet/core/release-notes/aspnetcore-10.0).
- Microsoft Learn: Migrate C# apps from the in-process model to the isolated worker model; support for the in-process model ends on 10 November 2026 (learn.microsoft.com/azure/azure-functions/migrate-dotnet-to-isolated-model).
- Microsoft Learn: ASP.NET Core best practices, including avoiding blocking calls and synchronous I/O (learn.microsoft.com/aspnet/core/fundamentals/best-practices).
- Microsoft Learn: Debug thread-pool starvation, and the `dotnet-counters`, `dotnet-trace` and `dotnet-dump` diagnostic tools (learn.microsoft.com/dotnet/core/diagnostics).
- David Fowler, ASP.NET Core diagnostic scenarios: async guidance (github.com/davidfowl/AspNetCoreDiagnosticScenarios).
- Microsoft Learn: Dependency injection in ASP.NET Core, service lifetimes and scope validation (learn.microsoft.com/aspnet/core/fundamentals/dependency-injection).
- Microsoft Learn: EF Core performance, efficient querying and single vs split queries (learn.microsoft.com/ef/core/performance).
- Microsoft Learn: Build resilient HTTP apps with Microsoft.Extensions.Http.Resilience, and `IHttpClientFactory` guidelines (learn.microsoft.com/dotnet/core/resilience/http-resilience).
- Microsoft Learn: HybridCache library in ASP.NET Core, and output caching middleware (learn.microsoft.com/aspnet/core/performance/caching/hybrid).
- Microsoft Learn: Authenticate .NET apps to Azure services with the Azure Identity library, and credential chains (learn.microsoft.com/dotnet/azure/sdk/authentication).
- Microsoft Learn: Frequently asked questions on the retirement of Azure Cache for Redis (learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq).
- Microsoft Learn: Native AOT deployment, trimming and ReadyToRun (learn.microsoft.com/dotnet/core/deploying/native-aot).
- Microsoft Learn: Azure Container Apps revisions and traffic splitting (learn.microsoft.com/azure/container-apps/revisions).
- Aspire documentation and the Aspire 17 release notes (aspire.dev; devblogs.microsoft.com/aspire).
- Microsoft Learn: Azure Pipelines environments, approvals and checks; workload identity federation service connections; Managed DevOps Pools (learn.microsoft.com/azure/devops/pipelines).
- Microsoft Learn: Integration tests in ASP.NET Core with `WebApplicationFactory`, and Microsoft.Testing.Platform (learn.microsoft.com/aspnet/core/test/integration-tests, learn.microsoft.com/dotnet/core/testing/microsoft-testing-platform-intro).
- Testcontainers for .NET documentation (dotnet.testcontainers.org).
