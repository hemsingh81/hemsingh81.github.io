---
title: Ch 1 · What's new in .NET 10 and C# 14
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath moved 11 services off .NET 8, out of support since 10 November 2026, two weeks before peak, covering the .NET support policy (LTS, STS, patch currency and why .NET 10 beat .NET 11 for this upgrade), what C# 14, the .NET 10 runtime and libraries, the SDK, ASP.NET Core 10 and EF Core 10 change for services, the breaking changes that bite on a jump from .NET 8, the upgrade method (global.json, Directory.Build.props, central package management, NuGet audit, analyzers and the GitHub Copilot upgrade agent), rolling the change through 40 services with canary revisions, and what .NET 11 signals.
---

## In short

.NET ships a new major version every November. **Even-numbered releases are LTS** (long-term support, three years). **Odd-numbered releases are STS** (standard-term support, now two years). Both get a patch on Patch Tuesday most months, and you're only supported if you run the **latest patch**.

The dates that matter in December 2026:

- **.NET 8 (LTS) and .NET 9 (STS) went out of support on 10 November 2026.** Their last patches were 8.0.34 and 9.0.23. Nothing ships for them now, including security fixes.
- **.NET 10 (LTS)** was released on 11 November 2025 and is supported to **14 November 2028**. The current patch is **10.0.16** (8 December 2026).
- **.NET 11 (STS)** was released on **10 November 2026**, and is also supported to **14 November 2028**. It's generally available, not a preview. The current patch is 11.0.1.

**C# 14** ships with .NET 10. The headline features for service code are **extension members** (extension properties and static extensions), the **`field` keyword**, **null-conditional assignment** (`order?.Status = ...`), **`nameof` on unbound generics**, **implicit span conversions**, **modifiers on simple lambda parameters**, **partial constructors and events** and **user-defined compound assignment**.

**.NET 10** brings a faster JIT (more devirtualisation, stack allocation of small arrays and delegates, better struct handling and code layout), stricter JSON options, a transitive NuGet audit by default, **ASP.NET Core 10** (built-in minimal API validation, OpenAPI 3.1, Server-Sent Events, automatic memory pool eviction) and **EF Core 10** (named query filters, `LeftJoin`, complex types as JSON, the Azure SQL `json` type, better parameterised collections).

The upgrade method that worked for ParcelPath:

1. **Inventory** every service's target framework and package graph.
2. **Pin the SDK** with `global.json`, set the target framework, analysers and audit once in `Directory.Build.props`, and manage versions centrally in `Directory.Packages.props`.
3. **Read the breaking-change lists for every version you skip** (9 and 10, plus EF Core 9 and 10, plus ASP.NET Core 10), and turn each relevant one into a test.
4. **Upgrade shared libraries first**, then services in risk-ordered waves, each behind a **canary revision** with clear promote and roll-back gates.
5. **Make runtime currency a policy**, checked by the pipeline, so nobody ever finds an unsupported runtime by surprise again.

Microsoft's .NET Upgrade Assistant is **deprecated**. Microsoft now points you at the **GitHub Copilot upgrade agent**, which assesses, plans and commits each step. Treat its output like any other pull request.

## The support cliff two weeks before peak

### Tuesday 1 December, 10:30: the column that stopped you

The spreadsheet had 40 rows and a column headed "TFM". Most of the column said `net10.0`, and you were scrolling past it with your first coffee when the pattern broke: eleven cells read `net8.0`. One of them, `label-print`, had a comment attached: "in-process, ask Tushar". Peak was fourteen days away.

You started at ParcelPath on Tuesday 1 December 2026. By 10:30 you had read access to Azure DevOps and the spreadsheet **Tushar Jadhav**, the platform lead, keeps of every service. One column stopped you.

Eleven of ParcelPath's 40 services still targeted **.NET 8**. .NET 8 left support on 10 November 2026, three weeks earlier, on the same day as .NET 9. The label-printing Azure Functions app was one of the eleven, and it still used the **in-process model**, whose support also ended on 10 November 2026.

Nobody had hidden this. The engineering wiki had a page called "Runtime versions", last edited in March. The 29 services on .NET 10 were the ones whose teams happened to be changing them anyway. The other eleven worked, so nobody had opened them.

```mermaid
pie title ParcelPath production services by runtime, 1 December 2026
  ".NET 10, supported" : 29
  ".NET 8, out of support since 10 Nov" : 11
```

*More than a quarter of the estate was on a runtime that will never get another security patch.*

**Harshad Vyas**, the security engineer, had already seen it from the other side: the registry scanner flagged every one of the eleven images. "These aren't a backlog item," he said. "They're an unpatched estate."

### What the eleven were

Tushar pulled the list from the pipeline definitions rather than the wiki, which was the first good sign.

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

Every tracking lookup depends on `scan-ingest-worker` having stored the latest scan. Every "out for delivery" push goes through `notification-push`. Every retailer integration hears about delivery through `webhook-dispatcher`.

### What "out of support" actually means

**Shirish Kamble**, the CTO, asked the question every CTO asks: "It's running fine. What actually changes?"

You used a car analogy. The car still drives the day the manufacturer stops making parts for it. What changes is that the next time something fails, there's no part. For a runtime, the "part" is a security patch:

- **No more patches.** On 8 December, Patch Tuesday, Microsoft shipped 10.0.16 and 11.0.1, both marked as security releases in the release metadata. There was nothing for 8.0, and there never will be.
- **"Supported" means the latest patch.** Microsoft's policy is blunt: you must run the latest patch to qualify for support. A .NET 10 service on an image from July isn't really supported either.
- **Platforms drift away.** App Service stops patching built-in stacks after a runtime's end of support. Scanners and auditors flag it. Library authors stop testing against it.
- **Dependencies move on.** New package versions drop old target frameworks over time, so a security fix in a library you use may arrive only for `net10.0`.

"So it isn't that it breaks today," Shirish said. "It's that if something is found, we can't fix it quickly."

"And the fix then would be an emergency runtime jump, maybe during peak, which is the worst possible time to learn what the upgrade breaks."

### The decision: learn in December, ship in January

The obvious move was to upgrade all eleven before the fifteenth. You argued against it, and the argument is the most useful thing in this chapter.

A runtime upgrade from .NET 8 to .NET 10 spans **two major releases**, plus EF Core 9 and 10 and ASP.NET Core 10. Most of what breaks is behavioural: start-up order, logging, connection pools, query plans, GC behaviour under bursts. You only find those under real traffic shapes. Doing eleven of them in the fortnight before peak would trade one known risk (no patches for a few weeks) for eleven unknown ones (behaviour changes under peak load), with no time to recover.

So you split the work:

