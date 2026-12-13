---
title: The ParcelPath story and cross-link map
track: .NET & Azure
date: 2026-12-12
summary: The premise, cast, crisis map and .NET estate behind a story-driven .NET 10 and Azure masterclass for a developer moving into a principal role, plus reading paths, vocabulary and a map of where every neighbouring topic lives on this site.
---

## In short

This track teaches **modern .NET on Azure at principal level**: C# 14 and .NET 10, async and memory, ASP.NET Core minimal APIs and dependency injection, EF Core 10, `HttpClient` and resilience, the Azure SDK with passwordless identity, containers and Native AOT, Aspire, Azure DevOps multi-stage YAML pipelines, and testing that catches what mocks hide. It's taught through one story. You're the new principal engineer at **ParcelPath**, a UK parcel-tracking and delivery-booking platform, and you arrive on 1 December 2026, two weeks before the busiest fortnight of its year.

At 12:10 on your first day, the tracking API's p99 reaches **14 seconds** against a target of 300 ms. CPU sits at 18%. Nothing has crashed. One small, reviewed, well-meant change is blocking threads that the whole service needs.

This page is the map for the rest of the track. It tells the week-one story, introduces the people, lists the crisis each chapter resolves, draws ParcelPath's .NET estate before and after, and shows exactly where neighbouring topics already live on this site, so this track can spend its words on .NET and not repeat them.

Every chapter follows the same loop: a ParcelPath incident, the mechanism under the hood, the boundaries and anti-patterns, practical templates and code, and the Azure implementation. You'll finish able to explain why a calm CPU graph can hide a starving thread pool, pick a hosting model and a credential for a .NET service in a minute, and defend both in a design review or a senior interview.

## Week one: two weeks to peak

### Tuesday 1 December, 09:00: the badge and the inventory

Shirish Kamble, the CTO, meets you in reception with a laptop and a sentence. "Peak starts on the fifteenth. I don't want heroics in peak week. I want a list, by Friday, of what could hurt us and what we do about it."

ParcelPath runs about **40 .NET services**. Retailers embed its tracking widget on their order pages, call its API from their own sites and send its links in mobile push notifications. In December, all three get busy at once. At the top of last year's peak the platform served **9 million tracking lookups an hour** (illustrative), about 2,500 a second.

By 10:30 you have read access to the Azure DevOps organisation and a spreadsheet Tushar Jadhav, the platform lead, keeps of every service. One column stops you. Eleven services still target **.NET 8**. .NET 8 left support on 10 November 2026, three weeks ago, on the same day as .NET 9. They get no more security patches. The label-printing Azure Functions app is one of the eleven, and it still uses the in-process model, whose support also ended on 10 November 2026.

You write "11 on .NET 8" at the top of Shirish's list. It's the first entry of many that week.

### 10:40: a feature for peak

Devika Menon, the product manager for retailer integrations, promised retailers a feature for peak: a **delivery window** on the tracking page, "Arriving between 10:00 and 12:00", taken from the carrier's own estimate.

Prachi Naik, a developer in her first year, built it. The tracking response is assembled by a mapper that has always been synchronous, so she added the enrichment as a synchronous method in the shared `ParcelPath.Common` library. Inside it, the carrier client and the cache client are both async. The shape of what shipped:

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

A senior engineer reviewed and approved it. Thirty-one unit tests passed. The carrier client in those tests was a mock that returned a completed task, so `.GetAwaiter().GetResult()` never waited for anything. The pipeline had no load test and no approval gate for Azure Container Apps. At 10:40 a new revision of `tracking-api` took 100% of traffic.

For an hour, nothing happened. Morning traffic was light, the delivery window looked lovely, and Devika sent a screenshot to three retailers.

### 12:10: 14 seconds, and an 18% CPU graph

Lunch is when people check their parcels. By 11:55 traffic is climbing towards about **4 million lookups an hour** (illustrative), and every lookup whose delivery window isn't already cached now holds a thread-pool thread while it waits for a carrier.

Here's one lookup at 12:10:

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
  P->>T: A new thread is injected after a delay
  T->>C: GetEtaAsync, the thread now blocks too
  C-->>T: ETA arrives in 240 ms
  Note over T,P: The continuation needs a free thread to run. It waits in the same queue.
  T-->>R: 200 OK after about 11 seconds
  R->>R: Many retailer pages have already given up
```

The thread pool can't keep up because the work is waiting, not working. Blocked threads use no CPU, so the CPU graph *falls*. The pool adds threads when it detects starvation, but slowly, a few a second, and each new thread joins the queue of blocked ones. The continuations that would unblock them are queued behind the requests that blocked them.

Azure Container Apps does what it's configured to do. Concurrent requests per replica rise, so it scales `tracking-api` from 12 replicas to its maximum of 30. That makes nothing better. Each new replica pulls a **900 MB image**, spends about **40 seconds** starting up while its credential chain and configuration load, and then starves exactly like the others.

At 12:14 Devika's phone rings. A large fashion retailer's tracking page is showing spinners. Its customers are tapping push notifications that open to nothing. By 12:20 four more retailers have called.

```mermaid
timeline
  title Tuesday 1 December, the stall
  10.40 : New tracking-api revision takes all traffic : delivery window live
  11.55 : Lunch traffic rises : p99 passes 2 seconds
  12.10 : p99 reaches 14 seconds : CPU 18 percent
  12.12 : Container Apps scales 12 to 30 replicas : new replicas starve too
  12.14 : First retailer calls Devika
  12.20 : Sumedha opens dotnet-counters on one replica
  12.27 : Thread-pool queue in the thousands : the cause is named
  12.31 : Tushar moves traffic to the previous revision
  12.38 : p99 back under 300 ms
