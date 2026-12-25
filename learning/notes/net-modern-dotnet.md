---
title: Ch 1 · What's new in .NET 10 and C# 14
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath moved 11 services off .NET 8, which had no support since 10 November 2026, two weeks before peak. It covers the .NET support policy (LTS, STS, staying on the latest patch and why .NET 10 was chosen over .NET 11 for this upgrade), what C# 14, the .NET 10 runtime and libraries, the SDK, ASP.NET Core 10 and EF Core 10 change for services, the breaking changes that hurt when you jump from .NET 8, the upgrade method (global.json, Directory.Build.props, central package management, NuGet audit, analyzers and the GitHub Copilot upgrade agent), releasing the change across 40 services with canary revisions, and what .NET 11 tells us.
---

10 November 2026 was a normal Tuesday at ParcelPath. No alarm, no ticket, no red light. Something ended that day, and nobody looked at the calendar until three weeks later. After this chapter, you can read the support dates, choose a version, and move many services to it in safe steps.

## Learning objectives

After reading this page, you'll be able to:

- Explain what LTS, STS and "supported" mean for your services
- Choose between .NET 10 and .NET 11 for an upgrade
- Find the breaking changes that can hurt when you jump from .NET 8
- Plan an upgrade in waves with canary revisions

## In short

.NET releases a new major version every November.

- **Even-numbered releases are LTS** (long-term support, three years).
- **Odd-numbered releases are STS** (standard-term support, now two years).

Both get a patch (small fix release) on Patch Tuesday in most months. You only get support if you run the **latest patch**.

These dates matter in December 2026:

- **Support for .NET 8 (LTS) and .NET 9 (STS) ended on 10 November 2026.** Their last patches were 8.0.34 and 9.0.23. Nothing more is released for them, not even security fixes.
- **.NET 10 (LTS)** was released on 11 November 2025 and is supported to **14 November 2028**. The current patch is **10.0.16** (8 December 2026).
- **.NET 11 (STS)** was released on **10 November 2026**, and is also supported to **14 November 2028**. It is generally available (a full release), not a preview. The current patch is 11.0.1.

**C# 14** ships with .NET 10. The main new features for service code are:

- **extension members** (extension properties and static extensions)
- the **`field` keyword**
- **null-conditional assignment** (`order?.Status = ...`)
- **`nameof` on unbound generics**
- **implicit span conversions**
- **modifiers on simple lambda parameters**
- **partial constructors and events**
- **user-defined compound assignment**

**.NET 10** brings:

- a faster JIT (the compiler that runs while your app runs). It has more devirtualisation (direct calls instead of virtual ones) and more small objects on the stack. It also handles structs and code layout better
- stricter JSON options
- a NuGet audit (security check) that includes indirect packages, on by default
- **ASP.NET Core 10**: built-in validation for minimal APIs, OpenAPI 3.1, Server-Sent Events, automatic freeing of pooled memory
- **EF Core 10**: named query filters, `LeftJoin`, complex types as JSON, the Azure SQL `json` type, better handling of lists as parameters

This upgrade method worked for ParcelPath:

1. **List** every service's target framework and packages.
2. **Fix the SDK version** with `global.json`. Set the target framework, analysers and audit once in `Directory.Build.props`. Manage package versions in one place, `Directory.Packages.props`.
3. **Read the breaking-change lists for every version you skip** (9 and 10, plus EF Core 9 and 10, plus ASP.NET Core 10). Turn each one that affects you into a test.
4. **Upgrade shared libraries first.** Then upgrade services in waves (groups) ordered by risk. Each goes through a **canary revision** (a new version that gets a small share of traffic) with clear rules to continue or go back.
5. **Make up-to-date runtimes a rule** that the pipeline checks. Then nobody is ever surprised again by a runtime with no support.

Microsoft's .NET Upgrade Assistant is **deprecated** (old, to be removed). Microsoft now recommends the **GitHub Copilot upgrade agent**, which checks your code, plans and commits each step. Review its output like any other pull request.

## Words you need

| Word | Simple meaning |
|---|---|
| Runtime | The .NET software that runs your compiled app |
| SDK | The tools that build your app |
| TFM | Target framework moniker, such as `net10.0` |
| LTS / STS | Three years of support / two years of support |
| Patch | A small release with fixes, such as 10.0.16 |
| Patch Tuesday | The second Tuesday of the month, when patches come out |
| Breaking change | A change that can stop old code from working the same way |
| Base image | The ready-made container image you build yours on |
| NuGet | The package system for .NET |
| Transitive package | A package you get because another package needs it |
| Canary | Releasing to a small share of traffic first |
| JIT | The compiler that turns code into machine code at run time |
| GC | Garbage collector: it frees memory that is no longer used |
| Multi-target | Build one library for more than one .NET version |

## The support cliff two weeks before peak

This story shows why the upgrade mattered. Eleven services had no support, and the busiest time of the year was close.

### Tuesday 1 December, 10:30: the column that stopped you

The spreadsheet had 40 rows and a column named "TFM". Most cells in the column said `net10.0`. You were reading past it with your first coffee when the pattern broke: eleven cells said `net8.0`. One of them, `label-print`, had a note: "in-process, ask Manoj". Peak was fourteen days away.

You started at ParcelPath on Tuesday 1 December 2026. By 10:30 you had read access to Azure DevOps and to the spreadsheet of every service, kept by **Manoj**, the platform lead. One column worried you.

Eleven of ParcelPath's 40 services still targeted **.NET 8**. Support for .NET 8 ended on 10 November 2026, three weeks earlier, on the same day as .NET 9. The label-printing Azure Functions app was one of the eleven. It still used the **in-process model**, and support for that also ended on 10 November 2026.

Nobody had hidden this. The engineering wiki had a page called "Runtime versions", last edited in March. The 29 services on .NET 10 were the ones that teams happened to be changing anyway. The other eleven worked, so nobody had opened them.

```mermaid
pie title ParcelPath production services by runtime, 1 December 2026
  ".NET 10, supported" : 29
  ".NET 8, out of support since 10 Nov" : 11
```

*More than a quarter of the services were on a runtime that will never get another security fix.*

**Sanjay**, the security engineer, had already seen this from his side. The image registry scanner had marked every one of the eleven images. "These are not tasks for later," he said. "They are systems with no security fixes."

### What the eleven were

Manoj took the list from the pipeline definitions, not from the wiki. That was the first good sign.

| Service | Hosting | What it does | Peak exposure |
|---|---|---|---|
| `scan-ingest-worker` | Container Apps | Reads carrier scan events from Service Bus into Azure SQL | High |
| `booking-api` | Container Apps | Retailer delivery bookings | High |
| `webhook-dispatcher` | Container Apps | Status callbacks to retailers | High |
| `notification-push` | Container Apps | Mobile push for "out for delivery" | High |
| `returns-api` | Container Apps | Returns booking | Medium |
| `pod-images-api` | Container Apps | Proof-of-delivery photos | Medium |
| `address-lookup` | Container Apps | Postcode and address search for booking | Low |
| `billing-export` | Container Apps job | Nightly retailer billing files | Low |
| Two older APIs | App Service | Legacy retailer and reporting APIs | Medium |
| `label-print` | Azure Functions, **in-process model** | Labels for depots | High |

The other services depend on these:

- Every tracking lookup needs `scan-ingest-worker` to have saved the latest scan.
- Every "out for delivery" message goes through `notification-push`.
- Every retailer integration learns about delivery through `webhook-dispatcher`.

### What "out of support" actually means

**Vikram**, the CTO, asked the question that every CTO asks: "It is running fine. What really changes?"

You explained it with a car. The car still drives on the day the maker stops making parts for it. What changes is that when something breaks next time, there is no part. For a runtime, the "part" is a security patch:

- **No more patches.** On 8 December, Patch Tuesday, Microsoft released 10.0.16 and 11.0.1. The release data marks both as security releases. There was nothing for 8.0, and there never will be.
- **"Supported" means the latest patch.** Microsoft's policy is very clear: you must run the latest patch to get support. A .NET 10 service on an image from July is not really supported either.
- **Platforms move on.** App Service stops patching its built-in stacks after a runtime's support ends. Scanners and auditors report it. Library authors stop testing with it.
- **Packages move on.** New package versions drop old target frameworks over time. So a security fix in a library you use may come only for `net10.0`.

"So it does not break today," Vikram said. "The problem is this: if someone finds a security hole, we cannot fix it quickly."

"Yes. And then the fix would be an urgent runtime upgrade, maybe during peak. That is the worst time to learn what the upgrade breaks."

### The decision: learn in December, ship in January

The easy idea was to upgrade all eleven before the fifteenth. You argued against it. That argument is the most useful thing in this chapter.

An upgrade from .NET 8 to .NET 10 crosses **two major releases**, plus EF Core 9 and 10 and ASP.NET Core 10. Most things that break are changes in behaviour: start-up order, logging, connection pools, query plans, and GC behaviour when traffic jumps.

You only find these with realistic traffic. Say you upgrade eleven services in the two weeks before peak. You replace one known risk (no patches for a few weeks) with eleven unknown ones (new behaviour under peak load). And you have no time to recover.

So you split the work:

- **December, before the freeze: make the upgrade boring.** List everything and fix the SDK version. Use central package management, build shared libraries for both versions, and turn the breaking-change review into tests. Then **upgrade every service on a branch**. **Run it in staging under a load test with traffic bursts**. Nothing goes to production.
- **During peak: limit the risk.** Vikram signs a written acceptance of the risk, and other protections are put in place. There is also a **break-glass plan** (emergency plan). Microsoft may announce a vulnerability (security hole) that matters for these services during peak. Then release the tested .NET 10 branch of each affected service through an emergency canary. The hard learning is already done.
- **January: release in waves.** From 4 January, waves ordered by risk go to production, each through a canary revision. On the way, `label-print` moves to the isolated worker and the two App Service APIs move to Container Apps ([Chapter 7](#net-hosting-aot) explains this hosting decision).

"The .NET 8 upgrade matters more for the whole year than for these two weeks," you told Vikram. "It goes in January with a plan, not in peak week with only hope." He signed the risk acceptance that afternoon.

The protections for the two peak weeks were small but real:

- Each of the eleven is either behind Azure Front Door or has no public access at all. Sanjay confirmed that the WAF (web application firewall) policy covered them.
- Sanjay subscribed to .NET security notices and the monthly release notes. His rule: review each one on the same day.
- Each service's tested .NET 10 branch and image were kept up to date. So the emergency plan was just a deploy, not a project.

### December: what the staging upgrades found

**Neha**, in her first year at ParcelPath, offered to do `scan-ingest-worker`. She worked with **Kavita**, who owns the tracking API and its performance. Neha changed `net8.0` to `net10.0`, updated the Microsoft packages, fixed two compiler warnings and opened a pull request.

It built, the unit tests passed and it was deployed to staging. The process did not ask her to do anything else. That was the real problem.

**Deepak**'s smoke test (quick basic check) in staging caught a problem. It measures the first five minutes after a new revision starts. `scan-ingest-worker` was suddenly sending a huge number of calls to Azure SQL for its first two minutes.

- On .NET 8, the worker filled its carrier-code cache in the synchronous part of `ExecuteAsync`, before its first `await`. That part made start-up wait.
- On .NET 10, **`BackgroundService` runs all of `ExecuteAsync` in the background**. So the readiness probe (the "I am ready" check) passed before the cache was full.

This is a documented breaking change, and a sensible one. But the code had silently depended on the old behaviour for two years.

Neha felt terrible. Kavita did not mind. "Your change was right. Our upgrade process was one line long: change the number. We will make it longer."

`address-lookup`, the second trial service in staging, upgraded cleanly but showed two pipeline problems:

1. **Restore** (downloading packages) **failed** with `NU1903` errors. For projects that target .NET 10, the SDK now audits **transitive** (indirect) packages by default, and ParcelPath treats warnings as errors. An old JSON library, used three levels down by a geocoding SDK, had a known high-severity security hole. It had been there for 14 months.
2. **The container base image changed its Linux version.** The default `10.0` tags are Ubuntu 24.04 ("Noble"), and there are no Debian images for .NET 10 at all. A Dockerfile line that installed a Debian package by name had to be checked.

By 11 December, all eleven had a .NET 10 branch running in staging. The review had found five more changes that needed a test (they are in the breaking-change table below). The most expensive one was in `billing-export`, which uses EF Core and Dapper in one transaction.

EF Core 10 now adds an application name to the connection string. So the two end up in different connection pools. Finding this in staging in December, and not in production in January, was the whole point.

```mermaid
gantt
  title ParcelPath .NET 8 to .NET 10 plan, illustrative
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section December, staging only
  Inventory and risk acceptance :done, inv, 2026-12-01, 4d
  Shared libraries multi-target :done, libs, 2026-12-02, 3d
  Staging pilots, two services :done, pilot, 2026-12-03, 2d
  All eleven on branches in staging :done, stg, 2026-12-07, 5d
  section Peak
  Change freeze and peak watch :active, freeze, 2026-12-15, 14d
  section January, production waves
  Wave 1, tracking-path services :w1, 2027-01-04, 5d
  label-print to the isolated worker :fn, 2027-01-04, 10d
  Rebuild on the January patch :patch, 2027-01-13, 1d
  Wave 2, booking and the rest :w2, 2027-01-11, 5d
  Wave 3, App Service APIs to Container Apps :w3, 2027-01-18, 5d
  Old revisions and images retired :tidy, 2027-01-25, 3d
```

*You learn everything risky before the freeze. Everything that touches production happens after it, one canary at a time.*

The rest of this chapter explains each part. It covers the support policy, what is new and what breaks. It covers how to upgrade and how to release it. It also covers what .NET 11 tells you about the next upgrade.

## How it works under the hood

Here you learn the release dates first. Then you see what C# 14, the runtime, the libraries and the frameworks change.

> [!IMPORTANT]
> You're only supported on the latest patch. Being on .NET 10 is not enough.

### The release train: LTS, STS and patch Tuesdays

**In plain English:** every .NET version has a fixed date after which Microsoft stops fixing it. Your job is to always use a version before that date, on its newest patch.

Think of .NET releases as trains that leave the station every November. On the day it leaves, every train is equally fast and safe. The difference is how long the railway keeps maintaining that line:

- **LTS (even numbers: 8, 10, 12)**: three years of free support and patches.
- **STS (odd numbers: 9, 11)**: two years. STS used to last 18 months. It was extended to 24. That is why .NET 9 and .NET 8 ended on the **same day**, and why .NET 10 and .NET 11 also end on the same day.

The comparison is not perfect. A train you are already on keeps running after the line closes. A .NET service keeps running too, and that is exactly why nobody at ParcelPath noticed the eleven. The danger is that you see no change on the day support ends.

```mermaid
timeline
  title .NET support windows that matter to ParcelPath
  section Out of support
    .NET 6 LTS : ended 12 Nov 2024
    .NET 8 LTS : ended 10 Nov 2026, last patch 8.0.34
    .NET 9 STS : ended 10 Nov 2026, last patch 9.0.23
  section Supported on 12 Dec 2026
    .NET 10 LTS : released 11 Nov 2025, supported to 14 Nov 2028
    .NET 11 STS : released 10 Nov 2026, supported to 14 Nov 2028
  section Next on the yearly cadence
    .NET 12 LTS : expected Nov 2027, check the current docs
```

*Two supported versions, one end date. That is why the choice between LTS and STS was interesting this year.*

The policy gives each release phases:

- **Active**: most of its life. It gets fixes for bugs and security.
- **Maintenance**: the **final six months**. It gets security fixes only. For example, for .NET 10 that begins in May 2028.
- **End of life**: no fixes, no updates and no technical help.

```mermaid
stateDiagram-v2
  [*] --> Preview
  Preview --> GoLive: release candidates
  GoLive --> Active: GA in November
  Active --> Maintenance: final six months
  Maintenance --> EndOfLife: end of support date
  EndOfLife --> [*]
  note right of Active
    Functional and security fixes,
    latest patch required
  end note
  note right of Maintenance
    Security fixes only
  end note
```

*Previews are not supported. Go-live builds (the release candidates) are supported in production. After end of life, nothing is supported.*

Patches come on **Patch Tuesday**, the second Tuesday of the month, but Microsoft does not promise a release every month. Patches are cumulative: 10.0.16 contains everything in 10.0.1 to 10.0.15. That is why "always run the latest patch" is practical. You never choose patches one by one. You just build again.

An example from ParcelPath: on 1 December, 29 services were on .NET 10, and their images had been built at different times. On 9 December, the day after Patch Tuesday, all images were checked. 9 of the 29 still had images older than 10.0.14 (illustrative).

They were "on a supported version" but not on a supported patch. This check told the truth. The spreadsheet did not.

> **Boundary check:** "supported" means you are promised fixes. It does not mean you are safe. A supported runtime on last month's patch has known security holes that are already fixed in a newer patch. Also, support covers only the runtime and Microsoft's libraries, not the other companies' packages that you use.

**Edge cases and exceptions:**

- **Self-contained apps bring their own runtime.** App Service patches its built-in stacks, but a self-contained app does not use them. It stays on the runtime it was built with. Build it again after every Patch Tuesday, like a container.
- **Out-of-band releases.** Sometimes Microsoft releases an urgent security patch outside the monthly cycle. Your rebuild pipeline should start when there is a new base image, not on a calendar date.
- **Maintenance means security fixes only.** A normal bug that you find in a runtime's last six months will not be fixed. That is another reason not to start a new service on a version that is close to its end.

> **Aha!** For a service in a container, the runtime patch is in the **base image**, not in your code. A service that has not been built again since July still runs July's runtime, whatever its project file says. Staying on the latest patch is a build-and-deploy task, not a coding task. On App Service's built-in stacks, the platform patches the runtime for you, on its own schedule.

### Why .NET 10, not .NET 11

Manoj argued for .NET 11 at the decision meeting, and he had good points. It is newer and faster in some places. Also, for the first time an STS release has **the same end-of-support date as the LTS before it** (14 November 2028). "If we are upgrading anyway, why not go to the newest?"

**An everyday comparison:** you choose between two car models. One has been on the road for a year, with its first faults already fixed. The other was launched last month. The new one is a bit quicker and has better features, and both warranties end on the same date.

For one family car, either is fine. For forty company vans, you want the model whose problems your mechanics already know. The comparison is not perfect: running two models is expensive.

Every extra runtime means another base image, another patch cycle and another set of breaking changes to follow.

You chose .NET 10 for this upgrade for five reasons:

1. **Maturity.** .NET 10 had 13 months of patches (10.0.16). .NET 11 had one patch, 11.0.1, and had been out for four weeks.
2. **One runtime for all services.** 29 services were already on .NET 10. Moving the other 11 there gave ParcelPath one runtime, one base image, one set of breaking changes and one patch cycle.
3. **A smaller jump.** .NET 11 adds its own breaking changes on top of those in 9 and 10. Some of them: it needs newer **x86-64** processors (`x86-64-v2`), Runtime Async is on for `net11.0` projects, and `IHost.RunAsync` now throws when a `BackgroundService` fails.
4. **Tools and packages.** Azure Functions supports .NET 11 on the isolated worker, but only with a newer build SDK. Some outside packages that ParcelPath uses had not yet published test notes for `net11.0`.
5. **The next LTS is a year away.** With one release a year, .NET 12 (LTS) should arrive in November 2027, well before 14 November 2028. The next move for all services goes to .NET 12, after it has had a full year of patches.

```mermaid
flowchart TD
  Start["New upgrade or new service"] --> Q1{"Is the fleet already<br/>mostly on one version?"}
  Q1 -->|"Yes"| Same["Join the fleet version,<br/>latest patch"]
  Q1 -->|"No"| Q2{"Do you need a feature<br/>only in the STS release?"}
  Q2 -->|"No"| LTS["Choose the current LTS"]
  Q2 -->|"Yes"| Q3{"Can the team upgrade<br/>again within two years?"}
  Q3 -->|"Yes"| STS["Choose STS for that service,<br/>record the end date"]
  Q3 -->|"No"| LTS
  Same --> Gate["Pipeline gate checks<br/>support phase every build"]
  LTS --> Gate
  STS --> Gate
```

*The default is simple: the current LTS, on the latest patch. STS is an exception that you choose with good information, and you write down its end date.*

> **Boundary check:** this reasoning is for services already on .NET 10, in December 2026. A brand new service could sensibly start on .NET 11, if its owner will upgrade it again. The decision flow above allows that. It only makes you write down the end date.

**Edge cases and exceptions:**

- **Shared libraries decide for you.** A `net11.0` service can use a library that targets `net10.0`, but not the other way round. Keep shared libraries on the common version, or build them for both.
- **C# 15 is not available on `net10.0`.** A developer who wants unions in a `net10.0` service cannot get them by forcing `LangVersion`. That is a reason to record a `net11.0` exception, not to use a workaround.

> **Mini-challenge:** in February, Divya asks for a new "retailer insights" service. Its developer wants to use C# 15 unions for the result types. All services are on .NET 10. Does the decision flow allow `net11.0`, and what must be written down?
>
> <details><summary>Answer</summary>
>
> Yes, if the service has a named owner who can upgrade it again within two years. Record the exception with its end date, 14 November 2028 (the same as .NET 10's), and the plan to move it to .NET 12 with the other services. The shared libraries it uses stay on `net10.0` (which `net11.0` can use). The rebuild pipeline gets one more base image line for it. Nothing else changes.
>
> </details>

> **Interview tip:** Do not say "always LTS". Say: "Use LTS by default for many services. Allow STS for a service that needs a feature and has an owner who will upgrade it again. In both cases, let automation enforce the end dates." The rule matters more than the label.

### C# 14: the features that matter in service code

The C# version depends on the target framework. A project that targets `net10.0` gets **C# 14** by default. One that targets `net11.0` gets C# 15. Microsoft supports C# 14 on .NET 10. So do not try to use it on `net8.0` by forcing `LangVersion`.

**In plain English:** almost everything in C# 14 only changes how the compiler reads your code. Your service behaves the same when it runs, and the code is shorter. The two exceptions are a member named `field` and span methods in expression trees. Both are explained below.

This is what each feature means for ParcelPath's code, starting with the ones you will see most often.

#### Extension members

Extension methods have existed since C# 3. C# 14 adds a new **`extension` block**. In it you can also declare **extension properties**, **static extension members** (you call them like static members of the type) and even **user-defined operators**.

It is like sticking new properties onto a type that you do not own, such as a DTO generated from a carrier's OpenAPI document, without wrapping it. The comparison is not perfect: a sticky note can carry new information, but an extension property cannot.

It stores nothing of its own, so it can only calculate from what the type already holds.

```csharp
public static class CarrierScanExtensions
{
    // Instance extension members for CarrierScan
    extension(CarrierScan scan)
    {
        public bool IsDelivered => scan.StatusCode is "DLV" or "DLV-SAFE";

        public bool IsStale(TimeProvider clock, TimeSpan maxAge) =>
            clock.GetUtcNow() - scan.ScannedAt > maxAge;
    }

    // Static extension members: called as CarrierScan.Unknown(...)
    extension(CarrierScan)
    {
        public static CarrierScan Unknown(string trackingNumber) =>
            new(trackingNumber, "UNK", DateTimeOffset.MinValue);
    }
}

// Usage
if (scan.IsDelivered) { /* ... */ }
var placeholder = CarrierScan.Unknown(trackingNumber);
```

Old extension methods still work, and you can use both styles together. The new style is most useful for properties, which used to need awkward `GetX()` methods.

> **Boundary check:** extension members change how code reads, not what the type is. Serialisers, mappers that use reflection and EF Core do not see extension properties. So `IsDelivered` never appears in JSON and cannot be part of a database query.

**Edge cases and exceptions:**

- **The type's own members always win.** If the carrier's next generated DTO adds its own `IsDelivered`, your extension is no longer called, and nobody tells you. The carrier's meaning replaces yours. Give extensions on generated types a prefix, or add a test that fixes the behaviour.
- **EF Core cannot turn them into SQL.** `db.Scans.Where(s => s.IsDelivered)` compiles, then fails at run time, because EF cannot see inside the extension. Write the condition directly in the query, or as a reusable expression.

#### The `field` keyword

Before C# 14, adding one line of checking to an auto-property meant declaring a backing field and writing both accessors (get and set). Now you can use the field that the compiler creates, with the word `field`:

It is like a drawer that was always built into the desk but had no handle. C# 14 adds the handle.

```csharp
public sealed class TrackingQuery
{
    public required string TrackingNumber
    {
        get;
        init => field = TrackingNumbers.Normalise(value)
            ?? throw new ArgumentException("Invalid tracking number.", nameof(value));
    }
}
```

**Edge cases and exceptions:**

- **Deserialisation (reading JSON into objects) runs the accessor.** `System.Text.Json` sets `TrackingNumber` through the `init` accessor. So the clean-up and the exception also run on every incoming request. That is usually what you want. Just expect the exception to appear as a 400 and not deep inside your handler.
- **It is easy to skip checks in an accessor.** Other members of the class can still assign `field` directly. Keep the rule in one place.

> **Watch out!** If a type already has a member called `field`, the meaning changes inside property accessors. The compiler warns you. Use `@field` or `this.field`, or rename the member. Search for it before the upgrade: `grep -rn '\bfield\b' --include='*.cs'`.

#### Null-conditional assignment

`?.` and `?[]` now work on the **left** side of an assignment or compound assignment (such as `+=`). The right side only runs if the left side is not null:

```csharp
// Before
if (cachedParcel is not null)
{
    cachedParcel.LastServedAt = clock.GetUtcNow();
}

// C# 14
cachedParcel?.LastServedAt = clock.GetUtcNow();
cachedParcel?.ServeCount += 1;   // compound assignment works; ++ and -- don't
```

It is a small change that removes a lot of extra code in mapping and caching.

It is like "leave the parcel with the neighbour, but only if someone is home". If nobody is home, the parcel is not left, and nobody tells you.

> **Boundary check:** `?.` on the left hides nulls. If a null `cachedParcel` is a bug, this line now does nothing without telling you. Before, it threw an error. Use it where null is a normal state, not to silence a `NullReferenceException`.

**Edge cases and exceptions:**

- **The right side does not run when the target is null.** `cachedParcel?.Version = NextVersion()` does not call `NextVersion()` at all. So anything that call would change does not happen.
- **No `++` or `--`.** Use `+= 1`, as the example does.

#### `nameof` on unbound generics, lambda modifiers, partial members and operators

- **`nameof(List<>)`** now works and returns `"List"`. It is useful in logs and diagnostics for generic handlers: `nameof(IRequestHandler<>)`. It ignores the number of type parameters, so `nameof(Func<>)` and `nameof(Func<,>)` both return `"Func"`. Do not use it as a unique key.
- **Simple lambda parameters can take modifiers** such as `out`, `ref`, `in` and `scoped` without writing the types:

  ```csharp
  delegate bool TryParse<T>(string text, out T result);

  TryParse<TrackingNumber> parse = (text, out result) =>
      TrackingNumber.TryParse(text, out result);
  ```

- **Partial constructors and partial events** finish the set that started with partial methods and properties. They matter mostly to authors of source generators (tools that write code). You will see them in generated code.
- **User-defined compound assignment operators** (`+=`, `-=`) and increment and decrement operators let a changeable value type update itself instead of creating a new copy. This helps counters and totals on busy paths. Do not use it for normal business types. This shows only the shape. Check the current docs for the exact syntax:

  ```csharp
  public struct ScanCounter
  {
      public long Count;
      public void operator +=(long n) => Count += n;   // shape only
  }
  ```

#### Implicit span conversions, and the one breaking change they cause

**In plain English:** in more places, the compiler now chooses the fast span-based methods automatically. That gives free speed almost everywhere. It also causes one surprise in code that builds expression trees (code stored as data).

**An everyday comparison:** a new, faster road opens and the sat-nav sends everyone to it, including the one lorry that is too tall for its bridge. The comparison is not perfect: the lorry driver can see the bridge. The compiler gives no warning. The failure appears only when the expression runs.

C# 14 gives `Span<T>` and `ReadOnlySpan<T>` (views of memory without copying) special support in the language. Arrays change to spans automatically in more places, span methods can be called on arrays as extensions, and the compiler understands the link when it works out types. Most code just gets faster, because methods that take spans are now chosen more often.

The problem is in **expression trees**. Inside an `Expression<...>` lambda, `array.Contains(x)` can now mean `MemoryExtensions.Contains` (a span method) instead of `Enumerable.Contains`. If that expression is later compiled with interpretation (run step by step, not compiled to machine code), it throws an error at run time. Rule engines and dynamic filters that build expressions are usually the ones that break:

```csharp
// Fails at run time when interpreted: binds to MemoryExtensions.Contains
Expression<Func<int[], int, bool>> e1 = (codes, c) => codes.Contains(c);

// Fine: forces Enumerable.Contains
Expression<Func<int[], int, bool>> e2 = (codes, c) => Enumerable.Contains(codes, c);
```

EF Core 10 understands the new meaning in LINQ queries, so normal `ids.Contains(x.Id)` queries are fine. The risk is your own code that compiles expressions.

> **Boundary check:** the change affects which method is chosen, not the meaning of normal compiled code. Normal C# that calls `Contains` on an array just gets faster. Only expression trees are at risk: ones that are interpreted, or read by a library that does not know the span methods.

> **Mini-challenge:** `webhook-dispatcher` has code that turns retailer subscription rules into `Expression<Func<ParcelEvent, bool>>`. It calls `Compile(preferInterpretation: true)` to save memory. After the upgrade, one retailer's webhooks stop being sent. The logs show `InvalidProgramException`-style errors, only for rules with a list of status codes. What happened, and what are two fixes?

<details><summary>Answer</summary>

The rule uses `statusCodes.Contains(e.Status)` inside an expression tree. With C# 14, this means the span method `MemoryExtensions.Contains`. That method cannot be interpreted, so compiling or running the expression fails.

- **Fix one:** write `Enumerable.Contains(statusCodes, e.Status)`, or cast to `IEnumerable<string>`, so the old method is chosen.
- **Fix two:** stop asking for interpretation for these rules. Compile them normally and cache the compiled delegate for each rule.

Then add a unit test for each shape of rule, because the compiler will not warn you.

</details>

### The .NET 10 runtime: what got faster

**An everyday comparison:** a better engine in the same van. You drive exactly as before and use less fuel. The comparison is not perfect: a new engine helps on every road. JIT improvements help code that uses a lot of CPU. A service that spends its time waiting will hardly notice them. For example, `scan-ingest-worker` waits for Service Bus and Azure SQL. A better engine doesn't make that road shorter.

"So what must I change in my code?" Neha asked.

"For most of it, nothing," Kavita said. "Write clean code. The JIT removes the extra cost."

This is what the .NET 10 JIT does for you:

- **Array interface devirtualisation.** Looping over an array through `IEnumerable<T>` used to need a virtual call on every step. The JIT can now turn these into direct calls, put them inline, and in some cases keep the enumerator on the stack.
- **Stack allocation.** Small, fixed-size arrays of value types *and* of reference types can live on the stack (fast memory, freed automatically) if they never leave the method. The check now covers local struct fields and delegates. So a lambda that never leaves its method can avoid a heap allocation (its closure is still on the heap, for now).
- **Better struct arguments.** Struct members can be passed in shared processor registers without going through memory.
- **Smarter loops and layout.** A new method finds more loops that can be made faster, and a new code-layout method keeps the busiest code together.
- **Inlining** (copying a small method into its caller). More methods with `try`/`finally` can be inlined. Data from real runs allows bigger methods at busy call sites.
- **Arm64 write barriers** (small code that tells the GC about changes). A new default handles GC regions better. Microsoft's tests show GC pause improvements from 8% to over 20%. This matters if you run Arm64 nodes.
- **AVX10.2** support is in, but disabled by default until hardware exists.

ParcelPath jumped from 8 to 10, so it also got **.NET 9's runtime changes**. The one that affects operations is **DATAS** (dynamic adaptation to application sizes). This is a Server GC mode that is **on by default from .NET 9**.

DATAS starts with one heap (memory area) and adds heaps as load rises. So memory per pod usually goes down. But during a sudden traffic burst, code can wait briefly for memory while the GC adds heaps.

That is exactly what a retailer's tracking page sees at 07:00 on a peak morning.

> 🔗 **Deep dive:** [Chapter 2](#net-async-memory) teaches GC modes, DATAS tuning and container memory limits. For full answers, see [Q426. Disabling DATAS sizes the GC to the node](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node) and [Q427. DATAS versus Server GC for burst latency](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency).

Kavita's rule for the waves: **load-test every upgraded service with bursts of traffic, not a steady load**. Compare p99 and GC pause time with the .NET 8 revision before you give it all the traffic.

In staging, `scan-ingest-worker` on .NET 10 used about a third less memory per replica at steady load. During a burst of ten times the traffic, its p99 went up for about 20 seconds and then settled, as DATAS added heaps (illustrative). Both facts were written on its upgrade card.

> **Boundary check:** "faster" in release notes is measured on Microsoft's tests. Only your service's p99 counts, and only with your kind of traffic.

**Edge cases and exceptions:**

- **Scaling rules based on memory.** If a service scales on memory, the lower memory use with DATAS can make it remove replicas. Then fewer replicas face the next burst. Check the memory limits again after the upgrade.
- **Different processor types.** The Arm64 write-barrier gains only apply on Arm64 nodes. When you read a benchmark, compare the same hardware.

### The .NET 10 libraries: what changes for services

**In plain English:** the .NET 10 libraries give you stricter settings that you can turn on. They add some building blocks that you used to download. And they make one header change that matters across 40 services.

You will use most new library features later. These are the ones that matter for many APIs:

- **Safer JSON.** `JsonSerializerOptions.AllowDuplicateProperties = false` rejects data like `{"status":"ok","status":"refund"}`. Attackers use this to make two parsers read different values. The new **`JsonSerializerOptions.Strict`** setting rejects unknown and repeated properties, matches names with exact letter case, and follows nullable annotations and required constructor parameters.
- **`PipeReader` support in `JsonSerializer`**, which ASP.NET Core 10 now uses for request bodies (see below for the trap).
- **`System.Linq.AsyncEnumerable` is in the core libraries.** LINQ over `IAsyncEnumerable<T>` is built in. If you use the community package `System.Linq.Async`, expect "ambiguous call" errors until you remove it.
- **`LeftJoin` and `RightJoin`** LINQ operators, which EF Core 10 translates to SQL.
- **`WebSocketStream`**, a `Stream` over a WebSocket, which removes most hand-written message code.
- **Post-quantum cryptography** (safe against future quantum computers): ML-KEM, ML-DSA and SLH-DSA. These work where the operating system's crypto library supports them (OpenSSL 3.5 or later, or Windows CNG with PQC). Most types are still marked experimental. Know that they exist, but do not build on them yet.
- **Diagnostics**: telemetry schema URLs on `ActivitySource` and `Meter`, which match OpenTelemetry. The default format for passing trace information is now **W3C**, and it writes the `baggage` header.

> 🔗 **Deep dive:** [OpenTelemetry end to end](#sre-otel) explains W3C `traceparent`, baggage and why this change matters across 40 services. In short: if any ParcelPath service still reads an old correlation header, the .NET 10 default will not write it.

> **Boundary check:** stricter JSON options protect *your* parser. Turning them on for an existing public API is a breaking change for any retailer client that sends untidy data. First log what would be rejected. Then switch.

**Edge cases and exceptions:**

- **Repeated keys from real clients.** Some hand-built JSON in older integrations sends a property twice by mistake. With `AllowDuplicateProperties = false`, those requests start failing with 400. Check one day of traffic first.
- **Mixed trace formats during the waves.** For a time, some services are on .NET 8 and others on .NET 10. Check that traces still connect between them before you trust a dashboard that covers several services.

### The SDK: build-time changes you'll feel first

**An everyday comparison:** a building inspector used to check only the materials on the delivery note. Now he also checks what is inside the walls. It is the same house, he finds more problems, and the problems were always there.

The comparison is not perfect: an inspector visits once. NuGet audit runs on every restore.

"The build was green yesterday, and I changed nothing," Neha said.

"The code didn't change," Sanjay said. "The list of known holes did. Last night."

For example, the old JSON library in `address-lookup` had its hole for 14 months. The upgrade didn't bring the problem in. It switched the light on.

The SDK is what breaks your pipeline, before anything reaches production:

- **NuGet audit includes transitive (indirect) packages** for projects that target .NET 10 (`NuGetAuditMode` defaults to `all`). Warnings `NU1901` to `NU1904` mean low, moderate, high and critical. With `TreatWarningsAsErrors`, restore fails. This is what stopped `address-lookup`.
- **A `PackageReference` without a version is now an error** (`NU1015`). **`NU1510`** reports direct references that NuGet can remove, because the framework already includes them.
- **`dotnet test` supports Microsoft.Testing.Platform** (MTP), not just VSTest. Chapter 10 covers the choice.
- **`dotnet new sln` creates `.slnx`** files by default, the simpler XML solution format.
- **Console apps can publish container images** with the SDK's built-in container support, and **`dotnet tool exec`** (and the `dnx` script) runs a tool once without installing it.
- **File-based apps**: `dotnet run app.cs` runs a single C# file. This is great for operations scripts.

> **Try this yourself:** In any .NET 10 repo, run `dotnet package list --vulnerable --include-transitive`. Then run `dotnet nuget why <project> <package>` for anything it reports. The second command tells you which of *your* direct references brought in the unsafe package. That is the one you need to upgrade.

> **Boundary check:** NuGet audit reports *known* security holes in packages. It says nothing about your own code, or about holes that nobody has published yet.

**Edge cases and exceptions:**

- **Audit needs security data.** It depends on data from your package sources. A private feed may not provide it. If no other source does, the audit can check nothing, and you get no message. Check that restore on the build agent really reports audit results.
- **Passing yesterday, failing today.** A new security warning can make restore fail with no code change. Have a rule to review it on the same day, as Sanjay does, so a release does not get stuck on a Friday.

### ASP.NET Core 10: what matters for APIs

**In plain English:** for APIs, ASP.NET Core 10 adds validation and better OpenAPI for free. It also changes three defaults that you will notice: what an API call gets when the cookie fails, which exceptions are logged, and how request bodies are read.

ASP.NET Core 10 has a lot of Blazor work, which ParcelPath does not use. For APIs:

- **Built-in validation for minimal APIs.** `builder.Services.AddValidation()` checks query, header and body data with DataAnnotations (rules written as attributes), also on records, and returns 400 with problem details. A source generator finds the types, but **only in the assembly where `AddValidation` is called**. `.DisableValidation()` turns it off for one endpoint.
- **OpenAPI 3.1 by default**, served as JSON or YAML (`app.MapOpenApi("/openapi/{documentName}.yaml")`). The underlying `Microsoft.OpenApi` library moved to 2.0, which **breaks custom document and schema transformers**, and `WithOpenApi()` is deprecated.
- **Server-Sent Events** (the server keeps sending updates) with `TypedResults.ServerSentEvents`. This is attractive for live tracking pages (Chapter 3 explains when to use it).
- **Automatic memory pool eviction** in Kestrel: unused memory buffers are given back over time with no setup. This helps long-running pods after a traffic spike.
- **Cookie sign-in no longer redirects API endpoints.** Known API endpoints now return **401 and 403**, not a 302 redirect to a login page. These are `[ApiController]`, minimal APIs that read or write JSON, `TypedResults` and SignalR.
- **Handled exceptions are not logged by default.** If an `IExceptionHandler.TryHandleAsync` returns `true`, the exception middleware no longer writes its logs. To get the old behaviour back, use `SuppressDiagnosticsCallback`.
- **JSON request bodies are read through `PipeReader`.** A custom `JsonConverter` that ignores `Utf8JsonReader.HasValueSequence` can lose data or throw. The AppContext switch `Microsoft.AspNetCore.UseStreamBasedJsonParsing` is a temporary way out. The real fix is to correct the converter.
- **Obsolete (old, to be removed)**: `WebHostBuilder`, `IWebHost` and `WebHost`; `IActionContextAccessor`; Razor runtime compilation; and `IPNetwork` with `ForwardedHeadersOptions.KnownNetworks`.
- **New metrics** for authentication, authorisation and the memory pool.

> **Boundary check:** built-in validation checks the shape of the data (required, length, range). It does not check business rules such as "this time slot is still free". It also only runs on minimal API parameters that it can see.

> **Mini-challenge:** after the upgrade, a page in the older retailer portal calls a reporting API with `fetch` and a sign-in cookie. When the session has expired, it now shows an empty widget instead of going to the login page. Nothing in the portal changed. Why?
>
> <details><summary>Answer</summary>
>
> On .NET 8, the API answered an expired cookie with a 302 redirect to the login page. The portal's script followed it and showed the login HTML. ASP.NET Core 10 sees that this is an API and returns 401 instead. The script does not handle 401, so the widget is empty. The new behaviour is correct. Change the script to send the user to the login page on 401, and tell retailers about the change before the release, as the breaking-change table says.
>
> </details>

> 🔗 **Deep dive:** [Chapter 3](#net-aspnetcore) teaches middleware order, DI lifetimes, problem details and OpenAPI for ParcelPath's services.

### EF Core 10: the headline only

**In plain English:** EF Core 10 adds useful query features. It also changes the SQL it sends, and your database will notice, even when your C# does not change.

EF Core 10 is an LTS release that **needs .NET 10** to build and run. You cannot use it on .NET 8. Its "What's new" page gives its own support date as 10 November 2028, which is a little different from the .NET 10 date. Check the current docs. The main features:

- **Named query filters**: several filters per entity (`"SoftDelete"`, `"Tenant"`) that you can disable one at a time with `IgnoreQueryFilters(["SoftDelete"])`.
- **`LeftJoin` and `RightJoin`** in LINQ, translated to SQL joins.
- **Complex types** can be optional, structs, or mapped to a **single JSON column**, with `ExecuteUpdateAsync` support inside JSON.
- **The SQL Server `json` data type** (Azure SQL Database and SQL Server 2025) is used by default with `UseAzureSql` or compatibility level 170.
- **Lists as parameters** (`ids.Contains(x.Id)`) now become one SQL parameter for each value, instead of one JSON parameter. Extra padding parameters are added so there are fewer different query plans.
- **`ExecuteUpdateAsync` takes a normal lambda**, so conditional updates no longer need hand-built expression trees.
- **Vector search** with `SqlVector<float>` and `VectorDistance` on Azure SQL.
- **Security**: values written into the SQL are hidden in logs by default, and an analyser warns when you join strings in raw SQL methods.

> **Boundary check:** after the upgrade, the same LINQ can produce different SQL: new parameter names, new list parameters and, with `UseAzureSql`, new column types. "No code changes" does not mean "no database changes".

**Edge cases and exceptions:**

- **`IgnoreQueryFilters()` with no names still turns every filter off,** including the tenant filter (one customer's data only) that you wanted to keep. When an entity has more than one filter, use the version with names.
- **Padding adds parameters.** A `Contains` with 7 IDs may send a few more than 7 parameters, so lists of similar size share a plan. Do not worry when you see this in the SQL logs.

> 🔗 **Deep dive:** [Chapter 4](#net-efcore) teaches query shapes, split queries, compiled queries and migrations in pipelines. Here we only care about what breaks when you move from EF Core 8.

```mermaid
mindmap
  root((What changed from .NET 8 to .NET 10))
    Language
      Extension members
      field keyword
      Null conditional assignment
      Implicit span conversions
    Runtime
      Devirtualisation and inlining
      Stack allocation
      DATAS on by default since 9
    Libraries
      Strict JSON options
      AsyncEnumerable built in
      W3C propagator default
    SDK
      Transitive NuGet audit
      Versionless references fail
      Testing Platform in dotnet test
    ASP.NET Core 10
      Minimal API validation
      OpenAPI 3.1 and YAML
      API 401 not redirects
    EF Core 10
      Named query filters
      JSON column type
      Parameter per value
```

*The jump from 8 to 10 spans two releases. Read both sets of release notes, not just the last one.*

### Moving an old ASP.NET site page by page

You can move a classic ASP.NET site to ASP.NET Core a few pages at a time. A proxy, often YARP, sits in front. It sends moved pages to the new app and everything else to the old one. Users see one address, but there are two programs.

That causes two surprises. The first is login. The old and new apps protect their sign-in cookies in different ways, so the new app may not read the old cookie. The second is session. Data such as a half-filled booking form often lives in the old app's memory, which the new app can't see.

You have two broad choices. The quick one is Microsoft's System.Web adapters. The new app can ask the old one who the user is and what's in the session. It works soon, but it adds a call, and the old app must stay up. The clean one is to move shared things out. Both apps use the same sign-in service, so the user doesn't type a password twice. Shared data goes to a store that both can read, such as a database or a distributed cache.

A team can use the quick way for a few weeks while it builds the clean one. Choose the first pages with care. A public help page or a tracking page needs no login and no session, so it proves the proxy and pipeline safely.

Before each move, test the whole journey across both apps: sign in on an old page, continue on a new one, and go back.

### Value types, records and nullable warnings explained

Three C# basics cause many upgrade surprises and many interview questions.

**Value types and reference types.** A value type variable holds the data itself. `int`, `DateTime`, `enum` and `struct` are value types, so assigning one copies it. A reference type variable holds the address of an object. `class`, arrays and `string` are reference types, so two variables can point to one object. Change it through one, and the other sees the change. "Value types live on the stack" is only half true. A struct inside a class or an array lives on the heap. So does a boxed one, which means a value wrapped in an object.

**Records and classes.** A record is for data that's defined by its values. The compiler writes the equality code, `GetHashCode` and a readable `ToString` for you. A `with` expression makes a changed copy. A `record` is a reference type, and a `record struct` is a value type. Two tracking responses with the same values are the same response, so use a record. Two shipments with the same values are still two shipments, so use a class. A `record` with a list inside compares the list by reference, not by its items. Also, `ToString` prints every property, so keep secrets out of logs.

**Nullable reference types.** With nullable enabled, `string` means "should not be null" and `string?` means "may be null". The compiler warns you when you might break that. Nothing checks it while the app runs. JSON, a database or an old library can still give you a null. So check data where it enters, with validation or `required` members. In an old code base, switch it on one project or file at a time. When a project is clean, make nullable warnings errors in the build. Don't silence them with `!` unless you can say why.

### Explaining an upgrade to the person who pays

"It's old" isn't a business reason. A leader pays for a result: lower cost, less risk, or faster change.

Think of an old van that still passes its checks. You don't replace it because of its age. You replace it when it stops you doing the work you want.

First say what is true. **.NET Framework 4.8** is still supported as part of Windows, so there's no emergency. Then show what staying costs.

| Question to ask | What it may show |
|---|---|
| Which goals are blocked? | A feature needs a library that only supports modern .NET |
| What does hosting cost? | Framework needs Windows. Modern .NET also runs on Linux and in small containers |
| How hard is hiring and training? | New developers learn modern .NET |
| How slow is a release? | Old build and deploy steps slow every change |

Then offer a small first step, not a rewrite. Choose one part that changes often or costs a lot. Measure before and after: release time, server cost, response time. Decide about the next part from those numbers. Some parts can stay where they are.

**What to avoid:** don't frighten people with false deadlines, and don't promise a saving you haven't measured. Modern .NET also has a cost: each release has an end of support date, so you must keep upgrading.

### Services that nobody has changed for a year

No changes for a year doesn't mean a service is bad. It may be **finished work** that does its job well. It may also be forgotten. Find out which.

Think of a door in a building that nobody opens. Before you brick it up, check whether it's the fire exit.

Ask these questions for each quiet service, in this order.

1. **Who owns it?** Give each one a named person or team. Without a name, nobody fixes it at night.
2. **Is it safe?** Check the runtime version and the packages. Quiet code still needs security updates.
3. **Who calls it?** Look at traffic, queues and scheduled jobs. Look back far enough to see yearly work, such as a tax or year-end run.
4. **Can we still build and deploy it?** Try it now, not during an incident.

Then choose one result.

| What you found | What you do |
|---|---|
| Used and healthy | Keep it, with an owner and regular updates |
| Used, but nobody understands it | Read the code and logs, and write a short page about it |
| No callers seen | Switch it off for a while, and keep a quick way back |
| Still unused after that time | Back up its data, record the decision and remove it |

**The mistake** is to delete on one month of silent logs. The other mistake is to keep everything "just in case". Each service you keep costs patching, hosting and attention.

## Boundaries, trade-offs and anti-patterns

An upgrade can change how working code behaves. This section covers the breaking changes, the timing, and the limits.

### The breaking changes that bit ParcelPath

**In plain English:** a breaking change is anything in a new version that can make working code behave differently. Most of them will not affect you. The job is to find the few that do, and turn each one into a test.

**An everyday comparison:** a house survey before you buy. It lists forty items. Most say "for your information".

Three say "fix before you move in", and one says "ask a specialist to check the roof". The comparison is not perfect: the surveyor looks only at your house. Breaking-change lists are written for every app at once, so you must sort them yourself.

A breaking-change list is long, and most items will not affect you. The skill is sorting. You and Kavita read the .NET 9 and .NET 10 lists, the ASP.NET Core 10 list and the EF Core 9 and 10 lists.

You kept only the items that could affect an ASP.NET Core API on Linux containers with Azure SQL.

| Change | Version | Type | What it did at ParcelPath | What to do |
|---|---|---|---|---|
| `BackgroundService` runs all of `ExecuteAsync` in the background | .NET 10 | Behavioural | `scan-ingest-worker` said it was ready while its cache was still empty | Fill the cache in `StartAsync` before `base.StartAsync`, or make readiness wait on a health check |
| `dotnet restore` audits transitive packages | SDK 10 | Behavioural | `NU1903` broke restore on 4 services | Upgrade the parent package, or fix the version with transitive pinning. Never hide all warnings |
| `PackageReference` without a version is an error | SDK 10 | Behavioural | One project depended on a default version chosen by the SDK | Central package management |
| Default images use Ubuntu; no Debian images | .NET 10 | Behavioural | One Dockerfile installed a Debian package by name | Use `10.0-noble-chiseled` and remove the install |
| Handled exceptions not logged | ASP.NET Core 10 | Behavioural | The error-log alert in staging stopped firing | Set `SuppressDiagnosticsCallback`, and alert on metrics instead |
| Cookie auth returns 401/403 for APIs | ASP.NET Core 10 | Behavioural | The portal calling an App Service API got 401 instead of 302 | This is correct behaviour. Tell retailers before the release |
| `IPNetwork` and `KnownNetworks` obsolete | ASP.NET Core 10 | Source | Warnings in forwarded-headers set-up | Move to the replacement property; check the current docs |
| `Microsoft.OpenApi` 2.0 | ASP.NET Core 10 | Source | Two schema transformers failed to compile | Rewrite with `JsonNode` examples |
| Application Name added to the connection string | EF Core 10 | Behavioural | `billing-export` mixed EF and Dapper in one `TransactionScope`. This gave two pools, and the transaction became a distributed transaction, which fails on Linux | Set `Application Name` yourself in every connection string |
| SQL parameter names made simpler | EF Core 10 | Behavioural | Every cached query plan is built again after deploy | Deploy outside busy hours. Watch CPU on Azure SQL |
| `json` type by default with `UseAzureSql` | EF Core 10 | Behavioural | The next migration would change `nvarchar(max)` JSON columns | Keep compatibility level 160 until after peak |
| Lists as parameters use many parameters | EF Core 10 | Behavioural | Query plans changed for large `Contains` lists | Load-test. Change the mode for one query if needed |
| Pending model changes throw on `Migrate` | EF Core 9 | Behavioural | One service's start-up migration failed in staging | Add the missing migration; don't migrate at start-up |
| Migrations in an explicit transaction throw | EF Core 9 | Behavioural | Old "resilient migration" wrapper | Remove the wrapper; EF manages the transaction and lock |
| `DATAS` on by default (Server GC) | .NET 9 | Behavioural | Less memory, short latency rise in bursts | Load test with bursts. Tune or turn off per service, with evidence |
| `BinaryFormatter` always throws | .NET 9 | Behavioural | None found in services, but one test helper used it | Replace it before it ships |
| Span method chosen in expression trees | C# 14 | Behavioural | The `webhook-dispatcher` rule builder | Call `Enumerable.Contains` directly |
| No default SIGTERM (stop signal) handler | .NET 10 | Behavioural | None: the generic host adds its own | Only matters for plain console apps |

```mermaid
quadrantChart
  title Breaking changes, likelihood at ParcelPath vs blast radius
  x-axis Unlikely to hit us --> Likely to hit us
  y-axis Small blast radius --> Large blast radius
  quadrant-1 Fix before wave 1
  quadrant-2 Test explicitly
  quadrant-3 Note and move on
  quadrant-4 Fix in the template
  NuGet transitive audit: [0.9, 0.35]
  BackgroundService start-up: [0.6, 0.72]
  EF Application Name: [0.35, 0.78]
  SQL parameter renames: [0.85, 0.6]
  Handled exception logging: [0.7, 0.66]
  Cookie API responses: [0.3, 0.45]
  Ubuntu default images: [0.8, 0.2]
  Span overload binding: [0.2, 0.3]
  SIGTERM handler removal: [0.1, 0.55]
  Azure SQL json type: [0.42, 0.86]
```

*Top right is fixed in the shared template before any wave. Top left gets its own test. Bottom right is fixed once, in the Dockerfile and props files.*

> **Watch out!** "Application Name is now added" sounds harmless. It is not, if one request uses both EF Core and plain ADO.NET or Dapper inside a `TransactionScope`. SqlClient makes connection pools by the exact connection string. So the two now get different pools and different real connections. The transaction then tries to become a distributed one (across several connections). Linux does not support that, so it throws. The fix is one line in every connection string: set `Application Name` yourself.

> **Mini-challenge:** before the `Application Name` fix, the integration tests for `billing-export` passed on a developer's Windows laptop. Then the same tests failed in staging on Linux. Why?
>
> <details><summary>Answer</summary>
>
> The two connection strings were now different. So EF Core and Dapper took connections from two pools, and the `TransactionScope` became a distributed transaction. Since .NET 7, distributed transactions work on Windows only. So the laptop handled it silently and Linux threw an error. The test passed for the wrong reason. Fix the connection strings, and run integration tests on the same operating system as production.
>
> </details>

### When to upgrade, and how fast

- **Upgrade to the current LTS within six months of its release.** Never let a service reach the last six months of its runtime's support. ParcelPath's policy now says this in one line. For example, .NET 10 came out in November 2025. With this rule, the eleven would have moved by May 2026, half a year before the end date.
- **Take every patch within a week of Patch Tuesday.** Rebuild images automatically and release them through the normal canary.
- **Upgrade shared libraries before services.** During the change, build them for both versions.
- **Upgrade the simple way**: change only the target framework and packages. No refactoring and no new C# features in the same pull request. **Do not release a runtime upgrade during a change freeze.** Learn it in staging before the freeze and release it after, unless a security hole forces you.

> **Boundary check:** "within six months of release" assumes your packages are ready. A package that you cannot replace may have no version for the new runtime yet. Then the time starts when it does, and you write down the exception with a date.

### When NOT to do it (or not yet)

Divya had a small wish. "Booking needs one new field. Can it travel with the upgrade?"

"Then the canary goes wrong, and we ask: was it the runtime, or was it the field?" Kavita said. "With two changes, nobody knows."

- **Do not mix the runtime upgrade with feature work.** If a canary goes wrong, you want only one possible cause.
- **Do not use new language features in the upgrade pull request.** Add them later, on purpose, with an analyser or code-style rule.
- **Do not move to the newest STS only because it is newer**, when the other services are on LTS and nobody owns the next upgrade.
- **Do not run EF Core migrations at application start-up** "because the upgrade needs one". In EF Core 9 and 10, start-up migrations fail more clearly. Take the hint and run them from the pipeline ([Q473. Start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)).
- **Do not hide all audit warnings** to get a green build. Hide one security warning, by URL, with a ticket and an end date.

### Hard boundaries

Manoj looked for a smaller step. "Could we take EF Core 10 now, and the runtime in January?"

"No," you said. "Some limits don't move, however nicely you ask."

- **EF Core 10 needs .NET 10.** You upgrade EF and the runtime in one step, not two.
- **C# 14 needs the .NET 10 SDK and is supported on `net10.0`.** Fix the SDK version with `global.json`. If not, developers and build agents use whatever SDK they happen to have.
- **Linux Consumption can't run .NET 10 or later** for Azure Functions. Move such apps to Flex Consumption first ([Chapter 7](#net-hosting-aot) covers the hosting choice).
- **Support for the Azure Functions in-process model also ended on 10 November 2026.** Every in-process app must move to the isolated worker model, not only change version.
- **No Debian base images for .NET 10.** If you need Debian, you must build and patch your own images. For example, a Dockerfile that installs a Debian package by name stops working here.
- **An unsupported runtime is a fact, not an opinion.** Scanners, auditors and cloud platforms all use the same end dates.

> **How to choose:**
>
> - By default, every service uses the current LTS on the latest patch. The pipeline checks this on every build.
> - Upgrade in waves with canaries, shared libraries first, with no other changes in the same release.
> - Allow STS only with a named owner and a written end date.
> - If a service fails its checks close to an important period, keep it on the old runtime. Write down that someone accepts the risk, add other protections, and upgrade it first afterwards.

## Templates: the upgrade method step by step

This section gives you a method you can repeat. You list, prepare, test, release in waves, and then stop the problem returning.

### Step 1: the inventory

You cannot plan what you cannot see. Manoj's first script listed every target framework in ParcelPath's repositories.

"But the wiki has a list already," Neha said.

"The wiki was last edited in March," Manoj said. "The code was edited this morning. I ask the code."


```bash
# Run from a folder that holds a clone of every ParcelPath service repo.
# 1. Target frameworks, counted
grep -rhoE '<TargetFrameworks?>[^<]+' \
  --include='*.csproj' --include='Directory.Build.props' . \
  | sed -E 's/<TargetFrameworks?>//' | sort | uniq -c | sort -rn

# 2. Per repo: vulnerable and outdated packages, including transitive ones
for repo in */; do
  echo "== $repo"
  (cd "$repo" && dotnet package list --vulnerable --include-transitive)
  (cd "$repo" && dotnet package list --outdated)
done

# 3. Why is a vulnerable package here at all?
dotnet nuget why src/AddressLookup/AddressLookup.csproj Some.Old.Json
```

The .NET 10 SDK made command order the same everywhere. So `dotnet package list` is the new form of the older `dotnet list package`, with the noun first. Both forms are documented, so check the current docs for your SDK.

He also wrote a check that reads Microsoft's release data. So the pipeline knows which versions are supported, and nobody has to update a wiki:

```bash
# Shape only: check the current docs for the release-metadata URL and schema.
curl -s https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json \
  | jq -r '."releases-index"[]
      | [."channel-version", ."release-type", ."support-phase",
         ."eol-date", ."latest-runtime"] | @tsv'
```

On 12 December 2026 it returns `10.0 lts active 2028-11-14 10.0.16` and `8.0 lts eol 2026-11-10 8.0.34`, and some other lines.

**Edge cases and exceptions:**

- **The target is not always in the project file.** It can come from a shared props file in a parent folder, which the search covers. It can also come from an imported `.targets` file, which the search does not cover. Compare with what the build really produced.
- **The target framework is not the runtime.** App Service apps also have a stack version in their site settings. Containers have whatever base image they were built on. The list needs all three.

### Step 2: the upgrade card for each service

Every service got a one-page card in its repository, filled in before the pull request was opened:

```text
UPGRADE CARD: <service>          owner: <name>
-------------------------------------------------------
From: net8.0 / EF Core 8      To: net10.0 / EF Core 10
Hosting:   ACA | App Service | Functions (plan: ____)
Shared libs on net10.0?              yes / no
Breaking-change review (9, 10, ASP.NET Core 10,
  EF Core 9, EF Core 10) done by:    ________
Relevant changes found:              ________
Tests added for each one:            ________
Base image:  10.0-noble-chiseled     digest: ____
Burst load test: p99 old ___ new ___ GC pause ___
Canary: 10% for __ h, gates met?     yes / no
Rollback: previous revision name:    ________
Risk acceptance until shipped:       ________
```

The card is simple on purpose. It turns "change the number" into a checklist. A first-year developer can follow it without knowing in advance what could go wrong.

> **Boundary check:** a card is only as good as its review. A card with "n/a" in every box looks just like a careful one. So the reviewer checks the evidence (test names, load-test numbers), not the ticks.

### Step 3: the per-service pipeline

```mermaid
flowchart LR
  Card["Upgrade card<br/>filled in"] --> Props["TFM and packages<br/>from shared props"]
  Props --> Build["Build with pinned SDK,<br/>analysers as errors"]
  Build --> Audit["NuGet audit,<br/>transitive"]
  Audit --> Tests["Unit, integration and<br/>breaking-change tests"]
  Tests --> Image["Chiseled image,<br/>scan and sign"]
  Image --> Load["Burst load test<br/>vs .NET 8 revision"]
  Load --> Canary["Canary revision<br/>10 percent"]
  Canary -->|"gates met"| Promote["Promote to<br/>100 percent"]
  Canary -->|"gates missed"| Back["Shift traffic back,<br/>hold service"]
```

*Everything before the canary runs on every pull request. Everything from the canary onwards runs once per service per wave.*

> **Boundary check:** the pipeline proves that the service builds, passes its tests and survives a burst test in staging. It cannot prove how it behaves with real retailer traffic. The canary does that. So automation stops at the canary, and a named owner decides the rest.

### Step 4: using the GitHub Copilot upgrade agent

Microsoft has **deprecated .NET Upgrade Assistant**. The **GitHub Copilot upgrade agent** replaces it. You can use it in Visual Studio: right-click the solution and choose **Modernize**, or type `@Modernize` in Copilot Chat. You can also use it in Visual Studio Code and in the GitHub Copilot CLI (`@upgrade`).

It upgrades from .NET 5 or later to .NET 8 or later. It also has separate tasks for Newtonsoft.Json to System.Text.Json, SqlClient, Azure Functions in-process to isolated, and Aspire.

How it works:

1. It asks you to create a branch. Then it studies the solution and writes **`assessment.md`** under `.github/upgrades/{scenarioId}`.
2. You confirm choices (bottom-up, top-down or all at once), which are saved to **`upgrade-options.md`**.
3. It writes **`plan.md`**, then splits the plan into **`tasks.md`**. Each task has its own check.
4. It does the tasks and **makes a Git commit for each step**, so you can review or undo any one of them.

Vikram liked it at once. "So the agent does the upgrade, and we go home?"

"The agent writes," Sanjay said. "And we read every line."

ParcelPath used it for the older App Service API, which had the messiest code. Its study found an obsolete `WebHostBuilder` start-up and a hand-written forwarded-headers setup. The eight Container Apps services are very similar. For them, a script that changed the shared props files was faster and more predictable.

> **Watch out!** The agent is like a capable junior colleague, not a reviewer. Its commits go through the same pull request, tests and canary as anyone's. It also collects usage data (no source code, according to Microsoft). Sanjay checked the opt-out settings for each environment before anyone used it on a ParcelPath repo.

> **Boundary check:** the agent works on code and builds. It cannot see behaviour under load. So it would not have found the `BackgroundService` start-up change or the `Application Name` pool split. Those come from the breaking-change review and the burst test, no matter who writes the code.

### Step 5: rolling through the estate

```text
WAVE PLAN, 11 SERVICES ON NET8 (Dec 2026 - Jan 2027)
-------------------------------------------------------
Dec      all eleven on branches, staging only
Freeze   15 Dec into early January
Wave 1   4-8 Jan    scan-ingest-worker,
                    notification-push,
                    webhook-dispatcher
         4-14 Jan   label-print: in-process to
                    isolated worker, Flex Consumption
Wave 2   11-15 Jan  booking-api, returns-api,
                    pod-images-api, address-lookup,
                    billing-export
Wave 3   18-22 Jan  two App Service APIs, moved to
                    Container Apps on .NET 10
Tidy     25-27 Jan  old revisions and images retired
-------------------------------------------------------
Order rule: most staging evidence and most exposure
first; inside a wave, lowest blast radius first; one
owner on call per service in each wave.
```

**An everyday comparison:** a hospital moves patients to a new ward one bed at a time. Each old bed stays ready until its patient has settled. If someone gets worse, they go straight back to a bed that is still ready.

The comparison is not perfect: a patient is in only one bed at a time. With split traffic, the same shopper can reach the old revision on one request and the new one on the next.

The ordering rules:

1. **Shared libraries first**, built for both versions (`<TargetFrameworks>net8.0;net10.0</TargetFrameworks>`). Then a service can move without waiting for others. Remember: the EF Core 10 tools need `--framework` when a project has more than one target.
2. **Start with the most exposed services that have the most evidence.** The tracking-path services go in wave 1. They matter most to retailers, so they gain most from getting patches again. December's staging runs also gave them the most evidence.
3. **Inside a wave, start with the service that can do the least harm.** **Move workers before the APIs that read their data.** Then a problem shows as a delay in a queue, which you can see and clear, not as errors for users. `address-lookup` fails gently (booking forms switch to manual entry). `booking-api` does not.
4. **Platform-specific services get more time.** App Service and Functions need setting changes outside the container image. So the two App Service APIs go last, and `label-print` gets ten days of its own.
5. **One named owner on call for each service in each wave**, written on the card.

> 🔗 **Deep dive:** for canary releases in general, see [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting). For Container Apps revisions used as canaries, see [Q96. Canary revisions for exam submissions](#sa-m02/h-q96-canary-revisions-for-exam-submissions). For why a small canary can miss a rare failure, see [Q943. Canary blind to a 0.4% card scheme](#sa-m19/h-q943-canary-blind-to-a-0-4-card-scheme).

```mermaid
sequenceDiagram
  participant P as Azure Pipelines
  participant A as Container Apps
  participant R8 as Revision on .NET 8
  participant R10 as Revision on .NET 10
  participant M as Azure Monitor
  participant S as Service owner
  P->>A: Create revision from net10 image, 0 percent traffic
  A->>R10: Start replicas, readiness probe
  P->>A: Smoke test the revision label URL
  P->>A: Shift 10 percent of traffic to the new revision
  A->>R8: 90 percent of requests
  A->>R10: 10 percent of requests
  M-->>P: p99, 5xx rate, GC pause, thread pool queue by revision
  P->>S: Gate summary after the soak period
  alt Gates met
    S->>P: Approve
    P->>A: 50 percent, then 100 percent
    P->>A: Deactivate the .NET 8 revision after 24 hours
  else Gates missed
    P->>A: Shift 100 percent back to the .NET 8 revision
    P->>S: Hold the service, open a ticket
  end
```

*The old revision stays running until the new one has carried all traffic for a day. Going back is a traffic change, not a new deploy.*

The pass rules (gates) were written down before wave 1, so nobody argued about them at 17:00:

- **p99 latency** within 10% of the .NET 8 revision with the same traffic (illustrative limit).
- **5xx rate** no higher than the .NET 8 revision.
- **GC pause time and thread pool queue length** not rising during the soak (a watching period).
- **Memory per replica** within the container limit, with space to spare.
- **No new exception types** in the logs, after turning handled-exception logging back on.

**Edge cases and exceptions:**

- **Both revisions share one database.** During the canary, .NET 8 and .NET 10 code use the same database structure. Any migration released with the wave must work for both. That is why the `json` column change waits.
- **A "latest revision" traffic rule breaks the canary.** The app's traffic setup may give a share to the latest revision. Then a new revision gets that share as soon as it is created. Check the traffic rules before the first `az containerapp update`.
- **Requests jump between versions.** Two calls from a retailer one second apart may reach different revisions. So responses must work both ways: no new required fields and no renamed JSON properties in the upgrade release.

> **Mini-challenge:** wave 2, `booking-api` has 10% of traffic on .NET 10. After 30 minutes, the canary's p99 is 6% above the .NET 8 revision, which is inside the 10% limit. But Azure SQL CPU rose by 40% (illustrative) in the first 20 minutes and is now going down. Do you promote, hold or roll back?
>
> <details><summary>Answer</summary>
>
> Hold. Do not roll back yet. The CPU rise is expected: EF Core 10's simpler parameter names cause query plans to be built again. It is going down as the plan cache fills again. Wait until SQL CPU is back to normal and the p99 limit still holds, then promote. Two lessons for the card: the CPU rise will happen again at 50% and 100%, as more queries use new plans. That is why services that use a lot of data are deployed outside their busiest hour.
>
> </details>

> 🔗 **Deep dive:** to compare the latency of two revisions honestly, you need histograms, not averages. See [Computing percentiles honestly: histograms and bucket boundaries](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries). Freeze rules and exceptions are in [The error budget policy: freeze rules, release gating and exceptions](#sre-slos/h-the-error-budget-policy-freeze-rules-release-gating-and-exceptions).

### Step 6: make it never happen again

The real fix was not eleven upgrades. It was a policy that the pipeline enforces.

"I don't want to hear this story again in two years," Vikram said.

"Then don't ask me to remember it," Manoj said. "I have forgotten it by then. The pipeline hasn't."

So each rule has something that checks it:

| Rule | How it's enforced |
|---|---|
| Every service targets a supported .NET version | Pipeline step reads release metadata; fails if `support-phase` is `eol`, warns if `maintenance` |
| Services run the latest patch within 7 days of Patch Tuesday | Scheduled pipeline rebuilds images on base-image change and promotes through canary |
| Fleet default is the current LTS | Template `Directory.Build.props`; STS needs an exception record with an end date |
| Every service has an owner | Pipeline fails if `CODEOWNERS` or the service catalogue entry is missing |
| Dependency updates are automatic, with an age gate (a minimum age for new packages) | Renovate or Dependabot; see the supply-chain chapter |
| The runtime dashboard is generated, not written | Nightly job publishes TFM and image patch per service |

> 🔗 **Deep dive:** fixing package versions, lock files and age gates are covered in [Dependencies: lockfiles, pinning, install scripts and age gates](#sec-devsecops/h-dependencies-lockfiles-pinning-install-scripts-and-age-gates), with working settings in [4. Renovate and Dependabot with age gates](#sec-devsecops/h-4-renovate-and-dependabot-with-age-gates). In short: never merge automatically a package published an hour ago.

> **Boundary check:** a policy is only as strong as its owner. The pipeline check stops new builds of an unsupported service. It cannot stop a service that nobody builds any more. The owner rule and the generated dashboard catch those, as the third war story shows.

### What .NET 11 signals

**In plain English:** the STS release shows you early how the next LTS will behave. It is cheaper to read its breaking changes now than to discover them in the next upgrade.

Do not think of .NET 11 as a preview. **.NET 11 has been generally available since 10 November 2026**, as an STS release supported to 14 November 2028, and **C# 15** ships with it. You are not using it this year, but it tells you what the .NET 12 upgrade in 2028 will include:

- **Runtime Async is real.** Async methods built for the runtime's own async support give cleaner stack traces and less extra cost. It no longer needs preview flags for `net11.0` projects, and the runtime libraries themselves are built with it. Expect diagnostics and profiling results to look different. This matters for the async debugging in [Chapter 2](#net-async-memory).
- **C# 15 brings union types and closed hierarchies** (a fixed set of possible types), plus extension indexers, collection expression arguments, labelled `break` and `continue`, and memory-safety work. Unions will change how you describe results and errors in APIs. System.Text.Json in .NET 11 already understands them.
- **Hardware needs rise.** x86-64 now needs `x86-64-v2`, and ReadyToRun code targets `x86-64-v3` on Windows and Linux. This does not matter on modern Azure VMs, but check old build agents and on-premises PCs at depots.
- **Hosting gets stricter.** `IHost.RunAsync` and `StopAsync` throw when a `BackgroundService` fails. Server-side `SslStream` no longer downloads missing intermediate certificates (AIA) by default. Both help services that fail clearly and send complete certificate chains.
- **Supply-chain controls move into the SDK.** `dotnet nuget add source` gets a `--min-publish-age-hours` option, which is an age gate built into NuGet itself.
- **Monitoring keeps moving to OpenTelemetry**: built-in OpenTelemetry metrics for `MemoryCache`, rule-based setup of activity tracing, and the CLI's own telemetry moved to OpenTelemetry.

**Edge cases and exceptions:**

- **Incomplete certificate chains.** Some services handle TLS themselves, with a certificate file that lacks the intermediate certificates. They worked before because the server downloaded them. On .NET 11, clients may fail to connect. Put the full chain in the certificate file.
- **Old machines and the hardware needs.** A depot PC or build agent with an old processor may not meet `x86-64-v2`. Before the next move, list the hardware for everything that runs .NET outside Azure.

```mermaid
flowchart LR
  subgraph Now["December 2026"]
    N10["Fleet on .NET 10 LTS<br/>latest patch"]
    N11["Spike one service<br/>on .NET 11 in a branch"]
  end
  subgraph Next["2027"]
    Learn["Learn Runtime Async<br/>and C Sharp 15 unions"]
    N12["Adopt .NET 12 LTS<br/>within 6 months of GA"]
  end
  subgraph Deadline["By 14 Nov 2028"]
    Done["No service on .NET 10<br/>or .NET 11"]
  end
  N10 --> N12
  N11 --> Learn
  Learn --> N12
  N12 --> Done
```

*The trial branch costs one day and turns next year's surprises into this year's notes.*

> **Interview tip:** If asked "should we move to .NET 11?", give the dates first. It has the same end of support as .NET 10, one patch so far, and the services are already on 10. Then say what you would do instead. Run a trial branch on one typical service to learn Runtime Async and C# 15. Plan to move all services to .NET 12 within six months of its release.

## Azure and code implementation

These files and commands put the method into practice. You'll see the settings, the start-up code, the pipeline gate and the queries.

### 1. `global.json`: pin the SDK

```json
{
  "sdk": {
    "version": "10.0.405",
    "rollForward": "latestFeature",
    "allowPrerelease": false
  },
  "msbuild-sdks": {
    "Azure.Functions.Sdk": "1.0.0"
  }
}
```

`latestFeature` lets a developer with a newer 10.0 feature band (a group of SDK versions) build, but it never moves up to SDK 11. In Azure Pipelines, the `UseDotNet@2` task can read this file (`useGlobalJson: true`), so build agents and laptops use the same SDK.

`10.0.405` was the latest .NET 10 SDK on 12 December 2026. Renovate updates it.

**Edge cases and exceptions:**

- **A build agent with only an older feature band fails.** `latestFeature` moves forward, never back. An image with only a 10.0.1xx SDK cannot satisfy `10.0.405`, and the build stops with an "SDK not found" error. That is why the pipeline installs the SDK from `global.json`.
- **A `global.json` in a parent folder applies to every project under it.** Someone may forget one in the root of a monorepo (one repository for many services). It can fix the SDK for services that you did not mean to change.

### 2. `Directory.Build.props`: one place for the target and the rules

```xml
<Project>
  <PropertyGroup>
    <!-- Fleet default: the current LTS. Exceptions need a record with an end date. -->
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>

    <!-- Analysers: the built-in .NET analysers at the recommended level -->
    <AnalysisLevel>latest-recommended</AnalysisLevel>
    <EnforceCodeStyleInBuild>true</EnforceCodeStyleInBuild>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>

    <!-- NuGet audit: everything, transitive included.
         High (NU1903) and critical (NU1904) fail the build.
         Low and moderate stay visible as warnings. -->
    <NuGetAudit>true</NuGetAudit>
    <NuGetAuditMode>all</NuGetAuditMode>
    <WarningsNotAsErrors>NU1901;NU1902;$(WarningsNotAsErrors)</WarningsNotAsErrors>

    <!-- Reproducible builds on the agent -->
    <ContinuousIntegrationBuild Condition="'$(TF_BUILD)' == 'true'">true</ContinuousIntegrationBuild>
  </PropertyGroup>
</Project>
```

Projects that still build for two versions during the change set `<TargetFrameworks>` themselves, which replaces the single value.

> **Watch out!** When restore fails with `NU1903`, it is tempting to set `<NuGetAuditMode>direct</NuGetAuditMode>`. That does not remove the security hole. It hides it. Upgrade the parent package, or fix the indirect package's version centrally. If it is truly a false alarm, add one `<NuGetAuditSuppress Include="<advisory URL>" />` with a ticket and an end date.

### 3. `Directory.Packages.props` and `nuget.config`: central package management

With **central package management** (CPM), every version is in one file at the root of the repository, and projects list packages without versions. For example, a security fix for one library is one changed line, not a search through every project. That is also the cleanest answer to the .NET 10 error for references with no version.

```xml
<!-- Directory.Packages.props -->
<Project>
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
    <!-- Lets us raise a vulnerable transitive package without a direct reference -->
    <CentralPackageTransitivePinningEnabled>true</CentralPackageTransitivePinningEnabled>
    <!-- Illustrative: Renovate keeps these on the latest 10.0.x patch -->
    <AspNetCoreVersion>10.0.0</AspNetCoreVersion>
    <EfCoreVersion>10.0.0</EfCoreVersion>
  </PropertyGroup>
  <ItemGroup>
    <PackageVersion Include="Microsoft.AspNetCore.OpenApi" Version="$(AspNetCoreVersion)" />
    <PackageVersion Include="Microsoft.EntityFrameworkCore.SqlServer" Version="$(EfCoreVersion)" />
    <PackageVersion Include="Microsoft.EntityFrameworkCore.Design" Version="$(EfCoreVersion)" />
    <PackageVersion Include="Microsoft.Identity.Web" Version="4.19.0" />
    <PackageVersion Include="Microsoft.Azure.Functions.Worker" Version="2.52.0" />
    <!-- Transitive pin: raises the vulnerable library the geocoding SDK pulls in -->
    <PackageVersion Include="Some.Old.Json" Version="9.9.9" />
  </ItemGroup>
</Project>
```

```xml
<!-- A service project: no versions -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <ItemGroup>
    <PackageReference Include="Microsoft.AspNetCore.OpenApi" />
    <PackageReference Include="Microsoft.EntityFrameworkCore.SqlServer" />
  </ItemGroup>
</Project>
```

`Some.Old.Json` and its version are placeholders (made-up examples). A `VersionOverride` attribute on a `PackageReference` can replace the central version for one project. ParcelPath set `CentralPackageVersionOverrideEnabled` to `false`, so every exception goes in the central file, where reviewers see it.

**Edge cases and exceptions:**

- **Indirect pins stay after their reason has gone.** Say transitive pinning is on, and you set a version centrally for an unsafe indirect package. It becomes a direct dependency of every project that uses it. That is the purpose. But remove the pin when the parent package is fixed, or it stays for years.
- **A package missing from the central file makes restore fail.** A `PackageReference` with no matching `PackageVersion` is an error (`NU1010`). So new packages always arrive with a reviewed central version.

CPM logs `NU1507` if more than one package source is set up, because a package could come from either one. ParcelPath uses one Azure Artifacts feed with nuget.org as an upstream source, and maps every package to it:

```xml
<!-- nuget.config -->
<configuration>
  <packageSources>
    <clear />
    <add key="parcelpath"
         value="https://pkgs.dev.azure.com/parcelpath/_packaging/parcelpath/nuget/v3/index.json" />
  </packageSources>
  <packageSourceMapping>
    <packageSource key="parcelpath">
      <package pattern="*" />
    </packageSource>
  </packageSourceMapping>
</configuration>
```

> 🔗 **Deep dive:** why one mapped feed matters for supply-chain safety, and the matching npm settings, are in [3. npm and NuGet configuration](#sec-devsecops/h-3-npm-and-nuget-configuration). The SBOM (list of what is inside) that you should publish with each image is in [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label).

### 4. ASP.NET Core 10: `booking-api` start-up after the upgrade

```csharp
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Diagnostics;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddProblemDetails();
builder.Services.AddValidation();                 // ASP.NET Core 10 minimal API validation
builder.Services.AddOpenApi();                    // OpenAPI 3.1 by default
builder.Services.AddExceptionHandler<BookingExceptionHandler>();

builder.Services.ConfigureHttpJsonOptions(o =>
{
    // Reject {"retailerId":"a","retailerId":"b"} style payloads
    o.SerializerOptions.AllowDuplicateProperties = false;
});

var app = builder.Build();

// ASP.NET Core 10 stops logging exceptions that a handler marks as handled.
// ParcelPath wants them logged: alerting and post-incident review depend on it.
app.UseExceptionHandler(new ExceptionHandlerOptions
{
    SuppressDiagnosticsCallback = _ => false      // shape only, check the current docs
});

app.MapOpenApi("/openapi/{documentName}.yaml");   // YAML for the retailer portal

app.MapPost("/bookings", async (BookingRequest request, IBookingService bookings, CancellationToken ct) =>
{
    var booking = await bookings.CreateAsync(request, ct);
    return TypedResults.Created($"/bookings/{booking.Id}", booking);
});

app.Run();

// Validated automatically: 400 with problem details if invalid
public sealed record BookingRequest(
    [property: Required, StringLength(32)] string RetailerId,
    [property: Required, RegularExpression("^[A-Z]{1,2}[0-9][0-9A-Z]? ?[0-9][A-Z]{2}$")] string Postcode,
    [property: Range(1, 30_000)] int WeightGrams);
```

ASP.NET Core 10's validation works with validation attributes on records. Whether you need the `property:` target depends on the attribute. So check the current docs and add a test that sends a bad body.

Remember: the validation source generator only finds types in the assembly where `AddValidation` is called. Request types in a shared library need their own check.

For services behind Azure Front Door or a gateway, the forwarded-headers setup stops using the obsolete `KnownNetworks`:

```csharp
// Shape only: check the current docs for the replacement property name.
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Add(System.Net.IPNetwork.Parse("10.40.0.0/16"));
});
```

### 5. EF Core 10: hold the risky defaults until after peak

```csharp
var cs = builder.Configuration.GetConnectionString("Bookings")!;

// Always name the application explicitly. EF Core 10 injects one otherwise,
// which splits pools between EF and Dapper and can escalate transactions.
var csb = new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(cs)
{
    ApplicationName = "booking-api"
};

builder.Services.AddDbContextPool<BookingDb>(o =>
    o.UseAzureSql(csb.ConnectionString, sql =>
    {
        // Until January: stay below 170 so the next migration doesn't
        // convert nvarchar(max) JSON columns to the json type during peak.
        sql.UseCompatibilityLevel(160);
    }));
```

Two more EF changes go on the wave checklist rather than into code:

- **Query plans are built again.** EF Core 10 makes SQL parameter names simpler (`@__city_0` becomes `@city`). So almost every cached plan on Azure SQL is built again after the first deployment. Deploy each data-heavy service outside its busiest hour, and watch Azure SQL CPU for the first 30 minutes.
- **Lists as parameters.** `Contains` over a list now sends one parameter for each value. Load-test the queries with the biggest lists. If one gets slower, change that query with `EF.Parameter(ids)`, or change the mode for all queries with `UseParameterizedCollectionMode`.

> **Boundary check:** `UseCompatibilityLevel(160)` tells EF Core which SQL features it may *create*. It does not change the database's own compatibility level. It does not undo a migration that already changed a column.

> 🔗 **Deep dive:** the expand and contract method for the later `json` column change is in [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases). Running EF Core 10 migration scripts from a pipeline is in [9. EF Core 10: safe migrations](#db-schema-migrations/h-9-ef-core-10-safe-migrations).

### 6. `scan-ingest-worker`: start-up work that must block

```csharp
public sealed class ScanIngestWorker(
    ICarrierCodeCache cache,
    ServiceBusProcessor processor,
    ILogger<ScanIngestWorker> logger) : BackgroundService
{
    // .NET 10: all of ExecuteAsync runs in the background.
    // Work that must finish before the host reports started goes here.
    public override async Task StartAsync(CancellationToken cancellationToken)
    {
        await cache.WarmAsync(cancellationToken);
        logger.LogInformation("Carrier code cache warmed with {Count} entries", cache.Count);
        await base.StartAsync(cancellationToken);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await processor.StartProcessingAsync(stoppingToken);
        await Task.Delay(Timeout.Infinite, stoppingToken);
    }
}
```

Even better: the readiness probe uses a health check that reports `Unhealthy` until the cache is full. Then Container Apps never sends traffic to a cold (not yet ready) replica and does not use it for scaling decisions. Microsoft also suggests `IHostedLifecycleService` when you need more control of the start-up order.

**Edge cases and exceptions:**

- **A slow warm-up delays everything after it.** By default, hosted services start one after another. If `StartAsync` blocks for 20 seconds, every later hosted service waits. Register the warm-up first, or make it a readiness gate instead.
- **A warm-up that hangs means a host that never starts.** Give `WarmAsync` a timeout. Then a broken database causes a clear start-up failure and a restart, not a replica that is stuck half-started.

> 🔗 **Deep dive:** [Q447. Cache warm-up no longer blocks start-up in .NET 10](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10) shows the same breaking change from the other side, where it *fixed* a slow start-up. Probe design for clean start and stop is in [5. C#: probe endpoints and graceful shutdown in ASP.NET Core](#k8s-pod-lifecycle/h-5-c-probe-endpoints-and-graceful-shutdown-in-asp-net-core).

### 7. The base image

```dockerfile
# Build
FROM mcr.microsoft.com/dotnet/sdk:10.0-noble AS build
WORKDIR /src
COPY . .
RUN dotnet publish src/AddressLookup/AddressLookup.csproj -c Release -o /app

# Run: Ubuntu 24.04 chiseled, non-root, no shell, no package manager
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled
WORKDIR /app
COPY --from=build /app .
ENTRYPOINT ["dotnet", "AddressLookup.dll"]
```

In production, fix the image by digest (its exact fingerprint), and let the scheduled rebuild move the digest after each Patch Tuesday. Since .NET 8, every .NET image includes the non-root `app` user, and chiseled images run as that user by default.

The normal `aspnet` images still use root by default ([Chapter 7](#net-hosting-aot) has the details). Chiseled images also have no shell or package manager, which is why the old `apt-get install` line had to be removed.

> 🔗 **Deep dive:** multi-stage builds, chiseled versus distroless images and image scanning are taught in [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images) and [1. The .NET 10 Dockerfile](#k8s-containers/h-1-the-net-10-dockerfile). Image size and cold starts at peak are in [Chapter 7](#net-hosting-aot).

### 8. Azure Pipelines: the support gate and the canary

```yaml
# Shape only: Chapter 9 builds the full multi-stage pipeline.
steps:
  - task: UseDotNet@2
    inputs:
      useGlobalJson: true

  - bash: |
      set -euo pipefail
      tfm=$(grep -hoE '<TargetFramework>net[0-9]+\.[0-9]+' Directory.Build.props | sed 's/.*net//')
      phase=$(curl -s https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json \
        | jq -r --arg v "$tfm" '."releases-index"[] | select(."channel-version"==$v) | ."support-phase"')
      echo "Target .NET $tfm is in support phase: $phase"
      if [ "$phase" = "eol" ]; then echo "##vso[task.logissue type=error]Unsupported runtime"; exit 1; fi
      if [ "$phase" = "maintenance" ]; then echo "##vso[task.logissue type=warning]Runtime in maintenance"; fi
    displayName: Fail on unsupported .NET

  - script: dotnet build -c Release
  - script: dotnet test -c Release --no-build
```

The canary itself is two Azure CLI calls to Container Apps in multiple-revision mode. The new revision starts with no traffic, gets a smoke test on its own label URL, then takes 10%:

```bash
# Shape only: check the current az containerapp docs for flags.
az containerapp update -g rg-parcelpath-prod -n booking-api \
  --image acrparcelpath.azurecr.io/booking-api:net10-20261209 \
  --revision-suffix net10

az containerapp ingress traffic set -g rg-parcelpath-prod -n booking-api \
  --revision-weight booking-api--net8=90 booking-api--net10=10
```

For the App Service and Functions apps, the runtime is set in the site settings as well as in the build:

```bash
# Shape only: check the current docs for the exact runtime strings.
# An App Service app on Linux, if it stayed on App Service:
# change the stack on the staging slot, test, then swap
az webapp config set -g rg-parcelpath-prod -n <app-name> --slot staging \
  --linux-fx-version "DOTNETCORE|10.0"

# label-print after its move to the isolated worker on Flex Consumption:
# the runtime and version are set when the Flex app is created
az functionapp create -g rg-parcelpath-prod -n label-print-flex \
  --flexconsumption-location uksouth --storage-account stparcelpathlabels \
  --runtime dotnet-isolated --runtime-version 10.0
```

`label-print` is the hardest of the eleven, because it is two changes in one:

- from the **in-process model to the isolated worker**. This means new start-up and new binding packages. It also means the isolated worker's HTTP types, or its ASP.NET Core integration, instead of the in-process types
- from .NET 8 to .NET 10

The isolated worker project uses the `Azure.Functions.Sdk` project SDK and a direct `Microsoft.Azure.Functions.Worker` reference. Microsoft's minimum for .NET 10 is 2.50.0 or later. Linux Consumption cannot run .NET 10, so it moves to Flex Consumption at the same time.

[Chapter 7](#net-hosting-aot) covers that move and its cold starts. The GitHub Copilot upgrade agent has a special task for in-process to isolated, which Manoj used to make a first draft for review. The two App Service APIs do not need these commands at all.

In January they move to Container Apps and get the same revision canary as everything else.

> **Boundary check:** on App Service, change the stack on the staging slot and then swap. Never change production directly. A stack change restarts the instances. So a direct change puts production on an untested runtime, and going back means another restart instead of a swap.

### 9. KQL: compare the two revisions

```kusto
// Shape only: table and column names depend on how telemetry is exported.
// Container Apps sets the revision as a resource attribute; check your schema.
AppRequests
| where TimeGenerated > ago(4h)
| where AppRoleName == "booking-api"
| extend Revision = tostring(Properties["service.instance.revision"])
| summarize Requests = count(),
            P99ms = percentile(DurationMs, 99),
            Errors = countif(toint(ResultCode) >= 500)
            by Revision, bin(TimeGenerated, 15m)
| order by TimeGenerated asc
```

> 🔗 **Deep dive:** how to write KQL queries that investigate problems in Application Insights tables is taught in [KQL for production forensics](#sre-kql).

### Production checklist

If you have time for only one line today, take the first. All the others need a list that is true.

- [ ] A script reads every service's target framework from the code, not from a wiki.
- [ ] `global.json` fixes the SDK feature band, and the pipeline uses it.
- [ ] `Directory.Build.props` sets the common target framework, analysers, warnings as errors and `NuGetAuditMode` `all`.
- [ ] Central package management with one mapped feed; no `VersionOverride` without review.
- [ ] Breaking-change lists for **every skipped version** reviewed, each relevant change turned into a test.
- [ ] Shared libraries build for both versions during the change, and drop the old target afterwards.
- [ ] Handled exceptions are still logged (`SuppressDiagnosticsCallback`), and alerts come from metrics.
- [ ] Every connection string sets `Application Name`.
- [ ] EF Core compatibility level pinned until the `json` column change is planned.
- [ ] `BackgroundService` start-up work reviewed. Readiness waits for the warm-up.
- [ ] Base images on `10.0-noble-chiseled`, fixed by digest, rebuilt after every Patch Tuesday.
- [ ] Burst load test against the old revision before every canary.
- [ ] Canary pass rules written down before the wave. The old revision kept running for 24 hours.
- [ ] The pipeline fails on an `eol` runtime and warns on `maintenance`.
- [ ] Any service left on an old runtime has a written risk acceptance, other protections, an emergency branch and a date.

## War stories

These short stories show what goes wrong when the ideas in this chapter are missed. Each one ends with a lesson you can reuse.

> **War story:** *The green build that turned the audit off.* A team at a company much like ParcelPath upgraded to .NET 10. They got `NU1903` errors from indirect packages during restore. To unblock a release, they set `NuGetAuditMode` to `direct` in their props file, "just for this sprint". Eight months later, a penetration tester (a hired attacker) used the security hole in the indirect parser. The audit had reported it all along. The props change was still there, with no ticket and no end date. **Lesson:** never turn an alarm down to make it stop ringing. Fix the parent package, or set the indirect version centrally. Or hide exactly one warning with an owner and a date.

> **War story:** *The quiet error dashboard.* A team upgraded to ASP.NET Core 10. Their alert "unhandled exceptions per minute", built on counting logs, went to zero and stayed there. For nine days, everyone celebrated how stable the new runtime was. Then a retailer reported failed bookings. Their custom `IExceptionHandler` returned `true`, so the middleware stopped logging the exceptions. **Lesson:** after an upgrade, a number that suddenly gets better is as suspicious as one that gets worse. Alert on response status metrics, and turn handled-exception logging back on.

> **War story:** *The service nobody owned.* During a penetration test, a company found an internal API still on an old runtime. That runtime had had no support for two years. The API had no owner in the service list. Its pipeline had been turned off after teams were reorganised. It was still running only because nobody had switched it off. The upgrade took a day. Finding someone who could approve the change took three weeks. **Lesson:** keeping runtimes up to date is an ownership problem before it is a technical one. A pipeline check that fails on an unsupported runtime only helps if every service has a pipeline and an owner.

## Interview corner

Use this section to practise. Each question comes with a model answer, so try your own answer first.

**Q1. Explain .NET's LTS and STS releases. Which would you choose for a fleet of 40 services today, and why?**

.NET releases every November. Even versions are LTS with three years of support, and odd versions are STS with two. During that time, you only get support on the latest patch, and the last six months get security fixes only.

Today, .NET 8 and 9 have had no support since 10 November 2026. .NET 10 (LTS) and .NET 11 (STS) are both supported to 14 November 2028. For many services, I would make .NET 10 the standard.

It has a year of patches, most services are probably already on it, and one runtime means one image and one set of breaking changes. I would allow .NET 11 for a service with a real need and an owner.

I would try it in a branch to learn Runtime Async and C# 15. I would plan to move all services to .NET 12 within six months of its release, well before November 2028.

**Q2. You've found 11 of 40 services on an unsupported runtime, two weeks before your busiest period. Walk me through what you do.**

First, I would confirm the facts from code and release data, not from a wiki. Then I would measure the risk: which services face the internet, which hold personal data, and which are on the busiest path.

Then I would separate learning the upgrade from releasing it. A jump from .NET 8 to 10 crosses two major versions, plus changes in EF Core and ASP.NET Core. Most things that break are changes in behaviour.

So eleven production changes in the two weeks before peak would replace one known risk with eleven unknown ones.

Before the freeze, I would make the upgrade boring:

- fix the SDK version
- set the target framework and package versions in one place
- build shared libraries for both versions
- turn every relevant breaking change into a test
- run each service's .NET 10 branch in staging under a load test with bursts

During peak, I would keep them as they are, with a written acceptance of the risk and other protections, such as WAF cover and watching security notices. I would also have an emergency path: if a relevant security hole is published, the tested branch is released through an emergency canary.

After the freeze, I would release in waves ordered by risk, each through a canary revision, with agreed limits for p99, errors, GC pause and memory. Finally, I would add a pipeline check on support status, so it cannot happen again.

If there were more time, or the risk were bigger, I would release some of them before the freeze. The point is that timing is a decision about risk, and you write it down.

**Q3. Which C# 14 features would you adopt in a service codebase, and which would you restrict?**

I would welcome null-conditional assignment and the `field` keyword at once. They remove repeated code without changing behaviour. Extension members are great for adding properties to types we do not own, such as generated DTOs.

But I would keep them in clear, well-named static classes so people can find them. `nameof` on unbound generics and lambda modifiers are small helpers. I would use user-defined compound assignment only for value types on really busy paths.

I would leave partial constructors and events to source generators. I would also watch implicit span conversions in expression trees, because `array.Contains` can now mean a span method that fails when interpreted. And I would adopt all of these after the runtime upgrade, not in the same pull request.

**Q4. What breaks silently when moving from .NET 8 to .NET 10, and how do you catch it?**

The loud breaks are compile errors and restore failures, such as the indirect NuGet audit or `Microsoft.OpenApi` 2.0. The dangerous ones are changes in behaviour:

- `BackgroundService` no longer holds back start-up, so readiness can pass too early.
- ASP.NET Core no longer logs handled exceptions.
- Cookie sign-in returns 401 instead of a redirect.
- EF Core adds an application name that splits connection pools.
- Simpler SQL parameter names make every query plan build again.
- Lists as parameters change query plans.
- DATAS changes GC behaviour during bursts.
- Span methods are chosen inside expression trees.

You catch them by reading the lists for every skipped version and writing a test for each relevant change. Then compare the old and new revisions under the same burst load. Treat any number that suddenly improves as suspicious.

**Q5. How do you keep 40 services on a supported, patched runtime without a yearly fire drill?**

Make it part of the platform, not a project. The common target framework is in a template `Directory.Build.props`. Versions are in central package management.

The SDK is fixed by `global.json`. A pipeline step reads Microsoft's release data, fails builds on runtimes past end of life, and warns during maintenance. A scheduled pipeline rebuilds images when the base image changes, so every Patch Tuesday reaches production through the normal canary within days.

Renovate or Dependabot suggests package updates, with an age gate. A generated dashboard shows the runtime and patch of each service. Every service must have an owner and a working pipeline.

Then the November upgrade becomes routine: shared libraries first, then waves.

## Check your understanding

1. **Recall.** What does "supported" require, beyond being on .NET 10?

<details><summary>Answer</summary>

Running the latest patch. For a container, this means an image built again on the newest base after each Patch Tuesday. The project file alone proves nothing.

</details>

2. **What happens if** a `BackgroundService` does its warm-up before the first `await` in `ExecuteAsync`, after you move from .NET 8 to .NET 10?

<details><summary>Answer</summary>

On .NET 10, all of `ExecuteAsync` runs in the background. So the host says it has started, and readiness can pass, before the warm-up finishes. Move work that must finish into `StartAsync`, or make readiness wait on a health check.

</details>

3. **Which would you choose** for services already on .NET 10 in December 2026: move the eleven others to .NET 10 or to .NET 11?

<details><summary>Answer</summary>

.NET 10: one runtime for all services, 13 months of patches, a smaller jump, and the same end of support as .NET 11. Try .NET 11 on a branch, and move all services to .NET 12.

</details>

4. **What happens if** you fix an indirect `NU1903` by setting `NuGetAuditMode` to `direct`?

<details><summary>Answer</summary>

The build passes, and the unsafe package stays. Upgrade the parent package, set the indirect version centrally, or hide one security warning by URL with a ticket and an end date.

</details>

5. **Recall.** Why does an EF Core 10 upgrade make Azure SQL CPU jump after the first deployment?

<details><summary>Answer</summary>

EF Core 10 makes SQL parameter names simpler. So the query text changes and almost every cached plan is built again. Deploy outside the busiest hour and watch CPU for the first half hour.

</details>

6. **Which would you choose:** release all eleven upgrades in the two weeks before peak, or learn them in staging and release in January?

<details><summary>Answer</summary>

Learn in staging, release in January. Have a written risk acceptance, other protections and a tested emergency branch for each service. Eleven changes in behaviour under peak load are a bigger risk than a few weeks without patches, when you can still deploy in an emergency.

</details>

## Key takeaways

1. **.NET 8 and .NET 9 have had no support since 10 November 2026.** .NET 10 (LTS) and .NET 11 (STS) are both supported to 14 November 2028.
2. **Supported means the latest patch.** For containers, that is a habit of rebuild and deploy after every Patch Tuesday, not a code change.
3. **Make the current LTS the default for all services.** Allow STS as an exception, with an owner and an end date. This year that meant .NET 10, not .NET 11.
4. **C# 14 mostly makes code nicer to write**: extension members, `field`, null-conditional assignment. Watch which span methods are chosen in expression trees.
5. **The jump from 8 to 10 is two releases.** Read the breaking changes for .NET 9, .NET 10, ASP.NET Core 10, EF Core 9 and EF Core 10. Turn each relevant one into a test.
6. **The dangerous breaks are behavioural**: start-up order, exception logging, connection pools, query plans and GC behaviour under bursts.
7. **Fix the SDK version, set targets and versions in one place, audit indirect packages**, and never silence an audit to get a green build.
8. **Release in waves with canary revisions**, shared libraries first, with written pass rules and the old revision kept running.
9. **Timing is a decision about risk.** Learn the upgrade in staging before a freeze and release it after, with a written risk acceptance and an emergency branch. This is better than eleven production changes in peak week.
10. **.NET 11 shows the next upgrade**: Runtime Async, C# 15 unions, stricter hosting and higher hardware needs. Try it now, and move all services to .NET 12.

## Next steps

- [Ch 2 · Async, threads and memory](#net-async-memory)
- [Cheat sheet and .NET on Azure decision matrix](#net-cheatsheet)

## Sources

- .NET: [.NET and .NET Core support policy](https://dotnet.microsoft.com/platform/support/policy/dotnet-core) and the [release metadata index](https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json)
- Microsoft Learn: [What's new in .NET 10](https://learn.microsoft.com/dotnet/core/whats-new/dotnet-10/overview), [What's new in the .NET 10 runtime](https://learn.microsoft.com/dotnet/core/whats-new/dotnet-10/runtime) and [What's new in .NET libraries for .NET 10](https://learn.microsoft.com/dotnet/core/whats-new/dotnet-10/libraries)
- Microsoft Learn: [What's new in C# 14](https://learn.microsoft.com/dotnet/csharp/whats-new/csharp-14)
- Microsoft Learn: [What's new in ASP.NET Core in .NET 10](https://learn.microsoft.com/aspnet/core/release-notes/aspnetcore-10.0) and [Breaking changes in ASP.NET Core 10](https://learn.microsoft.com/aspnet/core/breaking-changes/10/overview)
- Microsoft Learn: [What's new in EF Core 10](https://learn.microsoft.com/ef/core/what-is-new/ef-core-10.0/whatsnew), [Breaking changes in EF Core 10](https://learn.microsoft.com/ef/core/what-is-new/ef-core-10.0/breaking-changes) and [Breaking changes in EF Core 9](https://learn.microsoft.com/ef/core/what-is-new/ef-core-9.0/breaking-changes)
- Microsoft Learn: [Breaking changes in .NET 10](https://learn.microsoft.com/dotnet/core/compatibility/10) and [Breaking changes in .NET 9](https://learn.microsoft.com/dotnet/core/compatibility/9.0). This includes [BackgroundService runs all of ExecuteAsync as a Task](https://learn.microsoft.com/dotnet/core/compatibility/extensions/10.0/backgroundservice-executeasync-task) and [dotnet restore audits transitive packages](https://learn.microsoft.com/dotnet/core/compatibility/sdk/10.0/nugetaudit-transitive-packages). Also [Default .NET container tags now use Ubuntu](https://learn.microsoft.com/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu) and [C# 14 overload resolution with span parameters](https://learn.microsoft.com/dotnet/core/compatibility/core-libraries/10.0/csharp-overload-resolution). Also [No default termination signal handler](https://learn.microsoft.com/dotnet/core/compatibility/core-libraries/10.0/sigterm-signal-handler)
- Microsoft Learn: [Garbage collector configuration settings](https://learn.microsoft.com/dotnet/core/runtime-config/garbage-collector), for DATAS defaults
- Microsoft Learn: [What's new in .NET 11](https://learn.microsoft.com/dotnet/core/whats-new/dotnet-11/overview), [Breaking changes in .NET 11](https://learn.microsoft.com/dotnet/core/compatibility/11) and [Minimum hardware requirements updated](https://learn.microsoft.com/dotnet/core/compatibility/jit/11/minimum-hardware-requirements)
- Microsoft Learn: [Central Package Management](https://learn.microsoft.com/nuget/consume-packages/central-package-management)
- Microsoft Learn: [.NET Upgrade Assistant overview](https://learn.microsoft.com/dotnet/core/porting/upgrade-assistant-overview) (deprecation notice) and [GitHub Copilot upgrade overview](https://learn.microsoft.com/dotnet/core/porting/github-copilot-upgrade/overview)
- Microsoft Learn: [Guide for running C# Azure Functions in an isolated worker process](https://learn.microsoft.com/azure/azure-functions/dotnet-isolated-process-guide), for supported versions, the in-process end date and Linux Consumption limits
- Azure App Service team blog: [.NET 11 and Python 3.15 are generally available on Azure App Service](https://azure.github.io/AppService/2026/11/11/dotnet11-python315-node26-ga.html), and Microsoft Learn: [App Service language runtime support policy](https://learn.microsoft.com/azure/app-service/language-support-policy)
