---
title: Interview · Tier 3, principal scenarios on .NET at scale
track: .NET & Azure
date: 2026-12-12
summary: Eighteen principal-level .NET scenarios, from upgrading 40 services across LTS versions without a freeze, a platform golden path and modular monolith versus microservices to multi-tenant EF Core isolation, hosting per workload, Native AOT, cost and performance budgets, observability standards, NuGet supply chain, Azure DevOps governance, peak readiness and a blameless review, each with a ParcelPath answer, red flags and follow-ups.
---

## In short

This is part 3 of the .NET & Azure interview bank: **Q39–Q56, the principal scenarios**. Tier 1 asked whether you know C#, async, ASP.NET Core and EF Core. Tier 2 asked whether you can make one service fast, resilient, passwordless and safely shipped. Tier 3 asks the question a CTO asks before handing you 40 services: **can you change a whole .NET estate, safely, while the business keeps running?**

Every full answer uses **ParcelPath**, the UK parcel-tracking and delivery-booking platform you joined as principal engineer on Tuesday 1 December 2026. About 40 .NET services (37 on Azure Container Apps, mostly ASP.NET Core APIs, two older APIs on App Service), Azure SQL Database, Service Bus, Azure Cache for Redis moving to Azure Managed Redis, a label-printing Azure Functions app (`label-print`) and Azure DevOps for code and pipelines. Peak week starts on Tuesday 15 December 2026, when retailers' tracking pages and mobile push drive up to **9 million tracking lookups an hour** (illustrative). The tracking API's p99 target is 300 ms; in the week-one incident it reached 14 s. Eleven services were still on .NET 8 when you arrived, and .NET 8 left support on 10 November 2026.

The questions cover:

- keeping 40 services current: an LTS upgrade with no freeze, and a version policy now that .NET 11 is out;
- the platform golden path: service defaults, templates, pipeline templates, and how to change them across 40 repos;
- architecture and data: modular monolith versus microservices, multi-tenant isolation in EF Core, and isolation tiers for big retailers;
- hosting, Native AOT, and cost and performance budgets;
- observability standards, the NuGet supply chain, Azure DevOps governance and the emergency change path;
- peak readiness, a capacity model for 9 million lookups an hour, a blameless review, and a one-page technical strategy.

> **Aha!** A Tier 2 answer is about one service. A Tier 3 answer is about **40 services and the people who own them**. "Upgrade to .NET 10" is a Tier 2 answer. "Upgrade in waves ordered by risk and blast radius, with one shared build-props change, a canary per wave, a rollback that is a redeploy of the previous image, and a scorecard that shows Shirish which services are still out of support" is a Tier 3 answer.

## How to use this tier

### How answers are scored

At principal level the interviewer assumes you know the APIs. They're scoring judgement.

| What they score | What it sounds like when you get it right |
|---|---|
| **Estate thinking** | You talk about 40 services, not one: waves, defaults, scorecards and the long tail. |
| **Reversibility** | Every step you propose can be undone, and you say how. |
| **Mechanism under the opinion** | You can drop from strategy to the exact `.csproj` property, YAML check or EF Core filter that makes it real. |
| **Cost and evidence** | You put a number on it (latency budget, unit cost, lead time) and say how you'd measure it. |
| **People and process** | You name owners, decision records and the incentive that makes teams adopt the standard willingly. |

### The answer framework

Five beats work for almost every question on this page:

```mermaid
flowchart TB
  S["1 · Situation<br/>Restate the estate, the deadline and the risk"]
  O["2 · Options<br/>Two or three real choices, with costs"]
  D["3 · Decision<br/>The choice for ParcelPath and why, today"]
  M["4 · Mechanism<br/>The defaults, templates, checks and code that make it stick"]
  E["5 · Evidence and exit<br/>How you measure it, and what would make you change course"]
  S --> O --> D --> M --> E
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#net-interview-tier1) | Q1–Q18 | C#, async, ASP.NET Core and EF Core basics |
| [Tier 2](#net-interview-tier2) | Q19–Q38 | Performance, resilience, identity and pipelines |
| **Tier 3 (this page)** | Q39–Q56 | Principal scenarios on .NET at scale |

Here's where ParcelPath's Tier 3 topics sat in your first week:

```mermaid
quadrantChart
  title ParcelPath estate risks in week one
  x-axis Slow to fix --> Quick to fix
  y-axis Low impact at peak --> High impact at peak
  quadrant-1 Do before peak
  quadrant-2 Plan now, land after peak
  quadrant-3 Backlog
  quadrant-4 Quick hygiene
  Services out of support: [0.35, 0.80]
  No pipeline governance: [0.55, 0.85]
  Thread pool starvation: [0.80, 0.95]
  Tenant data isolation: [0.30, 0.90]
  No telemetry standard: [0.60, 0.65]
  Unpinned NuGet sources: [0.75, 0.60]
  Large images and cold starts: [0.45, 0.55]
  Native AOT adoption: [0.20, 0.25]
```

Keep the [cheat sheet and .NET on Azure decision matrix](#net-cheatsheet) open. For the cast, the dates and the week-one incidents, start with [the ParcelPath story](#net-story).

> **Try this yourself:** for each question, write your own one-page answer before reading the full one: the decision, the mechanism and the evidence. Then answer the follow-ups out loud. Principal interviews are mostly follow-ups.

---

## Keeping 40 services current

### Q39. Eleven of ParcelPath's 40 services are on .NET 8, which left support on 10 November 2026, and peak starts in two weeks. How do you move the estate to a supported LTS without a big-bang upgrade or stopping feature work?

**Short answer:** Make the upgrade **boring and repeatable**, then run it in **waves** while teams keep shipping features. Centralise the target framework and package versions in shared build files, so the upgrade is a one-line change per repo. Order the waves by **exposure and risk**, put every service through its normal pipeline with a canary and a rollback (the previous revision), and track progress on a scorecard. Don't upgrade during the two weeks before peak: write a dated risk acceptance with compensating controls, prepare the tooling now, and start the waves in early January. Running unsupported code for a few more weeks is a risk you can accept on paper; a botched runtime upgrade of the tracking path in peak week is not.

**Full answer:**

**Restate the situation.** 29 services run .NET 10. Eleven run .NET 8, which gets no security patches after 10 November 2026: eight on Container Apps, the two older APIs on App Service, and `label-print`, the Functions app, which is still on the in-process model. Peak week starts on Tuesday 15 December. The worst plan is the one that got ParcelPath here: wait for a quiet period, then upgrade everything at once.

**Step 1: make the upgrade a one-line change.** Most of the work in an upgrade across 40 repos is finding every place that pins a version. Tushar Jadhav's platform team puts the target framework, language version and analyser policy in a shared `Directory.Build.props`, every package version in `Directory.Packages.props` (Central Package Management), the SDK in `global.json` and the base image tag in one pipeline template parameter.

```xml
<!-- Directory.Build.props, shared by every ParcelPath service repo -->
<Project>
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <AnalysisLevel>latest-recommended</AnalysisLevel>
  </PropertyGroup>
</Project>
```

**Step 2: order the waves by exposure and risk.** Score each of the eleven on internet exposure (an unpatched service on the tracking path is the most attractive target), traffic at peak, how much state or contract it owns (schema, messages, serialisation), and how good its integration tests are, not how many unit tests it has.

```mermaid
gantt
  title ParcelPath .NET 8 to .NET 10, illustrative
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Before peak
  Shared props, scripts and test gates :p1, 2026-12-02, 8d
  Risk acceptance and WAF rules :p2, 2026-12-04, 2d
  section Peak
  Peak watch, emergency changes only :crit, pk, 2026-12-15, 14d
  section January waves
  Wave 1 internet-facing services :w1, 2027-01-04, 7d
  Wave 2 internal APIs and workers :w2, 2027-01-11, 7d
  Wave 3 two App Service APIs :w3, 2027-01-18, 7d
  label-print to the isolated worker :fn, 2027-01-04, 10d
```

**Step 3: every service goes through the same lane.** Renovate or a script opens the branch; the pipeline builds, runs the integration tests (WebApplicationFactory and Testcontainers) and the load test for hot-path services; a new Container Apps revision takes a small share of traffic; the team compares p99, error rate, GC and thread-pool metrics against the old revision **under the same traffic**; then it's promoted. Rollback is moving traffic back to the previous revision, which still exists. Feature work carries on in the other services throughout.

**Step 4: know what bites in a .NET 8 to .NET 10 jump.** The EF Core 9 and 10 breaking-change lists, stricter NuGet audit (transitive packages are audited by default for `net10.0`, so new warnings break builds that treat warnings as errors), newer container base images, and any library without a build that runs on .NET 10. [What's new in .NET 10 and C# 14](#net-modern-dotnet) has the detail.

**Step 5: `label-print` is its own project.** Moving from the in-process model to the isolated worker is a model migration, not a version bump: different packages, a `Program.cs` start-up, different binding types and middleware. Give it its own test plan; the encyclopedia's [isolated worker cold start regression](#sa-m01/h-q23-isolated-worker-cold-start-regression) shows what to measure.

**Step 6: write down what you defer.** Eleven unsupported services through peak is a risk. Write a dated risk acceptance signed by Shirish Kamble: which services, which compensating controls (WAF rules at Azure Front Door, no new public endpoints, closer monitoring of security advisories), and the date it ends.

**What great candidates add:**
- An upgrade is also a chance to remove things: Newtonsoft.Json where System.Text.Json now does the job, hand-rolled retries replaced by `Microsoft.Extensions.Http.Resilience`.
- A scorecard per service (framework, support end date, base image age, vulnerable packages) turns "are we current?" into a query, not a meeting.
- The two App Service APIs go last because they're the hardest, not the most important; give them extra time rather than squeezing them into wave 1.

**Red flags:**
- Upgrading all eleven in one release train.
- A runtime upgrade on the tracking path in the fortnight before peak.
- Treating `label-print` as a version bump.
- No rollback plan except "fix forward".

**Follow-up:** *Sumedha Bhosle wants the .NET 8 services on the tracking path upgraded before peak because .NET 10's runtime is faster. Do you agree?*

**Answer:** Not before peak. A faster runtime on average doesn't mean faster for this service under this load, and week one's stall was thread-pool starvation from blocking calls, which no runtime upgrade fixes. Those services go first in wave 1 in January, with a load test at twice peak and a canary. Before peak, the effort goes into removing blocking calls and shrinking images, which fix measured problems.

**Follow-up:** *A library `booking-api` depends on has no .NET 10 build. What now?*

**Answer:** Check whether it needs one: a `netstandard2.0` or `net8.0` library usually runs on .NET 10. If it truly breaks, upgrade it, fork it with a minimal patch, or replace it, and record the choice in an ADR with an owner. Then add it to the dependency policy: an unmaintained dependency on a hot path should be visible before the next upgrade, not during it.

**Follow-up:** *How do you stop this happening again in 2028?*

**Answer:** Make "current" a measured property with a deadline. The scorecard shows each service's support end date; the policy says services move within a set window after a new LTS ships (illustrative: three months); Renovate opens the upgrade PRs; and the platform team upgrades the shared props and templates first, so teams inherit most of the work. Q40 covers the version policy.

---

### Q40. .NET 11 shipped on 10 November 2026 as a Standard Term Support release, with support until 14 November 2028, the same day as .NET 10. Should ParcelPath standardise on .NET 10, move to .NET 11, or allow both?

**Short answer:** Standardise on **.NET 10 LTS** for the estate, and allow .NET 11 only for a service with a specific, measured reason. Since STS moved to 24 months, .NET 11's end-of-support date equals .NET 10's, so the old "STS expires first" argument is gone. The remaining arguments are about **cost of change**: one supported target means one base image family, one set of breaking changes, one analyser baseline and one tested set of library versions. The next LTS (expected to be .NET 12, around November 2027 on the usual cadence; check the current release schedule) is the next planned estate move.

**Full answer:**

```mermaid
timeline
  title .NET support windows that matter to ParcelPath
  November 2024 : .NET 6 leaves support
  November 2025 : .NET 10 LTS released
  10 November 2026 : .NET 8 and .NET 9 leave support
                   : .NET 11 STS released
                   : Functions in-process model leaves support
  14 November 2028 : .NET 10 and .NET 11 leave support