- **December, before the freeze: make the upgrade boring.** Inventory, pin the SDK, central package management, shared libraries multi-targeted, the breaking-change review turned into tests, and **every service upgraded on a branch and run in staging under a burst load test**. Nothing goes to production.
- **During peak: contain the risk.** A written risk acceptance from Shirish, compensating controls, and a **break-glass plan**: if Microsoft discloses a vulnerability that matters to these services during peak, the tested .NET 10 branch for each affected service ships through an emergency canary, because the hard learning has already been done.
- **January: ship in waves.** From 4 January, risk-ordered waves to production, each through a canary revision, with `label-print` moving to the isolated worker and the two App Service APIs moving to Container Apps on the way ([Chapter 7](#net-hosting-aot) covers that hosting decision).

"The .NET 8 upgrade matters more for the year than for the fortnight," you told Shirish. "It goes in January with a plan, not in peak week with a prayer." He signed the risk acceptance that afternoon.

The compensating controls for the peak fortnight were modest and real:

- Every one of the eleven sits behind Azure Front Door or has no public ingress at all; Harshad confirmed the WAF policy covered them.
- Harshad subscribed to .NET security advisories and the monthly release notes, with a same-day triage rule.
- Each service's tested .NET 10 branch and image were kept current, so the break-glass path was a deploy, not a project.

### December: what the staging upgrades found

**Prachi Naik**, in her first year at ParcelPath, volunteered for `scan-ingest-worker`, pairing with **Sumedha Bhosle**, who owns the tracking API and its performance. She changed `net8.0` to `net10.0`, bumped the Microsoft packages, fixed two compiler warnings and opened a pull request. It built, the unit tests passed and it deployed to staging. Nothing in the process asked her to do anything else, and that was the real problem.

**Yatin Shirodkar**'s staging smoke test caught it. It measures the first five minutes after a new revision starts, and `scan-ingest-worker` was suddenly hammering Azure SQL for its first two minutes. On .NET 8, the worker warmed its carrier-code cache in the synchronous part of `ExecuteAsync`, before its first `await`, and that part blocked start-up. On .NET 10, **`BackgroundService` runs the whole of `ExecuteAsync` in the background**, so the readiness probe went green before the cache was warm. It's a documented breaking change, and a sensible one, but the code had quietly relied on the old behaviour for two years.

Prachi was mortified. Sumedha wasn't. "Your change was right. Our upgrade process was one line long: change the number. We'll make it longer."

`address-lookup`, the second staging pilot, upgraded cleanly but threw up two pipeline issues:

1. **Restore failed** with `NU1903` errors. The .NET 10 SDK audits **transitive** packages by default for projects targeting .NET 10, and ParcelPath treats warnings as errors. An old JSON library, pulled in three levels down by a geocoding SDK, had a known high-severity vulnerability. It had been there for 14 months.
2. **The container base image changed distribution.** The default `10.0` tags are Ubuntu 24.04 ("Noble"), and Debian images aren't published for .NET 10 at all. A Dockerfile line installing a Debian package by name needed checking.

By 11 December, all eleven had a .NET 10 branch running in staging, and the review had found five more changes worth a test (they're in the breaking-change table below). The most expensive one was in `billing-export`, which mixes EF Core and Dapper in one transaction: EF Core 10 now injects an application name into the connection string, which splits the two into different connection pools. Finding that in staging in December, rather than in production in January, was the whole point.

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

*Everything risky is learned before the freeze. Everything that touches production happens after it, one canary at a time.*

The rest of this chapter explains each piece: the support policy, what's new, what breaks, how to upgrade, how to roll it out, and what .NET 11 tells you about the next upgrade.

## How it works under the hood

### The release train: LTS, STS and patch Tuesdays

**In plain English:** every .NET version has a fixed date after which Microsoft stops fixing it. Your job is to always be on a version before that date, and on its newest patch.

Think of .NET releases as trains that leave the station every November. Every train is equally fast and safe on the day it leaves. What differs is how long the railway keeps maintaining that line:

- **LTS (even numbers: 8, 10, 12)**: three years of free support and patches.
- **STS (odd numbers: 9, 11)**: two years. STS used to be 18 months; it was extended to 24, which is why .NET 9 and .NET 8 ended on the **same day**, and why .NET 10 and .NET 11 also end on the same day.

Where the analogy breaks: a train you're already on keeps running after the line closes. A .NET service keeps running too, which is exactly why nobody at ParcelPath noticed the eleven. The danger is that nothing visible changes on the day support ends.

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

*Two supported versions, one end date. That's what made the LTS versus STS choice interesting this year.*

Within each release, the policy defines phases. A release is **active** for most of its life, getting functional and security fixes. In its **final six months** it's in **maintenance**, getting security fixes only. Then it reaches **end of life**: no fixes, no updates and no technical assistance.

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

*Previews aren't supported. Go-live builds (the release candidates) are supported in production. After end of life, nothing.*

Patches arrive on **Patch Tuesday**, the second Tuesday of the month, though Microsoft doesn't promise a release every month. Patches are cumulative: 10.0.16 contains everything in 10.0.1 to 10.0.15. That's what makes "always run the latest patch" practical: you never pick and choose, you just rebuild.

Worked through for ParcelPath: on 1 December, 29 services were on .NET 10, and their images had been built at different times. A rebuild sweep on 9 December, the day after Patch Tuesday, found that 9 of the 29 were still on images older than 10.0.14 (illustrative). They were "on a supported version" and not on a supported patch. The sweep, not the spreadsheet, told the truth.

> **Boundary check:** "supported" is a promise of fixes, not a guarantee of safety. A supported runtime on last month's patch has known, fixed vulnerabilities in it. And support covers the runtime and Microsoft's libraries only, not the third-party packages in your graph.

**Edge cases and exceptions:**

- **Self-contained apps carry their own runtime.** On App Service, the platform patches built-in stacks, but a self-contained app ignores that runtime and stays on whatever it was built with. Rebuild it after every Patch Tuesday like a container.
- **Out-of-band releases.** Microsoft occasionally ships an urgent security patch outside the monthly cycle. Your rebuild pipeline should trigger on a new base image, not on the calendar.
- **The maintenance phase is security-only.** A functional bug you hit in a runtime's last six months won't be fixed. That's another reason not to start a new service on a version that close to its end.

> **Aha!** For a containerised service, the runtime patch lives in the **base image**, not in your code. A service that hasn't been rebuilt since July is still on July's runtime, whatever its project file says. Patch currency is a build-and-deploy problem, not a coding problem. On App Service's built-in stacks, the platform patches the runtime for you, on its own schedule.

### Why .NET 10, not .NET 11

Tushar made the case for .NET 11 at the decision meeting, and it was a good case: it's newer, it's faster in places, and for the first time an STS release has **the same end-of-support date as the LTS before it** (14 November 2028). "If we're upgrading anyway, why not go to the newest?"

**The everyday analogy:** choosing between a car model that's been on the road for a year, with its first recalls already fixed, and the new model launched last month. The new one is a bit quicker and has better gadgets, and both come with the same warranty end date. For one family car, either is fine. For a fleet of forty vans, you want the one whose quirks your mechanics already know. Where the analogy breaks: a fleet can't drive two models cheaply. Every extra runtime in an estate is another base image, another patch cycle and another set of breaking changes to track.

You chose .NET 10 for this upgrade for five reasons:

1. **Maturity.** .NET 10 had 13 months of patches behind it (10.0.16). .NET 11 had one patch, 11.0.1, and had been out for four weeks.
2. **One runtime across the fleet.** 29 services were already on .NET 10. Moving the other 11 there gave ParcelPath one runtime, one base image, one set of breaking changes and one patch cycle.
3. **Smaller jump.** .NET 11 adds its own breaking changes on top of 9 and 10. Among them: a higher **x86-64 baseline** (`x86-64-v2`), Runtime Async enabled for `net11.0` projects, and `IHost.RunAsync` now throwing when a `BackgroundService` fails.
4. **Ecosystem readiness.** Azure Functions supports .NET 11 on the isolated worker, but only with a newer build SDK. Some third-party packages ParcelPath uses hadn't published `net11.0` testing notes yet.
5. **The next LTS is a year away.** On the yearly cadence, .NET 12 (LTS) should arrive in November 2027, comfortably before 14 November 2028. The next fleet-wide move goes to .NET 12, with a full year of its patches behind it.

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

*The default is boring: the current LTS, on the latest patch. STS is an informed exception, with its end date written down.*

> **Boundary check:** this reasoning is for a fleet already on .NET 10, in December 2026. A greenfield service with an owner who'll move it again could reasonably start on .NET 11. The decision flow above allows that; it just makes the end date explicit.

**Edge cases and exceptions:**

- **Shared libraries decide for you.** A library targeting `net10.0` can be used by a `net11.0` service, but not the other way round. Keep shared libraries on the fleet version, or multi-target them.
- **C# 15 isn't available on `net10.0`.** A developer who wants unions in a `net10.0` service can't have them by forcing `LangVersion`. That's a reason to start a `net11.0` exception record, not a workaround.

> **Mini-challenge:** in February, Devika asks for a new "retailer insights" service, and its developer wants C# 15 unions for its result types. The fleet is all on .NET 10. Does the decision flow allow `net11.0`, and what must be written down?
>
> <details><summary>Answer</summary>
>
> Yes, if the service has a named owner who can upgrade it again within two years. Record the exception with its end date, 14 November 2028, which happens to be the same as .NET 10's, and the plan to move it to .NET 12 with the fleet. Shared libraries it uses stay on `net10.0` (usable from `net11.0`), and it gets its own base image line in the rebuild pipeline. Nothing else in the fleet moves.
>
> </details>

> **Interview tip:** Don't say "always LTS". Say "default to LTS for a fleet, allow STS for a service that needs a feature and has an owner who'll move it again, and enforce the end dates with automation either way". The policy matters more than the label.

### C# 14: the features that matter in service code

C# versions are tied to the target framework. A project targeting `net10.0` gets **C# 14** by default; one targeting `net11.0` gets C# 15. Microsoft supports C# 14 on .NET 10, so don't try to use it while still targeting `net8.0` by forcing `LangVersion`.

**In plain English:** almost everything in C# 14 is a compile-time convenience. Your service behaves the same at run time; the code is just shorter. The exceptions are a renamed `field` member and span overloads in expression trees, which are covered below.

Here's what each feature means for ParcelPath's code, in order of how often you'll see it.

#### Extension members

Extension methods have existed since C# 3. C# 14 adds a new **`extension` block** syntax that also lets you declare **extension properties**, **static extension members** (called as if they were static members of the extended type) and even **user-defined operators**.

Think of it as being able to staple new properties onto a type you don't own, such as a DTO generated from a carrier's OpenAPI document, without wrapping it. Where the analogy breaks: a stapled note can carry new information. An extension property can't: it has no storage of its own, so it can only compute from what the type already holds.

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

Existing extension methods keep working, and you can mix both styles. The new syntax is most useful for properties, which used to need awkward `GetX()` methods.

> **Boundary check:** extension members change how code reads, not what the type is. Serialisers, reflection-based mappers and EF Core don't see extension properties, so `IsDelivered` never appears in JSON and can't be part of a database query.

**Edge cases and exceptions:**

- **Instance members always win.** If the carrier's next generated DTO adds its own `IsDelivered`, your extension silently stops being called, and the carrier's meaning replaces yours. Prefix extension names on generated types, or add a test that pins the behaviour.
- **EF Core can't translate them.** `db.Scans.Where(s => s.IsDelivered)` compiles, then fails at run time because EF can't see inside the extension. Write the condition inline, or as a reusable expression.

#### The `field` keyword

Before C# 14, adding one line of validation to an auto-property meant declaring a backing field and writing both accessors. Now the compiler-generated backing field is available as `field`:

The everyday analogy: a drawer that was always there, built into the desk, but never had a handle. C# 14 adds the handle.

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

- **Deserialisation runs the accessor.** `System.Text.Json` sets `TrackingNumber` through the `init` accessor, so normalisation and the exception run on every deserialised request too. That's usually what you want; just expect the exception to surface as a 400 rather than deep in your handler.
- **Validation in an accessor is easy to bypass.** Code inside the class can still assign `field` directly in other members. Keep the rule in one place.

> **Watch out!** If a type already has a member called `field`, the meaning changes inside property accessors. The compiler warns you; use `@field` or `this.field`, or rename the member. Grep for it before the upgrade: `grep -rn '\bfield\b' --include='*.cs'`.

#### Null-conditional assignment

`?.` and `?[]` now work on the **left** of an assignment or compound assignment. The right side is only evaluated if the left isn't null:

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

It's a small change that removes a lot of noise from mapping and caching code.

The everyday analogy: "leave it with the neighbour, but only if someone's in". If nobody's home, the parcel isn't left, and nobody tells you.

> **Boundary check:** `?.` on the left hides nulls. If `cachedParcel` being null is a bug, this line now skips silently where it used to throw. Use it where null is a normal state, not to quieten a `NullReferenceException`.

**Edge cases and exceptions:**

- **The right side isn't evaluated when the target is null.** `cachedParcel?.Version = NextVersion()` doesn't call `NextVersion()` at all, so any side effect in it is skipped too.
- **No `++` or `--`.** Use `+= 1`, as the example does.

#### `nameof` on unbound generics, lambda modifiers, partial members and operators

- **`nameof(List<>)`** now works and returns `"List"`. Handy in logging and diagnostics for generic handlers: `nameof(IRequestHandler<>)`. It ignores arity, so `nameof(Func<>)` and `nameof(Func<,>)` both return `"Func"`; don't use it as a unique key.
- **Simple lambda parameters can take modifiers** such as `out`, `ref`, `in` and `scoped` without spelling out the types:

  ```csharp
  delegate bool TryParse<T>(string text, out T result);

  TryParse<TrackingNumber> parse = (text, out result) =>
      TrackingNumber.TryParse(text, out result);
  ```

- **Partial constructors and partial events** complete the set started by partial methods and properties. They matter mostly to source-generator authors; you'll see them inside generated code.
- **User-defined compound assignment operators** (`+=`, `-=`) and increment and decrement operators let a mutable value type update itself in place instead of creating a new copy. Useful for counters and accumulators on hot paths; leave it alone for ordinary domain types. Shape only, check the current docs for the exact declaration syntax:

  ```csharp
  public struct ScanCounter
  {
      public long Count;
      public void operator +=(long n) => Count += n;   // shape only
  }
  ```

#### Implicit span conversions, and the one breaking change they cause

**In plain English:** the compiler now prefers fast span-based methods in more places, automatically. That's free speed almost everywhere, and one surprise in code that builds expression trees.

**The everyday analogy:** a new, faster road opens and the sat-nav reroutes everyone onto it, including the one lorry too tall for its bridge. Where the analogy breaks: the lorry driver sees the bridge coming. The compiler gives you no warning; the failure appears only when the expression runs.

C# 14 makes `Span<T>` and `ReadOnlySpan<T>` first-class: arrays convert implicitly to spans in more places, span methods can be extension receivers on arrays, and type inference understands the relationship. Most code just gets faster, because overloads that take spans now win more often.

The catch is in **expression trees**. Inside an `Expression<...>` lambda, `array.Contains(x)` can now bind to `MemoryExtensions.Contains` (a span method) instead of `Enumerable.Contains`. If that expression is later compiled with interpretation, it throws at run time. Rules engines and dynamic filters that build expressions are the usual victims:

```csharp
// Fails at run time when interpreted: binds to MemoryExtensions.Contains
Expression<Func<int[], int, bool>> e1 = (codes, c) => codes.Contains(c);

// Fine: forces Enumerable.Contains
Expression<Func<int[], int, bool>> e2 = (codes, c) => Enumerable.Contains(codes, c);
```

EF Core 10 understands the new binding in LINQ queries, so ordinary `ids.Contains(x.Id)` queries are fine. The risk is your own expression-compiling code.

> **Boundary check:** the change affects overload choice, not the meaning of ordinary compiled code. Normal C# that calls `Contains` on an array just gets faster. Only expression trees that are interpreted, or analysed by a library that doesn't know the span methods, are at risk.

> **Mini-challenge:** `webhook-dispatcher` has a filter builder that turns retailer subscription rules into `Expression<Func<ParcelEvent, bool>>` and calls `Compile(preferInterpretation: true)` to save memory. After the upgrade, one retailer's webhooks stop firing and the logs show `InvalidProgramException`-style errors only for rules with a list of status codes. What happened, and what are two fixes?

<details><summary>Answer</summary>

The rule uses `statusCodes.Contains(e.Status)` inside an expression tree. Under C# 14 that binds to the span-based `MemoryExtensions.Contains`, which can't be interpreted, so compiling or running the interpreted expression fails. Fix one: write the call as `Enumerable.Contains(statusCodes, e.Status)` or cast to `IEnumerable<string>` so the old overload binds. Fix two: stop preferring interpretation for these rules and compile them normally, caching the compiled delegate per rule. Then add a unit test per rule shape, because the compiler won't warn you.

</details>

### The .NET 10 runtime: what got faster

**The everyday analogy:** a better engine fitted to the same van. You drive exactly as before and use less fuel. Where the analogy breaks: a new engine is the same on every road. JIT improvements help CPU-bound code; a service that spends its time waiting on Azure SQL will barely notice them.

You don't need to change code to get most of the runtime improvements. The .NET 10 JIT works hard to remove the cost of abstraction:

- **Array interface devirtualisation.** Looping over an array through `IEnumerable<T>` used to mean virtual calls on every step. The JIT can now devirtualise and inline those calls, and stack-allocate the enumerator in some cases.
- **Stack allocation.** Small, fixed-size arrays of value types *and* of reference types that don't escape the method can live on the stack. Escape analysis now covers local struct fields and delegates, so a lambda that never leaves its method can avoid a heap allocation (its closure is still on the heap, for now).
- **Better struct arguments.** Promoted struct members can be passed in shared registers without a trip through memory.
- **Smarter loops and layout.** Graph-based loop inversion finds more loops to optimise, and a new block-layout algorithm keeps hot code together.
- **Inlining.** More methods with `try`/`finally` can be inlined, and profile data loosens size limits on hot call sites.
- **Arm64 write barriers.** A new default write barrier handles GC regions more precisely; Microsoft's benchmarks show GC pause improvements from 8% to over 20%. Worth knowing if you run Arm64 nodes.
- **AVX10.2** support is in, but disabled by default until hardware exists.

Because ParcelPath jumped from 8 to 10, it also picked up **.NET 9's runtime changes**. The one with operational impact is **DATAS** (dynamic adaptation to application sizes), the Server GC mode that's **enabled by default from .NET 9**. DATAS starts with one heap and grows the heap count as load rises, so memory per pod usually drops, but a sudden burst can see brief allocation waits while the GC adds heaps. That's exactly the shape of a retailer's tracking page at 07:00 on a peak morning.

> 🔗 **Deep dive:** GC modes, DATAS tuning and container memory limits are taught in [Chapter 2](#net-async-memory). For worked answers, see [Q426. Disabling DATAS sizes the GC to the node](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node) and [Q427. DATAS versus Server GC for burst latency](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency).

Sumedha's rule for the waves: **load-test every upgraded service with a burst profile, not a flat one**, and compare p99 and GC pause time against the .NET 8 revision before promoting.

In staging, `scan-ingest-worker` on .NET 10 used about a third less memory per replica at steady load, and during a tenfold burst its p99 rose for about 20 seconds before settling as DATAS added heaps (illustrative). Both facts went on its upgrade card.

> **Boundary check:** "faster" in release notes is measured on Microsoft's benchmarks. Your service's p99 is the only number that counts, and only under your traffic shape.

**Edge cases and exceptions:**

- **Memory-based scale rules.** If a service scales on memory, DATAS's lower baseline can scale it *in*, leaving fewer replicas to absorb the next burst. Recheck memory thresholds after the upgrade.
- **Mixed architectures.** The Arm64 write-barrier gains apply only on Arm64 nodes. Compare like with like when you read a benchmark.

### The .NET 10 libraries: what changes for services

**In plain English:** the .NET 10 libraries give you stricter defaults to opt into, a few building blocks you used to download, and one header change that matters across 40 services.

Most library additions are things you'll reach for later. The ones that matter for an API estate:

- **Safer JSON.** `JsonSerializerOptions.AllowDuplicateProperties = false` rejects payloads like `{"status":"ok","status":"refund"}`, a classic trick for confusing different parsers. The new **`JsonSerializerOptions.Strict`** preset disallows unmapped members and duplicates, binds case-sensitively, and respects nullable annotations and required constructor parameters.
- **`PipeReader` support in `JsonSerializer`**, which ASP.NET Core 10 now uses for request bodies (see below for the trap).
- **`System.Linq.AsyncEnumerable` in the core libraries.** LINQ over `IAsyncEnumerable<T>` is built in. If you reference the community `System.Linq.Async` package, expect ambiguous-call errors until you remove it.
- **`LeftJoin` and `RightJoin`** LINQ operators, which EF Core 10 translates to SQL.
- **`WebSocketStream`**, a `Stream` over a WebSocket, which removes most hand-written framing code.
- **Post-quantum cryptography**: ML-KEM, ML-DSA and SLH-DSA, where the OS crypto library supports them (OpenSSL 3.5 or later, or Windows CNG with PQC). Most types are still marked experimental. Note it, don't build on it yet.
- **Diagnostics**: telemetry schema URLs on `ActivitySource` and `Meter`, which line up with OpenTelemetry. The default trace context propagator is now **W3C**, and it writes the `baggage` header.

> 🔗 **Deep dive:** W3C `traceparent`, baggage and why the propagator change matters across 40 services are explained in [OpenTelemetry end to end](#sre-otel). Recap: if any ParcelPath service still reads a legacy correlation header, the .NET 10 default won't write it.

> **Boundary check:** stricter JSON options protect *your* parser. Turning them on for an existing public API is itself a breaking change for any retailer client that sends sloppy payloads. Start with logging what would be rejected, then switch.

**Edge cases and exceptions:**

- **Duplicate keys from real clients.** Some hand-built JSON in older integrations sends a property twice by accident. With `AllowDuplicateProperties = false`, those requests start failing with 400. Check a day of traffic first.
- **Mixed propagators during the waves.** While some services are on .NET 8 and some on .NET 10, check that traces still join up across the boundary before you trust a cross-service dashboard.

### The SDK: build-time changes you'll feel first

**The everyday analogy:** a building inspector who used to check only the materials on the delivery note, and now checks what's inside the walls too. Same house, more findings, and the findings were always there. Where the analogy breaks: an inspector visits once. NuGet audit runs on every restore, so a build that was green yesterday can fail today because a new advisory was published overnight.

The SDK is what breaks your pipeline before anything reaches production:

- **NuGet audit includes transitive packages** for projects targeting .NET 10 (`NuGetAuditMode` defaults to `all`). Warnings `NU1901` to `NU1904` map to low, moderate, high and critical. With `TreatWarningsAsErrors`, restore fails. That's what stopped `address-lookup`.
- **`PackageReference` without a version is now an error** (`NU1015`), and **`NU1510`** flags direct references that NuGet can prune because the framework already provides them.
- **`dotnet test` supports Microsoft.Testing.Platform** (MTP), not just VSTest. Chapter 10 covers the choice.
- **`dotnet new sln` creates `.slnx`** files by default, the simpler XML solution format.
- **Console apps can publish container images** with the SDK's built-in container support, and **`dotnet tool exec`** (and the `dnx` script) runs a tool once without installing it.
- **File-based apps**: `dotnet run app.cs` runs a single C# file, which is great for operational scripts.

> **Try this yourself:** In any .NET 10 repo, run `dotnet package list --vulnerable --include-transitive`. Then run `dotnet nuget why <project> <package>` on anything it reports. The second command tells you which of *your* direct references dragged the vulnerable package in, which is the one you actually need to upgrade.

> **Boundary check:** NuGet audit reports *known* vulnerabilities in packages. It says nothing about your own code, or about vulnerabilities nobody has published yet.

**Edge cases and exceptions:**

- **Audit needs vulnerability data.** It relies on data published by your package sources. A private feed that doesn't provide it, with no upstream that does, can audit nothing, quietly. Check that restore on the agent actually reports audit results.
- **Green yesterday, red today.** A new advisory can fail a restore with no code change. Have a same-day triage rule, as Harshad does, so a release doesn't stall on a Friday.

### ASP.NET Core 10: what matters for APIs

**In plain English:** for APIs, ASP.NET Core 10 adds validation and better OpenAPI for free, and changes three defaults you'll notice: how cookies answer API calls, which exceptions get logged, and how request bodies are read.

ASP.NET Core 10 has lots of Blazor work, which ParcelPath doesn't use. For APIs:

- **Built-in validation for minimal APIs.** `builder.Services.AddValidation()` validates query, header and body data using DataAnnotations, including on records, and returns 400 with problem details. A source generator finds the types, but **only in the assembly where `AddValidation` is called**. `.DisableValidation()` opts an endpoint out.
- **OpenAPI 3.1 by default**, served as JSON or YAML (`app.MapOpenApi("/openapi/{documentName}.yaml")`). The underlying `Microsoft.OpenApi` library moved to 2.0, which **breaks custom document and schema transformers**, and `WithOpenApi()` is deprecated.
- **Server-Sent Events** with `TypedResults.ServerSentEvents`, which is attractive for live tracking pages (Chapter 3 discusses when to use it).
- **Automatic memory pool eviction** in Kestrel: idle buffers are returned over time with no configuration, which helps long-running pods after a spike.
- **Cookie authentication no longer redirects API endpoints.** Known API endpoints (`[ApiController]`, minimal APIs that read or write JSON, `TypedResults`, SignalR) now return **401 and 403** instead of 302 redirects to a login page.
- **Handled exceptions aren't logged by default.** If an `IExceptionHandler.TryHandleAsync` returns `true`, the exception middleware no longer writes its diagnostics. Restore the old behaviour with `SuppressDiagnosticsCallback`.
- **JSON request bodies are read through `PipeReader`.** Custom `JsonConverter`s that ignore `Utf8JsonReader.HasValueSequence` can lose data or throw. The AppContext switch `Microsoft.AspNetCore.UseStreamBasedJsonParsing` is a temporary escape hatch; the fix is the converter.
- **Obsoletions**: `WebHostBuilder`, `IWebHost` and `WebHost`; `IActionContextAccessor`; Razor runtime compilation; and `IPNetwork` with `ForwardedHeadersOptions.KnownNetworks`.
- **New metrics** for authentication, authorisation and the memory pool.

> **Boundary check:** built-in validation checks the shape of the data (required, length, range). It doesn't check business rules such as "this slot is still free", and it only runs on minimal API parameters it can see.

> **Mini-challenge:** after the upgrade, a page in the older retailer portal that calls a reporting API with `fetch` and cookie authentication shows a blank widget instead of sending expired sessions to the login page. Nothing in the portal changed. Why?
>
> <details><summary>Answer</summary>
>
> On .NET 8 the API answered an expired cookie with a 302 redirect to the login page, and the portal's script happened to follow it and render the login HTML. ASP.NET Core 10 recognises the endpoint as an API and returns 401 instead. The script doesn't handle 401, so the widget is blank. The new behaviour is correct: fix the script to send the user to the login page on 401, and tell retailers about the change before the release, as the breaking-change table says.
>
> </details>

> 🔗 **Deep dive:** middleware order, DI lifetimes, problem details and OpenAPI for ParcelPath's services are taught in [Chapter 3](#net-aspnetcore).

### EF Core 10: the headline only

**In plain English:** EF Core 10 adds useful query features, and changes the SQL it sends in ways your database will notice even when your C# doesn't change.

EF Core 10 is an LTS release that **requires .NET 10** to build and run; you can't use it while still on .NET 8. Its "What's new" page gives its own support date as 10 November 2028, slightly different from the .NET 10 date; check the current docs. The headline features:

- **Named query filters**: several filters per entity (`"SoftDelete"`, `"Tenant"`) that you can disable one at a time with `IgnoreQueryFilters(["SoftDelete"])`.
- **`LeftJoin` and `RightJoin`** in LINQ, translated to SQL joins.
- **Complex types** can be optional, structs, or mapped to a **single JSON column**, with `ExecuteUpdateAsync` support inside JSON.
- **The SQL Server `json` data type** (Azure SQL Database and SQL Server 2025) is used by default with `UseAzureSql` or compatibility level 170.
- **Parameterised collections** (`ids.Contains(x.Id)`) now become one SQL parameter per value, padded to reduce plan variety, instead of a single JSON parameter.
- **`ExecuteUpdateAsync` takes a normal lambda**, so conditional updates no longer need hand-built expression trees.
- **Vector search** with `SqlVector<float>` and `VectorDistance` on Azure SQL.
- **Security**: inlined constants are redacted from logs by default, and an analyser warns on string concatenation in raw SQL APIs.

> **Boundary check:** the same LINQ can produce different SQL after the upgrade: new parameter names, new collection parameters and, with `UseAzureSql`, new column types. "No code changes" doesn't mean "no database changes".

**Edge cases and exceptions:**

- **`IgnoreQueryFilters()` with no names still switches every filter off,** including the tenant filter you meant to keep. Once an entity has more than one filter, use the named overload.
- **Padding adds parameters.** A `Contains` over 7 IDs may send a few more than 7 parameters, so similar list sizes share a plan. Don't be alarmed when the SQL logs show it.

> 🔗 **Deep dive:** query shapes, split queries, compiled queries and migrations in pipelines are taught in [Chapter 4](#net-efcore). Here we only care about what breaks on the way from EF Core 8.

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

## Boundaries, trade-offs and anti-patterns

### The breaking changes that bit ParcelPath

**In plain English:** a breaking change is anything in a new version that can make working code behave differently. Most of them won't apply to you; the job is finding the few that do, and turning each into a test.

**The everyday analogy:** a house survey before you buy. It lists forty items. Most say "note". Three say "fix before you move in", and one says "get a specialist to look at the roof". Where the analogy breaks: a surveyor reads only your house. Breaking-change lists are written for every app at once, so the sorting is yours to do.

A breaking change list is long, and most items won't touch you. The skill is sorting. You and Sumedha went through the .NET 9 and .NET 10 lists, the ASP.NET Core 10 list and the EF Core 9 and 10 lists, and kept only what could plausibly hit an ASP.NET Core API on Linux containers with Azure SQL.

| Change | Version | Type | What it did at ParcelPath | What to do |
|---|---|---|---|---|
| `BackgroundService` runs all of `ExecuteAsync` in the background | .NET 10 | Behavioural | `scan-ingest-worker` went ready with a cold cache | Warm up in `StartAsync` before `base.StartAsync`, or gate readiness on a health check |
| `dotnet restore` audits transitive packages | SDK 10 | Behavioural | `NU1903` broke restore on 4 services | Upgrade the parent package; pin with transitive pinning; never blanket-suppress |
| `PackageReference` without a version is an error | SDK 10 | Behavioural | One project relied on a floating SDK default | Central package management |
| Default images use Ubuntu; no Debian images | .NET 10 | Behavioural | One Dockerfile installed a Debian package by name | Use `10.0-noble-chiseled` and remove the install |
| Handled exceptions not logged | ASP.NET Core 10 | Behavioural | Staging error-log alert went quiet | Set `SuppressDiagnosticsCallback`, alert on metrics instead |
| Cookie auth returns 401/403 for APIs | ASP.NET Core 10 | Behavioural | An App Service API's portal callers saw 401 instead of 302 | Correct behaviour; tell retailers before release |
| `IPNetwork` and `KnownNetworks` obsolete | ASP.NET Core 10 | Source | Warnings in forwarded-headers set-up | Move to the replacement property; check the current docs |
| `Microsoft.OpenApi` 2.0 | ASP.NET Core 10 | Source | Two schema transformers failed to compile | Rewrite with `JsonNode` examples |
| Application Name injected into connection string | EF Core 10 | Behavioural | `billing-export` mixed EF and Dapper in one `TransactionScope`; two pools, escalation to a distributed transaction, which fails on Linux | Set `Application Name` explicitly in every connection string |
| SQL parameter names simplified | EF Core 10 | Behavioural | Every cached plan recompiles after deploy | Deploy outside busy hours; watch CPU on Azure SQL |
| `json` type by default with `UseAzureSql` | EF Core 10 | Behavioural | The next migration would alter `nvarchar(max)` JSON columns | Pin compatibility level 160 until after peak |
| Parameterised collections use many parameters | EF Core 10 | Behavioural | Plan shapes changed for large `Contains` lists | Load-test; switch mode per query if needed |
| Pending model changes throw on `Migrate` | EF Core 9 | Behavioural | One service's start-up migration failed in staging | Add the missing migration; don't migrate at start-up |
| Migrations in an explicit transaction throw | EF Core 9 | Behavioural | Old "resilient migration" wrapper | Remove the wrapper; EF manages the transaction and lock |
| `DATAS` on by default (Server GC) | .NET 9 | Behavioural | Lower memory, brief burst latency | Burst load test; tune or disable per service with evidence |
| `BinaryFormatter` always throws | .NET 9 | Behavioural | None found, but one test helper used it | Replace before it ships |
| Span overload binding in expression trees | C# 14 | Behavioural | `webhook-dispatcher` rule builder | Bind `Enumerable.Contains` explicitly |
| No default SIGTERM handler | .NET 10 | Behavioural | None: generic host registers its own | Only matters for bare console apps |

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

*Top right gets fixed in the shared template before any wave. Top left gets a dedicated test. Bottom right goes into the Dockerfile and props files once.*

> **Watch out!** "Application Name is now injected" sounds harmless. It isn't if one request uses both EF Core and raw ADO.NET or Dapper inside a `TransactionScope`. SqlClient pools by exact connection string, so the two now get different pools and different physical connections, and the transaction tries to escalate to a distributed one. On Linux that isn't supported, so it throws. The fix is one line in every connection string: an explicit `Application Name`.

> **Mini-challenge:** before the `Application Name` fix, `billing-export`'s integration tests passed on a developer's Windows laptop, then the same tests failed in staging on Linux. Why the difference?
>
> <details><summary>Answer</summary>
>
> The two connection strings now differed, so EF Core and Dapper took connections from two pools, and the `TransactionScope` escalated to a distributed transaction. Since .NET 7, distributed transactions are supported on Windows only, so the laptop quietly coordinated them and Linux threw. The test passed for the wrong reason. Fix the connection strings, and run integration tests on the same OS as production.
>
> </details>

### When to upgrade, and how fast

- **Upgrade to the current LTS within six months of its release**, and never let a service reach the last six months of its runtime's support. ParcelPath's policy now says this in one line.
- **Take every patch within a week of Patch Tuesday**, by rebuilding images automatically and promoting through the normal canary.
- **Upgrade shared libraries before services**, multi-targeting during the transition.
- **Upgrade the boring way**: target framework and packages only, no refactors, no new C# features in the same pull request. **Don't ship a runtime upgrade into a change freeze**: learn it in staging before, ship it after, unless a vulnerability forces your hand.

> **Boundary check:** "within six months of release" assumes your dependencies are ready. If a package you can't replace has no build for the new version yet, the clock starts when it does, and the exception gets written down with a date.

### When NOT to do it (or not yet)

- **Don't combine the runtime upgrade with feature work.** If a canary goes bad, you want one possible cause.
- **Don't adopt new language features in the upgrade PR.** Adopt them later, deliberately, with an analyser or code-style rule.
- **Don't switch to the newest STS because it's newer** when the fleet is on LTS and nobody owns the next move.
- **Don't run EF Core migrations at application start-up** "because the upgrade needs one". EF Core 9 and 10 made start-up migrations fail louder; take the hint and run them from the pipeline ([Q473. Start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)).
- **Don't blanket-suppress audit warnings** to get a green build. Suppress one advisory, by URL, with a ticket and an expiry.

### Hard boundaries

- **EF Core 10 needs .NET 10.** The ORM and runtime upgrades are one step, not two.
- **C# 14 needs the .NET 10 SDK and is supported on `net10.0`.** Pin the SDK with `global.json`, or developers and build agents will use whatever SDK they happen to have.
- **Linux Consumption can't run .NET 10 or later** for Azure Functions. Move such apps to Flex Consumption first ([Chapter 7](#net-hosting-aot) covers the hosting choice).
- **The Azure Functions in-process model's support also ended on 10 November 2026.** Any in-process app is a model migration to the isolated worker, not just a version bump.
- **No Debian base images for .NET 10.** If you depend on Debian specifically, you build and patch your own images.
- **An unsupported runtime is a fact, not an opinion.** Scanners, auditors and cloud platforms all read the same end dates.

> **How to choose:** default every service to the current LTS on the latest patch, checked by the pipeline on every build. Upgrade in waves behind canaries, shared libraries first, with no other changes in the same release. Allow STS only with a named owner and a recorded end date. When a service fails its gates close to a critical period, hold it on the old runtime with written risk acceptance and compensating controls, and make it first in line afterwards.

## Templates: the upgrade method step by step

### Step 1: the inventory

You can't plan what you can't see. Tushar's first script listed every target framework across ParcelPath's repositories, from the code rather than the wiki:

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

The .NET 10 SDK standardised command order, so `dotnet package list` is the noun-first form of the older `dotnet list package`; both forms are documented, so check the current docs for your SDK.

He also wrote a check that reads Microsoft's release metadata, so the pipeline knows which versions are supported without anyone updating a wiki:

```bash
# Shape only: check the current docs for the release-metadata URL and schema.
curl -s https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json \
  | jq -r '."releases-index"[]
      | [."channel-version", ."release-type", ."support-phase",
         ."eol-date", ."latest-runtime"] | @tsv'
```

On 12 December 2026 that returns `10.0 lts active 2028-11-14 10.0.16` and `8.0 lts eol 2026-11-10 8.0.34`, among others.

**Edge cases and exceptions:**

- **The target isn't always in the project file.** It can come from a shared props file in a parent folder, which the grep covers, or from an imported `.targets` file, which it doesn't. Cross-check with what the build actually produced.
- **The target framework isn't the runtime.** App Service apps also have a stack version in their site configuration, and containers have whatever base image they were built on. The inventory needs all three.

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

The card is deliberately boring. It turns "change the number" into a checklist that a first-year developer can follow without having to know what to be afraid of.

> **Boundary check:** a card is only as good as its review. A card filled in with "n/a" in every box looks exactly like a careful one, so the reviewer checks the evidence (test names, load-test numbers), not the ticks.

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

*Everything left of the canary runs on every pull request. Everything from the canary onward runs once per service per wave.*

> **Boundary check:** the pipeline proves the service builds, passes its tests and survives a burst test in staging. It can't prove behaviour under real retailer traffic. That's the canary's job, which is why automation stops at the canary and a named owner decides the rest.

### Step 4: using the GitHub Copilot upgrade agent

Microsoft has **deprecated .NET Upgrade Assistant**. Its replacement is the **GitHub Copilot upgrade agent**, available in Visual Studio (right-click the solution and choose **Modernize**, or type `@Modernize` in Copilot Chat), Visual Studio Code and the GitHub Copilot CLI (`@upgrade`). It supports upgrades from .NET 5 or later to .NET 8 or later, and has separate scenarios for Newtonsoft.Json to System.Text.Json, SqlClient, Azure Functions in-process to isolated, and Aspire.

How it works:

1. It asks you to create a branch, then assesses the solution and writes **`assessment.md`** under `.github/upgrades/{scenarioId}`.
2. You confirm decisions (bottom-up, top-down or all-at-once), saved to **`upgrade-options.md`**.
3. It writes **`plan.md`**, then breaks the plan into **`tasks.md`**, each task with its own validation.
4. It executes tasks and **makes a Git commit for each step**, so you can review or roll back any one.

ParcelPath used it for the older of the two App Service APIs, the messiest codebase, where its assessment found an obsolete `WebHostBuilder` start-up and a hand-rolled forwarded-headers configuration. For the eight Container Apps services, which are much alike, a scripted change to shared props files was faster and more predictable.

> **Watch out!** The agent is a capable junior colleague, not a reviewer. Its commits go through the same pull request, tests and canary as anyone's. It also collects usage telemetry (no source code, according to Microsoft); Harshad checked the opt-out settings for each environment before anyone used it on a ParcelPath repo.

> **Boundary check:** the agent works on code and builds. It can't see behaviour under load, so it would not have found the `BackgroundService` start-up change or the `Application Name` pool split. Those come from the breaking-change review and the burst test, whoever writes the code.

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

**The everyday analogy:** a hospital moving patients to a new ward one bed at a time, with each old bed kept made up until its patient has settled. If someone takes a turn for the worse, they go straight back to a bed that's still warm. Where the analogy breaks: a patient is in one bed at a time. With a traffic split, the same shopper can hit the old revision on one request and the new one on the next.

The ordering rules:

1. **Shared libraries first**, multi-targeted (`<TargetFrameworks>net8.0;net10.0</TargetFrameworks>`), so a service can move without waiting for its neighbours. Remember the EF Core 10 tools need `--framework` when a project multi-targets.
2. **Most exposure and most evidence first.** The tracking-path services go in wave 1: they matter most to retailers, so they gain most from being patched again, and December's staging runs gave them the most evidence.
3. **Inside a wave, lowest blast radius first, and workers before the APIs that read their data**, so a problem shows up as lag in a queue, which you can see and drain, rather than as user-facing errors. `address-lookup` fails soft (booking forms fall back to manual entry); `booking-api` doesn't.
4. **Platform-specific services last**, because App Service and Functions need configuration changes outside the container image.
5. **One owner on call per service per wave**, named on the card.

> 🔗 **Deep dive:** canary strategy in general is in [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting); Container Apps revisions as canaries are worked through in [Q96. Canary revisions for exam submissions](#sa-m02/h-q96-canary-revisions-for-exam-submissions); and why a small canary can miss a rare failure is in [Q943. Canary blind to a 0.4% card scheme](#sa-m19/h-q943-canary-blind-to-a-0-4-card-scheme).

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

*The old revision stays alive and warm until the new one has carried full traffic for a day. Roll-back is a traffic change, not a redeploy.*

The gates were written down before wave 1, so nobody argued about them at 17:00:

- **p99 latency** within 10% of the .NET 8 revision under the same traffic (illustrative threshold).
- **5xx rate** no higher than the .NET 8 revision.
- **GC pause time and thread pool queue length** not trending up during the soak.
- **Memory per replica** within the container limit with headroom.
- **No new exception types** in the logs, after restoring handled-exception logging.

**Edge cases and exceptions:**

- **Both revisions share one database.** During the canary, .NET 8 and .NET 10 code run against the same schema. Any migration shipped with the wave must work for both, which is why the `json` column change waits.
- **A "latest revision" traffic rule defeats the canary.** If the app's traffic configuration gives a weight to the latest revision, a new revision takes that weight the moment it's created. Check the traffic rules before the first `az containerapp update`.
- **Requests bounce between versions.** A retailer's two calls a second apart may hit different revisions, so responses must be compatible both ways: no new required fields, no renamed JSON properties in the upgrade release.

> **Mini-challenge:** wave 2, `booking-api` at 10% on .NET 10. After 30 minutes the canary's p99 is 6% above the .NET 8 revision, inside the 10% gate, but Azure SQL CPU jumped by 40% (illustrative) in the first 20 minutes and is now falling. Promote, hold or roll back?
>
> <details><summary>Answer</summary>
>
> Hold, don't roll back yet. The CPU jump is the expected plan recompilation from EF Core 10's simplified parameter names, and it's falling as the plan cache refills. Wait until SQL CPU is back to its baseline and the p99 gate still holds, then promote. Two lessons for the card: the CPU spike will happen again at 50% and 100% as more queries hit new plans, and that's why data-heavy services deploy outside their busiest hour.
>
> </details>

> 🔗 **Deep dive:** comparing two revisions' latency honestly needs histograms, not averages. See [Computing percentiles honestly: histograms and bucket boundaries](#sre-slos/h-computing-percentiles-honestly-histograms-and-bucket-boundaries). Freeze rules and exceptions are in [The error budget policy: freeze rules, release gating and exceptions](#sre-slos/h-the-error-budget-policy-freeze-rules-release-gating-and-exceptions).

### Step 6: make it never happen again

The real fix wasn't eleven upgrades. It was a policy that the pipeline enforces:

| Rule | How it's enforced |
|---|---|
| Every service targets a supported .NET version | Pipeline step reads release metadata; fails if `support-phase` is `eol`, warns if `maintenance` |
| Services run the latest patch within 7 days of Patch Tuesday | Scheduled pipeline rebuilds images on base-image change and promotes through canary |
| Fleet default is the current LTS | Template `Directory.Build.props`; STS needs an exception record with an end date |
| Every service has an owner | Pipeline fails if `CODEOWNERS` or the service catalogue entry is missing |
| Dependency updates are automated with an age gate | Renovate or Dependabot; see the supply-chain chapter |
| The runtime dashboard is generated, not written | Nightly job publishes TFM and image patch per service |

> 🔗 **Deep dive:** dependency pinning, lockfiles and age gates are in [Dependencies: lockfiles, pinning, install scripts and age gates](#sec-devsecops/h-dependencies-lockfiles-pinning-install-scripts-and-age-gates), with working configuration in [4. Renovate and Dependabot with age gates](#sec-devsecops/h-4-renovate-and-dependabot-with-age-gates). Recap: never auto-merge a package published an hour ago.

> **Boundary check:** a policy is only as strong as its owner. The pipeline check stops new builds of an unsupported service; it can't stop a service nobody builds any more. The owner rule and the generated dashboard catch those, as the third war story shows.

### What .NET 11 signals

**In plain English:** the STS release is a preview of the next LTS's habits. Reading its breaking changes now is cheaper than discovering them in the next upgrade.

Don't think of .NET 11 as a preview. **.NET 11 has been generally available since 10 November 2026**, as an STS release supported to 14 November 2028, and **C# 15** ships with it. You aren't adopting it this year, but it tells you what the .NET 12 upgrade in 2028 will involve:

- **Runtime Async is real.** Async methods compiled for the runtime's own async support give cleaner stack traces and lower overhead. It no longer needs preview flags for `net11.0` projects, and the runtime libraries themselves are compiled with it. Expect diagnostics and profiling output to look different, which matters for the async debugging in [Chapter 2](#net-async-memory).
- **C# 15 brings union types and closed hierarchies**, plus extension indexers, collection expression arguments, labelled `break` and `continue`, and memory-safety work. Unions will change how you model results and errors in APIs; System.Text.Json in .NET 11 already understands them.
- **Hardware baselines rise.** x86-64 now needs `x86-64-v2`, and ReadyToRun code targets `x86-64-v3` on Windows and Linux. That's irrelevant on modern Azure VMs but worth checking on old build agents and on-premises depot PCs.
- **Hosting gets stricter.** `IHost.RunAsync` and `StopAsync` throw when a `BackgroundService` fails, and server-side `SslStream` no longer downloads intermediate certificates (AIA) by default. Both reward services that fail loudly and ship complete certificate chains.
- **Supply-chain controls move into the SDK.** `dotnet nuget add source` gets a `--min-publish-age-hours` option, an age gate built into NuGet itself.
- **Observability keeps moving to OpenTelemetry**: built-in OpenTelemetry metrics for `MemoryCache`, rule-based activity tracing configuration, and the CLI's own telemetry switched to OpenTelemetry.

**Edge cases and exceptions:**

- **Incomplete certificate chains.** A service that terminates TLS itself with a certificate file missing its intermediates worked before because the server fetched them. On .NET 11, clients may fail the handshake. Ship the full chain in the certificate file.
- **Old machines and the hardware baseline.** A depot PC or build agent with an old CPU may not meet `x86-64-v2`. Inventory hardware for anything that runs .NET outside Azure before the fleet's next move.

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

*The spike branch costs a day and turns next year's surprises into this year's notes.*

> **Interview tip:** Asked "should we move to .NET 11?", answer with the dates first: same end of support as .NET 10, one patch so far, a fleet already on 10. Then say what you'd do instead: a spike branch on one representative service to learn Runtime Async and C# 15, and a plan to land the whole fleet on .NET 12 within six months of its release.

## Azure and code implementation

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

`latestFeature` lets a developer with a newer 10.0 feature band build, but never rolls forward to an SDK 11. In Azure Pipelines, the `UseDotNet@2` task can read this file (`useGlobalJson: true`), so agents and laptops build with the same SDK. `10.0.405` was the latest .NET 10 SDK on 12 December 2026; Renovate bumps it.

**Edge cases and exceptions:**

- **An agent with only an older feature band fails.** `latestFeature` rolls forward, never back. An image with only a 10.0.1xx SDK can't satisfy `10.0.405`, and the build stops with an SDK-not-found error. That's why the pipeline installs the SDK from `global.json`.
- **A `global.json` in a parent folder wins for every project under it.** A stray one in a monorepo's root can pin services you didn't mean to touch.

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

Projects that still multi-target during the transition set `<TargetFrameworks>` themselves, which overrides the single value.

> **Watch out!** When restore fails with `NU1903`, the tempting fix is `<NuGetAuditMode>direct</NuGetAuditMode>`. That doesn't remove the vulnerability; it hides it. Upgrade the parent package, or pin the transitive one centrally, or, for a genuine false positive, add one `<NuGetAuditSuppress Include="<advisory URL>" />` with a ticket and an expiry date.

### 3. `Directory.Packages.props` and `nuget.config`: central package management

With **central package management** (CPM), every version lives in one file at the repository root, and projects list packages without versions. That's also the cleanest answer to the .NET 10 error for version-less references.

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

`Some.Old.Json` and its version are placeholders. A `VersionOverride` attribute on a `PackageReference` can override the central version for one project; ParcelPath set `CentralPackageVersionOverrideEnabled` to `false` so that exceptions happen in the central file, where reviewers see them.

**Edge cases and exceptions:**

- **Transitive pins outlive their reason.** With transitive pinning on, a version you pin centrally for a vulnerable transitive package becomes a direct dependency of every project that pulls it in. That's the point, but remove the pin once the parent package catches up, or it lingers for years.
- **A package missing from the central file fails restore.** A `PackageReference` with no matching `PackageVersion` is an error (`NU1010`), so new packages always arrive with a reviewed central version.

CPM logs `NU1507` if more than one package source is configured, because a package could come from either. ParcelPath uses one Azure Artifacts feed with nuget.org as an upstream source, and maps every package to it:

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

> 🔗 **Deep dive:** why a single mapped feed matters for supply-chain safety, and the equivalent npm settings, are in [3. npm and NuGet configuration](#sec-devsecops/h-3-npm-and-nuget-configuration). The SBOM you should publish alongside each image is in [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label).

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

Validation attributes on records work with ASP.NET Core 10's validation; whether you need the `property:` target depends on the attribute, so check the current docs and add a test that sends an invalid body. Remember that the validation source generator only finds types in the assembly where `AddValidation` is called, so request types in a shared library need a check of their own.

For services behind Azure Front Door or a gateway, the forwarded-headers configuration moves off the obsolete `KnownNetworks`:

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

- **Plan recompilation.** EF Core 10 simplifies SQL parameter names (`@__city_0` becomes `@city`), so almost every cached plan on Azure SQL recompiles after the first deployment. Deploy each data-heavy service outside its busiest hour, and watch Azure SQL CPU for the first 30 minutes.
- **Parameterised collections.** `Contains` over a list now sends one parameter per value. Load-test the queries with the biggest lists; if one regresses, switch that query with `EF.Parameter(ids)` or change the mode globally with `UseParameterizedCollectionMode`.

> **Boundary check:** `UseCompatibilityLevel(160)` tells EF Core which SQL features it may *generate*. It doesn't change the database's own compatibility level, and it doesn't undo a migration that already converted a column.

> 🔗 **Deep dive:** expand and contract for the eventual `json` column change is in [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases), and EF Core 10 migration scripts run from a pipeline are in [9. EF Core 10: safe migrations](#db-schema-migrations/h-9-ef-core-10-safe-migrations).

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

Better still, the readiness probe uses a health check that reports `Unhealthy` until the cache is warm, so Container Apps never sends traffic or scale decisions to a cold replica. Microsoft also suggests `IHostedLifecycleService` when you need finer control of start-up order.

**Edge cases and exceptions:**

- **A slow warm-up delays everything after it.** Hosted services start one after another by default, so `StartAsync` blocking for 20 seconds delays every hosted service registered later. Register the warm-up first, or make it a readiness gate instead.
- **A hung warm-up means a host that never starts.** Bound `WarmAsync` with a timeout, so a sick database causes a clear start-up failure and a restart, not a replica stuck half-alive.

> 🔗 **Deep dive:** the same breaking change from the other side, where it *fixed* a slow start-up, is [Q447. Cache warm-up no longer blocks start-up in .NET 10](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10). Probe design for graceful start and stop is in [5. C#: probe endpoints and graceful shutdown in ASP.NET Core](#k8s-pod-lifecycle/h-5-c-probe-endpoints-and-graceful-shutdown-in-asp-net-core).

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

Pin by digest in production, and let the scheduled rebuild move the digest after each Patch Tuesday. Since .NET 8 every .NET image includes the non-root `app` user, and chiseled images run as it by default (the ordinary `aspnet` images still default to root; [Chapter 7](#net-hosting-aot) has the details). Chiseled images also have no shell or package manager, which is why the old `apt-get install` line had to go.

> 🔗 **Deep dive:** multi-stage builds, chiseled versus distroless and image scanning are taught in [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images) and [1. The .NET 10 Dockerfile](#k8s-containers/h-1-the-net-10-dockerfile). Image size and cold starts at peak are [Chapter 7](#net-hosting-aot).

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

The canary itself is a pair of Azure CLI calls against Container Apps in multiple-revision mode. The new revision starts with no traffic, gets a smoke test on its own label URL, then takes 10%:

```bash
# Shape only: check the current az containerapp docs for flags.
az containerapp update -g rg-parcelpath-prod -n booking-api \
  --image acrparcelpath.azurecr.io/booking-api:net10-20261209 \
  --revision-suffix net10

az containerapp ingress traffic set -g rg-parcelpath-prod -n booking-api \
  --revision-weight booking-api--net8=90 booking-api--net10=10
```

For the App Service and Functions apps, the runtime is part of the site configuration as well as the build:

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

`label-print` is the hardest of the eleven, because it's two changes in one: from the **in-process model to the isolated worker** (new start-up, new binding packages, and the isolated worker's HTTP types or its ASP.NET Core integration instead of in-process types) and from .NET 8 to .NET 10. The isolated worker project uses the `Azure.Functions.Sdk` project SDK and an explicit `Microsoft.Azure.Functions.Worker` reference, 2.50.0 or later being Microsoft's .NET 10 baseline. Linux Consumption can't run .NET 10, so it moves to Flex Consumption at the same time; [Chapter 7](#net-hosting-aot) covers that move and its cold starts. The GitHub Copilot upgrade agent has a dedicated in-process to isolated scenario, which Tushar used to produce a first draft for review. The two App Service APIs don't need these commands at all: in January they move to Container Apps and get the same revision canary as everything else.

> **Boundary check:** on App Service, change the stack on the staging slot and swap, never on production directly. A stack change restarts the instances it applies to, so a direct change puts production on an untested runtime, and rolling back means another restart instead of a swap.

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

> 🔗 **Deep dive:** writing forensic KQL against Application Insights tables is taught in [KQL for production forensics](#sre-kql).

### Production checklist

- [ ] Every service's target framework is read from code by a script, not from a wiki.
- [ ] `global.json` pins the SDK feature band; the pipeline uses it.
- [ ] `Directory.Build.props` sets the fleet target framework, analysers, warnings as errors and `NuGetAuditMode` `all`.
- [ ] Central package management with one mapped feed; no `VersionOverride` without review.
- [ ] Breaking-change lists for **every skipped version** reviewed, each relevant change turned into a test.
- [ ] Shared libraries multi-target during the transition and drop the old target afterwards.
- [ ] Handled exceptions are still logged (`SuppressDiagnosticsCallback`), and alerts come from metrics.
- [ ] Every connection string sets `Application Name`.
- [ ] EF Core compatibility level pinned until the `json` column change is planned.
- [ ] `BackgroundService` start-up work reviewed; readiness waits for warm-up.
- [ ] Base images on `10.0-noble-chiseled`, pinned by digest, rebuilt after every Patch Tuesday.
- [ ] Burst load test against the old revision before every canary.
- [ ] Canary gates written down before the wave; old revision kept warm for 24 hours.
- [ ] The pipeline fails on an `eol` runtime and warns on `maintenance`.
- [ ] Any service left on an old runtime has a written risk acceptance, compensating controls, a break-glass branch and a date.

## War stories

> **War story:** *The green build that turned the audit off.* A team at a company much like ParcelPath upgraded to .NET 10 and hit transitive `NU1903` errors in restore. To unblock a release they set `NuGetAuditMode` to `direct` in their props file, "just for this sprint". Eight months later, a penetration tester exploited the vulnerable transitive parser the audit had been reporting all along. The props change was still there, with no ticket and no expiry. **Lesson:** never turn an alarm down to make it stop ringing. Fix the parent package, pin the transitive one centrally, or suppress exactly one advisory with an owner and a date.

> **War story:** *The quiet error dashboard.* After an ASP.NET Core 10 upgrade, a team's "unhandled exceptions per minute" alert, built on log counts, went flat at zero. Everyone celebrated the new runtime's stability for nine days, until a retailer reported failed bookings. Their custom `IExceptionHandler` returned `true`, so the middleware stopped logging the exceptions. **Lesson:** after an upgrade, a metric that suddenly improves is as suspicious as one that gets worse. Alert on response status metrics, and turn handled-exception logging back on deliberately.

> **War story:** *The service nobody owned.* During a pen test, an organisation found an internal API still running a runtime that had been out of support for two years. It had no owner in the service catalogue, its pipeline had been disabled after a team reorganisation, and it only ever ran because nobody had turned it off. Upgrading took a day; finding someone who could approve the change took three weeks. **Lesson:** runtime currency is an ownership problem before it's a technical one. A pipeline gate that fails on an unsupported runtime only helps if every service has a pipeline and an owner.

## Interview corner

**Q1. Explain .NET's LTS and STS releases. Which would you choose for a fleet of 40 services today, and why?**

.NET ships every November; even versions are LTS with three years of support, odd versions are STS with two. Within that window you're only supported on the latest patch, and the last six months are security fixes only. Today .NET 8 and 9 are out of support since 10 November 2026, and .NET 10 (LTS) and .NET 11 (STS) both run to 14 November 2028. For a fleet I'd standardise on .NET 10: it has a year of patches behind it, most services are probably already there, and one runtime means one image and one set of breaking changes. I'd allow .NET 11 for a service with a concrete need and an owner, spike it in a branch to learn Runtime Async and C# 15, and plan the fleet's move to .NET 12 within six months of its release, well before November 2028.

**Q2. You've found 11 of 40 services on an unsupported runtime, two weeks before your busiest period. Walk me through what you do.**

First I'd confirm the facts from code and release metadata, not a wiki, and quantify the exposure: which services face the internet, which handle personal data, which sit on the hot path. Then I'd separate learning the upgrade from shipping it. A jump from .NET 8 to 10 spans two majors plus EF Core and ASP.NET Core changes, and most of what breaks is behavioural, so eleven production changes in the fortnight before peak trade one known risk for eleven unknown ones. Before the freeze I'd make the upgrade boring: pin the SDK, centralise the target framework and package versions, multi-target shared libraries, turn every relevant breaking change into a test, and run each service's .NET 10 branch in staging under a burst load test. During peak I'd hold them with a written risk acceptance, compensating controls such as WAF coverage and advisory monitoring, and a break-glass path: the tested branch ships through an emergency canary if a relevant vulnerability is published. After the freeze, risk-ordered waves, each a canary revision with pre-agreed gates on p99, errors, GC pause and memory. Finally, a pipeline gate on support phase so it can't happen again. If the window were longer, or the exposure more severe, I'd ship some of them before the freeze; the point is that timing is a risk decision you write down.

**Q3. Which C# 14 features would you adopt in a service codebase, and which would you restrict?**

I'd welcome null-conditional assignment and the `field` keyword immediately: they remove boilerplate without changing behaviour. Extension members are great for adding properties to types we don't own, like generated DTOs, but I'd keep them in obvious, well-named static classes so discoverability doesn't suffer. `nameof` on unbound generics and lambda modifiers are small conveniences. I'd restrict user-defined compound assignment operators to genuine hot-path value types, and treat partial constructors and events as source-generator territory. I'd also watch implicit span conversions in expression trees, because `array.Contains` can now bind to a span method that fails when interpreted. And I'd adopt all of these after the runtime upgrade, not in the same pull request.

**Q4. What breaks silently when moving from .NET 8 to .NET 10, and how do you catch it?**

The loud breaks are compile errors and restore failures, like transitive NuGet audit or `Microsoft.OpenApi` 2.0. The dangerous ones are behavioural: `BackgroundService` no longer blocking start-up, so readiness can go green early; handled exceptions no longer logged by ASP.NET Core; cookie auth returning 401 instead of redirects; EF Core injecting an application name that splits connection pools; simplified SQL parameter names recompiling every plan; parameterised collections changing plan shapes; DATAS changing GC behaviour under bursts; and span overloads binding inside expression trees. You catch them by reading the lists for every skipped version, writing a test per relevant change, comparing old and new revisions under the same burst load, and treating any metric that suddenly improves as suspicious.

**Q5. How do you keep 40 services on a supported, patched runtime without a yearly fire drill?**

Make it a property of the platform rather than a project. The fleet's target framework lives in a template `Directory.Build.props`; versions live in central package management; the SDK is pinned by `global.json`. A pipeline step reads Microsoft's release metadata and fails builds on end-of-life runtimes and warns in maintenance. A scheduled pipeline rebuilds images when the base image changes, so every Patch Tuesday reaches production through the normal canary within days. Renovate or Dependabot proposes package updates with an age gate. A generated dashboard shows runtime and patch per service, and every service must have an owner and a working pipeline. Then the November upgrade becomes routine: shared libraries first, then waves.

## Check your understanding

1. **Recall.** What does "supported" require, beyond being on .NET 10?

<details><summary>Answer</summary>

Running the latest patch. For a container, that means an image rebuilt on the newest base after each Patch Tuesday; the project file alone proves nothing.

</details>

2. **What happens if** a `BackgroundService` does its warm-up before the first `await` in `ExecuteAsync`, after moving from .NET 8 to .NET 10?

<details><summary>Answer</summary>

On .NET 10 the whole of `ExecuteAsync` runs in the background, so the host reports started, and readiness can go green, before the warm-up finishes. Move must-finish work into `StartAsync`, or gate readiness on a health check.

</details>

3. **Which would you choose** for a fleet already on .NET 10 in December 2026: move the eleven stragglers to .NET 10 or to .NET 11?

<details><summary>Answer</summary>

.NET 10: one runtime across the fleet, 13 months of patches behind it, a smaller jump, and the same end of support as .NET 11. Spike .NET 11 on a branch and move the whole fleet to .NET 12.

</details>

4. **What happens if** you fix a transitive `NU1903` by setting `NuGetAuditMode` to `direct`?

<details><summary>Answer</summary>

The build goes green and the vulnerable package stays. Upgrade the parent package, pin the transitive one centrally, or suppress one advisory by URL with a ticket and an expiry.

</details>

5. **Recall.** Why does an EF Core 10 upgrade make Azure SQL CPU jump after the first deployment?

<details><summary>Answer</summary>

EF Core 10 simplifies SQL parameter names, so the query text changes and almost every cached plan recompiles. Deploy outside the busiest hour and watch CPU for the first half hour.

</details>

6. **Which would you choose:** ship all eleven upgrades in the fortnight before peak, or learn them in staging and ship in January?

<details><summary>Answer</summary>

Learn in staging, ship in January, with written risk acceptance, compensating controls and a tested break-glass branch for each service. Eleven behavioural changes under peak load are a bigger risk than a few weeks without patches that you can still deploy in an emergency.

</details>

## Key takeaways

1. **.NET 8 and .NET 9 have been out of support since 10 November 2026.** .NET 10 (LTS) and .NET 11 (STS) are both supported to 14 November 2028.
2. **Supported means the latest patch.** For containers, that's a rebuild-and-deploy habit after every Patch Tuesday, not a code change.
3. **Default the fleet to the current LTS**; allow STS by exception with an owner and an end date. This year that meant .NET 10, not .NET 11.
4. **C# 14 is mostly quality of life**: extension members, `field`, null-conditional assignment. Watch span overload binding in expression trees.
5. **The jump from 8 to 10 is two releases.** Read the .NET 9, .NET 10, ASP.NET Core 10, EF Core 9 and EF Core 10 breaking changes, and turn each relevant one into a test.
6. **The dangerous breaks are behavioural**: start-up order, exception logging, connection pools, query plans and GC behaviour under bursts.
7. **Pin the SDK, centralise targets and versions, audit transitive packages**, and never silence an audit to get a green build.
8. **Roll out in waves behind canary revisions**, shared libraries first, with written gates and the old revision kept warm.
9. **Timing is a risk decision.** Learning the upgrade in staging before a freeze and shipping it after, with written risk acceptance and a break-glass branch, beats eleven production changes in peak week.
10. **.NET 11 shows the next upgrade**: Runtime Async, C# 15 unions, stricter hosting and higher hardware baselines. Spike it now; move the fleet to .NET 12.

## Sources

- .NET: [.NET and .NET Core support policy](https://dotnet.microsoft.com/platform/support/policy/dotnet-core) and the [release metadata index](https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json)
- Microsoft Learn: [What's new in .NET 10](https://learn.microsoft.com/dotnet/core/whats-new/dotnet-10/overview), [What's new in the .NET 10 runtime](https://learn.microsoft.com/dotnet/core/whats-new/dotnet-10/runtime) and [What's new in .NET libraries for .NET 10](https://learn.microsoft.com/dotnet/core/whats-new/dotnet-10/libraries)
- Microsoft Learn: [What's new in C# 14](https://learn.microsoft.com/dotnet/csharp/whats-new/csharp-14)
- Microsoft Learn: [What's new in ASP.NET Core in .NET 10](https://learn.microsoft.com/aspnet/core/release-notes/aspnetcore-10.0) and [Breaking changes in ASP.NET Core 10](https://learn.microsoft.com/aspnet/core/breaking-changes/10/overview)
- Microsoft Learn: [What's new in EF Core 10](https://learn.microsoft.com/ef/core/what-is-new/ef-core-10.0/whatsnew), [Breaking changes in EF Core 10](https://learn.microsoft.com/ef/core/what-is-new/ef-core-10.0/breaking-changes) and [Breaking changes in EF Core 9](https://learn.microsoft.com/ef/core/what-is-new/ef-core-9.0/breaking-changes)
- Microsoft Learn: [Breaking changes in .NET 10](https://learn.microsoft.com/dotnet/core/compatibility/10) and [Breaking changes in .NET 9](https://learn.microsoft.com/dotnet/core/compatibility/9.0), including [BackgroundService runs all of ExecuteAsync as a Task](https://learn.microsoft.com/dotnet/core/compatibility/extensions/10.0/backgroundservice-executeasync-task), [dotnet restore audits transitive packages](https://learn.microsoft.com/dotnet/core/compatibility/sdk/10.0/nugetaudit-transitive-packages), [Default .NET container tags now use Ubuntu](https://learn.microsoft.com/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu), [C# 14 overload resolution with span parameters](https://learn.microsoft.com/dotnet/core/compatibility/core-libraries/10.0/csharp-overload-resolution) and [No default termination signal handler](https://learn.microsoft.com/dotnet/core/compatibility/core-libraries/10.0/sigterm-signal-handler)
- Microsoft Learn: [Garbage collector configuration settings](https://learn.microsoft.com/dotnet/core/runtime-config/garbage-collector), for DATAS defaults
- Microsoft Learn: [What's new in .NET 11](https://learn.microsoft.com/dotnet/core/whats-new/dotnet-11/overview), [Breaking changes in .NET 11](https://learn.microsoft.com/dotnet/core/compatibility/11) and [Minimum hardware requirements updated](https://learn.microsoft.com/dotnet/core/compatibility/jit/11/minimum-hardware-requirements)
- Microsoft Learn: [Central Package Management](https://learn.microsoft.com/nuget/consume-packages/central-package-management)
- Microsoft Learn: [.NET Upgrade Assistant overview](https://learn.microsoft.com/dotnet/core/porting/upgrade-assistant-overview) (deprecation notice) and [GitHub Copilot upgrade overview](https://learn.microsoft.com/dotnet/core/porting/github-copilot-upgrade/overview)
- Microsoft Learn: [Guide for running C# Azure Functions in an isolated worker process](https://learn.microsoft.com/azure/azure-functions/dotnet-isolated-process-guide), for supported versions, the in-process end date and Linux Consumption limits
- Azure App Service team blog: [.NET 11 and Python 3.15 are generally available on Azure App Service](https://azure.github.io/AppService/2026/11/11/dotnet11-python315-node26-ga.html), and Microsoft Learn: [App Service language runtime support policy](https://learn.microsoft.com/azure/app-service/language-support-policy)