```

### 12:20: the queue nobody was graphing

Sumedha Bhosle, the staff engineer who owns the tracking API, is on call. She doesn't start with the dashboards, because they're green apart from latency. She opens a console on one replica and runs `dotnet-counters`.

Two numbers tell the story. The thread-pool queue length is in the thousands and rising. The thread count is climbing by a handful every second. CPU is low, memory is normal, Azure SQL Database is barely busy and Azure Cache for Redis answers in under a millisecond.

"It's starving," she says on the call. "Something is blocking on async on the request path." The deployment history shows one change since the morning. At 12:31 Tushar activates the previous revision and moves all traffic to it. By 12:38 the p99 is back under 300 ms.

Total time above the SLO: about 43 minutes, at the worst possible point in the year to spend them.

> **Aha!** Starvation is a *waiting* problem. A starving .NET service has low CPU, normal memory and healthy dependencies, and it's still slow. If your first dashboard is CPU, you'll look at the one graph that says everything is fine. [Chapter 2](#net-async-memory) teaches the counters, the dump commands and the fix. The Observability track's opening blackout is the same lesson from the monitoring side: [Observability Ch 1 · What the review found](#sre-pillars/h-what-the-review-found).

> 🔗 **Deep dive:** Taking a dump of a hung .NET process and reading it is covered in the Solution Architect encyclopedia: [Q401 · Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) and [Q977 · dumpasync and the 100-second reservations hang](#sa-m20/h-q977-dumpasync-and-the-100-second-reservations-hang).

### Tuesday afternoon: Prachi

Prachi finds you at 15:00. She's read the incident channel three times. She has drafted an apology to the retailer team, and she wants to know whether she should resign from the peak rota.

You ask her three questions. Did a reviewer approve the change? Yes. Did anything in the pipeline run the code under realistic load, or with a carrier that actually took time to answer? No. Could anything have told her, at build time, that `.GetAwaiter().GetResult()` on a request path is dangerous? No: there's no analyzer rule for it, and the shared library has forty other calls like it.

"Then the system shipped it," you tell her. "You wrote a reasonable line inside a synchronous method you didn't design. A reviewer agreed with you. The tests couldn't see it, because mocks never make you wait. The pipeline sent it to every user at once, with no canary. We're going to fix the system. Don't send the apology. Help me make this impossible to repeat."

She does. By January, Prachi owns the analyzer rules that make blocking calls a build warning in every ParcelPath repository, and she wrote the first load-test gate on the tracking API's pipeline.

> **Watch out!** An incident review that ends with a name instead of a control produces the same incident next month with a different name. Prachi appears in this track because she made the change. She never appears as the cause.

### Wednesday: three more surprises

Wednesday doesn't wait for you to finish Tuesday.

- **10:05, a retailer sees another retailer's branding.** For a few minutes, one retailer's tracking page shows another retailer's logo and returns address. Harshad Vyas, the security engineer, treats it as a data incident. The cause is a lifetime bug: a singleton cache in `retailer-config-api` captured a scoped `DbContext`. That's [Chapter 3](#net-aspnetcore).
- **11:30, 120 queries for one page.** Sumedha profiles a single tracking-page request and counts **120 SQL queries**: one for the parcel, one per scan event, one per event's depot. Another endpoint loads five collections with `Include` and returns 40,000 rows to build a 30-line response. That's [Chapter 4](#net-efcore).
- **16:40, the hotfix nobody approved.** The fix for the morning's branding leak reaches production through an old **classic release pipeline** that still has rights to production and no approval step. It works. That's the frightening part. That's [Chapter 9](#net-azure-devops).

### Thursday: three days to run it locally

On Thursday afternoon you get `tracking-api` and its six dependencies running on your laptop for the first time. It has taken you three days: a wiki page last edited two years ago, a shared development database, a Service Bus namespace someone has to add you to, a Redis connection string pasted in a chat thread, and a `launchSettings.json` that only works on one engineer's machine. Every new hire before you lost the same three days. That's [Chapter 8](#net-aspire).

While you were doing that, Tushar ran a scale-out drill for peak. Starting 20 extra replicas of `tracking-api` took over four minutes. The images are built on the SDK image, not the runtime one. And in production the app tries a chain of credentials before it reaches its managed identity, finds a leftover service principal in its environment variables first, and spends about 40 seconds on credential and configuration calls before it answers a request. That's [Chapter 6](#net-azure-sdk-identity) and [Chapter 7](#net-hosting-aot).

### Friday 4 December, 09:00: Shirish's list

Shirish books a room for Friday morning. He invites you, Sumedha, Tushar, Harshad, Devika and Yatin Shirodkar, the test and quality lead.

Devika opens. "Retailers loved the delivery window for the hour it was live. Two of them have it in their peak marketing. I need it back before the fifteenth."

Sumedha shakes her head. "Not on the tracking API, not before peak. We nearly lost lunch on Tuesday. I want a change freeze from Monday."

Yatin has a number of his own. "Every service shows green. `booking-api` alone has 2,000 unit tests, and the tracking path passed all of its own on Tuesday. They'll all pass next time too. I don't know what a green build means any more."

Shirish lets it run, then turns to you. "Peak is in eleven days. What's on the list, and what's the order?"

You put your week on the whiteboard and write six lines under it.

> 1. **Async all the way down, enforced by the build.** No blocking on async on any request path. Analyzers make it a warning today and an error in January.
> 2. **Only LTS in production.** Eleven services move from .NET 8 to .NET 10, in waves, starting with the ones on the tracking path.
> 3. **One road to production.** Every service ships through a multi-stage YAML pipeline with environments, approvals and checks. Classic releases lose their production rights today.
> 4. **No secrets, one credential per environment.** Managed identity in Azure, developer credentials on laptops, and nothing in between.
> 5. **Tests that run the real thing.** The hot paths get integration tests against real SQL and Redis in containers, and a load test that must pass before production.
> 6. **Small images, fast starts.** Runtime images, not SDK images, and a measured start-up budget per service.

"And the delivery window?" Devika asks.

"It ships," you say, "as an async call with a timeout, behind a feature flag, cached, with a load test that proves it at twice peak, on Wednesday the ninth. If the test fails, it waits until January. Sumedha decides on the evidence, not on who argues louder."

Sumedha nods. Devika nods more slowly. Shirish writes "the ninth" on his own pad.

Then Tushar puts his hand up. "One more for the list. The scale-out drill. If Tuesday had happened at peak, we'd have needed fifty replicas, and we couldn't have started them fast enough."

You add a seventh line, smaller, in the corner: **peak capacity is a start-up time problem as much as a replica count.**

Here's what the week's incidents and findings were, once Yatin sorted them by where they would have been caught:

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

> **Aha!** Of fourteen problems, one could only have been found in production. The rest had a cheaper place to be caught, and ParcelPath had no gate in that place. Most of this track is about putting the gate where the problem is cheapest to see.

## The premise

### What ParcelPath is

ParcelPath is a UK parcel-tracking and delivery-booking platform. Retailers send it parcels as they ship; carriers send it scan events as parcels move; shoppers ask it where their parcel is. It also lets shoppers rebook a missed delivery and lets retailers print labels. It's ten years old, has grown from a monolith into about 40 services, and has never had a principal engineer.

| Part of the estate | What it is | Why it matters in this track |
|---|---|---|
| **Tracking** | `tracking-api`, an ASP.NET Core minimal API on Azure Container Apps, plus the retailer widget and the mobile deep links | The hottest path. The p99 target is 300 ms. Where the week-one stall happened |
| **Scan ingestion** | `scan-ingest-worker`, reading carrier scan events from Service Bus and writing to Azure SQL Database | Throughput and batching; where async and EF Core meet |
| **Carrier integration** | `carrier-gateway`, which calls about a dozen carrier APIs for estimates, bookings and labels | Every outbound HTTP lesson: timeouts, retries, sockets, caching |
| **Delivery booking** | `booking-api`, where shoppers choose or change a delivery slot | Concurrency tokens, idempotency and the one path that writes under load |
| **Retailer integrations** | `retailer-config-api`, `webhook-dispatcher` and the retailer portal | Devika's world; per-retailer data that must never leak |
| **Labels** | `label-print`, an Azure Functions app on the in-process model | Out of support since 10 November 2026; the isolated worker move |
| **Legacy** | Two older ASP.NET Core APIs on Azure App Service, both on .NET 8 | The hosting comparison and the hardest upgrades |
| **Data** | Azure SQL Database, Service Bus, and Azure Cache for Redis on its way to Azure Managed Redis | Every place a request can wait |
| **Delivery** | Azure DevOps for repositories, boards and pipelines; a mix of YAML pipelines and classic releases | Tushar's world, and Wednesday's unapproved hotfix |

ParcelPath's numbers, all illustrative unless stated:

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

### The dates that frame the story

| Date | What it means |
|---|---|
| 10 November 2026 | .NET 8 and .NET 9 reach end of support. The Azure Functions in-process model's support ends the same day. .NET 11 is released, as an STS version |
| 1 December 2026 | You start. The tracking API stalls at lunchtime |
| 4 December 2026 | Shirish's list |
| 9 December 2026 | The delivery window's load test, and its go or no-go |
| 15 December 2026 | Peak week begins |
| 14 November 2028 | End of support for .NET 10 (LTS) and, as it happens, .NET 11 (STS) |
| 30 September 2028 | Azure Cache for Redis Basic, Standard and Premium tiers retire |

> **Aha!** STS releases now get 24 months of support, so .NET 11 (STS, released November 2026) and .NET 10 (LTS, released November 2025) both reach end of support on 14 November 2028. The LTS-or-STS choice is no longer mostly about how long you're covered. It's about how mature the release and its ecosystem are when you adopt them, and when your next forced upgrade lands. [Chapter 1](#net-modern-dotnet) works through ParcelPath's choice. Check the support policy page before you quote these dates; they're correct as of December 2026.

### Why .NET needs its own track on this site

.NET appears all over this site. The Services track builds its examples in C#. The Security track validates tokens with `Microsoft.Identity.Web`. The Observability track instruments .NET with OpenTelemetry. The Solution Architect encyclopedia has a hundred answers on the .NET runtime, web APIs and data access. Each is right for its context. None of them teaches the platform itself as one connected thing: how the runtime, the framework, the data layer, the Azure SDK, the host and the pipeline fit together in one service you own.

That's this track's job. It owns the **.NET how**: which lifetime, which API, which package, which publish option, which credential, which pipeline construct, and why. It doesn't own the general ideas behind them. Resilience patterns, caching strategy, identity protocols, observability and schema migration each have a home elsewhere, and this page tells you where.

### What this track is not

- **Not a C# beginners' course.** It assumes you've shipped ASP.NET Core to production. It teaches what changes when you're the person accountable for forty services.
- **Not a tour of every Azure service.** ParcelPath uses a handful, and the [Azure Services Field Guide](#azs-story) covers the rest.
- **Not a security, observability or Kubernetes course.** Those get a sentence and a link to the track that owns them.

## Meet the cast

Each person has one fixed role on every page of this track.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Shirish Kamble** | CTO, who hired you | Asks for the list; signs the upgrade plan ([Ch 1](#net-modern-dotnet)) and the one-road-to-production policy ([Ch 9](#net-azure-devops)) | A calm peak, and decisions he can explain to the board |
| **Sumedha Bhosle** | Staff engineer, owns the tracking API and its performance | Names the starvation on day one ([Ch 2](#net-async-memory)); finds the 120 queries ([Ch 4](#net-efcore)); runs the carrier slowdown ([Ch 5](#net-http-resilience)) | A p99 under 300 ms at 2,500 lookups a second, and evidence before opinions |
| **Tushar Jadhav** | Platform lead, owns Azure DevOps, pipelines and the Container Apps environments | Rolls back on day one; shrinks the images ([Ch 7](#net-hosting-aot)); retires classic releases ([Ch 9](#net-azure-devops)); builds the Aspire app host with you ([Ch 8](#net-aspire)) | One road to production that nobody can bypass, and replicas that start in seconds |
| **Prachi Naik** | Developer in her first year | Wrote the delivery-window change; later owns the async analyzers ([Ch 2](#net-async-memory)) and the first load-test gate ([Ch 10](#net-testing)) | Never again shipping something the tools could have warned her about |
| **Harshad Vyas** | Security engineer | Leads the retailer data incident ([Ch 3](#net-aspnetcore)); removes the leftover service principal ([Ch 6](#net-azure-sdk-identity)); moves pipelines to workload identity federation ([Ch 9](#net-azure-devops)) | No secrets anywhere, and no data crossing between retailers |
| **Devika Menon** | Product manager for retailer integrations | The delivery window; the retailer who saw another's logo; the carrier estimates retailers depend on ([Ch 5](#net-http-resilience)) | Retailers who trust ParcelPath enough to put it on their own pages |
| **Yatin Shirodkar** | Test and quality lead | The 2,000 mocked unit tests that all passed ([Ch 10](#net-testing)); the quality gates in the pipeline ([Ch 9](#net-azure-devops)) | A green build that means something |
| **You** | ParcelPath's new principal engineer | Every chapter | Systems that make the right thing the easy thing |

And the people outside ParcelPath, all described by role:

| Who | Role in the story |
|---|---|
| **A large fashion retailer's e-commerce lead** | The first call on day one; later the first retailer to test the delivery window at twice peak |
| **A national carrier's API team** | Their estimate API slows down under its own peak load, which starts ParcelPath's retry storm ([Ch 5](#net-http-resilience)) |
| **The next new hire** | Joins in January, and runs the whole system locally in under an hour ([Ch 8](#net-aspire)) |
| **An external load-testing partner** | Helps Yatin build the twice-peak test before the ninth |

## The crisis map

Every chapter opens with an incident, a near miss or a hard deadline. Here's the whole map:

| Ch | When it surfaces | The crisis | What it forces |
|---|---|---|---|
| [1](#net-modern-dotnet) | Week 1 | 11 services still on .NET 8, out of support since 10 November 2026; the label-printing Functions app on the retired in-process model | The support policy, LTS vs STS, an upgrade plan in waves, and what you gain: C# 14, runtime, ASP.NET Core and performance changes in .NET 10 |
| [2](#net-async-memory) | Week 1, day 1 | The tracking API stalls at lunchtime: sync-over-async starves the thread pool and the p99 reaches 14 s while CPU sits at 18% | `Task` and `ValueTask`, cancellation, `Span<T>`, pooling, GC modes and container memory limits |
| [3](#net-aspnetcore) | Week 1 | A scoped `DbContext` captured by a singleton leaks one retailer's data into another's tracking page | Middleware order, DI lifetimes, options and validation, problem details, rate limiting and OpenAPI |
| [4](#net-efcore) | Week 1 | The tracking page fires 120 queries per request, and another endpoint triggers a cartesian explosion | Query shapes, split queries, compiled queries, bulk updates, concurrency tokens and migrations in pipelines |
| [5](#net-http-resilience) | Peak week | A carrier's API slows down, ParcelPath's retries turn it into a storm, and sockets run out | `IHttpClientFactory`, `Microsoft.Extensions.Http.Resilience`, timeouts vs retries, HybridCache, output caching and stampede protection |
| [6](#net-azure-sdk-identity) | Week 1 | Production picks the wrong credential, and start-up takes 40 s | Azure SDK client lifetimes, credential chains, managed identity, and Key Vault and App Configuration from .NET |
| [7](#net-hosting-aot) | Week 1 | Scale-out is slow: 900 MB images and long cold starts | Chiseled images, publish options, trimming and Native AOT, ReadyToRun, and App Service vs Container Apps vs Functions (isolated worker) vs AKS |
| [8](#net-aspire) | Week 1 | A new hire, you, needs three days to run the system locally | The Aspire app host, service defaults, integrations, the dashboard, deploying with `aspire deploy`, and what Aspire is not |
| [9](#net-azure-devops) | Week 1 | A hotfix reaches production without approval through a classic release | Multi-stage YAML, templates, environments, approvals and checks, workload identity federation, Managed DevOps Pools and secrets |
| [10](#net-testing) | Week 2 | A regression passes 2,000 mocked unit tests | A test pyramid for services, xUnit v3, MSTest and Microsoft.Testing.Platform, `WebApplicationFactory`, Testcontainers, contract tests, flaky-test control and pipeline gates |
| [I–III](#net-interview-tier1) | Any time | The interview loop for ParcelPath's next senior hire, and for yours | Fifty-six questions across three tiers, with model answers and interviewer follow-ups |

The same crises, laid out in time:

```mermaid
timeline
  title ParcelPath from day one to a calm peak
  1 December : The tracking API stalls : 11 services on .NET 8
  2 December : A retailer sees another retailer's logo : 120 queries per page : The unapproved hotfix
  3 December : Three days to run it locally : 900 MB images and 40 second starts
  4 December : Shirish's list
  9 December : The delivery window's twice-peak load test
  Week 2 : 2,000 green mocked tests miss a regression
  15 December : Peak week begins : A carrier slowdown becomes a retry storm
  January : Upgrade waves to .NET 10 : Classic releases switched off
