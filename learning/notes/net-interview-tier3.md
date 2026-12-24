---
title: Interview · Tier 3, principal scenarios on .NET at scale
track: .NET & Azure
date: 2026-12-12
summary: Eighteen principal-level .NET situations, from upgrading 40 services across LTS versions without stopping releases, a platform golden path and modular monolith versus microservices to multi-tenant EF Core isolation, hosting for each workload, Native AOT, cost and performance budgets, observability standards, NuGet supply chain, Azure DevOps governance, peak readiness and a blameless review. Each one has a ParcelPath answer, red flags and follow-ups.
---

It's Tuesday of peak week. An urgent fix is waiting, and the pipeline needs 50 minutes. Waiting costs something, and skipping the checks may cost more. After this page, you can make choices like this for 40 services: you name the price, and you say how you'd go back.

## Learning objectives

After reading this page, you'll be able to:

- Plan upgrades and shared standards across 40 services
- Choose architecture, tenant isolation and hosting with clear reasons
- Explain how to set budgets, observability and supply chain rules
- Plan for peak, lead a blameless review and write a strategy

## In short

This is part 3 of the .NET & Azure interview questions: **Q39–Q56, the principal-level situations**.

- Tier 1 asked if you know C#, async, ASP.NET Core and EF Core.
- Tier 2 asked if you can make one service fast, resilient, passwordless and safely released.
- Tier 3 asks what a CTO asks before giving you 40 services: **can you change a whole set of .NET systems, safely, while the business keeps running?**

Every full answer uses **ParcelPath**. This is a UK parcel-tracking and delivery-booking platform. You joined it as principal engineer on Tuesday 1 December 2026. It has:

- about 40 .NET services (37 on Azure Container Apps, mostly ASP.NET Core APIs, and two older APIs on App Service);
- Azure SQL Database, Service Bus, and Azure Cache for Redis, which is moving to Azure Managed Redis;
- a label-printing Azure Functions app (`label-print`);
- Azure DevOps for code and pipelines.

Peak week starts on Tuesday 15 December 2026. Then retailers' tracking pages and mobile push messages bring up to **9 million tracking lookups an hour** (illustrative). The tracking API's p99 target is 300 ms.

In the week-one incident it reached 14 s. When you arrived, eleven services were still on .NET 8, and .NET 8 stopped being supported on 10 November 2026.

The questions cover:

- keeping 40 services up to date: an LTS upgrade without stopping releases, and a version rule now that .NET 11 is out;
- the platform golden path (the easy, standard way to build a service): service defaults, templates, pipeline templates, and how to change them across 40 repos;
- architecture and data: modular monolith versus microservices, keeping tenants (customers) apart in EF Core, and separation levels for big retailers;
- hosting, Native AOT, and cost and speed budgets;
- observability (seeing what the system does) standards, the NuGet supply chain, Azure DevOps governance and the emergency change path;
- getting ready for peak, a capacity model for 9 million lookups an hour, a blameless review (no one is blamed), and a one-page technical strategy.

> **Aha!** A Tier 2 answer is about one service. A Tier 3 answer is about **40 services and the people who own them**.
>
> "Upgrade to .NET 10" is a Tier 2 answer.
>
> This is a Tier 3 answer: "Upgrade in waves (groups), ordered by risk and by how far damage can spread. Make one shared change to the build settings. Use a canary (a small first release) for each wave. To go back, deploy the previous image again. Keep a scorecard that shows Vikram which services are still out of support."

## How to use this tier

### How answers are scored

At principal level, the interviewer assumes you know the APIs. They score your judgement. For example, "everybody moves to .NET 10" is a wish. "The first wave starts in January, and the previous revision stays ready" is a plan.

| What they score | What it sounds like when you get it right |
|---|---|
| **Estate thinking** | You talk about all 40 services, not one: waves, defaults, scorecards and the last few hard cases. |
| **Reversibility** | Every step you suggest can be undone, and you say how. |
| **Mechanism under the opinion** | You can go from the big plan down to the exact `.csproj` property, YAML check or EF Core filter that makes it real. |
| **Cost and evidence** | You give a number (latency budget, cost per unit, lead time) and say how you would measure it. |
| **People and process** | You name owners, decision records and the reason teams would want to use the standard. |

### The answer framework

Five steps work for almost every question on this page:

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
| **Tier 3 (this page)** | Q39–Q56 | Principal-level situations with .NET at large scale |

Here is where ParcelPath's Tier 3 topics came up in your first week:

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