```

**The options, with their real costs:**

| Policy | Benefit | Cost |
|---|---|---|
| LTS only (.NET 10) | One target, one base image family, one test matrix; upgrades every two years | You wait for new features until the next LTS |
| Latest always (.NET 11 now) | Newest runtime and C# features, earlier performance gains | A second upgrade wave every year for 40 services; libraries may lag |
| LTS default, STS by exception | Teams with a measured need move early | Two targets to support; needs a clear exception process |

**ParcelPath's decision:** LTS default, STS by exception. An exception needs a written reason (for example, a runtime feature that removes a measured bottleneck), an owner who commits to the next LTS move, and a platform team that agrees to publish a matching base image. Exceptions expire, so the estate converges again at the next LTS. The [Enterprise Architecture chapter on governance](#ea-governance/h-exceptions-with-an-expiry-date) has the exception template.

**Why "same end date" doesn't settle it.** The end date only tells you when you *must* move. It says nothing about the cost of moving twice. A team that moves to .NET 11 now and to .NET 12 next year has done two upgrades where an LTS team does one.

**Keep the door open to the next version anyway.** Build one or two non-critical services against the newest release in a CI job that doesn't block merges. When the next LTS ships, you already know which breaking changes affect you. One known .NET 11 change worth spotting early: server-side `SslStream` no longer downloads intermediate certificates via AIA by default, which matters to any service that terminates TLS itself with an incomplete chain (check the .NET 11 breaking-change list).

**What great candidates add:**
- The SDK and the runtime are different things. You can build `net10.0` targets with a newer SDK to get newer analysers and NuGet features; pin the SDK with `global.json` so builds are reproducible.
- Container base images have their own lifecycle and patch cadence. Rebuilding images on every patch Tuesday matters more for security than the major version.
- Library authors in the estate (shared packages) should multi-target where cheap, so services aren't blocked by a shared package.

**Red flags:**
- "Always latest, it's faster."
- "STS is risky because it's short." Not since the 24-month change; argue from change cost instead.
- No owner or expiry on exceptions.

**Follow-up:** *Prachi Naik asks why she can't use a C# 15 feature, which ships with .NET 11. What do you tell her?*

**Answer:** That it's a good question and the answer is cost, not caution: every service on a second target needs a different base image, a different test matrix and a second upgrade next year. If the feature removes a real problem, she can write a short exception request and Tushar will review it. Otherwise it arrives with the next LTS. Then show her the CI job that already builds a service against the newest release, so she can try the feature there.

**Follow-up:** *What does `global.json` protect you from?*

**Answer:** A build agent or developer machine silently using a different SDK, which changes analyser results, NuGet audit behaviour and sometimes compiler output. Pin the SDK band with `rollForward` set to allow patch updates, so builds get security fixes but not surprise feature changes.

---

## The platform golden path

### Q41. A new hire at ParcelPath needs three days to run the system locally, and every service wires up logging, health checks and HTTP resilience differently. Design a "golden path" for 40 .NET services.

**Short answer:** A golden path is the **easiest way to build a service that is also the right way**. For ParcelPath it has four layers: a **service defaults package** (OpenTelemetry, health checks, resilience defaults, problem details, configuration validation), a **`dotnet new` template** that produces a new service with those defaults, tests and a Dockerfile in minutes, **pipeline templates** that every repo `extends`, and an **Aspire app host** for local development. It's opinionated but optional: teams can step off it, but then they own what they replaced. Measure it by adoption and lead time, not by mandate.

**Full answer:**

**The crisis it resolves.** In week one it took you three days to run `tracking-api` and its six dependencies on a laptop, and every new hire before you lost the same three days. Services logged in different formats. Two had no readiness probe. One hand-rolled retries that turned a carrier API slowdown into a retry storm (see [HttpClient, resilience and caching](#net-http-resilience)).

```mermaid
flowchart TB
  subgraph local["Local development"]
    AH["Aspire app host<br/>runs services, SQL, Redis, Service Bus emulator"]
  end
  subgraph code["In every service"]
    SD["ParcelPath.ServiceDefaults<br/>telemetry, health, resilience, problem details"]
    TP["dotnet new parcelpath-api<br/>project, tests, Dockerfile"]
  end
  subgraph ship["Shipping"]
    PT["Pipeline templates<br/>build, test, scan, deploy stages"]
    ENV["Environments with checks<br/>approvals, required template"]
  end
  subgraph run["Running"]
    ACA["Azure Container Apps"]
    MON["Azure Monitor"]
  end
  TP --> SD
  AH --> SD
  SD --> PT --> ENV --> ACA
  ACA --> MON
```

**Layer 1: service defaults as a package, not a copy.** Aspire popularised the `ServiceDefaults` project. ParcelPath turns it into a versioned internal NuGet package, so a fix lands in 40 services through a version bump rather than 40 hand edits.

```csharp
// ParcelPath.ServiceDefaults — shape only, check the current Aspire and OpenTelemetry docs
public static class ParcelPathServiceDefaults
{
    public static TBuilder AddParcelPathDefaults<TBuilder>(this TBuilder builder)
        where TBuilder : IHostApplicationBuilder
    {
        builder.ConfigureParcelPathTelemetry();   // traces, metrics, logs, resource attributes (Q49)
        builder.AddParcelPathHealthChecks();      // separate live and ready endpoints
        builder.Services.AddProblemDetails();
        builder.Services.AddServiceDiscovery();
        builder.Services.ConfigureHttpClientDefaults(http =>
        {
            http.AddStandardResilienceHandler();  // timeouts, retries with jitter, circuit breaker
            http.AddServiceDiscovery();
        });
        return builder;
    }
}

// Program.cs in every service
var builder = WebApplication.CreateBuilder(args);
builder.AddParcelPathDefaults();
```

**Layer 2: a template that encodes decisions.** `dotnet new parcelpath-api` produces a minimal API project that calls `AddParcelPathDefaults`, a test project with a WebApplicationFactory smoke test and a Testcontainers SQL fixture, a chiseled-image Dockerfile, and an `azure-pipelines.yml` of about ten lines that extends the platform template. The template is versioned and tested in its own pipeline: the platform CI creates a service from it, builds it, runs it and deletes it on every change.

**Layer 3: pipeline templates.** Every repo's pipeline `extends` one platform template (Q51). Teams pass parameters (service name, test projects, whether a database migration runs) and can add steps in defined slots, but can't remove the scan or approval stages.

**Layer 4: local development with Aspire.** The app host starts the services a developer needs plus local SQL, Redis and the Service Bus emulator as containers, and opens the dashboard with traces from the first request. Three days becomes a `git clone` and one command. [Aspire for local development and deployment](#net-aspire) covers what Aspire is and isn't: it doesn't replace your production IaC or your pipeline governance.

**How you know it's working.** Track four numbers per quarter: share of services on the current defaults version, time from `dotnet new` to first production deploy, time for a new hire to run the system, and incidents caused by a missing default (no readiness probe, no timeout). The [Enterprise Architecture chapter on golden paths](#ea-tech-strategy/h-golden-paths-ankita-s-team-makes-the-standard-the-shortcut) covers the organisational side.

**What great candidates add:**
- The path is a **product** with users. Tushar's team runs it with a backlog, release notes and office hours.
- Defaults must be overridable through configuration (for example, a longer timeout for the label renderer), or teams fork the package.
- Keep the defaults package small and dependency-light. Every dependency it pulls in becomes a dependency of 40 services.

**Red flags:**
- A wiki page of "standards" with no code behind it.
- A template that is copied once and never updated (40 drifting copies).
- A shared "Common" library that grows to contain business logic, which couples every service.

**Follow-up:** *Why a package and not just the template?*

**Answer:** A template is applied once; after that every service drifts. A package keeps receiving fixes. The template's job is to start a service on the path; the package's job is to keep it there. Things that must change over time (telemetry setup, resilience defaults) belong in the package. Things that are written once (project layout, test scaffolding) belong in the template.

**Follow-up:** *Two older services run on App Service and won't move this year. Are they on the golden path?*

**Answer:** Partly, and that's fine. They can take the defaults package and the pipeline template today, which gives them telemetry, health checks and governance. They miss the Container Apps deployment stage. The scorecard shows them as "on the path, different host", not as failures.

**Follow-up:** *How opinionated should the template be about architecture inside the service?*

**Answer:** Lightly. Fix what must be consistent across services (telemetry, health, error format, security headers, pipeline). Leave internal structure (vertical slices, layers, MediatR or not) to the team, with one or two reference services as examples. The golden path is about the outside of a service; the inside belongs to the people who own it.

---

### Q42. You've released version 3 of `ParcelPath.ServiceDefaults` with a fix to telemetry sampling. How do you roll a change like that across 40 services safely, and how do you stop the golden path drifting?

**Short answer:** Treat the defaults package like any public library: **semantic versioning**, release notes, a test suite that runs it inside a real host, and a staged rollout. Let **Renovate or Dependabot** open the upgrade PR in every repo, merge first in a few canary services, watch their telemetry, then let the rest auto-merge when their pipelines pass. Measure drift with a scorecard that reads every repo's resolved package versions. Breaking changes need a migration note and a deprecation window, never a silent change.

**Full answer:**

```mermaid
sequenceDiagram
  participant P as Platform team
  participant F as Azure Artifacts feed
  participant R as Renovate
  participant C as Canary services
  participant S as Other 36 services
  participant M as Azure Monitor
  P->>F: Publish ServiceDefaults 3.0.0 with release notes
  R->>C: Open upgrade PRs in 4 canary repos
  C->>C: Pipelines build, test and deploy to canary revisions
  C->>M: Telemetry from the new version
  P->>M: Compare error rate, p99 and ingestion volume
  P->>R: Mark version as approved
  R->>S: Open upgrade PRs, auto-merge on green pipelines
  S->>M: Telemetry from the new version
  P->>P: Scorecard shows 38 of 40 on 3.0.0, chase the 2