```

On Friday afternoon you and Sumedha plot every finding on one chart. The axes are your estimates: how much each one could hurt during peak, and how much work it takes to fix. Everything in the top-left quadrant gets done before the fifteenth; everything on the right waits for January unless it's a one-line mitigation.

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

> **Aha!** The cheapest fixes protected peak most. Revoking a classic release's production rights is one setting. Moving a singleton to scoped is one line. Swapping an SDK base image for a runtime one is one line of a Dockerfile. The .NET 8 upgrade matters more for the year than for the fortnight, so it goes in January with a plan, not in peak week with a prayer.

## ParcelPath's .NET estate, before and after

This is Friday's whiteboard, cleaned up. Every red flag on it becomes a chapter.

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

Read it as a list of findings:

| Finding | Where you can see it | Chapter |
|---|---|---|
| 11 services on an unsupported runtime; Functions on the retired in-process model | The App Service and Functions boxes, and eight of the Container Apps services | [Ch 1](#net-modern-dotnet) |
| Blocking on async in a shared library on the hot path; no analyzer rule | The `tracking-api` box | [Ch 2](#net-async-memory) |
| A singleton that captures a scoped `DbContext`; middleware in the wrong order | Inside `retailer-config-api`, not drawn | [Ch 3](#net-aspnetcore) |
| N+1 queries, five-way `Include`, change tracking on read-only paths | The Azure SQL Database edge | [Ch 4](#net-efcore) |
| `new HttpClient()` in two services, retries with no budget, no timeout per attempt | The carrier edge | [Ch 5](#net-http-resilience) |
| A credential chain that finds a leftover service principal; Azure SDK clients created per request | The Key Vault edge | [Ch 6](#net-azure-sdk-identity) |
| SDK-based images of about 900 MB; 40-second start-up | Every Container Apps replica | [Ch 7](#net-hosting-aot) |
| Three days to run locally; no shared local orchestration | Not drawn, which is the point | [Ch 8](#net-aspire) |
| Classic releases with production rights; no approvals on Container Apps environments | The Azure DevOps box | [Ch 9](#net-azure-devops) |
| 2,000 mocked unit tests in `booking-api`, a flaky integration suite on a shared dev database, no load-test gate | Not drawn at all | [Ch 10](#net-testing) |

### After: one road, one credential, real tests

By the end of January, the same estate looks like this:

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

The two App Service APIs moved to Container Apps during the January upgrade wave, which is why the Container Apps box grows from 37 to 39 services. [Chapter 7](#net-hosting-aot) explains why that was the right call for those two and wouldn't be for every App Service app.

The shape of the change, in one table:

| Concern | Before | After | Taught in |
|---|---|---|---|
| Runtime | 29 services on .NET 10, 11 on .NET 8 | Every service on .NET 10 LTS, with a written policy for when to adopt the next LTS | [Ch 1](#net-modern-dotnet) |
| Async | Blocking calls in shared code; no analyzers | Async end to end on request paths; blocking calls fail the build; cancellation flows from the request | [Ch 2](#net-async-memory) |
| Request pipeline | Hand-written error JSON, captive dependencies, middleware order by accident | Problem details, validated options, scope validation on in every environment, rate limiting per retailer | [Ch 3](#net-aspnetcore) |
| Data access | 120 queries per tracking page | Three, through a projected, no-tracking, compiled query | [Ch 4](#net-efcore) |
| Outbound HTTP | `new HttpClient()` and unbounded retries | `IHttpClientFactory`, a per-attempt timeout, a retry budget and a circuit breaker per carrier | [Ch 5](#net-http-resilience) |
| Caching | Hand-rolled Redis calls, no stampede protection | HybridCache over Azure Managed Redis, output caching for public tracking pages | [Ch 5](#net-http-resilience) |
| Identity and configuration | A leftover service principal, secrets in app settings | `ManagedIdentityCredential` in Azure, developer credentials locally, Key Vault and App Configuration read once at start-up | [Ch 6](#net-azure-sdk-identity) |
| Images and start-up | About 900 MB, about 40 s to first request | Chiseled runtime images; ReadyToRun on the hot APIs; Native AOT for two small workers | [Ch 7](#net-hosting-aot) |
| Local development | Three days and a wiki page | One Aspire app host; the new hire's first run takes under an hour | [Ch 8](#net-aspire) |
| Delivery | YAML, classic releases and manual hotfixes | One multi-stage YAML template; environments with approvals and checks; workload identity federation; Managed DevOps Pools | [Ch 9](#net-azure-devops) |
| Testing | 2,000 mocked unit tests | A pyramid with integration tests on real SQL and Redis in containers, contract tests with carriers, and a load-test gate | [Ch 10](#net-testing) |

### The numbers that changed

All illustrative, and all the kind of change a fortnight of focus plus a January can produce.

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

Almost every argument in week one was a confusion about which part of a service owns what. This is the model the chapters build on:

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

Read it from the top. A **service** runs in a **host**, which pipes every request through **middleware** and builds a **DI container**. Each **registration** in that container has a **lifetime**: singleton, scoped or transient. A `DbContext` should be scoped. An `HttpClient` should come from a factory. An Azure SDK client should usually be a singleton, and it authenticates with one **credential**. The service ships through one **pipeline** into **environments** that carry approvals and checks. Week one broke at least one link in every row of that diagram.

### Your first local run, before and after

The cleanest test of a platform's developer experience is the first day of the next new hire. Here's yours, and theirs in January:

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

> **Mini-challenge:** At 12:10 on day one, `tracking-api` was handling about 1,100 lookups a second (4 million an hour) with a p99 of 14 seconds. Using Little's Law, roughly how many requests were in flight across the fleet if the *average* latency was about 6 seconds? And why didn't scaling from 12 to 30 replicas fix it?

<details><summary>Answer</summary>

Little's Law says the number in the system equals the arrival rate times the average time in the system: 1,100 × 6 ≈ 6,600 requests in flight, a little over 200 per replica at 30 replicas. Scaling out didn't help because the bottleneck wasn't the number of replicas. Each replica's thread pool was starving: requests blocked threads, and the continuations that would release them were queued behind the very requests waiting on them. Adding replicas added more pools that starved the same way, and each new replica took about 40 seconds to start on a 900 MB image before it could even begin to starve. The fix was to stop blocking, not to add capacity. [Chapter 2](#net-async-memory) does this arithmetic with the thread-pool counters, and the Observability track derives Little's Law for any pool in [Observability Ch 1 · Formula: Little's Law for any pool](#sre-pillars/h-formula-little-s-law-for-any-pool).

</details>

## The 5-step loop

Every chapter is taught with the same steps, in the same order:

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
| **1 · The incident** | The story section that opens each chapter | Why would anyone need this? | A ParcelPath incident with timestamps, numbers and the people involved |
| **2 · Under the hood** | How it works under the hood | What does the runtime, the framework or the platform actually do? | An analogy first, then sequence and flow diagrams of the real mechanism: the thread pool, the DI container, the EF Core query pipeline, the credential chain |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and how does it fail? | The traps that catch senior engineers, and one rule for choosing |
| **4 · Practical** | Templates, code and commands | What can I paste into my own work on Monday? | Checklists, analyzer settings, `dotnet` CLI commands, Dockerfiles, YAML templates |
| **5 · Implementation** | Azure and code implementation | How do I build it on Azure? | C# 14 on .NET 10, the Azure SDK, Bicep, Azure Pipelines YAML and `az` CLI |

Every chapter then closes with war stories, an interview corner, key takeaways and sources.

Step 3 is where this track earns its keep. Most .NET guides show you how an API works. Design reviews and senior interviews are decided by when you *shouldn't* use it: the `ValueTask` you awaited twice, the split query that tore a total, the retry that tripled a carrier's load, the Native AOT build that returned empty JSON.

You'll meet these callouts throughout:

> 🔗 **Deep dive:** The topic is covered in depth on another track. This track explains how it fits a .NET service, then links to the exact section.

> **Aha!** The moment an idea clicks.

> **Watch out!** A trap that catches experienced teams.

> **Interview tip:** How to say it in a senior or principal .NET interview, and what the interviewer is really testing.

> **Try this yourself:** A small exercise for your own machine or subscription.

> **Mini-challenge:** A design or arithmetic question, with the answer folded underneath.

> **War story:** A short incident and what it taught.

The ParcelPath incidents are illustrative. They're the kinds of failure that happen on real .NET systems, told through one company. The runtime, frameworks, packages and Azure services are real, and they move. As of December 2026: .NET 10 is the current LTS and .NET 11 the current STS; C# 14 ships with .NET 10 and C# 15 with .NET 11; Aspire has dropped the ".NET" from its name and runs its own release train, with its documentation at aspire.dev; the Azure Functions in-process model is out of support; and Azure Cache for Redis is retiring in favour of Azure Managed Redis. Code in this track targets .NET 10 and C# 14 unless a chapter says otherwise. Check the current docs before you build.

> **Interview tip:** When an interviewer asks "which .NET version would you use for a new service?", don't just name one. Say which support track it's on, when it leaves support, what that means for your upgrade cadence across forty services, and what would make you choose differently. The version is the least interesting part of the answer.

## The cross-link map

This track has one rule above all others: **teach .NET once, here, and link to the ideas where they live.** When a chapter touches something another track already teaches, it does three things:

1. It recaps the idea in one or two sentences.
2. It teaches the .NET and Azure SDK specifics that only this track covers.
3. It adds a callout linking to the exact section, like this:

> 🔗 **Deep dive:** What a managed identity is and how it gets a token without a secret is in [Security Ch 4 · What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is). [Chapter 6](#net-azure-sdk-identity) covers what your .NET code does with one.

Here's which tracks feed which parts of this one:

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

The tables below list every topic this track links out to, the exact sections, and what this track teaches instead. If you've read the linked section, skip to the right-hand column in the chapter.

### Production debugging: the Solution Architect encyclopedia

| Topic | Where the deep answer lives | What this track teaches |
|---|---|---|
| **Thread-pool starvation and sync-over-async** | [Q401 · Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool); [Q402 · Lazy token fetch stalls new App Service instances](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances); [Q407 · Task.Run and 2,000 threads for a sync MES port](#sa-m09/h-q407-task-run-and-2-000-threads-for-a-sync-mes-port) | How the pool injects threads, the counters that show starvation, and the analyzer rules that stop it at build time ([Ch 2](#net-async-memory)) |
| **Cancellation and `ValueTask` traps** | [Q409 · Flowing cancellation through a supplier fan-out](#sa-m09/h-q409-flowing-cancellation-through-a-supplier-fan-out); [Q410 · WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call); [Q412 · Reviewing a blanket Task to ValueTask SDK switch](#sa-m09/h-q412-reviewing-a-blanket-task-to-valuetask-sdk-switch) | When `ValueTask` pays, the one-await rule, and passing `CancellationToken` from the request to every call ([Ch 2](#net-async-memory)) |
| **GC modes and container memory** | [Q426 · Disabling DATAS sizes the GC to the node](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node); [Q428 · OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap); [Q435 · Two-vCPU or eight-vCPU pods for a .NET API](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api) | Server GC, DATAS and container limits for ParcelPath's replica sizes ([Ch 2](#net-async-memory)) |
| **Pooled buffers and hosted services** | [Q436 · Rented buffers leak contract text between tenants](#sa-m09/h-q436-rented-buffers-leak-contract-text-between-tenants); [Q447 · Cache warm-up no longer blocks start-up in .NET 10](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10); [Q449 · Captive scoped tariff rules in a hosted service](#sa-m09/h-q449-captive-scoped-tariff-rules-in-a-hosted-service) | `ArrayPool<T>` hygiene, `BackgroundService` start-up and captive dependencies in workers ([Ch 2](#net-async-memory), [Ch 3](#net-aspnetcore)) |
| **Captive `DbContext` and pooled contexts** | [Q463 · Singleton rules cache captures a DbContext](#sa-m10/h-q463-singleton-rules-cache-captures-a-dbcontext); [Q464 · Pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant) | DI lifetimes, scope validation and the retailer data leak ([Ch 3](#net-aspnetcore)) |
| **EF Core query shape** | [Q451 · Lazy-loading proxies turn a statement into 900 queries](#sa-m10/h-q451-lazy-loading-proxies-turn-a-statement-into-900-queries); [Q452 · Five Includes and a cartesian explosion](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion); [Q453 · Split queries tear order totals during an on-sale](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale); [Q456 · Compiled queries for six hot search queries](#sa-m10/h-q456-compiled-queries-for-six-hot-search-queries) | Projections, split vs single queries, compiled queries and bulk updates on the tracking page ([Ch 4](#net-efcore)) |
| **Migrations at start-up** | [Q473 · Start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas) | Migration bundles and idempotent scripts as a pipeline stage, never in `Program.cs` ([Ch 4](#net-efcore)) |
| **`HttpClient` and sockets** | [Q465 · HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks); [Q466 · Static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary); [Q987 · SNAT exhaustion despite IHttpClientFactory](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory) | `IHttpClientFactory`, handler lifetimes and connection limits for carrier calls ([Ch 5](#net-http-resilience)) |
| **HybridCache stampedes** | [Q518 · HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod); [Q517 · Homepage stampede on a 1.8-second rebuild](#sa-m11/h-q517-homepage-stampede-on-a-1-8-second-rebuild) | HybridCache configuration and output caching for public tracking pages ([Ch 5](#net-http-resilience)) |
| **Native AOT in practice** | [Q479 · Native AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed); [Q480 · Native AOT as a mandate versus service by service](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service) | Trimming warnings, source-generated JSON and choosing AOT service by service ([Ch 7](#net-hosting-aot)) |
| **Isolated worker cold starts** | [Q23 · Isolated worker cold start regression](#sa-m01/h-q23-isolated-worker-cold-start-regression) | Moving `label-print` off the in-process model ([Ch 7](#net-hosting-aot)) |
| **Dumps, hangs and logging stalls** | [Q974 · Crash dump from .NET 10 pods restarting on AKS](#sa-m20/h-q974-crash-dump-from-net-10-pods-restarting-on-aks); [Q976 · Weekly hang with an empty sync-block table](#sa-m20/h-q976-weekly-hang-with-an-empty-sync-block-table); [Q977 · dumpasync and the 100-second reservations hang](#sa-m20/h-q977-dumpasync-and-the-100-second-reservations-hang); [Q984 · Threads blocked on console logging after a log agent swap](#sa-m20/h-q984-threads-blocked-on-console-logging-after-a-log-agent-swap) | The first-five-minutes toolkit for a .NET replica: `dotnet-counters`, `dotnet-trace`, `dotnet-dump` and what each can prove ([Ch 2](#net-async-memory), [cheat sheet](#net-cheatsheet)) |

### Security and identity

| Topic | Where the concept lives | What this track teaches |
|---|---|---|
| **Managed identities** | [Security Ch 4 · What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is); [Security Ch 4 · App Service, Functions and Container Apps: the identity endpoint](#sec-managed-identity/h-app-service-functions-and-container-apps-the-identity-endpoint) | Which `TokenCredential` to construct in which environment, and how to make the chain fail fast ([Ch 6](#net-azure-sdk-identity)) |
| **`DefaultAzureCredential` in production** | [Security Ch 4 · DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential); [Security Ch 4 · Tokens are cached: what that means for role changes](#sec-managed-identity/h-tokens-are-cached-what-that-means-for-role-changes) | ParcelPath's 40-second start-up, Azure SDK client lifetimes and the start-up budget ([Ch 6](#net-azure-sdk-identity)) |
| **Passwordless data access** | [Security Ch 4 · Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings); [Security Ch 4 · C#: one credential, every data service](#sec-managed-identity/h-1-c-one-credential-every-data-service) | `SqlClient`, Service Bus and Redis clients with Entra auth in a real ASP.NET Core host ([Ch 6](#net-azure-sdk-identity)) |
| **Key Vault** | [Security Ch 4 · Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist); [Solution Architect Q901 · Key Vault 429s during a checkout on-sale](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale) | Reading secrets once into configuration, refresh without throttling, and App Configuration alongside it ([Ch 6](#net-azure-sdk-identity)) |
| **JWT validation in ASP.NET Core** | [Security Ch 1 · JWT bearer validation with Microsoft.Identity.Web](#sec-tokens/h-2-jwt-bearer-validation-with-microsoft-identity-web); [Security Ch 1 · The validation order, step by step](#sec-tokens/h-the-validation-order-step-by-step) | Where authentication sits in the middleware order and what goes wrong when it moves ([Ch 3](#net-aspnetcore)) |
| **Service-to-service flows** | [Security Ch 2 · Client credentials: when there's no user](#sec-oauth-flows/h-client-credentials-when-there-s-no-user); [Security Ch 2 · On-Behalf-Of: APIs calling APIs for a user](#sec-oauth-flows/h-on-behalf-of-apis-calling-apis-for-a-user) | Typed clients that attach tokens through a delegating handler ([Ch 5](#net-http-resilience)) |
| **Workload identity federation** | [Security Ch 4 · Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else); [Azure Infrastructure Ch 6 · Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) | Azure DevOps service connections with federation, and the issuer change you must plan for ([Ch 9](#net-azure-devops)) |
| **Supply chain and build isolation** | [Security Ch 9 · The secure SDLC gates](#sec-devsecops/h-the-secure-sdlc-gates-and-what-each-one-actually-catches); [Security Ch 9 · Build isolation](#sec-devsecops/h-build-isolation-the-control-that-would-have-made-monday-boring); [Security Ch 9 · npm and NuGet configuration](#sec-devsecops/h-3-npm-and-nuget-configuration) | NuGet lock files, package source mapping and Managed DevOps Pools in ParcelPath's pipeline template ([Ch 9](#net-azure-devops)) |

### Observability and SRE

| Topic | Where it lives | What this track teaches |
|---|---|---|
| **OpenTelemetry in .NET** | [Observability Ch 2 · The pipeline in one picture](#sre-otel/h-the-pipeline-in-one-picture); [Observability Ch 2 · Getting it into Azure: the distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp); [Observability Ch 2 · .NET: payments-svc on the OpenTelemetry SDK](#sre-otel/h-1-net-payments-svc-on-the-opentelemetry-sdk-with-a-migration-propagator) | Where telemetry is wired in a service-defaults project, so every ParcelPath service gets it once ([Ch 8](#net-aspire)) |
| **Azure Monitor and its cost** | [Observability Ch 6 · Application Insights is a lens on a workspace](#sre-azure-monitor/h-application-insights-is-a-lens-on-a-workspace); [Observability Ch 6 · Sampling: in the SDK or in the Collector](#sre-azure-monitor/h-sampling-in-the-sdk-or-in-the-collector) | Logging levels, `LoggerMessage` source generation and what a .NET service should emit at all ([Ch 3](#net-aspnetcore)) |
| **KQL and percentiles** | [Observability Ch 7 · Averages hide, percentiles show](#sre-kql/h-averages-hide-percentiles-show); [Observability Ch 7 · The forensics funnel](#sre-kql/h-the-forensics-funnel) | Reading a `tracking-api` dependency breakdown when the p99 climbs ([Ch 2](#net-async-memory), [Ch 4](#net-efcore)) |
| **SLOs and the p99 target** | [Observability Ch 4 · The latency SLI is a threshold, not an average](#sre-slos/h-the-latency-sli-is-a-threshold-not-an-average); [Observability Ch 4 · .NET: put the SLO threshold on a bucket boundary](#sre-slos/h-1-net-put-the-slo-threshold-on-a-bucket-boundary) | The 300 ms target as a load-test pass condition in the pipeline ([Ch 10](#net-testing)) |
| **The Aspire dashboard, first pass** | [Services Ch 4 · Step 10: Aspire dashboard for local development](#services-observability/h-step-10-aspire-dashboard-for-local-development) | The whole Aspire app host, integrations and deployment, not just the dashboard ([Ch 8](#net-aspire)) |

### Resilience and caching patterns

| Topic | Where the pattern lives | What this track teaches |
|---|---|---|
| **Timeouts, retries, circuit breakers and bulkheads** | [Architecture Patterns Ch 7 · How the patterns stack together](#arch-resilience/h-how-the-patterns-stack-together); [Design Patterns Ch 9 · Pattern: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter); [Design Patterns Ch 9 · Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker); [Design Patterns Ch 9 · Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) | The standard resilience handler's defaults, what each strategy really does in `Microsoft.Extensions.Http.Resilience`, and the order they run in ([Ch 5](#net-http-resilience)) |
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
| **CPU limits and throttling** | [Kubernetes Ch 3 · CFS throttling: why a CPU limit hurts when the node is idle](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle) | Why a starving thread pool and a throttled CPU look different in the counters ([Ch 2](#net-async-memory)) |
| **Container Apps vs AKS** | [Kubernetes Ch 11 · The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook); [Kubernetes Ch 11 · What an ACA environment is made of](#k8s-aks-vs-aca/h-what-an-aca-environment-is-made-of) | The .NET view: App Service vs Container Apps vs Functions isolated worker vs AKS for each ParcelPath service ([Ch 7](#net-hosting-aot)) |
| **Choosing compute** | [Services Ch 8 · The decision tree](#services-compute/h-the-decision-tree); [Azure Services Ch 1 · Azure Functions](#azs-compute/h-azure-functions) | Where `label-print` and the two App Service APIs end up, and why ([Ch 7](#net-hosting-aot)) |
| **Deployment strategies** | [Services Ch 9 · Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green); [Services Ch 9 · Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting); [Services Ch 9 · Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code) | Container Apps revisions and traffic weights driven from an Azure DevOps stage, and the delivery-window flag ([Ch 9](#net-azure-devops)) |
| **Infrastructure as code** | [Azure Infrastructure Ch 6 · Bicep: a better pen for ARM](#az-iac/h-bicep-a-better-pen-for-arm); [Azure Infrastructure Ch 6 · Azure Pipelines: Bicep with what-if and a Deployment Stack](#az-iac/h-azure-pipelines-bicep-with-what-if-and-a-deployment-stack) | Application pipelines that consume the platform's Bicep, not rewrite it ([Ch 9](#net-azure-devops)) |
| **App Configuration and feature flags** | [Azure Services Ch 7 · Azure App Configuration](#azs-observability-devops/h-azure-app-configuration); [Design Patterns interview · Q54 Governing configuration and flags across forty services](#dp-interview-principal/h-q54-how-do-you-govern-external-configuration-and-feature-flags-across-forty-services) | The .NET configuration provider, refresh and `IOptionsMonitor<T>` ([Ch 6](#net-azure-sdk-identity)) |
| **Azure DevOps or GitHub Actions** | [Azure Services Ch 7 · Azure DevOps vs GitHub Actions](#azs-observability-devops/h-azure-devops-vs-github-actions) | Why ParcelPath stays on Azure DevOps for now, and how to build pipelines there properly ([Ch 9](#net-azure-devops)) |
| **Testing asynchronous systems** | [Services Ch 6 · Testing asynchronous systems](#services-messaging/h-testing-asynchronous-systems); [Messaging Ch 10 · Testing a system you can't see](#messaging-schemas/h-testing-a-system-you-can-t-see) | Integration tests for the worker services with Testcontainers ([Ch 10](#net-testing)) |

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The ParcelPath story and cross-link map](#net-story) | The premise, cast, crisis map, estate and every link out of this track (you are here) |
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

And the plan, the way Tushar tracked it on the team board:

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

Start from what you need this month:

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
| **Upgrading to .NET 10 this sprint** | This page → [1](#net-modern-dotnet) → [7](#net-hosting-aot) → [9](#net-azure-devops) → [10](#net-testing) → [cheat sheet](#net-cheatsheet) | Chapter 1 gives you the plan and the breaking changes to look for; 7 covers images, hosts and the Functions isolated worker; 9 and 10 make the upgrade safe to ship in waves |
| **Fixing a slow .NET service** | [2](#net-async-memory) → [4](#net-efcore) → [5](#net-http-resilience) → [3](#net-aspnetcore) → the diagnostics half of the [cheat sheet](#net-cheatsheet) | Most p99 problems are waiting, not working: on the thread pool, the database or another service. These chapters go in the order ParcelPath found them |
| **Moving services to Azure** | [6](#net-azure-sdk-identity) → [7](#net-hosting-aot) → [8](#net-aspire) → [9](#net-azure-devops) → [5](#net-http-resilience) | Identity and configuration first, because they decide your start-up time and your secrets; then where it runs, how developers run it locally, and how it ships |
| **Preparing for a senior .NET interview** | [Cheat sheet](#net-cheatsheet) → [Tier 1](#net-interview-tier1) → [Tier 2](#net-interview-tier2) → [Tier 3](#net-interview-tier3), dipping into chapters when an answer feels thin | Interviewers probe the pairs people confuse: `Task` vs `ValueTask`, scoped vs singleton, split vs single query, retry vs timeout, `DefaultAzureCredential` vs `ManagedIdentityCredential`, ReadyToRun vs Native AOT |
| **New to leading a .NET estate** | This page → [1](#net-modern-dotnet) → [9](#net-azure-devops) → [10](#net-testing) → [Tier 3](#net-interview-tier3) → then the chapters behind each Tier 3 answer | Your job is the system that lets forty services stay current, ship safely and fail loudly in test. Start with lifecycle, pipelines and gates, then go deep where your estate hurts |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's version and hosting tables | Explain the day-one stall: why CPU fell while latency rose, and the one counter that names it |
| 2 | Chapter 1 | Defend LTS vs STS for forty services; explain what C# 14 extension members and the `field` keyword change in real code |
| 3 | Chapter 2 | Draw the thread pool under sync-over-async from memory; say when `ValueTask` is worth it and when it's a bug |
| 4 | Chapters 3 and 4 | Explain captive dependencies and scope validation; rewrite an N+1 as one projected query |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 5 and 6 | Explain why a retry without a timeout per attempt makes things worse; choose a credential for laptop, pipeline and production |
| 7 | Chapters 7 and 8 | Choose between App Service, Container Apps, Functions and AKS for three ParcelPath services; say what Aspire is not |
| 8 | Tier 2 bank | Three minutes per answer, trade-offs first |
| 9 | Chapters 9 and 10 | Design the pipeline that would have stopped Wednesday's hotfix; design the test pyramid that would have caught Tuesday's change |
| 10 | Tier 3 bank | One full scenario: forty services, two weeks to peak and eleven out of support, presented as if to Shirish |

> **Try this yourself:** Create a minimal API with one endpoint that calls `Task.Delay(200).GetAwaiter().GetResult()`, run it in a container limited to two CPUs, and load it with a few hundred concurrent requests. Watch `dotnet-counters monitor` for the thread-pool queue length and thread count, then change the endpoint to `await Task.Delay(200)` and run the same load. Day one at ParcelPath, on your laptop, in fifteen minutes.

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **LTS and STS** | Long-term support and standard-term support releases. Both now get 24 months or more; even-numbered releases are LTS with 36 months | [Ch 1](#net-modern-dotnet) |
| **Target framework moniker (TFM)** | The `net10.0` style string that says which .NET a project builds for | [Ch 1](#net-modern-dotnet) |
| **Extension members** | C# 14's extension blocks, which add extension properties and static members as well as methods | [Ch 1](#net-modern-dotnet) |
| **Thread pool** | The shared set of worker threads that runs your request code and async continuations | [Ch 2](#net-async-memory) |
| **Thread-pool starvation** | Work queued for the pool waits because every thread is blocked; latency climbs while CPU falls | [Ch 2](#net-async-memory) |
| **Sync-over-async** | Blocking a thread on an async operation with `.Result`, `.Wait()` or `.GetAwaiter().GetResult()` | [Ch 2](#net-async-memory) |
| **`ValueTask`** | A return type that avoids an allocation when a result is often ready at once; await it exactly once | [Ch 2](#net-async-memory) |
| **`CancellationToken`** | The signal that tells work to stop, flowing from the request to every call it makes | [Ch 2](#net-async-memory) |
| **`Span<T>`** | A view over contiguous memory without copying, which lives only on the stack | [Ch 2](#net-async-memory) |
| **Server GC and DATAS** | The garbage collector mode for server workloads, and its dynamic heap-count adaptation | [Ch 2](#net-async-memory) |
| **Minimal API** | Endpoints declared as lambdas or methods on the app, without controllers | [Ch 3](#net-aspnetcore) |
| **Middleware** | Components that each handle a request and pass it on, in the order you register them | [Ch 3](#net-aspnetcore) |
| **DI lifetimes** | Singleton (one per app), scoped (one per request) and transient (one per resolution) | [Ch 3](#net-aspnetcore) |
| **Captive dependency** | A shorter-lived service held by a longer-lived one, such as a scoped `DbContext` inside a singleton | [Ch 3](#net-aspnetcore) |
| **Problem details** | The standard JSON error shape for HTTP APIs, produced by ASP.NET Core's problem details service | [Ch 3](#net-aspnetcore) |
| **N+1 queries** | One query for a list, then one more per item; 120 queries for one tracking page | [Ch 4](#net-efcore) |
| **Cartesian explosion** | Several collection `Include`s in one query multiplying rows; fixed by projection or split queries | [Ch 4](#net-efcore) |
| **Split query** | EF Core loading related collections in separate SQL statements instead of one join | [Ch 4](#net-efcore) |
| **Compiled query** | A LINQ query translated once and reused, skipping translation on every call | [Ch 4](#net-efcore) |
| **Concurrency token** | A column EF Core checks on update so two writers can't silently overwrite each other | [Ch 4](#net-efcore) |
| **Migration bundle** | A self-contained executable that applies EF Core migrations, run as a pipeline step | [Ch 4](#net-efcore) |
| **`IHttpClientFactory`** | The factory that pools and rotates `HttpClient` handlers so you don't exhaust sockets or pin stale DNS | [Ch 5](#net-http-resilience) |
| **Resilience pipeline** | An ordered set of strategies (timeout, retry, circuit breaker, rate limiter) around an outbound call | [Ch 5](#net-http-resilience) |
| **Retry storm** | Retries from many callers multiplying load on a dependency that is already slow | [Ch 5](#net-http-resilience) |
| **HybridCache** | .NET's two-level cache API: in-process memory plus a distributed cache, with stampede protection per process | [Ch 5](#net-http-resilience) |
| **Output caching** | Caching whole HTTP responses in the ASP.NET Core server, with tags for invalidation | [Ch 5](#net-http-resilience) |
| **`TokenCredential`** | The Azure SDK abstraction that supplies access tokens to every client | [Ch 6](#net-azure-sdk-identity) |
| **`DefaultAzureCredential`** | A chain that tries several credentials in order; convenient on laptops, risky in production | [Ch 6](#net-azure-sdk-identity) |
| **Managed identity** | An Entra identity for an Azure resource, with no secret for you to store | [Ch 6](#net-azure-sdk-identity) |
| **Azure App Configuration** | A managed store for settings and feature flags, read through a .NET configuration provider | [Ch 6](#net-azure-sdk-identity) |
| **Chiseled image** | A minimal Ubuntu-based .NET container image with no shell or package manager, running as non-root | [Ch 7](#net-hosting-aot) |
| **ReadyToRun** | Precompiled code shipped alongside IL to cut JIT work at start-up | [Ch 7](#net-hosting-aot) |
| **Trimming** | Removing unused code at publish time; required for Native AOT and a source of runtime surprises | [Ch 7](#net-hosting-aot) |
| **Native AOT** | Compiling the whole app to native code ahead of time: fast start, small memory, real restrictions | [Ch 7](#net-hosting-aot) |
| **Isolated worker model** | Azure Functions running your .NET code in its own process; the only supported model since 10 November 2026 | [Ch 7](#net-hosting-aot) |
| **Aspire app host** | A C# project that describes your services and their dependencies, and runs them together locally | [Ch 8](#net-aspire) |
| **Service defaults** | A shared project that gives every service the same telemetry, health checks and resilience setup | [Ch 8](#net-aspire) |
| **`azd`** | The Azure Developer CLI, which can provision and deploy an Aspire app to Azure | [Ch 8](#net-aspire) |
| **Multi-stage YAML pipeline** | An Azure Pipelines definition in the repository with build, test and deploy stages | [Ch 9](#net-azure-devops) |
| **Environment, approvals and checks** | An Azure DevOps target that holds the rules a deployment must pass, such as a human approval or an exclusive lock | [Ch 9](#net-azure-devops) |
| **Workload identity federation** | A service connection that trusts a short-lived token from the pipeline instead of a stored secret | [Ch 9](#net-azure-devops) |
| **Managed DevOps Pools** | Microsoft-managed build agents in your own subscription, by default a fresh agent for every job | [Ch 9](#net-azure-devops) |
| **`WebApplicationFactory`** | A test host that runs your real ASP.NET Core app in memory for integration tests | [Ch 10](#net-testing) |
| **Testcontainers** | A library that starts real dependencies such as SQL Server or Redis in containers for a test run | [Ch 10](#net-testing) |
| **Microsoft.Testing.Platform** | The newer, lightweight test runner platform that xUnit v3 and MSTest can run on | [Ch 10](#net-testing) |
| **Quality gate** | A pipeline check that must pass before a stage can run: tests, coverage, a load-test threshold | [Ch 10](#net-testing) |

## A promise before you begin

This track won't tell you that async is good and blocking is bad and leave it there. It'll show you exactly which thread waits, which counter proves it, which analyzer catches it, and which test would have failed.

It also won't pretend ParcelPath gets everything right. The first fix for the slow tracking page adds a cache and causes a stampede on the first cold morning. The first resilience pipeline retries a booking call that wasn't idempotent. The first Native AOT build returns empty JSON for one endpoint that every unit test said was fine. That's what running forty services looks like from the inside.

The goal isn't to memorise every API in .NET 10. It's to look at any .NET service and ask: where can it wait, what does it hold, how does it prove who it is, how fast does it start, how does it reach production, and what would have to be true for a test to fail before a retailer notices?

Back to 12:10 on day one. A p99 of 14 seconds, a CPU graph at 18% and eleven days to peak. Let's start with what's new, and then with why the threads stopped.

**Next:** [Ch 1 · What's new in .NET 10 and C# 14](#net-modern-dotnet)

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