Keep the [cheat sheet and .NET on Azure decision matrix](#net-cheatsheet) open. For the people, the dates and the week-one incidents, start with [the ParcelPath story](#net-story).

> **Try this yourself:** for each question, write your own one-page answer before you read the full one: the decision, how it works, and the evidence. Then answer the follow-ups out loud. Principal interviews are mostly follow-ups.

---

## Keeping 40 services current

### Q39. Eleven of ParcelPath's 40 services are on .NET 8, which left support on 10 November 2026, and peak starts in two weeks. How do you move the estate to a supported LTS without a big-bang upgrade or stopping feature work?

> **The idea:** A big upgrade is risky. Make each change small and alike, then move services in groups while other work continues.

**Short answer:** Make the upgrade **dull and repeatable**. Then do it in **waves** while teams keep releasing features.

- Put the target framework and package versions in shared build files, so each repo needs only a one-line change.
- Order the waves by **exposure** (open to the internet) and **risk**.
- Send every service through its normal pipeline, with a canary and a way back (the previous revision).
- Track progress on a scorecard.

Do not upgrade during the two weeks before peak. Instead:

- write a dated risk acceptance, with other protections in place;
- prepare the tools now;
- start the waves in early January.

Running unsupported code for a few more weeks is a risk you can accept in writing. A broken runtime upgrade of the tracking path in peak week is not.

**Full answer:**

**State the situation again.** 29 services run .NET 10. Eleven run .NET 8, which gets no security patches after 10 November 2026:

- eight on Container Apps;
- the two older APIs on App Service;
- `label-print`, the Functions app, which still uses the in-process model.

Peak week starts on Tuesday 15 December. The worst plan is the one that brought ParcelPath here: wait for a quiet time, then upgrade everything at once.

**Step 1: make the upgrade a one-line change.** Most of the work in upgrading 40 repos is finding every place that fixes a version. Manoj's platform team puts these in shared places:

- target framework, language version and analyser rules in a shared `Directory.Build.props`;
- every package version in `Directory.Packages.props` (Central Package Management);
- the SDK in `global.json`;
- the base image tag in one pipeline template parameter.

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

**Step 2: order the waves by exposure and risk.** Give each of the eleven a score for:

- how open it is to the internet (an unpatched service on the tracking path is the most attractive target);
- traffic at peak;
- how much data or contract it owns (schema, messages, serialisation);
- how good its integration tests are (not how many unit tests it has).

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

**Step 3: every service goes through the same steps.**

1. Renovate (a tool that opens update pull requests) or a script creates the branch.
2. The pipeline builds and runs the integration tests (WebApplicationFactory and Testcontainers), and the load test for busy services.
3. A new Container Apps revision gets a small share of traffic.
4. The team compares p99, error rate, GC and thread-pool numbers with the old revision **under the same traffic**.
5. Then the new revision takes over.

To go back, move traffic to the previous revision, which still exists. Feature work goes on in the other services the whole time.

**Step 4: know what can break going from .NET 8 to .NET 10:**

- the lists of breaking changes in EF Core 9 and 10;
- stricter NuGet audit (indirect packages are audited by default for `net10.0`, so new warnings break builds that treat warnings as errors);
- newer container base images;
- any library with no build that runs on .NET 10.

[What's new in .NET 10 and C# 14](#net-modern-dotnet) has the detail.

**Step 5: `label-print` is its own project.** Moving from the in-process model to the isolated worker changes the whole model, not just the version. It needs different packages, a `Program.cs` start-up, different binding types and middleware. Give it its own test plan. The encyclopedia's [isolated worker cold start regression](#sa-m01/h-q23-isolated-worker-cold-start-regression) shows what to measure.

**Step 6: write down what you delay.** Eleven unsupported services during peak is a risk. Write a dated risk acceptance that Vikram signs. It lists:

- which services;
- which other protections (WAF rules at Azure Front Door, no new public endpoints, closer watching of security notices);
- the date it ends.

**What great candidates add:**
- An upgrade is also a chance to remove things: Newtonsoft.Json where System.Text.Json now does the job, or your own retry code replaced by `Microsoft.Extensions.Http.Resilience`.
- A scorecard for each service (framework, support end date, base image age, vulnerable packages) turns "are we up to date?" into a query, not a meeting.
- The two App Service APIs go last because they are the hardest, not the most important. Give them extra time. Do not squeeze them into wave 1.

**Red flags:**
- Upgrading all eleven in one release.
- A runtime upgrade on the tracking path in the two weeks before peak.
- Treating `label-print` as a simple version change.
- No way back except "fix forward".

**Follow-up:** *Kavita wants the .NET 8 services on the tracking path upgraded before peak because .NET 10's runtime is faster. Do you agree?*

**Answer:** Not before peak. A runtime that is faster on average is not always faster for this service under this load. The week-one stall was thread-pool starvation from blocking calls, and no runtime upgrade fixes that.

Those services go first in wave 1 in January, with a load test at twice the peak and a canary. Before peak, the effort goes into removing blocking calls and making images smaller. Those fix problems we have measured.

**Follow-up:** *A library `booking-api` depends on has no .NET 10 build. What now?*

**Answer:** First check if it needs one. A `netstandard2.0` or `net8.0` library usually runs on .NET 10. If it really breaks, you can:

- upgrade it;
- copy it and make a very small fix (fork);
- or replace it.

Record the choice in an ADR (architecture decision record) with an owner. Then add it to the dependency rules. A library that nobody maintains on a busy path should be visible before the next upgrade, not during it.

**Follow-up:** *How do you stop this happening again in 2028?*

**Answer:** Make "up to date" something you measure, with a deadline:

- the scorecard shows each service's support end date;
- the rule says services move within a set time after a new LTS comes out (illustrative: three months);
- Renovate opens the upgrade PRs;
- the platform team upgrades the shared props and templates first, so teams get most of the work for free.

Q40 covers the version policy.

---

### Q40. .NET 11 shipped on 10 November 2026 as a Standard Term Support release, with support until 14 November 2028, the same day as .NET 10. Should ParcelPath standardise on .NET 10, move to .NET 11, or allow both?

> **The idea:** Two supported versions cost more to run than one. Choose the standard by the cost of change, not only by end dates.

**Short answer:** Make **.NET 10 LTS** the standard for all services. Allow .NET 11 only for a service with a specific, measured reason.

- STS now lasts 24 months. So .NET 11 ends support on the same date as .NET 10. The old argument "STS ends first" is gone.
- What remains is the **cost of change**. One supported target means one family of base images, one set of breaking changes, one analyser setup and one tested set of library versions.
- The next planned move for all services is the next LTS. This is expected to be .NET 12, around November 2027 on the usual pattern; check the current release schedule.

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
| LTS only (.NET 10) | One target, one family of base images, one set of test combinations. Upgrade every two years | You wait for new features until the next LTS |
| Latest always (.NET 11 now) | Newest runtime and C# features, earlier speed gains | A second upgrade wave every year for 40 services. Libraries may be late |
| LTS default, STS by exception | Teams with a measured need move early | Two targets to support. Needs a clear exception process |

**ParcelPath's decision:** LTS by default, STS by exception. An exception needs:

- a written reason (for example, a runtime feature that removes a measured bottleneck);
- an owner who promises to move to the next LTS;
- the platform team's agreement to publish a matching base image.

Exceptions expire, so all services come together again at the next LTS. The [Enterprise Architecture chapter on governance](#ea-governance/h-exceptions-with-an-expiry-date) has the exception template.

**Why "same end date" doesn't settle it.** The end date only tells you when you *must* move. It says nothing about the cost of moving twice. A team that moves to .NET 11 now and to .NET 12 next year does two upgrades. An LTS team does one.

**Be ready for the next version anyway.** Build one or two services that are not critical against the newest release. Do this in a CI job that does not block merges. When the next LTS comes out, you already know which breaking changes affect you.

One known .NET 11 change to notice early: server-side `SslStream` no longer downloads intermediate certificates via AIA by default. This matters for any service that handles TLS itself with an incomplete certificate chain (check the .NET 11 breaking-change list).

**What great candidates add:**
- The SDK and the runtime are different things. You can build `net10.0` targets with a newer SDK, to get newer analysers and NuGet features. Fix the SDK version with `global.json`, so builds give the same result.
- Container base images have their own life cycle and patch schedule. For security, building images again on every patch Tuesday matters more than the major version.
- Authors of shared packages in the company should build for several targets where this is cheap, so a shared package does not block services.

**Red flags:**
- "Always latest, it's faster."
- "STS is risky because it's short." This is no longer true since the 24-month change. Argue from the cost of change instead.
- Exceptions with no owner or end date.

**Follow-up:** *Neha asks why she can't use a C# 15 feature, which ships with .NET 11. What do you tell her?*

**Answer:** It is a good question, and the answer is about cost, not fear. Every service on a second target needs a different base image, a different set of tests and a second upgrade next year.

If the feature removes a real problem, she can write a short exception request, and Manoj will review it. If not, it arrives with the next LTS. Then show her the CI job that already builds a service against the newest release, so she can try the feature there.

**Follow-up:** *What does `global.json` protect you from?*

**Answer:** A build machine or developer laptop that silently uses a different SDK. That changes analyser results, NuGet audit behaviour and sometimes the compiler output. Fix the SDK band, and set `rollForward` to allow patch updates. Then builds get security fixes but no surprise feature changes.

---

## The platform golden path

### Q41. A new hire at ParcelPath needs three days to run the system locally, and every service wires up logging, health checks and HTTP resilience differently. Design a "golden path" for 40 .NET services.

> **The idea:** A golden path is a ready-made way to build a service well. People follow it because it is easier than doing it themselves.

**Short answer:** A golden path is the **easiest way to build a service that is also the right way**. For ParcelPath it has four layers:

- a **service defaults package** (OpenTelemetry, health checks, resilience defaults, problem details, configuration checks);
- a **`dotnet new` template** that creates a new service with those defaults, tests and a Dockerfile in minutes;
- **pipeline templates** that every repo `extends`;
- an **Aspire app host** (a program that starts everything) for local development.

It gives clear choices but does not force them. A team can leave the path, but then they own what they replaced. Measure it by how many use it and how fast they deliver, not by orders from above.

**Full answer:**

**The problem it solves.** In week one it took you three days to run `tracking-api` and its six dependencies on a laptop. Every new person before you lost the same three days.

- Services wrote logs in different formats.
- Two had no readiness probe.
- One had its own retry code, which turned a slow carrier API into a retry storm (see [HttpClient, resilience and caching](#net-http-resilience)).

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

**Layer 1: service defaults as a package, not a copy.** Aspire made the `ServiceDefaults` project popular. ParcelPath turns it into an internal NuGet package with versions. So one fix reaches 40 services through a version update, not 40 manual edits.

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

**Layer 2: a template that contains decisions.** `dotnet new parcelpath-api` creates:

- a minimal API project that calls `AddParcelPathDefaults`;
- a test project with a WebApplicationFactory smoke test and a Testcontainers SQL setup;
- a chiseled-image Dockerfile;
- an `azure-pipelines.yml` of about ten lines that extends the platform template.

The template has versions and its own tests. On every change, the platform CI creates a service from it, builds it, runs it and deletes it.

**Layer 3: pipeline templates.** Every repo's pipeline `extends` one platform template (Q51). Teams pass settings (service name, test projects, whether a database migration runs). They can add steps in set places, but cannot remove the scan or approval stages.

**Layer 4: local development with Aspire.** The app host starts the services a developer needs, plus local SQL, Redis and the Service Bus emulator as containers. It opens the dashboard, with traces from the first request.

Three days becomes a `git clone` and one command. [Aspire for local development and deployment](#net-aspire) explains what Aspire is and is not. It does not replace your production IaC or your pipeline rules.

**How you know it works.** Track four numbers every quarter:

- the share of services on the current defaults version;
- the time from `dotnet new` to the first production deployment;
- the time for a new person to run the system;
- incidents caused by a missing default (no readiness probe, no timeout).

The [Enterprise Architecture chapter on golden paths](#ea-tech-strategy/h-golden-paths-ritu-s-team-makes-the-standard-the-shortcut) covers the people and organisation side.

**What great candidates add:**
- The path is a **product** with users. Manoj's team runs it with a task list, release notes and office hours (times for questions).
- Teams must be able to change defaults through configuration (for example, a longer timeout for the label creator). If not, teams copy and change the package.
- Keep the defaults package small, with few dependencies. Every dependency it brings in becomes a dependency of 40 services.

**Red flags:**
- A wiki page of "standards" with no code behind it.
- A template that is copied once and never updated (40 copies that grow apart).
- A shared "Common" library that grows to hold business logic. This ties every service together.

**Follow-up:** *Why a package and not just the template?*

**Answer:** A template is used once. After that, every service drifts (changes away from the standard). A package keeps getting fixes. The template's job is to start a service on the path. The package's job is to keep it there.

- Things that must change over time (telemetry setup, resilience defaults) belong in the package.
- Things written once (project layout, test setup) belong in the template.

**Follow-up:** *Two older services run on App Service and won't move this year. Are they on the golden path?*

**Answer:** Partly, and that is fine. They can use the defaults package and the pipeline template today. That gives them telemetry, health checks and governance (control rules). They do not get the Container Apps deployment stage. The scorecard shows them as "on the path, different host", not as failures.

**Follow-up:** *How opinionated should the template be about architecture inside the service?*

**Answer:** Only a little. Fix what must be the same across services: telemetry, health, error format, security headers, pipeline. Leave the inner structure (vertical slices, layers, MediatR or not) to the team, with one or two example services.

The golden path is about the outside of a service. The inside belongs to the people who own it.

---

### Q42. You've released version 3 of `ParcelPath.ServiceDefaults` with a fix to telemetry sampling. How do you roll a change like that across 40 services safely, and how do you stop the golden path drifting?

> **The idea:** A shared package is like a library that 40 teams depend on. Release it in stages, and measure who is still behind.

**Short answer:** Treat the defaults package like any public library:

- **semantic versioning** (version numbers that show the size of a change), release notes, tests that run it inside a real app, and a rollout in stages;
- let **Renovate or Dependabot** open the upgrade PR in every repo;
- merge first in a few canary services, watch their telemetry, then let the rest merge automatically when their pipelines pass;
- measure drift with a scorecard that reads the package versions in every repo.

A breaking change needs a migration note and a period of warning. Never make it silently.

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
- **Versioning:** patch for fixes, minor for new features you switch on, major for anything that changes behaviour a service can see. A change to sampling (how much telemetry you keep) is a behaviour change. It changes what appears in Application Insights and what you pay. Make it at least a minor version, with a release note that says exactly what changes.
- **Tests that run it:** the package's own pipeline starts a sample ASP.NET Core app with `WebApplicationFactory`. It calls endpoints and checks the exported telemetry, the health endpoints and the resilience behaviour against a fake slow dependency.
- **Configuration switches:** you can turn off every new behaviour through configuration for one release. So a service with a problem can opt out without a code change.

**Roll it out:**
- **Central Package Management** means one line changes in each repo's `Directory.Packages.props`. So the PR is tiny and easy to review.
- **Canary services first:** choose four that together cover the kinds you have (a busy API, a Service Bus worker, an App Service app, the Functions app).
- **Auto-merge after approval:** once the canaries are healthy for an agreed time, Renovate merges the rest when pipelines pass. People look only at failures.

**Measure drift.** A job runs every night. It:

- lists the resolved packages of every repo (from the lock file or `dotnet list package --format json`);
- joins them with the support status of the framework;
- publishes a table: service, framework, defaults version, vulnerable packages, base image age.

Vikram sees one chart. Manoj sees the list of services to follow up.

**What great candidates add:**
- Do not release the platform package in peak week, unless it fixes a peak problem. A golden path without a release calendar is a risk.
- Release notes are part of the product. If a team cannot tell from them whether to worry, they will stay on the old version forever.
- Avoid version clashes. A service may also use the OpenTelemetry packages that the defaults package fixes. Central Package Management with transitive pinning (fixing indirect versions too) keeps one version.

**Red flags:**
- Sending a new version by editing 40 repos by hand.
- Breaking changes in a patch version.
- "We'll know it worked if nobody complains."

**Follow-up:** *One team pinned version 1 and refuses to move. What do you do?*

**Answer:** First ask why. Usually the upgrade broke something for them and nobody fixed it.

- If it is a real gap, fix it in the package.
- If it is a question of priority, show the cost on the scorecard. Agree with their lead and with Vikram a date after which version 1 gets no fixes.

Orders are the last tool, not the first.

**Follow-up:** *How do you test a sampling change before it reaches 40 services?*

**Answer:** In the package's test app, check which spans are exported for a known mix of requests. In the canaries, compare before and after:

- how much data is sent;
- the share of traces with errors and slow requests that are still kept.

A sampling bug shows up as missing evidence on the day you need it. So check that error traces are still kept. The [SRE chapter on Azure Monitor](#sre-azure-monitor/h-sampling-in-the-sdk-or-in-the-collector) covers where to sample.

---
## Architecture and data

### Q43. Vikram asks whether ParcelPath has too many services. Forty .NET services, eight teams. Would you move towards a modular monolith, keep microservices, or something in between?

> **The idea:** Splitting a system gives independence but adds network cost. Judge each boundary by whether that independence is real.

**Short answer:** Decide **boundary by boundary** (each split between parts), not for everything at once.

Keep a separate service where there is a real reason:

- it needs to scale differently (tracking lookups);
- it is released at a different speed;
- a different team owns it;
- its failures must stay apart (label printing).

Merge services that always change together, call each other and wait on every request, or share a database. They are a **distributed monolith**: they pay network costs but get no independence.

For ParcelPath, this probably means joining some booking and notification services into a modular monolith (one deployable app with clear internal modules), with module boundaries that are enforced. Tracking stays separate. Make the change step by step, with data first.

**Full answer:**

**Look at evidence, not diagrams.** Three cheap measurements show where the real boundaries are:

| Signal | Where to get it | What it suggests |
|---|---|---|
| Services that are always deployed together | Azure DevOps release history | They are really one unit |
| Chains of calls that wait for each other on the busy path | Distributed traces in Application Insights | Delay and failure pass from one to the next |
| Tables read or written by more than one service | SQL audit or query store, connection strings | Shared database, no real owner |

At ParcelPath, traces showed that a booking request passed through five services, one waiting for the next. Three of them shared one Azure SQL database and were always deployed in the same week. That is the classic [distributed monolith](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds).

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

**Modular monolith done properly.** It is one deployable app with several modules. Each module has:

- its own `DbContext` and schema;
- its own public contract (an interface or in-process messages);
- no direct access to another module's tables.

Enforce this with architecture tests in CI (for example with NetArchTest or ArchUnitNET) and with internal visibility. Then breaking a boundary fails the build. The [Design Patterns chapter](#dp-modular-monolith-ddd/h-pattern-modular-monolith) and [Services: enforce the boundaries](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests) show how.

**Move data first.** Before you merge code, give each module its own schema in the database, and remove joins between modules. If you split a module out later, the same discipline makes the split a deployment change, not a data migration.

**The costs you must say out loud:**
- A modular monolith shares one process. One module's memory leak or thread-pool starvation affects all of them. Keep the busy, spiky path (tracking) out of it.
- One deployable app means one release schedule for the merged modules. That is fine when one team owns them, and painful across teams. Conway's law applies (systems copy how teams are organised).
- Fewer services means fewer pipelines, fewer container apps and fewer network calls. This cuts cost and delay.

**What great candidates add:**
- "Microservices" is not a goal. Independent releases and team freedom are. If you do not get those, you only pay the costs.
- Merging is also a migration. It needs a step-by-step plan (strangler style: replace the old parts bit by bit) and a way back.
- The encyclopedia answers on [a modular monolith before 30 microservices](#sa-m05/h-q229-modular-monolith-before-30-microservices) and [a central orchestrator turned distributed monolith](#sa-m05/h-q208-central-orchestrator-turned-distributed-monolith) are good practice.

**Red flags:**
- One answer for all 40 services.
- Merging services that different teams own, with different release needs.
- Splitting by technical layer (an "API service" and a "data service").

**Follow-up:** *How would you merge two services without downtime?*

**Answer:**

1. Deploy the merged service next to the two old ones. It offers the old APIs as routes.
2. Move callers one by one (or move traffic at the gateway).
3. Keep both old services running until their traffic is zero.
4. Then delete them.

Data moves first. Both old services already use their own schemas in the same database, so the merged service reads the same tables.

**Follow-up:** *What would make you split a module back out later?*

**Answer:** A measured need:

- it needs to scale in a different way;
- a different team owns it, and its release schedule is blocking others;
- its failures are hurting the rest of the process.

The module already has its own schema and contract. So the split is mostly a deployment task.

---

### Q44. ParcelPath's tracking data is shared across about 1,200 retailers. Design tenant data isolation in EF Core so one retailer can never see another's parcels.

> **The idea:** Each retailer is a tenant whose data must stay private. Don't rely on one check, because one missed filter would leak data.

**Short answer:** A tenant is one customer (here, a retailer). Isolation means keeping each tenant's data apart. Choose a model for each data set, then check the tenant in **more than one layer**. For ParcelPath's shared schema:

1. find the tenant from the checked sign-in token (never from a header);
2. carry it in a scoped `ITenantContext`;
3. apply an EF Core **named query filter** for the tenant on every entity that belongs to a tenant;
4. back it with **Azure SQL row-level security** (the database itself hides rows), using `SESSION_CONTEXT` set each time a connection opens.

Then test isolation directly. Watch the traps: singletons that keep scoped data, DbContext pooling, `IgnoreQueryFilters`, raw SQL, and caches with keys that leave out the tenant.

**Full answer:**

**The three models:**

| Model | Isolation | Cost and operations | Fits |
|---|---|---|---|
| Shared schema, `RetailerId` column | Logical, enforced by code and RLS | Cheapest. One schema to migrate | Most retailers |
| Schema per tenant | Stronger. Permissions per schema | Many schemas to migrate. An EF model per schema is awkward | Rarely worth it |
| Database per tenant, elastic pool | Strong. Backup, restore and keys per database | Many databases to migrate and watch. You must size the pool | Large retailers whose contracts require it (Q45) |

**Checks in layers.** One day, a well-meaning change will get past any single layer. With two independent layers, a leak needs two mistakes.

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

**Layer 1: EF Core named query filters.** EF Core 10 lets you give filters names. So you can turn off the soft-delete filter for an admin report without also turning off the tenant filter. Before EF Core 10, `IgnoreQueryFilters()` removed both. That is exactly how tenant leaks happen.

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

The filter uses a field on the context. So EF Core passes it as a parameter in each query, instead of fixing one tenant into the cached model.

**Layer 2: row-level security in Azure SQL.** A security policy has a predicate function (a yes/no check for each row). It compares `RetailerId` with `SESSION_CONTEXT(N'RetailerId')`. A connection interceptor sets the value each time EF Core opens a connection.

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

The application's database user must not be the table owner, because owners and very powerful roles can get past RLS. Pooled connections are reused, so check in the current SQL docs how they reset session context, and test it.

**The traps that leak tenants in real .NET code:**
- **A singleton that keeps a scoped tenant.** On Wednesday of week one, a singleton cache in `retailer-config-api` kept a scoped `DbContext`. One retailer's tracking page showed another retailer's branding ([Ch 3](#net-aspnetcore)). The same bug on tracking data gives retailer A's data to retailer B. Turn on `ValidateScopes` and `ValidateOnBuild` in every environment.
- **DbContext pooling.** A pooled context keeps field values between uses unless you reset them. See [pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant).
- **Raw SQL and Dapper** skip EF Core filters. RLS still catches them. That is why the second layer exists.
- **Caches** with only the tracking number as the key. Every cache key for tenant data must include the tenant.
- **Background workers** have no HTTP request. So the tenant must come from the message, and be checked. Never take it from shared state such as `[ThreadStatic]` fields ([ThreadStatic tenant leaks across awaits](#sa-m09/h-q416-threadstatic-tenant-leaks-across-awaits)).

**Prove it.** Deepak's team owns a set of isolation tests. They:

- create two retailers in a Testcontainers SQL database;
- call every endpoint as retailer A with retailer B's IDs;
- expect 404 every time.

These tests run in every pipeline.

**What great candidates add:**
- The tenant's identity comes from the checked token (Microsoft Entra ID claims, or your own retailer mapping), never from a header that the caller controls. See [spoofed tenant header drains a rival quota](#sa-m10/h-q484-spoofed-tenant-header-drains-a-rival-quota).
- Return 404, not 403, for another tenant's data. Then you do not confirm that it exists.
- Log the tenant on every span and log line. Then you can answer "who saw what" after an incident.

**Red flags:**
- "We add `Where(x => x.RetailerId == id)` in every query." One forgotten line is a data breach.
- Relying only on RLS, with no filter in the application and no tests.
- Taking the tenant from the URL or a header without checking it against the token.

**Follow-up:** *An engineer used `IgnoreQueryFilters()` to fix an admin report and leaked tenants in a shared endpoint. How do you prevent that class of bug?*

**Answer:**

- use named filters, so nobody needs to remove the tenant filter;
- add an analyser or architecture test that fails the build on `IgnoreQueryFilters()` without a name, outside an allowed admin assembly;
- keep RLS as the second layer;
- keep the isolation tests.

Then hold a blameless review: the API made the dangerous action the easy one (Q55).

**Follow-up:** *What happens to EF Core migrations across many tenant databases?*

**Answer:** Run migrations as a separate pipeline step, not when the app starts ([start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)).

- Create an idempotent script or a migration bundle.
- Apply it to the databases in waves, with a table that records which database is on which version.
- Keep every migration backwards compatible ([expand and contract](#db-schema-migrations/h-expand-and-contract-the-four-phases)), so old and new code can both run during the rollout.

---

### Q45. Divya reports that ParcelPath's largest retailer wants its data in a dedicated database with its own encryption key and guaranteed capacity at peak. How do you offer that without forking the code?

> **The idea:** You can give one customer more separation without a second codebase. Configuration decides where each tenant's data lives.

**Short answer:** Offer **isolation tiers** (levels of separation) from one codebase. A tenant catalogue (a list of tenants and their setup) maps each retailer to a **deployment shape**:

- the shared database;
- or a dedicated database, in an elastic pool or on its own;
- optionally with a customer-managed key (the customer controls the encryption key).

The app finds the tenant, looks up where to connect, and opens a connection to the right database, with the same EF Core model, filters and RLS. Guaranteed capacity comes from separate compute or rate-limit partitions, not from the database alone. Give the tier a price and a contract. Do not build a one-off.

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

**One code path, many targets.** The tenant catalogue is a small, cached table. It stores each retailer's tier and connection target. A `DbContext` factory builds options for the right database when the request arrives.

Keep the tenant filter and RLS even in a dedicated database. They cost little, and they protect you if data is ever joined together again.

**Watch the connection pools.** Each different connection string gets its own SqlClient pool (default Max Pool Size 100). Hundreds of tenant connection strings split the pools and multiply connections. See [per-tenant connection strings fragment the pool](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool). Keep dedicated databases for the few retailers who pay for them, and share the rest.

**Capacity is more than the database.** "Guaranteed capacity at peak" for the big retailer means:
- its own **rate-limit partition** in the tracking API (ASP.NET Core rate limiting keyed by the checked tenant), so another retailer's burst cannot use its share;
- optionally its own **Container Apps app or workload profile** for its traffic, if the contract is worth it;
- a database sized and tested for its peak. Do not only put it in a pool, where another tenant can [swamp the pool](#sa-m12/h-q551-month-end-grocery-tenant-swamps-a-260-database-pool).

**The customer-managed key** brings real operating risk. If the key is turned off, or its vault cannot be reached, nobody can access that retailer's database. Write the runbook (step-by-step instructions), agree who is responsible for what in the contract, and read [tenant-held keys for 1,500 SaaS tenants](#sa-m19/h-q912-tenant-held-keys-for-1-500-saas-tenants) before you offer it.

**What great candidates add:**
- Moving a tenant between tiers is a data migration with a switch-over moment. Build it once as a tool, because it will happen again.
- Costs per tier must be visible (tags on each dedicated resource), so Divya can price the tier honestly ([unit economics](#ea-finops/h-unit-economics-the-number-that-ends-arguments)).
- Pools versus shared schema is a well-known choice with costs on both sides. See [pools, serverless or shared schema for 1,500 HR databases](#sa-m12/h-q555-pools-serverless-or-shared-schema-for-1-500-hr-databases).

**Red flags:**
- A branch or copy of the code for one customer.
- Promising "guaranteed capacity" with nothing but a separate database.
- Offering customer-managed keys with no runbook for a lost key.

**Follow-up:** *How do you migrate the retailer from the shared database to its own without downtime?*

**Answer:**

1. Copy its rows to the new database.
2. Keep them in step (change tracking, or writing to both through an outbox during the switch).
3. Change the catalogue entry, so new requests go to the new database.
4. Check row counts and checksums.
5. After an agreed keeping period, delete its rows from the shared database.

Keep the catalogue switch easy to undo until you delete.

---

## Hosting, AOT and budgets

### Q46. ParcelPath runs ASP.NET Core APIs on Container Apps, two older apps on App Service and a label-printing Functions app. Someone proposes moving everything to AKS "for consistency". How do you choose hosting per workload?

> **The idea:** Different workloads need different hosts. Start from what each one needs, not from wanting everything to look the same.

**Short answer:** Choose for each workload with a short checklist:

- how much operational control it needs;
- how it scales;
- how much start-up time matters;
- which platform features it needs;
- what skills the team has.

For ParcelPath:

- Container Apps stays the default for HTTP APIs and Service Bus workers (scaling based on KEDA, revisions for canaries, no cluster to run).
- App Service stays for the two older apps until there is a reason to move.
- The label printer stays on Functions (isolated worker, Flex Consumption if its triggers and network needs fit), because it is driven by events and works in bursts.
- Use AKS only when a workload needs something the others cannot give.

"Consistency" is a cost you pay every day. Pay it only for a real benefit.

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

**The checklist for ParcelPath:**

| Workload | Scaling shape | Start-up sensitivity | Choice |
|---|---|---|---|
| Tracking API | Very big daily and seasonal changes, steady from second to second | High when scaling out | Container Apps, with minimum replicas set for peak, and scaled up before peak |
| Booking and pricing | Medium | Medium | Container Apps |
| Service Bus workers | Queue length | Low | Container Apps jobs or apps with KEDA scale rules |
| `label-print` | Bursts for each retailer batch | Medium | Functions, moving from the in-process model to the isolated worker in January |
| Two older apps | Steady | Low | App Service until there is a business reason to move |

**Why not AKS for everything?** AKS gives you full control and many tools. You pay for it with cluster upgrades, node pools, ingress, policy and on-call skills. ParcelPath has one platform team.

Container Apps runs on Kubernetes underneath, and gives revisions, traffic splitting, Dapr and KEDA without the cluster work. The [AKS versus Container Apps decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook) covers when to move up. The encyclopedia's [container platform choice for a 25-service start-up](#sa-m02/h-q56-container-platform-choice-for-a-25-service-start-up) is very similar.

**Hosting choices change your .NET settings.**

- Container memory limits change how big the GC heap can be.
- CPU limits change how the thread pool and Server GC behave.
- Scaling from zero means users feel the start-up time ([scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost)).

[Containers, Native AOT and where .NET runs](#net-hosting-aot) has the details.

**What great candidates add:**
- Make the **outside** standard (images, pipelines, telemetry, identity), not the host. The golden path makes three hosts feel like one.
- Use the Functions isolated worker. The in-process model stopped being supported on 10 November 2026. Check the Flex Consumption feature list for the triggers and networking you need.
- Put hosting decisions in ADRs, with a condition for leaving ("move to AKS when we need X").

**Red flags:**
- "Kubernetes everywhere" or "serverless everywhere" as a rule.
- Choosing hosting without looking at start-up time and how it scales.
- Forgetting the team who will be called at night.

**Follow-up:** *What would make you move the tracking API to AKS?*

**Answer:** A real need that Container Apps cannot meet, such as:

- a node-level agent (a program on every machine) that we are required to run;
- a service mesh feature;
- very special scheduling needs;
- or lower cost, when use is steady and high and a well-filled cluster is cheaper.

Each one would go in an ADR, with the real cost of running AKS stated honestly.

---

### Q47. Kavita wants every service compiled with Native AOT to fix slow scale-out at peak. What's your AOT adoption strategy?

> **The idea:** Native AOT helps start-up but limits what code can do. Try cheaper fixes first, and use it where the gain is clear.

**Short answer:** Native AOT is a **tool for particular services, not a rule for all**.

- Gains: fast start-up, less memory and smaller images.
- Needs: code that is safe to trim. No serialisation that uses reflection at run time, limited dynamic code. Some libraries and frameworks (MVC controllers, parts of EF Core) are not fully supported.

Start with the cheaper fixes for slow scale-out:

- smaller chiseled images;
- ReadyToRun;
- scaling up before peak;
- removing slow start-up work.

Then try AOT on one or two small, busy, minimal-API services where start-up time matters, with AOT tests in CI.

**Full answer:**

**First, find out why scale-out is slow.** In Manoj's week-one practice run, starting 20 extra replicas of `tracking-api` took more than four minutes. There were three causes:

- images of about 900 MB, built on the SDK image instead of the runtime image;
- about 40 seconds of start-up spent in a credential chain that found an old service principal before the managed identity ([Ch 6](#net-azure-sdk-identity));
- JIT warm-up on the first requests.

Native AOT fixes only the last one.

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
1. **Images:** chiseled or distroless base images and a multi-stage build make 900 MB much smaller. Downloads get faster everywhere.
2. **Start-up work:** load secrets and configuration at the same time. Use a clearly set managed identity credential. Move cache warm-up so it blocks readiness, not the start of the process.
3. **Scale up before peak:** set minimum replicas for peak week, so scaling out is not on the critical path at all.
4. **ReadyToRun:** compiles to native code in advance, but keeps the JIT for everything else. It disturbs much less than AOT.
5. **Native AOT** for services where start-up and memory still matter after steps 1–4.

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

Use `WebApplication.CreateSlimBuilder`, minimal APIs, and System.Text.Json **source generation** for every type sent or received. Treat trimming and AOT analyser warnings as errors, because each one is a place that may fail while running. Run tests **against the published AOT program**.

Tests on the JIT build will not catch a serialiser that silently drops properties ([Native AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed)).

**What great candidates add:**
- The encyclopedia's [Native AOT as a mandate versus service by service](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service) is exactly this question.
- AOT changes diagnostics (finding problems): with no JIT, profiling is different, and some dynamic tools do not work. Check your dump and trace tools on an AOT build before production.
- Throughput is not always better with AOT. The JIT's tuning while running can win on long, busy loops. Measure both.

**Red flags:**
- "AOT for every service by Q1."
- Hiding trimming warnings to get a build.
- No tests against the published program.

**Follow-up:** *Can the label-printing Functions app use Native AOT?*

**Answer:** Check the current Azure Functions isolated worker docs before you promise it. Support for AOT in Functions hosting has been limited, and it changes over time. ReadyToRun and a light start-up are the safe first steps for that app.

---

### Q48. How would you set and enforce cost and performance budgets across ParcelPath's .NET estate?

> **The idea:** A budget only works if it is a number that something checks. Cover both speed and cost.

**Short answer:** Turn budgets into **numbers in the pipeline and in alerts**.

- **Speed:** an SLO (service level objective, a target) for each user journey (tracking lookup p99 300 ms). Split it into time limits for each step. Enforce it with a load test that can fail the pipeline, and with burn-rate alerts (alerts when the error allowance is used up too fast) in production.
- **Cost:** a **cost per unit** (for example, cost per million tracking lookups), tagged by service, reviewed every month, with alerts on unusual changes.

Each budget needs an owner and an agreed action when it is broken. Without that, it is only decoration.

**Full answer:**

**The latency budget.** 300 ms p99 for a tracking lookup is the promise to users. Split it across the steps, so each team knows its share:

| Hop | Budget at p99, illustrative |
|---|---|
| Azure Front Door to the API | 30 ms |
| Tracking API code, including serialisation | 40 ms |
| Redis read on cache hit | 10 ms |
| Azure SQL on cache miss | 120 ms |
| Headroom for retries and queueing | 100 ms |

You cannot add percentiles together, so these are planning numbers, not exact maths. They are still useful. When the SQL step starts taking 200 ms at p99, everyone can see the budget is used up before the user-facing SLO breaks.

> **Interviewer:** "One night the lookup is too slow. Who gets the call?"
>
> **Candidate:** "The owner of the step that took more than its share."
>
> **Interviewer:** "And if that step has no owner?"
>
> **Candidate:** "Then I don't have a budget. I have a nice table."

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
- **Small benchmarks on busy code** (BenchmarkDotNet) for the tracking lookup's serialisation and mapping, watching memory allocated per call. Run them every night, not on every PR, because shared build machines give uneven results.
- **A load test that can fail**, before production, for services on the busy path. Use Azure Load Testing with a test profile that matches the shape of peak traffic:

```yaml
# Azure Load Testing config, shape only — check the current docs for criteria syntax
failureCriteria:
  - p99(response_time_ms) > 300
  - percentage(error) > 1
```

- **Production SLOs with burn-rate alerts.** Then a slow decline calls someone before the monthly report shows it ([the latency SLI is a threshold, not an average](#sre-slos/h-the-latency-sli-is-a-threshold-not-an-average)).

**The cost budget.** A total monthly bill tells nobody what to do. **Cost per million tracking lookups** does. It goes down when caching gets better, and up when a service has more resources than it needs.

Tag every resource with service and team. Share common costs (Log Analytics, Front Door) by an agreed rule. Review the unit cost every month with each team.

Telemetry is often the surprise cost. See [Application Insights bill triples after OpenTelemetry](#sa-m20/h-q959-application-insights-bill-triples-after-opentelemetry). The [FinOps chapter](#ea-finops/h-unit-economics-the-number-that-ends-arguments) and [Azure cost levers](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero) explain how.

**What great candidates add:**
- Budgets need an **error budget policy**: what happens when a service is over budget (feature work stops for reliability work, agreed in advance).
- Cost and speed work against each other. Scaling up before peak costs money. Agree that choice openly with Vikram.
- .NET cost tools: give containers the right CPU and memory for how the GC behaves ([two-vCPU or eight-vCPU pods for a .NET API](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api)). Also allocate less memory. Use fewer replicas once thread-pool starvation is fixed.

**Red flags:**
- Average latency as the budget.
- Load tests that run for five minutes and are called peak tests ([five-minute load test that measured burst capacity](#sa-m14/h-q667-five-minute-load-test-that-measured-burst-capacity)).
- A cost target with no owner for each service.

**Follow-up:** *Micro-benchmarks are flaky on shared build agents. Do you still gate on them?*

**Answer:** Not on every PR. Run them every night on a separate, stable build machine. Compare with a stored baseline, allow a small tolerance, and open a work item if the drop continues.

The pipeline gate (the check that can block a release) is the load test on a realistic environment. It also gives uneven results, but it measures what users feel.

---
## Observability, supply chain and pipelines

### Q49. Write the observability standard for ParcelPath's .NET services. What's in it, and what do you refuse to allow?

> **The idea:** A standard makes every service report in the same way. It also says what you won't allow.

**Short answer:** One standard, shipped in the service defaults package:

- **OpenTelemetry** for traces, metrics and logs;
- the **same resource attributes** on every signal (`service.name`, `service.version`, deployment environment, team);
- **semantic conventions** (standard names);
- W3C trace context across HTTP and Service Bus, so one request can be followed everywhere;
- **one** export path to Azure Monitor (the Azure Monitor OpenTelemetry Distro, or the Application Insights 3.x SDK, never both);
- a written **sampling policy** (which data to keep);
- structured logs with no personal data.

Refuse these things. Two telemetry SDKs in one process. Metric labels with a huge number of different values (high cardinality). Personal data in baggage or logs. `Information`-level logging on busy paths at peak.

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
| SDK | OpenTelemetry through ParcelPath.ServiceDefaults. Exactly one export path to Azure Monitor per process. |
| Identity of a signal | `service.name`, `service.version`, environment, team, region on every trace, metric and log |
| Names | OpenTelemetry semantic conventions. Your own spans are named `parcelpath.<area>.<operation>` |
| Propagation | W3C `traceparent` everywhere, including Service Bus application properties. Baggage is removed at the edge |
| Metrics | Runtime and ASP.NET Core metrics on by default. Labels come from a limited list. No tracking numbers as labels |
| Logs | Structured, through `ILogger` with source-generated `LoggerMessage`. `Warning` and above by default in production |
| Sampling | Written policy: keep all errors and slow requests where the pipeline allows it, sample the rest. Metrics are never sampled |
| Privacy | No personal data (names, addresses, phone numbers) in logs, spans or baggage |

**Why "one export path" is a rule.** The Application Insights .NET SDK 3.x is the old API rebuilt on OpenTelemetry. If you start it *and* the Azure Monitor OpenTelemetry Distro in one process, requests are counted twice. See [SDK 3.x and the distro double every request](#sa-m20/h-q965-sdk-3-x-and-the-distro-double-every-request).

Know your defaults too. The distro uses rate-limited sampling (5 traces per second by default at the time of writing; check the current docs). That is fine for a quiet service. It is too strict when you investigate an incident on the tracking API.

**Why ParcelPath cares about log levels at peak.** The console logger has a queue with a limit (2,500 messages by default). When it is full, callers are blocked. A service that logs every lookup at `Information`, at 2,500 requests a second, can stall request threads on logging alone. See [threads blocked on console logging](#sa-m20/h-q984-threads-blocked-on-console-logging-after-a-log-agent-swap).

Do not teach the SDK again here. [OpenTelemetry end to end](#sre-otel) covers the split between API and SDK. [Semantic conventions for 40 services](#sre-otel/h-semantic-conventions-one-vocabulary-for-40-services) covers naming.

**What great candidates add:**
- An observability standard is enforced by the defaults package and an automatic check (does every service send the required resource attributes?), not by a document.
- .NET 10's default propagator is W3C, and it writes the `baggage` header. Anything you put in baggage leaves your system on outgoing calls, unless you remove it ([client email in baggage leaks to a partner](#sa-m20/h-q963-client-email-in-baggage-leaks-to-a-partner)).
- Continuous profiling (measuring code all the time) is part of the standard for busy services ([continuous profiling for a .NET 10 fleet](#sa-m20/h-q966-continuous-profiling-for-a-net-10-brokerage-fleet)).

**Red flags:**
- "Each team picks its own logging library."
- Tracking numbers or retailer names as metric labels.
- No sampling policy, so the bill decides for you.

**Follow-up:** *A team says sampling hides the one slow request they need to debug. What do you change?*

**Answer:** Do not sample metrics, so the SLO stays correct. For traces, do not decide only at the start of a request (head sampling). Also keep errors and slow requests, decided at the end (tail-based sampling in an OpenTelemetry Collector, if you run one).

Raise the rate for the tracking API in peak week. [Head versus tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) explains the choice.

---

### Q50. A popular NuGet package was compromised last month in the news. Design a secure NuGet supply chain for ParcelPath.

> **The idea:** Your build trusts code that others wrote. So control where it comes from, which version you use and what you know about it.

**Short answer:** A supply chain is everything your code is built from. Compromised means an attacker changed it. Control **where packages come from**, **which versions** you use, and **what you know about them**:

- one Azure Artifacts feed with nuget.org as an upstream source (a source behind it);
- **package source mapping**, so each package ID can come from only one source;
- **Central Package Management** and **lock files**, so restores give the same result;
- **NuGet Audit** set to fail on vulnerable direct and indirect packages;
- an **age gate** (wait before using new versions) and a review for new dependencies;
- an **SBOM** (a list of everything inside) per build, and signed images;
- internal packages published only from pipelines, with short-lived credentials;
- a tested runbook for "which services contain package X?"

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

**Where packages come from.** Builds restore from one Azure Artifacts feed. The feed passes requests to nuget.org through an upstream source and keeps a copy of everything used. So if a package is deleted or replaced on nuget.org, your build does not change.

**Package source mapping** in `nuget.config` stops dependency confusion (a public package that copies your internal name). `ParcelPath.*` may only come from the internal feed.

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

With one feed, mapping looks pointless. It matters the day someone adds a second source. If you publish publicly, also reserve your package ID prefixes.

**Which versions.** `Directory.Packages.props` holds every version. With `RestorePackagesWithLockFile` and locked-mode restore in CI (`dotnet restore --locked-mode`), the pipeline builds exactly what was reviewed.

**What you know about them.** NuGet Audit checks packages against known security notices during restore. For projects targeting `net10.0`, it audits indirect (transitive) packages by default. Write the rule clearly, so it does not depend on the target framework:

```xml
<PropertyGroup>
  <NuGetAudit>true</NuGetAudit>
  <NuGetAuditMode>all</NuGetAuditMode>
  <NuGetAuditLevel>moderate</NuGetAuditLevel>
  <WarningsAsErrors>$(WarningsAsErrors);NU1902;NU1903;NU1904</WarningsAsErrors>
</PropertyGroup>
```

Also:

- add an age gate for new versions (Renovate's minimum release age), so a harmful version published today is not used on day one;
- do a light review for any **new** dependency;
- create an SBOM per build and keep it with the image. Then "which services contain package X?" is a query, not a week of searching ([Friday CVE across 900 images without SBOMs](#sa-m19/h-q938-friday-cve-across-900-images-without-sboms)).

**Internal packages.** Publish only from pipelines, never from laptops. For anything published to nuget.org, use trusted publishing (short-lived credentials through OIDC), not long-lived API keys. Check the current nuget.org docs for the CI systems it supports.

The general theory (SLSA levels, lock files, age gates, signing) is in [Secure SDLC](#sec-devsecops/h-dependencies-lockfiles-pinning-install-scripts-and-age-gates). This answer shows the .NET version.

**What great candidates add:**
- A vulnerability gate needs an **exception path with an end date**, or it stops all releases. See [zero-criticals gate freezes releases for three weeks](#sa-m19/h-q939-zero-criticals-gate-freezes-releases-for-three-weeks).
- Build machines are part of the supply chain. New Managed DevOps Pools agents for each job reduce the chance that one build affects another.
- MSBuild targets inside packages run when you build. A harmful package can run code during restore and build. That is why keeping builds isolated matters.

**Red flags:**
- Builds that restore straight from nuget.org with versions that float (change by themselves).
- "We run a scanner", with no SBOM and no owner for the results.
- Publishing internal packages from a developer's machine with a personal API key.

**Follow-up:** *A critical advisory lands for a transitive package on Friday afternoon of peak week. Walk me through the first hour.*

**Answer:**

1. Query the SBOMs to list affected services, and check if the weak code can actually be reached.
2. Set a fixed version in one place, `Directory.Packages.props` (transitive pinning).
3. Let pipelines build again.
4. Release through the normal emergency path (Q52), to the exposed services first.

If there is no fix, apply other protections (a WAF rule, turn the feature off), and record a dated risk acceptance.

---

### Q51. A hotfix reached ParcelPath production through a classic release pipeline with no approval. How do you govern Azure DevOps across 40 services so that can't happen again, without slowing every team down?

> **The idea:** If there is an unsafe shortcut, someone will use it. Make the safe path the only one, and keep it fast.

**Short answer:** Make the **safe path the only path to production**, and keep it fast.

- Turn off creating classic build and release pipelines.
- Every production deployment goes through a YAML pipeline that `extends` a platform template.
- Enforce this with a **required template check** on the production **environments**.
- Add approvals, business-hours checks or exclusive-lock checks where they help.
- Service connections use **workload identity federation**, limited to one environment's resources.
- Branch policies protect `main`.
- Turn on auditing and send the records elsewhere.
- Measure lead time (time from change to production), so the rules do not quietly become a queue.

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

**The controls, and why each one:** the right column is what you say in the interview. For example, don't stop at "we use an exclusive lock". Say "so that two deployments never run into each other".

| Control | What it stops |
|---|---|
| Disable creation of classic build and release pipelines (organisation setting) | New pipelines outside YAML. Then retire the existing classic releases one by one |
| Required template check on production environments and service connections | A YAML pipeline that skips the scan or approval stages |
| Approvals on production environments | Deployment without review. The approvers are service owners, not a central board |
| Exclusive lock check | Two deployments running into each other. The default `lockBehavior` is `runLatest` (check the current docs) |
| Workload identity federation service connections | Long-lived secrets in service connections. Convert those that use the Azure DevOps issuer to the Entra issuer before 1 July 2027 |
| Project-scoped job authorisation and protected resources | A pipeline in one project using another project's connections |
| Branch policies on `main` | Unreviewed code reaching the pipeline at all |
| Auditing on, streamed to Log Analytics | Changes to checks and permissions that nobody notices. It is off by default and keeps records for a limited time |

```yaml
# azure-pipelines.yml in a service repo — shape only
extends:
  template: templates/service.yml@platform
  parameters:
    serviceName: tracking-api
    integrationTests: tests/Tracking.IntegrationTests
    runMigrations: false
```

The platform template defines these stages: build, test, SBOM, scan, canary and production. The production stage deploys to an environment. That environment has the required-template check, pointing at `templates/service.yml` in the `platform` repo at a protected ref.

**Don't slow teams down.**

- Approvals belong to the service owner, not to a weekly board.
- Put the evidence (test results, scan results, change record) into the pipeline run automatically, so the approver only checks a summary.
- Track lead time for changes for each service. If the rules make it longer, fix the process.

[Azure DevOps multi-stage YAML pipelines](#net-azure-devops) covers how. [Guardrails versus gates](#ea-governance/h-guardrails-vs-gates) covers the thinking.

**What great candidates add:**
- Checks belong on **resources** (environments, service connections, agent pools), not in the pipeline YAML. Whoever edits the YAML can remove steps written in it.
- Managed DevOps Pools give a new agent per job by default. This removes one kind of problem where one build affects another ([shared build agents with Contributor everywhere](#sa-m19/h-q935-shared-build-agents-with-contributor-everywhere)).
- Auditors ask for a chain of proof from the code change to the running version ([PCI change evidence chain from Git to Azure](#sa-m19/h-q933-pci-change-evidence-chain-from-git-to-azure)).

**Red flags:**
- A central change board that approves every deployment for 40 services.
- Rules that are only a wiki page and a reminder email.
- Service connections with Contributor rights on the whole subscription, shared by every pipeline.

**Follow-up:** *Who reviews changes to the platform template itself?*

**Answer:** The platform repo has its own branch policy, with required reviewers from the platform and security teams (Sanjay). Template changes have versions and release notes, like the defaults package. Production environments trust one template at a protected ref.

So a change there is the most powerful change in the company, and it gets the strictest review.

---

### Q52. It's Tuesday of peak week. The tracking API needs an urgent fix, and the full pipeline takes 50 minutes. Manoj asks for a way to bypass it. What's your emergency change path?

> **The idea:** Urgent changes will happen, so plan for them in advance. A faster path should still keep the same controls.

**Short answer:** Do not build a way around the controls. Build a **fast lane inside the same rules**. The emergency path uses:

- the same template, with a smaller set of stages agreed in advance (build, critical tests, SBOM and scan, canary);
- the same identities and the same audit record;
- a named approver on call.

A real break-glass (emergency access, for when Azure DevOps itself is down) is a separate procedure. It is rarely used, logged in detail, and always reviewed afterwards. The ParcelPath incident that started this was a way around the rules that "worked" until it did not.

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
- **Same template, different parameter.** `emergency: true` skips the long soak (a long watch period) and the full load test. It never skips the scan, the canary or the approval. It is inside the template, so the required-template check still passes.
- **Who can start it:** only someone with an incident number from the incident record. A pipeline step checks it.
- **Timing agreed in advance:** Manoj's team measures the fast lane at much less than the normal time, illustrative 12 minutes. It runs only critical tests and keeps images cached.
- **Always followed by** the full pipeline on the same commit, so the soak and load tests run afterwards.

**Break-glass, for when the platform itself is down:**

- a sealed procedure with a separate identity, whose rights last only a limited time;
- an alert to Sanjay's team when it is used;
- a manual checklist;
- a required review.

Test it once a quarter. An untested break-glass will not work when you need it.

**The peak-week change policy** goes with this:

- normal changes pause for peak week (a short, planned watch period, not a freeze of many months);
- so the fast lane is the only way to production;
- it still uses canaries, with smaller traffic steps and no schema changes.

See [tax deadline week release strategy](#sa-m19/h-q946-tax-deadline-week-release-strategy) for a similar policy.

**What great candidates add:**
- People usually ask for a way around because the normal pipeline is too slow. Fix that too: stages in parallel, cached restores, split tests.
- Use feature flags (on/off switches), so many "urgent fixes" become configuration changes with their own audit record.
- Show the emergency path on a dashboard. Frequent use is a sign of a deeper problem.

**Red flags:**
- A permanent "hotfix" pipeline with production rights and no checks.
- Skipping the canary because "it's urgent".
- No review after break-glass is used.

**Follow-up:** *Who approves in the fast lane at 02:00?*

**Answer:** The on-call service owner or the incident commander (the person leading the incident), named in the on-call rota. Not a manager who has to be woken up. The approval records the incident number. The aim is a second person who checks, and an audit record, not a chain of command.

---
## Peak, incidents and leadership

### Q53. It's Friday 4 December, the morning of Vikram's list. He asks you to run a peak-readiness review before 15 December. What does it cover, and what comes out of it?

> **The idea:** A readiness review asks for evidence, one user journey at a time. It checks load, failures, limits and dependencies.

**Short answer:** A peak-readiness review is an **organised check, with evidence, of each critical journey** (main user path) against the expected peak. You do it with the service owners. It is not an inspection by outsiders.

For each journey (tracking lookup, booking, label printing, push notifications), check:

- the expected load, and the evidence that it is handled (a load test shaped like the peak);
- known ways it can fail, and the protections (timeouts, circuit breakers, reduced modes);
- capacity and quotas (limits);
- dependencies (carriers, Redis, SQL, Service Bus);
- observability and alerts;
- runbooks, the on-call rota and the change policy for peak week.

The result is a short list of **actions with owners and dates**, and a written list of **accepted risks**.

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
  OUT --> RISK["Accepted risks<br/>signed by Vikram"]
```

**The checklist ParcelPath used, per journey:**

| Area | Question | Evidence that counts |
|---|---|---|
| Load | Does it meet p99 300 ms at peak rate, for an hour, not five minutes? | An Azure Load Testing run at the peak profile, with the results linked |
| Dependencies | What happens when the slowest carrier API takes 10 s? | Resilience settings, and the result of a test that injects faults |
| .NET runtime | Any sync-over-async, thread-pool growth or GC pauses under load? | Thread-pool queue length and GC numbers from the load test |
| Data | Are query plans stable? Spare room in the connection pool? | Query Store, pool use at peak load |
| Cache | Hit rate, and behaviour when Redis is slow or emptied | A test with the cache turned off for a few minutes |
| Capacity | Minimum replicas, scale rules, quotas, Service Bus and SQL limits | A plan to scale up in advance, quota checks |
| Degraded modes | What do retailers see if tracking history is slow? | A feature flag to show the last known status from cache |
| Operations | Alerts tested, runbooks up to date, rota filled, incident roles named | The result of a practice drill |

**Run it like a game day (a practice of failures), not a meeting.** The strongest evidence is a rehearsal:

- add delay to the carrier gateway, and see if the tracking API still behaves well;
- empty Redis in a test environment, and watch SQL;
- stop a replica during the load test.

Azure Chaos Studio and Azure Load Testing do most of this. See [game days](#sre-postmortems-chaos/h-gamedays) and [load testing](#services-scale/h-7-load-testing-with-azure-load-testing).

**What great candidates add:**
- The review is **blameless and done together**. Teams bring their own evidence and gaps. A review that punishes gaps teaches teams to hide them.
- Order the work by effect at peak and time to fix (the four-part chart in "How to use this tier"). Say no to improvements that cannot be released safely before 15 December.
- Repeat the review after peak, looking back: which risks happened, and which protections worked.

**Red flags:**
- "All services are green on the dashboard, so we're ready."
- A checklist with no links to evidence.
- A long action list with no owners or dates.

**Follow-up:** *Two teams can't finish their load tests before peak. What do you do?*

**Answer:** Say the gap clearly and reduce the risk:

- give those services plenty of extra capacity in advance;
- add a reduced mode or a rate limit in front of them;
- put their owners on the peak rota;
- record the accepted risk with Vikram.

Then plan the tests for the start of January.

---

### Q54. Show me the capacity model for 9 million tracking lookups an hour on the tracking API.

> **The idea:** Capacity planning turns a business number into requests per second. Then you check each part against it.

**Short answer:** Turn the business number into **requests per second, requests running at once (concurrency) and load on the services behind**. Then check each resource against it, using the measured capacity of one replica.

- 9 million an hour is **2,500 a second on average**. ParcelPath plans and load-tests at **twice peak**, 5,000 a second.
- By Little's law, with a typical latency of 50 ms, that is about 250 requests running at once. At 300 ms it is 1,500.
- With a 90% cache hit rate (illustrative), Azure SQL gets about 500 lookups a second at twice peak.
- Divide by the throughput of one replica, measured in the load test. Add spare room for a lost zone or failure. Set the minimum replicas for peak.
- Then check the limits nobody remembers: connection pools, SNAT, Redis connections and Service Bus throughput.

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

> **Interviewer:** "2,500 a second. That was quick. Are you happy with it?"
>
> **Candidate:** "No. It's the average of an hour, and shoppers don't take turns. For example, a retailer sends an email, and thousands of people tap in the same minute."

**The arithmetic, written out (all illustrative except the 9 million):**
- 9,000,000 ÷ 3,600 = **2,500 requests a second** on average across the peak hour.
- **Twice peak → 5,000 a second.** Retailer email campaigns and mobile push messages make traffic jump up and down within the hour. So on 9 December, ParcelPath decided to go ahead based on a load test at twice peak. Check this factor against last year's minute-by-minute data, not a guess.
- **Little's law**: requests running at once = arrival rate × time in the system.
  - 5,000 × 0.05 s = 250.
  - If latency gets worse, to 300 ms: 5,000 × 0.3 s = 1,500 running at once.
  - In the week-one stall, about 1,100 lookups a second, each taking several seconds on average, meant thousands running at once. That is why scaling from 12 to 30 replicas did not help.
  - So latency problems become capacity problems. Slow requests hold threads, connections and memory for longer ([Little's law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn)).
- **Replicas**:
  - say the load test shows one replica handles 250 requests a second, within the p99 budget, at 70% CPU;
  - then twice peak needs 20 replicas;
  - add spare room for losing a zone and for deployments;
  - set the minimum to around 26 replicas for peak week.
- **Database**:
  - 10% cache misses at twice peak = 500 SQL lookups a second;
  - spread over 26 replicas, that is about 19 a second each;
  - with a 20 ms query, each replica needs less than one connection on average. That is far below SqlClient's default Max Pool Size of 100, **unless** queries slow down or a blocking call holds connections. Watch pool use in the load test, not on paper.

**The .NET-specific limits:**
- **Thread pool:** use async all the way down. If not, the requests running at once become blocked threads, and the pool grows slowly. That was the week-one incident ([sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool)).
- **Outgoing connections:** `IHttpClientFactory` with shared handlers, and enough SNAT ports for calls to carriers ([SNAT exhaustion despite IHttpClientFactory](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory)).
- **GC and memory:** container memory limits and GC mode, measured during a burst ([DATAS versus Server GC for burst latency](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency)).

**What great candidates add:**
- The cache hit rate is the number that changes the model the most. Going down from 90% to 80% doubles the SQL load. Plan for an empty or flushed cache.
- You check a capacity model with load tests, and then with the first hour of the real peak. Update the model with what you see.
- For a peak you know about, scale up in advance. Do not depend on how fast autoscale reacts.

**Red flags:**
- Dividing the daily total by 86,400 and calling it the peak.
- Planning for the average hour with no extra for bursts.
- Replica counts guessed from CPU, not from the measured throughput of one replica.

**Follow-up:** *What happens to your model if the carrier API slows from 200 ms to 5 s and the tracking API calls it inline?*

**Answer:** The number of requests running at once becomes more than ten times higher. Threads and connections stay busy. The API falls over, even though its own code is fine.

That is why carrier data comes from a cache or a background refresh. The live call has a short timeout and a circuit breaker. The tracking page shows the last known status when the carrier is slow ([HttpClient, resilience and caching](#net-http-resilience)).

---

### Q55. You lead the blameless review of ParcelPath's week-one incident, where a change by Neha pushed the tracking API's p99 to 14 seconds. How do you run it?

> **The idea:** A blameless review studies the system that allowed the mistake. People learn more when they feel safe.

**Short answer:** Start from the rule that **the system allowed this change**. So you investigate the system.

- Build a timeline of facts from telemetry (system data) and chat.
- Talk to people privately first.
- Ask "how did this make sense at the time?", not "why did you do it?".
- Find **contributing factors** (things that helped it happen) in code, tools, review, testing, observability and process. Do not look for one root cause.
- Agree a few **actions that change the system, with owners and dates**.
- Protect Neha: no names in the summary. Include her view in the document, because she knows most about what the system made easy.

**Full answer:**

**What happened, in short** (the full timeline is on [the ParcelPath story](#net-story) page).

- On Tuesday 1 December, Neha added the delivery-window information that Divya had promised retailers.
- The tracking response is built by a mapper (code that converts data) that has always been synchronous. So she added a synchronous method to the shared `ParcelPath.Common` library. Inside it, she called the async carrier client with `.GetAwaiter().GetResult()`.
- A senior engineer approved it. 31 unit tests passed, against a mock that returned an already finished task. So nothing ever waited.
- The new revision got 100% of traffic at 10:40.
- By 12:10, with lunchtime load, blocked threads piled up faster than the thread pool added new ones. p99 reached 14 s with CPU at 18%.
- Manoj moved traffic back to the previous revision at 12:31. The service had been above its SLO for about 43 minutes.

[Async, threads and memory](#net-async-memory) explains how this happens.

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
1. **Write down the rules** before the meeting: this review is about how our system made this result likely. Nobody is punished for an honest account. Vikram signs it too.
2. **Build the timeline from evidence**: deployment records, traces, thread-pool numbers, alerts, chat. Note when each sign could first be seen and who saw it. At ParcelPath, the dashboards were green except for latency. The thread-pool queue could be seen only when Kavita ran `dotnet-counters`.
3. **Talk one to one first**, starting with Neha, so she can tell her story without an audience. Ask what she wanted to do, what she looked at, and what told her it was safe.
4. **Run the meeting with a facilitator (meeting leader) who was not involved**, a note taker, and the people closest to the work. Go through the timeline and collect contributing factors.
5. **Write actions that change the system**:
   - analyser rules that make blocking on async a build warning now, and an error in January (Neha offered to own them);
   - a load-test gate on the tracking API's pipeline;
   - canary revisions and an approval check on Container Apps environments;
   - integration tests with a fake carrier that really waits;
   - an alert on thread-pool queue length;
   - the delivery window released again as an async call, with a timeout, a cache and a feature flag.

   Each one has an owner and a date.
6. **Follow through**: track actions until they are closed in the platform task list, and report on them every month ([action items that actually close](#sre-postmortems-chaos/h-action-items-that-actually-close)).

**What great candidates add:**
- "Human error" is where the investigation **starts**, not where it ends ([why blame makes systems less safe](#sre-postmortems-chaos/h-why-blame-makes-systems-less-safe)).
- Look for the factors that would also catch the next person. If a senior engineer could have made the same change and passed the same review, the review is the problem.
- Share the report widely. Other teams learn more from an honest review than from a new standard.
- The encyclopedia's [clean-up script deletes production and the request for a name](#sa-m20/h-q1000-clean-up-script-deletes-production-and-the-request-for-a-name) covers what to do when leaders ask who did it.

**Red flags:**
- "Root cause: developer error. Action: more training."
- Naming Neha in the summary or the action list.
- A long action list with no owners, or actions nobody tracks.

**Follow-up:** *A senior leader asks you privately for the name of the developer. What do you say?*

**Answer:** Say that the review found the system allowed a reasonable change to cause an outage, and the actions fix the system. A name does not reduce the risk. It makes the next person hide their mistake, which makes the next incident longer.

If there were a question of harm done on purpose, that would be a separate HR process. Nothing in this incident suggests that.

**Follow-up:** *How do you know the review worked?*

**Answer:** The actions are closed on time. The analyser and the thread-pool alert catch the next case in CI or in a canary. And people keep reporting near-misses (problems that almost happened). If fewer near-misses are reported after a review, that is a warning sign, not a success.

---

### Q56. At the end of your first month, Vikram asks for a one-page technical strategy for ParcelPath's .NET estate for the next 12 months. What's on it?

> **The idea:** A strategy says what is wrong, what you choose and what you will do. Keep it short enough to act on.

**Short answer:** A diagnosis (what is wrong), a few choices, and the actions that follow from them. All of them can be measured.

- **Diagnosis:** the systems are not consistent (versions, defaults, pipelines). They are weak at peak (sync-over-async, carrier calls inside the request, slow scale-out). They are poorly controlled (classic releases, no telemetry standard).
- **Choices:**
  - one LTS target and an upgrade every two years;
  - a golden path run as a product;
  - Container Apps as the default host;
  - joining tightly connected services into a modular monolith;
  - tenant isolation in two layers;
  - control through templates and environment checks.
- **Measures:** services on a supported LTS, and services on current defaults. Also lead time for changes, and change failure rate (share of changes that cause problems). Also p99 and SLO results at peak, and cost per million lookups.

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
| Diagnosis | 11 of 40 services were out of support. Three ways to log, two ways to deploy. The tracking API failed its peak SLO in week one. A hotfix reached production without approval |
| Guiding policy | Make the right way the easy way. Make the outside of services standard, not the inside. Change in small steps that can be undone |
| Q1 actions | Finish the LTS upgrade. Retire classic releases. ServiceDefaults 3 on all services. Move the tracking API's carrier calls off the busy path |
| Q2 actions | Booking modular monolith, phase 1. Tenant isolation tests in every pipeline. SBOMs and NuGet audit gates |
| Q3 actions | AOT trial on one edge API. Cost-per-unit reports for each team. Move to Azure Managed Redis finished |
| Q4 actions | Peak game days in October. Capacity model updated from load tests. A CI job to get ready for the next LTS |
| Measures | Share of services on a supported LTS and current defaults. Lead time for changes. Change failure rate. Peak SLO results. Cost per million lookups |
| Not doing | Moving to AKS. A required AOT programme. A central change board |

> **Interviewer:** "Which row will people argue about?"
>
> **Candidate:** "The last one. Everybody likes a plan until it says no to their idea."

**What great candidates add:**
- A **"not doing"** list. It shows that you made choices.
- Each action names an owner (Manoj for the platform, Kavita for tracking performance, Sanjay for the supply chain, Deepak for quality checks, Divya for retailer isolation tiers).
- The strategy is checked against its measures every quarter, and changes when the evidence changes.

**Red flags:**
- A list of technologies with no diagnosis.
- No measures, or measures that nobody can calculate today.
- A plan that needs a stop on all releases to deliver it.

**Follow-up:** *Vikram says the plan has too much platform work and not enough features. How do you respond?*

**Answer:** Explain the choice in his terms. The platform work lets eight teams release features faster and more safely. So show lead time and change failure rate now, and the target.

Offer a smaller first quarter that keeps the three items with the clearest gain (the LTS upgrade, retiring classic releases, the fix on the busy tracking path). Let the measured results earn the rest.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| .NET 8 and .NET 9 end of support? | 10 November 2026. |
| .NET 10 end of support? | 14 November 2028 (LTS, released November 2025). |
| .NET 11? | STS, released 10 November 2026, supported to 14 November 2028. |
| STS support length now? | Two years. |
| Functions in-process model? | Support ended 10 November 2026. Move to the isolated worker. |
| Where do shared target framework settings live? | `Directory.Build.props`. Package versions in `Directory.Packages.props`. |
| Pin the SDK? | `global.json` with a patch roll-forward. |
| Golden path in one line? | The easiest way to build a service is also the right way. |
| Defaults: package or template? | Package for what changes over time, template for what is written once. |
| Distributed monolith signal? | Services always deployed together, chains of waiting calls, shared tables. |
| EF Core 10 tenant filters? | Named query filters, so `IgnoreQueryFilters(["SoftDelete"])` keeps the tenant filter. |
| Second tenant layer? | Azure SQL row-level security with `SESSION_CONTEXT`. The app user is not the owner. |
| Per-tenant connection strings? | Each gets its own pool. Default Max Pool Size 100 per pool. |
| Default host for APIs at ParcelPath? | Azure Container Apps. |
| Native AOT? | Per service, minimal APIs, source-generated JSON, test the published program. |
| Latency budget unit? | p99 per journey, split per step. Never the average. |
| Cost budget unit? | Cost per million tracking lookups. |
| Two telemetry SDKs in one process? | Never. Application Insights 3.x and the distro count everything twice. |
| Distro default sampling? | Rate-limited, 5 traces per second (check the current docs). |
| Console logger queue default? | 2,500 messages, blocks when full. |
| NuGet dependency confusion fix? | Package source mapping. |
| NuGet Audit for `net10.0`? | Indirect packages audited by default. Set `NuGetAuditMode` clearly. |
| Classic pipelines? | Turn off creation at organisation level. Retire existing releases. |
| Enforce the template? | Required template check on environments and service connections. |
| WIF issuer deadline? | Convert connections with the Azure DevOps issuer to the Entra issuer before 1 July 2027. |
| Azure DevOps auditing? | Off by default. Turn it on and send it to Log Analytics. |
| 9 million an hour is? | 2,500 requests a second on average. |
| Little's law? | Running at once = arrival rate × time in system. |
| Blameless review's first rule? | The system allowed it. Investigate the system. |

## Where to go next

- [Tier 1](#net-interview-tier1): C#, async, ASP.NET Core and EF Core basics.
- [Tier 2](#net-interview-tier2): performance, resilience, identity and pipelines.
- [The ParcelPath story and cross-link map](#net-story) and the [cheat sheet and .NET on Azure decision matrix](#net-cheatsheet).
- Chapters: [what's new in .NET 10 and C# 14](#net-modern-dotnet), [async, threads and memory](#net-async-memory), [ASP.NET Core](#net-aspnetcore), [EF Core 10](#net-efcore). Also [HttpClient, resilience and caching](#net-http-resilience), [Azure SDK and passwordless identity](#net-azure-sdk-identity), [containers and Native AOT](#net-hosting-aot). Also [Aspire](#net-aspire), [Azure DevOps pipelines](#net-azure-devops), [testing and quality gates](#net-testing).
- Related tracks: [OpenTelemetry end to end](#sre-otel), [postmortems and chaos](#sre-postmortems-chaos), [incident command](#sre-incident-command/h-the-four-roles). Also [SLOs and error budgets](#sre-slos), [secure SDLC](#sec-devsecops), [AKS versus Container Apps](#k8s-aks-vs-aca). Also [modular monolith and DDD](#dp-modular-monolith-ddd), [FinOps](#ea-finops), [governance as code](#ea-governance), [tech strategy](#ea-tech-strategy).
- Solution Architect encyclopedia: [Module 9, .NET runtime and concurrency](#sa-m09), [Module 10, .NET web APIs and data access](#sa-m10). Also [Module 19, Zero Trust and DevSecOps](#sa-m19), [Module 20, HA, observability and live debugging](#sa-m20).

## Summary

- At principal level, explain the choice, the trade-off and how you'd roll it out.
- Prefer one supported standard, shared templates and measured drift.
- Make the safe way the easy way, including for urgent changes.
- Turn goals for speed and cost into checked numbers.
- Fix systems, not people.

## Next steps

- [Cheat sheet and .NET on Azure decision matrix](#net-cheatsheet)
- [The ParcelPath story and cross-link map](#net-story)
- [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops)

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