```

**Make the package safe to change:**
- **Versioning:** patch for fixes, minor for new opt-in features, major for anything that changes behaviour a service can see. A change to sampling is a behaviour change: it changes what appears in Application Insights and what the bill is. Call it at least a minor version, with a release note that says exactly what changes.
- **Tests that host it:** the package's own pipeline spins up a sample ASP.NET Core app with `WebApplicationFactory`, calls endpoints, and asserts on the exported telemetry, the health endpoints and the resilience behaviour against a fake slow dependency.
- **Configuration switches:** every new behaviour can be turned off through configuration for one release, so a service that has a problem can opt out without a code change.

**Roll it out:**
- **Central Package Management** means one line changes in each repo's `Directory.Packages.props`, so the PR is tiny and easy to review.
- **Canary services first:** pick four that together cover the shapes you have (a high-traffic API, a Service Bus worker, an App Service app, the Functions app).
- **Auto-merge after approval:** once the canaries are healthy for an agreed period, Renovate auto-merges the rest when pipelines pass. Humans review only failures.

**Measure drift.** A nightly job lists every repo's resolved packages (from the lock file or `dotnet list package --format json`), joins them with the support status of the framework, and publishes a table: service, framework, defaults version, vulnerable packages, base image age. Shirish sees one chart; Tushar sees the list to chase.

**What great candidates add:**
- Don't release the platform package during peak week unless it fixes a peak problem. A golden path without a calendar is a risk.
- Release notes are a product surface. If a team can't tell from them whether to worry, they'll pin the old version forever.
- Avoid diamond dependencies: if the defaults package pins OpenTelemetry versions that a service also references, Central Package Management with transitive pinning keeps one version in the graph.

**Red flags:**
- Pushing a new version by editing 40 repos by hand.
- Breaking changes in a patch version.
- "We'll know it worked if nobody complains."

**Follow-up:** *One team pinned version 1 and refuses to move. What do you do?*

**Answer:** Ask why first: usually the upgrade broke something for them and nobody fixed it. If it's a real gap, fix it in the package. If it's priority, show the cost on the scorecard and set a date after which version 1 gets no fixes, agreed with their lead and with Shirish. Mandates are the last tool, not the first.

**Follow-up:** *How do you test a sampling change before it reaches 40 services?*

**Answer:** In the package's test host, assert which spans are exported for a known request mix. In the canaries, compare ingestion volume and the share of traces that still contain errors and slow requests before and after. Sampling bugs show up as missing evidence on the day you need it, so check that error traces are still kept. The [SRE chapter on Azure Monitor](#sre-azure-monitor/h-sampling-in-the-sdk-or-in-the-collector) covers where to sample.

---
## Architecture and data

### Q43. Shirish asks whether ParcelPath has too many services. Forty .NET services, eight teams. Would you move towards a modular monolith, keep microservices, or something in between?

**Short answer:** Decide per **boundary**, not for the estate. Keep a separate service where there's a real reason: different scaling (tracking lookups), different deployment cadence, a different team, or a different failure domain (label printing). Merge services that always change together, call each other synchronously on every request, or share a database: they're a **distributed monolith** paying network costs for no independence. For ParcelPath, that probably means consolidating some booking and notification services into a modular monolith with enforced module boundaries, while tracking stays separate. Make the change incrementally, with data first.

**Full answer:**

**Look at evidence, not diagrams.** Three cheap measurements tell you where the real boundaries are:

| Signal | Where to get it | What it suggests |
|---|---|---|
| Services that are always deployed together | Azure DevOps release history | One deployable unit in disguise |
| Synchronous call chains on the hot path | Distributed traces in Application Insights | Latency and failure coupling |
| Tables read or written by more than one service | SQL audit or query store, connection strings | Shared database, no real ownership |

At ParcelPath, traces showed a booking request crossing five services synchronously, three of which shared one Azure SQL database and were always deployed in the same week. That's the classic [distributed monolith](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds).

```mermaid
flowchart LR
  subgraph keep["Keep separate"]
    TR["Tracking API<br/>hot read path, own scale"]
    LB["Label printing<br/>Functions, own failure domain"]
    CG["Carrier gateway<br/>isolates slow partners"]
  end
  subgraph merge["Merge into a modular monolith"]
    BK["Booking module"]
    PR["Pricing module"]
    NT["Notification preferences module"]
  end
  TR --> SB["Service Bus"]
  BK --> SB
  SB --> LB
  BK --> CG
```

**Modular monolith done properly.** One deployable, several modules, each with its own `DbContext` and schema, its own public contract (an interface or in-process messages), and no reaching into another module's tables. Enforce it with architecture tests in CI (for example with NetArchTest or ArchUnitNET) and with internal visibility, so a boundary violation fails the build. The [Design Patterns chapter](#dp-modular-monolith-ddd/h-pattern-modular-monolith) and [Services: enforce the boundaries](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests) show the mechanics.

**Move data first.** Before merging code, give each module its own schema inside the database and remove cross-module joins. Before splitting a module out later, the same discipline makes the split a deployment change rather than a data migration.

**The trade-offs you must say out loud:**
- A modular monolith shares a process: one module's memory leak or thread-pool starvation affects all. Keep the hot, spiky path (tracking) out of it.
- One deployable means one release cadence for the merged modules. That's fine when the same team owns them; it's painful across teams. Conway's law applies.
- Fewer services means fewer pipelines, fewer container apps and fewer network hops, which cuts cost and latency.

**What great candidates add:**
- "Microservices" is not a goal. Independent deployability and team autonomy are. If you don't get those, you're only paying the costs.
- Consolidation is also a migration, with a strangler-style plan and a rollback.
- The encyclopedia answers on [a modular monolith before 30 microservices](#sa-m05/h-q229-modular-monolith-before-30-microservices) and [a central orchestrator turned distributed monolith](#sa-m05/h-q208-central-orchestrator-turned-distributed-monolith) are good practice.

**Red flags:**
- A single answer for all 40 services.
- Merging services that are owned by different teams with different release needs.
- Splitting by technical layer (an "API service" and a "data service").

**Follow-up:** *How would you merge two services without downtime?*

**Answer:** Deploy the merged service alongside the two old ones, with the old APIs exposed as routes on the new one. Move callers one by one (or shift traffic at the gateway), keep both old services running until traffic reaches zero, then delete them. Data moves first: both old services already use their own schemas in the same database, so the merged service reads the same tables.

**Follow-up:** *What would make you split a module back out later?*

**Answer:** A measured need: it needs a different scale profile, a different team owns it and its release cadence is blocking others, or its failures are hurting the rest of the process. Because the module already has its own schema and contract, the split is mostly a deployment exercise.

---

### Q44. ParcelPath's tracking data is shared across about 1,200 retailers. Design tenant data isolation in EF Core so one retailer can never see another's parcels.

**Short answer:** Choose an isolation model per data set, then enforce the tenant in **more than one layer**. For ParcelPath's shared schema: resolve the tenant from the validated token (never a header), carry it in a scoped `ITenantContext`, apply an EF Core **named query filter** for the tenant on every tenant-owned entity, and back it with **Azure SQL row-level security** using `SESSION_CONTEXT` set when each connection opens. Then test isolation explicitly, and watch the traps: singletons capturing scoped state, DbContext pooling, `IgnoreQueryFilters`, raw SQL and caches keyed without the tenant.

**Full answer:**

**The three models:**

| Model | Isolation | Cost and operations | Fits |
|---|---|---|---|
| Shared schema, `RetailerId` column | Logical, enforced by code and RLS | Cheapest; one schema to migrate | Most retailers |
| Schema per tenant | Stronger; per-schema permissions | Many schemas to migrate; EF model per schema is awkward | Rarely worth it |
| Database per tenant, elastic pool | Strong; per-database backup, restore and keys | Many databases to migrate and monitor; pool sizing | Large retailers with contracts that require it (Q45) |

**Enforcement in layers.** Any single layer will one day be bypassed by a well-meaning change. Two independent layers make a leak need two mistakes.

```mermaid
sequenceDiagram
  participant R as Retailer tracking page
  participant A as Tracking API
  participant T as Tenant context
  participant E as EF Core DbContext
  participant S as Azure SQL Database
  R->>A: GET tracking with access token
  A->>A: Validate token, read retailer claim
  A->>T: Set RetailerId for this request scope
  A->>E: Query shipments by tracking number
  E->>S: Open connection, set SESSION_CONTEXT RetailerId
  E->>S: SELECT with WHERE RetailerId filter added
  S->>S: RLS predicate also filters by SESSION_CONTEXT
  S-->>E: Only this retailer's rows
  E-->>A: Shipment
  A-->>R: Response
```

**Layer 1: EF Core named query filters.** EF Core 10 lets you name filters, so you can switch off soft-delete for an admin report without also switching off the tenant filter (before EF Core 10, `IgnoreQueryFilters()` removed both, which is exactly how tenant leaks happen).

```csharp
// Shape only — check the current EF Core 10 docs for named filter APIs
public sealed class TrackingDbContext(
    DbContextOptions<TrackingDbContext> options,
    ITenantContext tenant) : DbContext(options)
{
    private readonly ITenantContext _tenant = tenant;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Shipment>()
            .HasQueryFilter("Tenant", s => s.RetailerId == _tenant.RetailerId)
            .HasQueryFilter("SoftDelete", s => !s.IsDeleted);
    }
}

// An admin report that needs deleted rows but must stay inside the tenant:
var all = await db.Shipments.IgnoreQueryFilters(["SoftDelete"]).ToListAsync(ct);
```

The filter references a field on the context, so EF Core parameterises it per query instead of baking one tenant into the cached model.

**Layer 2: row-level security in Azure SQL.** A security policy with a predicate function compares `RetailerId` with `SESSION_CONTEXT(N'RetailerId')`. A connection interceptor sets the value whenever EF Core opens a connection.

```csharp
// Shape only — check the current SqlClient and EF Core interceptor docs
public sealed class TenantSessionInterceptor(ITenantContext tenant) : DbConnectionInterceptor
{
    public override async Task ConnectionOpenedAsync(
        DbConnection connection, ConnectionEndEventData eventData, CancellationToken ct = default)
    {
        await using var cmd = connection.CreateCommand();
        cmd.CommandText = "EXEC sp_set_session_context @key = N'RetailerId', @value = @id, @read_only = 1;";
        var p = cmd.CreateParameter();
        p.ParameterName = "@id";
        p.Value = tenant.RetailerId;
        cmd.Parameters.Add(p);
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
```

Use a database user for the application that is not the table owner, because owners and highly privileged roles can bypass RLS. Check how pooled connections reset session context in the current SQL docs, and test it.

**The traps that leak tenants in real .NET code:**
- **A scoped tenant captured by a singleton.** On Wednesday of week one, a singleton cache in `retailer-config-api` captured a scoped `DbContext` and one retailer's tracking page showed another's branding ([Ch 3](#net-aspnetcore)). The same bug on tracking data serves retailer A's data to retailer B. Turn on `ValidateScopes` and `ValidateOnBuild` in every environment.
- **DbContext pooling.** A pooled context keeps field values between uses unless you reset them; see [pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant).
- **Raw SQL and Dapper** skip EF Core filters. RLS still catches them, which is why the second layer exists.
- **Caches** keyed by tracking number alone. Every cache key for tenant data includes the tenant.
- **Background workers** have no HTTP request, so the tenant must come from the message, validated, never from ambient state such as `[ThreadStatic]` fields ([ThreadStatic tenant leaks across awaits](#sa-m09/h-q416-threadstatic-tenant-leaks-across-awaits)).

**Prove it.** Yatin's team owns an isolation test suite: seed two retailers in a Testcontainers SQL instance, call every endpoint as retailer A with retailer B's identifiers, and assert 404 every time. It runs in every pipeline.

**What great candidates add:**
- Tenant identity comes from the validated token (Microsoft Entra ID claims or your own retailer mapping), never from a header the caller controls; see [spoofed tenant header drains a rival quota](#sa-m10/h-q484-spoofed-tenant-header-drains-a-rival-quota).
- Return 404, not 403, for another tenant's resource, so you don't confirm it exists.
- Log the tenant on every span and log line, so you can answer "who saw what" after an incident.

**Red flags:**
- "We add `Where(x => x.RetailerId == id)` in every query." One forgotten line is a breach.
- Relying on RLS alone, with no application-level filter or tests.
- A tenant resolved from the URL or a header without checking it against the token.

**Follow-up:** *An engineer used `IgnoreQueryFilters()` to fix an admin report and leaked tenants in a shared endpoint. How do you prevent that class of bug?*

**Answer:** Named filters so nobody needs to drop the tenant filter, an analyser or architecture test that fails the build on unnamed `IgnoreQueryFilters()` outside an allow-listed admin assembly, RLS as the second layer, and the isolation test suite. Then a blameless review: the API made the dangerous thing the easy thing (Q55).

**Follow-up:** *What happens to EF Core migrations across many tenant databases?*

**Answer:** Run migrations as a separate pipeline step, not at application start-up ([start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)). Generate an idempotent script or a migration bundle, apply it to databases in waves with a tracking table of which database is on which version, and keep every migration backwards compatible ([expand and contract](#db-schema-migrations/h-expand-and-contract-the-four-phases)) so old and new code can run during the rollout.

---

### Q45. Devika Menon reports that ParcelPath's largest retailer wants its data in a dedicated database with its own encryption key and guaranteed capacity at peak. How do you offer that without forking the code?

**Short answer:** Offer **isolation tiers** behind one codebase. The tenant catalogue maps each retailer to a **deployment shape**: shared database, or a dedicated database in an elastic pool or on its own, optionally with a customer-managed key. The application resolves the tenant, looks up its connection target and opens a connection to the right database with the same EF Core model, filters and RLS. Capacity guarantees come from separate compute or rate-limit partitions, not from the database alone. Price and contract the tier; don't build a one-off.

**Full answer:**

```mermaid
flowchart TB
  REQ["Request with retailer token"] --> RES["Tenant resolver<br/>validated claim"]
  RES --> CAT["Tenant catalogue<br/>tier, database, key, limits"]
  CAT --> DEC{"Isolation tier"}
  DEC -->|"Standard"| SH["Shared database<br/>RetailerId filter and RLS"]
  DEC -->|"Dedicated"| DD["Dedicated database<br/>in an elastic pool"]
  DEC -->|"Dedicated plus key"| DK["Dedicated database<br/>customer-managed key"]
  SH --> SQL["Azure SQL Database"]
  DD --> SQL
  DK --> KV["Key Vault"]
```

**One code path, many targets.** The tenant catalogue (a small, cached table) stores each retailer's tier and connection target. A `DbContext` factory builds options for the right database at request time. Keep the tenant filter and RLS even in a dedicated database: they cost little, and they protect you when data is ever consolidated again.

**Watch the connection pools.** Each distinct connection string gets its own SqlClient pool (default Max Pool Size 100). Hundreds of tenant connection strings fragment pools and multiply connections; see [per-tenant connection strings fragment the pool](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool). Keep dedicated databases for the few retailers who pay for them, and share the rest.

**Capacity is more than the database.** "Guaranteed capacity at peak" for the big retailer means:
- a **rate-limit partition** of its own in the tracking API (ASP.NET Core rate limiting keyed by the validated tenant), so another retailer's burst can't consume its share;
- optionally a **dedicated Container Apps app or workload profile** for its traffic if the contract justifies it;
- a database sized and tested for its peak, not just placed in a pool where another tenant can [swamp the pool](#sa-m12/h-q551-month-end-grocery-tenant-swamps-a-260-database-pool).

**The customer-managed key** brings real operational risk: if the key is disabled or its vault is unreachable, that retailer's database becomes inaccessible. Write the runbook, agree the responsibilities in the contract, and read [tenant-held keys for 1,500 SaaS tenants](#sa-m19/h-q912-tenant-held-keys-for-1-500-saas-tenants) before you offer it.

**What great candidates add:**
- Moving a tenant between tiers is a data migration with a cut-over; design it once as a tool, because it'll happen again.
- Costs per tier must be visible (tags per dedicated resource) so Devika can price the tier honestly ([unit economics](#ea-finops/h-unit-economics-the-number-that-ends-arguments)).
- Pools versus shared schema is a well-worn trade-off; see [pools, serverless or shared schema for 1,500 HR databases](#sa-m12/h-q555-pools-serverless-or-shared-schema-for-1-500-hr-databases).

**Red flags:**
- A branch or fork of the code for one customer.
- Promising "guaranteed capacity" with nothing but a separate database.
- Offering customer-managed keys with no runbook for key loss.

**Follow-up:** *How do you migrate the retailer from the shared database to its own without downtime?*

**Answer:** Copy its rows to the new database, keep them in sync (change tracking or a dual-write through an outbox for the cut-over window), switch the catalogue entry so new requests go to the new database, verify counts and checksums, then delete its rows from the shared database after an agreed retention period. Make the catalogue switch reversible until the delete.

---

## Hosting, AOT and budgets

### Q46. ParcelPath runs ASP.NET Core APIs on Container Apps, two older apps on App Service and a label-printing Functions app. Someone proposes moving everything to AKS "for consistency". How do you choose hosting per workload?

**Short answer:** Choose per workload with a short rubric: **operational control needed, scaling shape, start-up sensitivity, platform features required and team skills**. For ParcelPath, Container Apps stays the default for HTTP APIs and Service Bus workers (KEDA-based scaling, revisions for canaries, no cluster to run). App Service stays for the two older apps until there's a reason to move. The label printer stays on Functions (isolated worker, Flex Consumption if its triggers and network needs fit) because it's event-driven and bursty. AKS only when a workload needs something the others can't give. "Consistency" is a cost you pay every day; pay it only for a benefit.

**Full answer:**

```mermaid
flowchart TB
  W["New or existing workload"] --> Q1{"Needs Kubernetes APIs,<br/>DaemonSets or a mesh?"}
  Q1 -->|"Yes"| AKS["Azure Kubernetes Service"]
  Q1 -->|"No"| Q2{"Event-driven,<br/>short and bursty?"}
  Q2 -->|"Yes"| FN["Azure Functions<br/>isolated worker"]
  Q2 -->|"No"| Q3{"Containerised HTTP API<br/>or queue worker?"}
  Q3 -->|"Yes"| ACA["Azure Container Apps"]
  Q3 -->|"No, code deploy<br/>to a managed web host"| APP["App Service"]
```

**The rubric for ParcelPath:**

| Workload | Scaling shape | Start-up sensitivity | Choice |
|---|---|---|---|
| Tracking API | Huge daily and seasonal swing, steady per second | High at scale-out | Container Apps, minimum replicas set for peak, pre-scaled before peak |
| Booking and pricing | Moderate | Medium | Container Apps |
| Service Bus workers | Queue length | Low | Container Apps jobs or apps with KEDA scale rules |
| `label-print` | Bursts per retailer batch | Medium | Functions, moving from the in-process model to the isolated worker in January |
| Two older apps | Steady | Low | App Service until a business reason to move |

**Why not AKS for everything?** AKS gives you full control and a large ecosystem, and you pay for it with cluster upgrades, node pools, ingress, policy and on-call skills. ParcelPath has one platform team. Container Apps runs on Kubernetes underneath and gives revisions, traffic splitting, Dapr and KEDA without the cluster work. The [AKS versus Container Apps decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook) covers when to graduate, and the encyclopedia's [container platform choice for a 25-service start-up](#sa-m02/h-q56-container-platform-choice-for-a-25-service-start-up) is a close match.

**Hosting choices change your .NET settings.** Container memory limits change GC heap sizing; CPU limits change thread-pool and Server GC behaviour; scale-from-zero makes start-up time visible to users ([scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost)). [Containers, Native AOT and where .NET runs](#net-hosting-aot) has the details.

**What great candidates add:**
- Standardise the **outside** (images, pipelines, telemetry, identity) rather than the host. The golden path makes three hosts feel like one.
- Use the Functions isolated worker; the in-process model left support on 10 November 2026. Check the Flex Consumption feature list for the triggers and networking you need.
- Hosting decisions belong in ADRs with an exit condition ("move to AKS when we need X").

**Red flags:**
- "Kubernetes everywhere" or "serverless everywhere" as a principle.
- Choosing hosting without looking at start-up time and scaling shape.
- Ignoring the team who will be paged.

**Follow-up:** *What would make you move the tracking API to AKS?*

**Answer:** A concrete need Container Apps can't meet, such as a node-level agent we're required to run, a service mesh feature, very specific scheduling, or a cost profile at steady high utilisation that a well-packed cluster beats. Each would go in an ADR with the operating cost of AKS stated honestly.

---

### Q47. Sumedha wants every service compiled with Native AOT to fix slow scale-out at peak. What's your AOT adoption strategy?

**Short answer:** Native AOT is a **per-service tool, not a mandate**. It gives fast start-up, lower memory and smaller images, but it requires trimming-safe code: no runtime reflection-based serialisation, limited dynamic code, and some libraries and frameworks (MVC controllers, parts of EF Core) aren't fully supported. Start with the cheaper fixes for slow scale-out (smaller chiseled images, ReadyToRun, pre-scaling before peak, removing slow start-up work), then pilot AOT on one or two small, hot, minimal-API services where start-up time matters, with AOT-specific tests in CI.

**Full answer:**

**First, find out why scale-out is slow.** In Tushar's week-one drill, starting 20 extra replicas of `tracking-api` took over four minutes. Three causes: images of about 900 MB built on the SDK image instead of the runtime image, about 40 seconds of start-up spent in a credential chain that found a leftover service principal before the managed identity ([Ch 6](#net-azure-sdk-identity)), and JIT warm-up on the first requests. Only the last one is what Native AOT fixes.

```mermaid
quadrantChart
  title Native AOT candidates at ParcelPath
  x-axis Hard to make AOT-safe --> Easy to make AOT-safe
  y-axis Start-up matters little --> Start-up matters a lot
  quadrant-1 Pilot AOT here
  quadrant-2 Fix start-up other ways first
  quadrant-3 Leave on JIT
  quadrant-4 Optional
  Tracking lookup edge API: [0.70, 0.85]
  Label printing functions: [0.35, 0.70]
  Booking modular monolith: [0.15, 0.40]
  Carrier webhook receiver: [0.80, 0.60]
  Reporting API: [0.30, 0.10]
  Notification worker: [0.65, 0.30]
```

**The order of fixes, cheapest first:**
1. **Images:** chiseled or distroless base images and a multi-stage build shrink 900 MB to a fraction; pulls get faster everywhere.
2. **Start-up work:** load secrets and configuration in parallel, use an explicit managed identity credential, and move cache warm-up behind readiness, not in front of the process start.
3. **Pre-scale before peak:** set minimum replicas for peak week so scale-out isn't on the critical path at all.
4. **ReadyToRun:** pre-compiles to native code but keeps the JIT for everything else; much less disruptive than AOT.
5. **Native AOT** for the services where start-up and memory still matter after 1–4.

**What AOT asks of the code:**

```xml
<!-- Service .csproj, shape only — check the current Native AOT docs -->
<PropertyGroup>
  <PublishAot>true</PublishAot>
  <InvariantGlobalization>true</InvariantGlobalization>
</PropertyGroup>
<!-- Shared libraries -->
<PropertyGroup>
  <IsAotCompatible>true</IsAotCompatible>
</PropertyGroup>
```

Use `WebApplication.CreateSlimBuilder`, minimal APIs, and System.Text.Json **source generation** for every type on the wire. Treat trimming and AOT analyser warnings as errors: each one is a place that may fail at run time. And run tests **against the published AOT binary**, because tests on the JIT build won't catch a serialiser that silently drops properties ([Native AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed)).

**What great candidates add:**
- The encyclopedia's [Native AOT as a mandate versus service by service](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service) is this exact question.
- AOT changes diagnostics: no JIT means different profiling, and some dynamic diagnostics don't work. Check your dump and trace tooling on an AOT build before production.
- Throughput isn't necessarily better under AOT; the JIT's dynamic optimisation can win on long-running hot loops. Measure both.

**Red flags:**
- "AOT for every service by Q1."
- Suppressing trimming warnings to get a build.
- No tests against the published binary.

**Follow-up:** *Can the label-printing Functions app use Native AOT?*

**Answer:** Check the current Azure Functions isolated worker docs before promising it; support for AOT in Functions hosting has been limited and changes over time. ReadyToRun and a lean start-up are the safe first steps for that app.

---

### Q48. How would you set and enforce cost and performance budgets across ParcelPath's .NET estate?

**Short answer:** Turn budgets into **numbers in the pipeline and in alerts**. Performance: an SLO per user journey (tracking lookup p99 300 ms), broken down into per-hop latency budgets, enforced by a load test with failure criteria in the pipeline and by burn-rate alerts in production. Cost: a **unit cost** (for example, cost per million tracking lookups), tagged per service, reviewed monthly, with anomaly alerts. Budgets need owners and an agreed response when they're breached, otherwise they're decoration.

**Full answer:**

**The latency budget.** 300 ms p99 for a tracking lookup is the user-facing promise. Split it across the hops so each team knows its share:

| Hop | Budget at p99, illustrative |
|---|---|
| Azure Front Door to the API | 30 ms |
| Tracking API code, including serialisation | 40 ms |
| Redis read on cache hit | 10 ms |
| Azure SQL on cache miss | 120 ms |
| Headroom for retries and queueing | 100 ms |

Percentiles don't add, so these are planning numbers, not maths. They're still useful: when the SQL hop starts taking 200 ms at p99, everyone can see the budget is gone before the user-facing SLO breaks.

```mermaid
flowchart LR
  PR["Pull request"] --> UT["Unit and integration tests"]
  UT --> MB["Micro-benchmarks<br/>allocation and time on hot paths"]
  MB --> LT["Azure Load Testing<br/>peak profile, failure criteria"]
  LT -->|"p99 within budget"| CAN["Canary revision"]
  LT -->|"over budget"| STOP["Fail the stage"]
  CAN --> SLO["Production SLO<br/>burn-rate alerts"]
  SLO --> COST["Monthly unit cost review"]
```

**Enforce performance in three places:**
- **Hot-path micro-benchmarks** (BenchmarkDotNet) for the tracking lookup's serialisation and mapping, tracking allocations per call. Run them nightly, not on every PR, because shared agents are noisy.
- **A load test with failure criteria** before production for services on the hot path, using Azure Load Testing with a test profile that matches peak traffic shape:

```yaml
# Azure Load Testing config, shape only — check the current docs for criteria syntax
failureCriteria:
  - p99(response_time_ms) > 300
  - percentage(error) > 1
```

- **Production SLOs with burn-rate alerts**, so a slow regression pages someone before the monthly report shows it ([the latency SLI is a threshold, not an average](#sre-slos/h-the-latency-sli-is-a-threshold-not-an-average)).

**The cost budget.** A total monthly bill tells nobody what to do. **Cost per million tracking lookups** does: it falls when caching improves and rises when a service over-provisions. Tag every resource with service and team, allocate shared costs (Log Analytics, Front Door) by an agreed key, and review the unit cost monthly with each team. Telemetry is often the surprise line; see [Application Insights bill triples after OpenTelemetry](#sa-m20/h-q959-application-insights-bill-triples-after-opentelemetry). The [FinOps chapter](#ea-finops/h-unit-economics-the-number-that-ends-arguments) and [Azure cost levers](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero) cover the mechanics.

**What great candidates add:**
- Budgets need an **error budget policy**: what happens when a service is over budget (feature work pauses for reliability work, agreed in advance).
- Cost and performance trade against each other. Pre-scaling for peak costs money; agree the trade explicitly with Shirish.
- .NET-specific cost levers: right-sizing container CPU and memory to GC behaviour ([two-vCPU or eight-vCPU pods for a .NET API](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api)), fewer allocations, and fewer replicas once thread-pool starvation is fixed.

**Red flags:**
- Average latency as the budget.
- Load tests that run for five minutes and call it peak ([five-minute load test that measured burst capacity](#sa-m14/h-q667-five-minute-load-test-that-measured-burst-capacity)).
- A cost target with no owner per service.

**Follow-up:** *Micro-benchmarks are flaky on shared build agents. Do you still gate on them?*

**Answer:** Not on every PR. Run them on a dedicated, stable agent nightly, compare against a stored baseline with a tolerance, and open a work item on a sustained regression. The pipeline gate is the load test against a realistic environment, which is noisy too but measures what users feel.

---
## Observability, supply chain and pipelines

### Q49. Write the observability standard for ParcelPath's .NET services. What's in it, and what do you refuse to allow?

**Short answer:** One standard, shipped in the service defaults package: **OpenTelemetry** for traces, metrics and logs; the **same resource attributes** on every signal (`service.name`, `service.version`, deployment environment, team); **semantic conventions** for names; W3C trace context across HTTP and Service Bus; **one** exporter path to Azure Monitor (the Azure Monitor OpenTelemetry Distro, or the Application Insights 3.x SDK, never both); a written **sampling policy**; and structured logs with no personal data. Refuse: two telemetry SDKs in one process, high-cardinality metric labels, personal data in baggage or logs, and `Information`-level logging on hot paths at peak.

**Full answer:**

```mermaid
flowchart LR
  subgraph svc["Each .NET service"]
    SD["ServiceDefaults<br/>OpenTelemetry SDK"]
    AS["ASP.NET Core, HttpClient,<br/>SqlClient, Service Bus instrumentation"]
  end
  AS --> SD
  SD -->|"OTLP or distro exporter"| COL["Sampling and<br/>filtering policy"]
  COL --> AI["Application Insights"]
  AI --> LA["Log Analytics"]
  LA --> MON["Azure Monitor<br/>alerts and workbooks"]
```

**The standard, one page:**

| Area | Rule |
|---|---|
| SDK | OpenTelemetry via ParcelPath.ServiceDefaults. Exactly one exporter path to Azure Monitor per process. |
| Identity of a signal | `service.name`, `service.version`, environment, team, region on every trace, metric and log |
| Names | OpenTelemetry semantic conventions; custom spans named `parcelpath.<area>.<operation>` |
| Propagation | W3C `traceparent` everywhere, including Service Bus application properties; baggage stripped at the edge |
| Metrics | Runtime and ASP.NET Core metrics on by default; labels from a bounded list; no tracking numbers as labels |
| Logs | Structured, through `ILogger` with source-generated `LoggerMessage`; `Warning` and above by default in production |
| Sampling | Written policy: keep all errors and slow requests where the pipeline allows it, sample the rest; metrics are never sampled |
| Privacy | No personal data (names, addresses, phone numbers) in logs, spans or baggage |

**Why "one exporter path" is a rule.** The Application Insights .NET SDK 3.x is the classic API rebuilt on OpenTelemetry. Initialising it *and* the Azure Monitor OpenTelemetry Distro in one process double-counts requests; see [SDK 3.x and the distro double every request](#sa-m20/h-q965-sdk-3-x-and-the-distro-double-every-request). Know your defaults too: the distro uses rate-limited sampling (5 traces per second by default at the time of writing; check the current docs), which is fine for a quiet service and too aggressive for an incident investigation on the tracking API.

**Why ParcelPath cares about log levels at peak.** The console logger has a bounded queue (2,500 messages by default) and blocks callers when it's full. A service logging every lookup at `Information` at 2,500 requests a second can stall request threads on logging alone; see [threads blocked on console logging](#sa-m20/h-q984-threads-blocked-on-console-logging-after-a-log-agent-swap).

Don't re-teach the SDK here: [OpenTelemetry end to end](#sre-otel) covers the API and SDK split, and [semantic conventions for 40 services](#sre-otel/h-semantic-conventions-one-vocabulary-for-40-services) covers naming.

**What great candidates add:**
- An observability standard is enforced by the defaults package and a conformance check (does every service emit the required resource attributes?), not by a document.
- .NET 10's default propagator is W3C and writes the `baggage` header; anything put in baggage leaves your system on outbound calls unless you strip it ([client email in baggage leaks to a partner](#sa-m20/h-q963-client-email-in-baggage-leaks-to-a-partner)).
- Continuous profiling is part of the standard for hot services ([continuous profiling for a .NET 10 fleet](#sa-m20/h-q966-continuous-profiling-for-a-net-10-brokerage-fleet)).

**Red flags:**
- "Each team picks its own logging library."
- Tracking numbers or retailer names as metric dimensions.
- No sampling policy, so the bill decides for you.

**Follow-up:** *A team says sampling hides the one slow request they need to debug. What do you change?*

**Answer:** Keep metrics unsampled so the SLO is accurate. For traces, move from head sampling only to a policy that also keeps errors and slow requests (tail-based sampling in an OpenTelemetry Collector if you run one), and raise the rate for the tracking API during peak week. [Head versus tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) explains the trade.

---

### Q50. A popular NuGet package was compromised last month in the news. Design a secure NuGet supply chain for ParcelPath.

**Short answer:** Control **where packages come from**, **which versions** you use and **what you know about them**. One Azure Artifacts feed with nuget.org as an upstream source, and **package source mapping** so each package ID can only come from one source. **Central Package Management** and **lock files** for reproducible restores. **NuGet Audit** set to fail on vulnerable direct and transitive packages. An **age gate** and review for new dependencies. **SBOMs** per build, signed images, and internal packages published from pipelines with short-lived credentials. And a tested runbook for "which services contain package X?"

**Full answer:**

```mermaid
flowchart LR
  NG["nuget.org"] --> UP["Upstream source"]
  UP --> FEED["Azure Artifacts feed<br/>parcelpath-packages"]
  INT["Internal packages<br/>published by pipelines"] --> FEED
  FEED -->|"source mapping<br/>and lock files"| BUILD["Pipeline restore<br/>NuGet Audit"]
  BUILD --> SBOM["SBOM and<br/>signed image"]
  SBOM --> ACR["Azure Container Registry"]
  ACR --> ACA["Azure Container Apps"]
```

**Where packages come from.** Builds restore from one Azure Artifacts feed. The feed proxies nuget.org through an upstream source and keeps a copy of everything used, so a package deleted or replaced upstream doesn't change your build. **Package source mapping** in `nuget.config` stops dependency confusion: `ParcelPath.*` may only come from the internal feed.

```xml
<!-- nuget.config, shape only — check the current NuGet docs -->
<configuration>
  <packageSources>
    <clear />
    <add key="parcelpath" value="https://pkgs.dev.azure.com/parcelpath/_packaging/parcelpath-packages/nuget/v3/index.json" />
  </packageSources>
  <packageSourceMapping>
    <packageSource key="parcelpath">
      <package pattern="ParcelPath.*" />
      <package pattern="*" />
    </packageSource>
  </packageSourceMapping>
</configuration>
```

With a single feed, mapping looks trivial; it matters the day someone adds a second source. Pair it with reserved package ID prefixes if you publish publicly.

**Which versions.** `Directory.Packages.props` holds every version; `RestorePackagesWithLockFile` plus locked-mode restore in CI (`dotnet restore --locked-mode`) means the pipeline builds exactly what was reviewed.

**What you know about them.** NuGet Audit checks packages against known advisories during restore. For projects targeting `net10.0`, it audits transitive packages by default; make the policy explicit so it doesn't depend on the target framework:

```xml
<PropertyGroup>
  <NuGetAudit>true</NuGetAudit>
  <NuGetAuditMode>all</NuGetAuditMode>
  <NuGetAuditLevel>moderate</NuGetAuditLevel>
  <WarningsAsErrors>$(WarningsAsErrors);NU1902;NU1903;NU1904</WarningsAsErrors>
</PropertyGroup>
```

Add an age gate for new versions (Renovate's minimum release age) so a just-published malicious version isn't pulled on day one, and a lightweight review for any **new** dependency. Generate an SBOM per build and keep it with the image, so "which services contain package X?" is a query, not a week of grepping ([Friday CVE across 900 images without SBOMs](#sa-m19/h-q938-friday-cve-across-900-images-without-sboms)).

**Internal packages.** Publish only from pipelines, never laptops. For anything published to nuget.org, use trusted publishing (short-lived credentials via OIDC) instead of long-lived API keys; check the current nuget.org docs for supported CI systems.

The general theory (SLSA levels, lock files, age gates, signing) is in [Secure SDLC](#sec-devsecops/h-dependencies-lockfiles-pinning-install-scripts-and-age-gates); this answer is the .NET mapping.

**What great candidates add:**
- A vulnerability gate needs an **exception path with expiry**, or it freezes releases; see [zero-criticals gate freezes releases for three weeks](#sa-m19/h-q939-zero-criticals-gate-freezes-releases-for-three-weeks).
- Build agents are part of the supply chain: fresh Managed DevOps Pools agents per job reduce cross-build contamination.
- MSBuild targets in packages run at build time; a malicious package can execute code during restore and build, which is why build isolation matters.

**Red flags:**
- Builds restoring straight from nuget.org with floating versions.
- "We run a scanner" with no SBOM and no owner for findings.
- Publishing internal packages from a developer's machine with a personal API key.

**Follow-up:** *A critical advisory lands for a transitive package on Friday afternoon of peak week. Walk me through the first hour.*

**Answer:** Query SBOMs to list affected services and whether the vulnerable code path is reachable. Pin a fixed version centrally in `Directory.Packages.props` (transitive pinning), let pipelines rebuild, and ship through the normal emergency lane (Q52) to the exposed services first. If no fix exists, apply compensating controls (WAF rule, feature off) and record a dated risk acceptance.

---

### Q51. A hotfix reached ParcelPath production through a classic release pipeline with no approval. How do you govern Azure DevOps across 40 services so that can't happen again, without slowing every team down?

**Short answer:** Make the **safe path the only path to production**, and keep it fast. Disable creation of classic build and release pipelines. Every production deployment goes through a YAML pipeline that `extends` a platform template, enforced by a **required template check** on the production **environments**, plus approvals and business-hours or exclusive-lock checks where they add value. Service connections use **workload identity federation** and are scoped to one environment's resources. Branch policies protect `main`. Turn on auditing and stream it out. Measure lead time so governance doesn't quietly become a queue.

**Full answer:**

```mermaid
flowchart TB
  DEV["Developer merges to main<br/>branch policy, review, build"] --> PIPE["Service pipeline<br/>extends platform template"]
  PIPE --> ENV{"Production environment<br/>checks"}
  ENV -->|"required template"| OK1["Pass"]
  ENV -->|"approval by service owner"| OK2["Pass"]
  ENV -->|"exclusive lock"| OK3["Pass"]
  OK1 --> DEP["Deploy stage<br/>workload identity federation"]
  OK2 --> DEP
  OK3 --> DEP
  DEP --> ACA["Azure Container Apps"]
  CLASSIC["Classic release pipeline"] -.->|"creation disabled,<br/>no production connection"| ENV
```

**The controls, and why each one:**

| Control | What it stops |
|---|---|
| Disable creation of classic build and release pipelines (organisation setting) | New pipelines outside YAML; then retire existing classic releases one by one |
| Required template check on production environments and service connections | A YAML pipeline that skips the scan or approval stages |
| Approvals on production environments | Unreviewed deployment; approvers are service owners, not a central board |
| Exclusive lock check | Two deployments racing; the default `lockBehavior` is `runLatest` (check the current docs) |
| Workload identity federation service connections | Long-lived secrets in service connections; convert ones using the Azure DevOps issuer to the Entra issuer before 1 July 2027 |
| Project-scoped job authorisation and protected resources | A pipeline in one project using another's connections |
| Branch policies on `main` | Unreviewed code reaching the pipeline at all |
| Auditing on, streamed to Log Analytics | Changes to checks and permissions going unnoticed; it is off by default with limited retention |

```yaml
# azure-pipelines.yml in a service repo — shape only
extends:
  template: templates/service.yml@platform
  parameters:
    serviceName: tracking-api
    integrationTests: tests/Tracking.IntegrationTests
    runMigrations: false
```

The platform template defines build, test, SBOM, scan, canary and production stages; the production stage deploys to an environment that has the required-template check pointing at `templates/service.yml` in the `platform` repo at a protected ref.

**Don't slow teams down.** Approvals belong to the service owner, not a weekly board. Automate evidence (test results, scan results, change record) into the pipeline run, so the approver checks a summary. Track lead time for changes per service; if governance pushes it up, fix the process. [Azure DevOps multi-stage YAML pipelines](#net-azure-devops) covers the mechanics; [guardrails versus gates](#ea-governance/h-guardrails-vs-gates) covers the philosophy.

**What great candidates add:**
- Checks belong on **resources** (environments, service connections, agent pools), not in pipeline YAML, because whoever edits the YAML can remove YAML-level steps.
- Managed DevOps Pools give a fresh agent per job by default, which closes a class of cross-build contamination ([shared build agents with Contributor everywhere](#sa-m19/h-q935-shared-build-agents-with-contributor-everywhere)).
- An evidence chain from commit to running revision is what auditors ask for ([PCI change evidence chain from Git to Azure](#sa-m19/h-q933-pci-change-evidence-chain-from-git-to-azure)).

**Red flags:**
- A central change board approving every deployment for 40 services.
- Governance implemented as a wiki page and a reminder email.
- Service connections with subscription-wide Contributor shared by every pipeline.

**Follow-up:** *Who reviews changes to the platform template itself?*

**Answer:** The platform repo has its own branch policy with required reviewers from platform and security (Harshad Vyas), and template changes are versioned with release notes like the defaults package. Because production environments trust a specific template at a protected ref, a change there is the most powerful change in the organisation, so it gets the strictest review.

---

### Q52. It's Tuesday of peak week. The tracking API needs an urgent fix, and the full pipeline takes 50 minutes. Tushar asks for a way to bypass it. What's your emergency change path?

**Short answer:** Don't build a bypass; build a **fast lane inside the same governance**. The emergency path uses the same template with a smaller, pre-agreed set of stages (build, critical tests, SBOM and scan, canary), the same identities and the same audit trail, and a named approver on call. A true break-glass (for when Azure DevOps itself is down) is a separate, rarely used, heavily logged procedure with a mandatory review afterwards. The ParcelPath incident that started this was a bypass that "worked" until it didn't.

**Full answer:**

```mermaid
stateDiagram-v2
  [*] --> Normal
  Normal --> Emergency: Sev1 or Sev2 declared by incident commander
  Emergency --> FastLane: Same template, emergency parameter
  FastLane --> Canary: Build, critical tests, scan
  Canary --> Production: On-call owner approves
  Canary --> Normal: Canary fails, roll back
  Production --> Review: Within two working days
  Review --> Normal
  Normal --> BreakGlass: Azure DevOps unavailable
  BreakGlass --> Review: Always reviewed
```

**The fast lane:**
- **Same template, different parameter.** `emergency: true` skips the long soak and the full load test but never skips the scan, the canary or the approval. Because it's inside the template, the required-template check still passes.
- **Who can trigger it:** only with an incident number from the incident record, checked by a pipeline step.
- **Pre-agreed timing:** Tushar's team measures the fast lane at well under the normal duration, illustrative 12 minutes, by running only critical tests and keeping images cached.
- **Always followed by** the full pipeline on the same commit, so the soak and load tests run afterwards.

**Break-glass, for when the platform itself is down:** a sealed procedure with a separate identity whose role assignment is time-limited and alerts Harshad's team when used, a manual checklist, and a mandatory review. Test it once a quarter; an untested break-glass doesn't work when you need it.

**The peak-week change policy** sits next to this: routine changes pause for peak week (a short, planned watch period, not a months-long freeze), so the fast lane is the only way to production, and it still goes through canaries with smaller traffic steps and no schema changes. See [tax deadline week release strategy](#sa-m19/h-q946-tax-deadline-week-release-strategy) for a similar policy.

**What great candidates add:**
- The bypass is usually requested because the normal pipeline is too slow. Fix that too: parallel stages, cached restores, test splitting.
- Use feature flags so many "urgent fixes" become configuration changes with their own audit trail.
- Make the emergency lane visible on a dashboard; frequent use is a signal of a deeper problem.

**Red flags:**
- A standing "hotfix" pipeline with production rights and no checks.
- Skipping the canary because "it's urgent".
- No review after break-glass use.

**Follow-up:** *Who approves in the fast lane at 02:00?*

**Answer:** The on-call service owner or the incident commander, named in the on-call rota, not a manager who must be woken up. The approval records the incident number. The point is a second pair of eyes and an audit trail, not a hierarchy.

---
## Peak, incidents and leadership

### Q53. It's Friday 4 December, the morning of Shirish's list. He asks you to run a peak-readiness review before 15 December. What does it cover, and what comes out of it?

**Short answer:** A peak-readiness review is a **structured, evidence-based check of each critical journey** against the expected peak, run with the service owners, not an audit by outsiders. For each journey (tracking lookup, booking, label printing, push notifications): the expected load and the evidence it's handled (a load test at peak shape), known failure modes and their mitigations (timeouts, circuit breakers, degraded modes), capacity and quotas, dependencies (carriers, Redis, SQL, Service Bus), observability and alerts, the runbooks, the on-call rota and the change policy for peak week. The output is a short list of **owned actions with dates** and a written list of **accepted risks**.

**Full answer:**

```mermaid
flowchart TB
  J["Critical journeys<br/>tracking, booking, labels, push"] --> L["Load evidence<br/>test at peak shape"]
  J --> F["Failure modes<br/>dependency by dependency"]
  J --> C["Capacity and quotas<br/>replicas, pools, throughput units"]
  J --> O["Observability<br/>SLOs, alerts, dashboards"]
  J --> R["Runbooks and rota<br/>who does what at 03:00"]
  L --> OUT["Actions with owners and dates"]
  F --> OUT
  C --> OUT
  O --> OUT
  R --> OUT
  OUT --> RISK["Accepted risks<br/>signed by Shirish"]
```

**The checklist ParcelPath used, per journey:**

| Area | Question | Evidence that counts |
|---|---|---|
| Load | Does it meet p99 300 ms at peak rate, for an hour, not five minutes? | Azure Load Testing run at peak profile, results linked |
| Dependencies | What happens when the slowest carrier API takes 10 s? | Resilience config, a fault-injection test result |
| .NET runtime | Any sync-over-async, thread-pool growth, GC pauses under load? | Thread-pool queue length and GC metrics from the load test |
| Data | Query plans stable? Connection pool headroom? | Query Store, pool usage at peak load |
| Cache | Hit ratio and behaviour when Redis is slow or flushed | Test with cache disabled for a few minutes |
| Capacity | Min replicas, scale rules, quotas, Service Bus and SQL limits | Pre-scale plan, quota checks |
| Degraded modes | What do retailers see if tracking history is slow? | Feature flag to serve last-known status from cache |
| Operations | Alerts tested, runbooks current, rota staffed, incident roles named | Fire drill result |

**Run it like a game day, not a meeting.** The strongest evidence is a rehearsal: inject latency into the carrier gateway and see whether the tracking API degrades gracefully, flush Redis in a test environment and watch SQL, kill a replica during the load test. Azure Chaos Studio and Azure Load Testing do most of this; see [game days](#sre-postmortems-chaos/h-gamedays) and [load testing](#services-scale/h-7-load-testing-with-azure-load-testing).

**What great candidates add:**
- The review is **blameless and collaborative**: teams bring their own evidence and gaps. A review that punishes gaps teaches teams to hide them.
- Prioritise by impact at peak and time to fix (the quadrant in "How to use this tier"), and say no to improvements that can't land safely before 15 December.
- Repeat the review after peak as a retrospective: which risks happened, which mitigations worked.

**Red flags:**
- "All services are green on the dashboard, so we're ready."
- A checklist with no evidence links.
- A long action list with no owners or dates.

**Follow-up:** *Two teams can't finish their load tests before peak. What do you do?*

**Answer:** Make the gap explicit and reduce exposure: pre-scale those services generously, add a degraded mode or a rate limit in front of them, put their owners on the peak rota, and record the accepted risk with Shirish. Then schedule the tests first thing in January.

---

### Q54. Show me the capacity model for 9 million tracking lookups an hour on the tracking API.

**Short answer:** Turn the business number into **requests per second, concurrency and downstream load**, then check each resource against it with measured per-replica capacity. 9 million an hour is **2,500 a second on average**; ParcelPath plans and load-tests at **twice peak**, 5,000 a second. By Little's law, at a 50 ms typical latency that's about 250 requests in flight; at 300 ms it's 1,500. With a 90% cache hit ratio (illustrative), Azure SQL sees about 500 lookups a second at twice peak. Divide by measured per-replica throughput from the load test, add zone and failure headroom, and set minimum replicas for peak. Then check the limits nobody remembers: connection pools, SNAT, Redis connections and Service Bus throughput.

**Full answer:**

```mermaid
flowchart LR
  BIZ["9 million lookups an hour"] --> RPS["2,500 a second average<br/>5,000 a second at twice peak"]
  RPS --> CON["In flight at 50 ms about 250<br/>at 300 ms about 1,500"]
  RPS --> CACHE["Redis hit ratio 90 percent<br/>illustrative"]
  CACHE --> SQLQ["About 500 SQL lookups<br/>a second at twice peak"]
  CON --> REP["Replicas from measured<br/>per-replica throughput"]
  SQLQ --> POOL["Connection pool and<br/>database capacity check"]
```

**The arithmetic, written out (all illustrative except the 9 million):**
- 9,000,000 ÷ 3,600 = **2,500 requests a second** on average across the peak hour.
- **Twice peak → 5,000 a second.** Retailer email campaigns and mobile push make traffic spiky within the hour, so ParcelPath's go decision on 9 December used a load test at twice peak. Check the factor against last year's per-minute data, not a guess.
- **Little's law**: requests in flight = arrival rate × time in system. 5,000 × 0.05 s = 250. If latency degrades to 300 ms, 5,000 × 0.3 s = 1,500 in flight. In the week-one stall, about 1,100 lookups a second at an average of several seconds meant thousands in flight, which is why scaling from 12 to 30 replicas didn't help. That's why latency problems become capacity problems: slow requests hold threads, connections and memory longer ([Little's law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn)).
- **Replicas**: if the load test shows one replica handles 250 requests a second within the p99 budget at 70% CPU, twice peak needs 20 replicas; add headroom for losing a zone and for deploys, and set minimum replicas to around 26 for peak week.
- **Database**: 10% misses at twice peak = 500 SQL lookups a second, spread over 26 replicas ≈ 19 a second each. At a 20 ms query, each replica needs fewer than one connection on average, far below SqlClient's default Max Pool Size of 100, **unless** queries slow down or a blocking call holds connections. Watch pool usage under the load test, not on paper.

**The .NET-specific limits:**
- **Thread pool:** asynchronous all the way down, or the in-flight count above becomes blocked threads and the pool grows slowly; that was the week-one incident ([sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool)).
- **Outbound connections:** `IHttpClientFactory` with pooled handlers, and enough SNAT ports for calls to carriers ([SNAT exhaustion despite IHttpClientFactory](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory)).
- **GC and memory:** container memory limits and GC mode measured at burst ([DATAS versus Server GC for burst latency](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency)).

**What great candidates add:**
- The cache hit ratio is the most sensitive number in the model: dropping from 90% to 80% doubles SQL load. Plan for a cold or flushed cache.
- Capacity models are validated by load tests and then by the first hour of real peak; update the model with what you see.
- Pre-scale rather than rely on autoscale reaction time for a known peak.

**Red flags:**
- Dividing the daily total by 86,400 and calling it peak.
- Planning for the average hour with no burst factor.
- Replica counts from CPU guesses rather than a measured per-replica throughput.

**Follow-up:** *What happens to your model if the carrier API slows from 200 ms to 5 s and the tracking API calls it inline?*

**Answer:** In-flight requests jump by more than an order of magnitude, threads and connections are held, and the API falls over even though its own code is fine. That's why carrier data comes from a cache or a background refresh, with a short timeout and a circuit breaker on the live call, and the tracking page shows last-known status when the carrier is slow ([HttpClient, resilience and caching](#net-http-resilience)).

---

### Q55. You lead the blameless review of ParcelPath's week-one incident, where a change by Prachi Naik pushed the tracking API's p99 to 14 seconds. How do you run it?

**Short answer:** Start from the rule that **the system allowed this change**, so the system is what you investigate. Build a factual timeline from telemetry and chat, interview people privately first, and ask "how did this make sense at the time?" rather than "why did you do it?". Identify **contributing factors** across code, tooling, review, testing, observability and process, not one root cause. Agree a small number of **systemic actions with owners and dates**, and protect Prachi: no names in the summary, and her perspective in the document because she's the person who knows most about what the system made easy.

**Full answer:**

**What happened, briefly** (the full timeline is on [the ParcelPath story](#net-story) page). On Tuesday 1 December, Prachi added the delivery-window enrichment Devika had promised retailers. The tracking response is built by a mapper that has always been synchronous, so she added a synchronous method to the shared `ParcelPath.Common` library and called the async carrier client inside it with `.GetAwaiter().GetResult()`. A senior engineer approved it; 31 unit tests passed against a mock that returned a completed task, so nothing ever waited. The new revision took 100% of traffic at 10:40. By 12:10, with lunchtime load, blocked threads piled up faster than the thread pool added new ones: p99 reached 14 s with CPU at 18%. Tushar moved traffic back to the previous revision at 12:31, after about 43 minutes above the SLO. [Async, threads and memory](#net-async-memory) covers the mechanism.

```mermaid
flowchart TB
  INC["Tracking p99 at 14 s"] --> C1["Synchronous mapper in a shared<br/>library made a blocking wait look normal"]
  INC --> C2["No analyser flagged<br/>sync-over-async"]
  INC --> C3["Review checklist had<br/>no async or hot-path item"]
  INC --> C4["Mocks returned completed tasks,<br/>no load test in the pipeline"]
  INC --> C5["No alert on thread-pool<br/>queue length"]
  INC --> C6["New revision took all traffic,<br/>no canary or approval"]
```

**How you run it:**
1. **Set the frame in writing** before the meeting: this review is about how our system made this outcome likely. Nobody is disciplined for an honest account. Shirish co-signs it.
2. **Build the timeline from evidence**: deploy records, traces, thread-pool metrics, alerts, chat. Note when each signal was first visible and who saw it. At ParcelPath the dashboards were green apart from latency; the thread-pool queue was only visible when Sumedha ran `dotnet-counters`.
3. **Interview one to one first**, starting with Prachi, so she can tell her story without an audience. Ask what she was trying to achieve, what she looked at, what told her it was safe.
4. **Run the meeting with a facilitator who wasn't involved**, a scribe, and the people closest to the work. Walk the timeline; collect contributing factors.
5. **Write actions that change the system**: analyser rules that make blocking on async a build warning now and an error in January (Prachi volunteered to own them); a load-test gate on the tracking API's pipeline; canary revisions and an approval check on Container Apps environments; integration tests with a carrier fake that actually waits; an alert on thread-pool queue length; and the delivery window re-shipped as an async call with a timeout, a cache and a feature flag. Each has an owner and a date.
6. **Follow through**: track actions to closure in the platform backlog and report on them monthly ([action items that actually close](#sre-postmortems-chaos/h-action-items-that-actually-close)).

**What great candidates add:**
- "Human error" is where the investigation **starts**, not where it ends ([why blame makes systems less safe](#sre-postmortems-chaos/h-why-blame-makes-systems-less-safe)).
- Look for the factors that would have caught the next person too: if a senior engineer could have made the same change through the same review, the review is the issue.
- Share the write-up widely. Other teams learn more from a candid review than from a new standard.
- The encyclopedia's [clean-up script deletes production and the request for a name](#sa-m20/h-q1000-clean-up-script-deletes-production-and-the-request-for-a-name) covers the case when leadership asks who did it.

**Red flags:**
- "Root cause: developer error. Action: more training."
- Naming Prachi in the summary or the action list.
- A long action list with no owners, or actions nobody tracks.

**Follow-up:** *A senior leader asks you privately for the name of the developer. What do you say?*

**Answer:** That the review found the system allowed a reasonable change to cause an outage, and the actions fix the system. A name doesn't reduce the risk; it makes the next person hide their mistake, which makes the next incident longer. If there were a question of deliberate misconduct, that would be a separate HR process, and nothing in this incident suggests it.

**Follow-up:** *How do you know the review worked?*

**Answer:** The actions close on time, the analyser and the thread-pool alert catch the next instance in CI or in a canary, and people keep reporting near-misses. A drop in reported near-misses after a review is a warning sign, not a success.

---

### Q56. At the end of your first month, Shirish asks for a one-page technical strategy for ParcelPath's .NET estate for the next 12 months. What's on it?

**Short answer:** A diagnosis, a few choices and the actions that follow from them, all measurable. **Diagnosis:** the estate is inconsistent (versions, defaults, pipelines), fragile at peak (sync-over-async, inline carrier calls, slow scale-out) and weakly governed (classic releases, no telemetry standard). **Choices:** one LTS target and a two-year upgrade rhythm; a golden path as a product; Container Apps as the default host; consolidation of tightly coupled services into a modular monolith; two-layer tenant isolation; governance through templates and environment checks. **Measures:** services on a supported LTS, services on current defaults, lead time for changes, change failure rate, p99 and SLO attainment at peak, and unit cost per million lookups.

**Full answer:**

```mermaid
mindmap
  root((ParcelPath .NET strategy))
    Current by default
      One LTS target
      Renovate upgrade PRs
      Scorecard per service
    Golden path
      ServiceDefaults package
      Templates and Aspire
      Pipeline templates
    Fewer, clearer services
      Modular monolith for booking
      Tracking stays separate
      Data ownership first
    Safe change
      Required template checks
      Canary per deploy
      Emergency fast lane
    Peak as a capability
      Capacity model
      Game days in autumn
      Degraded modes
    People
      Blameless reviews
      Platform as a product
      Office hours and docs
```

**The one page, in Rumelt's kernel** (diagnosis, guiding policy, coherent actions; see [Tech strategy](#ea-tech-strategy/h-strategy-is-a-set-of-choices-rumelt-s-kernel)):

| Section | ParcelPath content |
|---|---|
| Diagnosis | 11 of 40 services were out of support; three ways to log, two ways to deploy; the tracking API failed its peak SLO in week one; a hotfix reached production without approval |
| Guiding policy | Make the right way the easy way; standardise the outside of services, not the inside; change in small reversible steps |
| Q1 actions | Finish the LTS upgrade; retire classic releases; ServiceDefaults 3 on all services; tracking API carrier calls off the hot path |
| Q2 actions | Booking modular monolith, phase 1; tenant isolation tests in every pipeline; SBOMs and NuGet audit gates |
| Q3 actions | AOT pilot on one edge API; unit-cost reporting per team; Azure Managed Redis migration complete |
| Q4 actions | Peak game days in October; capacity model refreshed from load tests; next LTS readiness job in CI |
| Measures | Share of services on a supported LTS and current defaults; lead time for changes; change failure rate; peak SLO attainment; cost per million lookups |
| Not doing | Moving to AKS; a mandatory AOT programme; a central change board |

**What great candidates add:**
- A **"not doing"** list. It's the part that shows you made choices.
- Each action names an owner (Tushar for the platform, Sumedha for tracking performance, Harshad for supply chain, Yatin for quality gates, Devika for retailer isolation tiers).
- The strategy is reviewed quarterly against its measures, and changes when the evidence does.

**Red flags:**
- A list of technologies with no diagnosis.
- No measures, or measures nobody can compute today.
- A plan that needs a freeze to deliver.

**Follow-up:** *Shirish says the plan has too much platform work and not enough features. How do you respond?*

**Answer:** Show the trade in his terms: the platform work is what lets eight teams ship features faster and safer, so show lead time and change failure rate now and the target. Offer a smaller first quarter that keeps the three items with the clearest return (LTS upgrade, classic releases retired, tracking hot-path fix), and let the measures earn the rest.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| .NET 8 and .NET 9 end of support? | 10 November 2026. |
| .NET 10 end of support? | 14 November 2028 (LTS, released November 2025). |
| .NET 11? | STS, released 10 November 2026, supported to 14 November 2028. |
| STS support length now? | Two years. |
| Functions in-process model? | Support ended 10 November 2026; move to the isolated worker. |
| Where do shared target framework settings live? | `Directory.Build.props`; package versions in `Directory.Packages.props`. |
| Pin the SDK? | `global.json` with a patch roll-forward. |
| Golden path in one line? | The easiest way to build a service is also the right way. |
| Defaults: package or template? | Package for what changes over time, template for what's written once. |
| Distributed monolith signal? | Services always deployed together, synchronous chains, shared tables. |
| EF Core 10 tenant filters? | Named query filters, so `IgnoreQueryFilters(["SoftDelete"])` keeps the tenant filter. |
| Second tenant layer? | Azure SQL row-level security with `SESSION_CONTEXT`, app user not the owner. |
| Per-tenant connection strings? | Each gets its own pool; default Max Pool Size 100 per pool. |
| Default host for APIs at ParcelPath? | Azure Container Apps. |
| Native AOT? | Per service, minimal APIs, source-generated JSON, test the published binary. |
| Latency budget unit? | p99 per journey, split per hop; never the average. |
| Cost budget unit? | Cost per million tracking lookups. |
| Two telemetry SDKs in one process? | Never: Application Insights 3.x and the distro double-count. |
| Distro default sampling? | Rate-limited, 5 traces per second (check the current docs). |
| Console logger queue default? | 2,500 messages, blocking when full. |
| NuGet dependency confusion fix? | Package source mapping. |
| NuGet Audit for `net10.0`? | Transitive packages audited by default; set `NuGetAuditMode` explicitly. |
| Classic pipelines? | Disable creation at organisation level; retire existing releases. |
| Enforce the template? | Required template check on environments and service connections. |
| WIF issuer deadline? | Convert Azure DevOps-issuer connections to the Entra issuer before 1 July 2027. |
| Azure DevOps auditing? | Off by default; turn on and stream to Log Analytics. |
| 9 million an hour is? | 2,500 requests a second on average. |
| Little's law? | In flight = arrival rate × time in system. |
| Blameless review's first rule? | The system allowed it; investigate the system. |

## Where to go next

- [Tier 1](#net-interview-tier1): C#, async, ASP.NET Core and EF Core basics.
- [Tier 2](#net-interview-tier2): performance, resilience, identity and pipelines.
- [The ParcelPath story and cross-link map](#net-story) and the [cheat sheet and .NET on Azure decision matrix](#net-cheatsheet).
- Chapters: [what's new in .NET 10 and C# 14](#net-modern-dotnet), [async, threads and memory](#net-async-memory), [ASP.NET Core](#net-aspnetcore), [EF Core 10](#net-efcore), [HttpClient, resilience and caching](#net-http-resilience), [Azure SDK and passwordless identity](#net-azure-sdk-identity), [containers and Native AOT](#net-hosting-aot), [Aspire](#net-aspire), [Azure DevOps pipelines](#net-azure-devops), [testing and quality gates](#net-testing).
- Related tracks: [OpenTelemetry end to end](#sre-otel), [postmortems and chaos](#sre-postmortems-chaos), [incident command](#sre-incident-command/h-the-four-roles), [SLOs and error budgets](#sre-slos), [secure SDLC](#sec-devsecops), [AKS versus Container Apps](#k8s-aks-vs-aca), [modular monolith and DDD](#dp-modular-monolith-ddd), [FinOps](#ea-finops), [governance as code](#ea-governance), [tech strategy](#ea-tech-strategy).
- Solution Architect encyclopedia: [Module 9, .NET runtime and concurrency](#sa-m09), [Module 10, .NET web APIs and data access](#sa-m10), [Module 19, Zero Trust and DevSecOps](#sa-m19), [Module 20, HA, observability and live debugging](#sa-m20).

## Sources

- .NET and .NET Core support policy (release and end-of-support dates for .NET 8, 9, 10 and 11): https://dotnet.microsoft.com/platform/support/policy/dotnet-core
- .NET release cadence and STS support length: https://learn.microsoft.com/dotnet/core/releases-and-support
- Breaking changes in .NET 10 and .NET 11: https://learn.microsoft.com/dotnet/core/compatibility/breaking-changes
- Migrate Azure Functions apps from the in-process model to the isolated worker model: https://learn.microsoft.com/azure/azure-functions/migrate-dotnet-to-isolated-model
- Central Package Management: https://learn.microsoft.com/nuget/consume-packages/central-package-management
- Package source mapping: https://learn.microsoft.com/nuget/consume-packages/package-source-mapping
- Auditing package dependencies (NuGet Audit) and the .NET 10 transitive default: https://learn.microsoft.com/nuget/concepts/auditing-packages and https://learn.microsoft.com/dotnet/core/compatibility/sdk/10.0/nugetaudit-transitive-packages
- Trusted publishing on nuget.org: https://learn.microsoft.com/nuget/nuget-org/trusted-publishing
- Azure Artifacts upstream sources: https://learn.microsoft.com/azure/devops/artifacts/concepts/upstream-sources
- EF Core global query filters, including named filters in EF Core 10: https://learn.microsoft.com/ef/core/querying/filters
- EF Core interceptors: https://learn.microsoft.com/ef/core/logging-events-diagnostics/interceptors
- Row-level security in Azure SQL and SQL Server: https://learn.microsoft.com/sql/relational-databases/security/row-level-security
- Multi-tenant SaaS database tenancy patterns: https://learn.microsoft.com/azure/azure-sql/database/saas-tenancy-app-design-patterns
- Native AOT deployment and ASP.NET Core support for Native AOT: https://learn.microsoft.com/dotnet/core/deploying/native-aot/ and https://learn.microsoft.com/aspnet/core/fundamentals/native-aot
- Aspire documentation, including service defaults: https://aspire.dev
- Azure Container Apps revisions and traffic splitting: https://learn.microsoft.com/azure/container-apps/revisions
- Azure Monitor OpenTelemetry Distro for .NET and sampling: https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable and https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-sampling
- Azure Load Testing failure criteria: https://learn.microsoft.com/azure/load-testing/how-to-define-test-criteria
- Azure Pipelines templates and security (extends, required template check): https://learn.microsoft.com/azure/devops/pipelines/security/templates
- Approvals and checks for environments and resources: https://learn.microsoft.com/azure/devops/pipelines/process/approvals
- Disable creation of classic pipelines: https://devblogs.microsoft.com/devops/disable-creation-of-classic-pipelines/
- Workload identity federation service connections: https://learn.microsoft.com/azure/devops/pipelines/release/configure-workload-identity
- Managed DevOps Pools: https://learn.microsoft.com/azure/devops/managed-devops-pools/overview
- Azure DevOps auditing: https://learn.microsoft.com/azure/devops/organizations/audit/azure-devops-auditing
- Richard Rumelt, *Good Strategy Bad Strategy* (Crown Business, 2011)
- Google SRE Book, "Postmortem Culture: Learning from Failure": https://sre.google/sre-book/postmortem-culture/
