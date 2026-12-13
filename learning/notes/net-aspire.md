---
title: Ch 8 · Aspire for local development and deployment
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath replaced a 40-step wiki page and a three-day laptop setup with one command, covering what Aspire is in December 2026 (version 17, no longer ".NET Aspire"), the AppHost and its resource model, what happens when you type aspire run, service discovery and configuration injection, service defaults and their production traps, hosting and client integrations for SQL Server, Azure Managed Redis, the Service Bus emulator and other Azure resources, the dashboard locally and standalone, closed-box tests with Aspire.Hosting.Testing, aspire publish and aspire deploy to Container Apps (and why azd is no longer the default), what Aspire is not, and a phased adoption plan for a 40-service estate two weeks before peak.
---

## In short

**Aspire** is Microsoft's code-first toolkit for running, testing and describing a distributed application. You write one small program, the **AppHost**, that lists your services, databases, caches and brokers and says how they connect. Then one command, `aspire run`, starts everything on your laptop: containers for the infrastructure, processes for your services, the connection strings and URLs injected, and a **dashboard** showing every log, trace and metric.

Think of it as a recipe card for your whole system. Today, ParcelPath's recipe lives in a 40-step wiki page and in the heads of three people. Aspire turns it into code that is reviewed, versioned and run by a machine.

What it is, as of December 2026:

1. **The name.** It started as ".NET Aspire" (first GA as version 8, in 2024). Since Aspire 13 (November 2025) Microsoft calls it just **Aspire**, with its docs at aspire.dev. Older blogs and Microsoft Learn pages still say ".NET Aspire".
2. **The version.** **Aspire 17.0** was announced on 17 November 2026 (the GitHub release is dated 18 November), and **17.0.1** shipped on 4 December 2026. The 13.x line ran from November 2025 to 13.6.5 in November 2026; the numbers 14 to 16 were skipped.
3. **Support.** Only the latest release is supported, until the next major or minor release ships. There is no LTS. Plan to update every few months.
4. **.NET 10 minimum.** Aspire 17's C# AppHosts and Aspire library packages need .NET 10. Services that don't reference Aspire packages can still target older .NET. (.NET 11 shipped on 10 November 2026 as an STS release; Aspire 17 runs on .NET 10 or later, and ParcelPath keeps its AppHosts on .NET 10 LTS.)
5. **The AppHost** can be written in C# (a project or a single file), TypeScript, or Go (preview). In Aspire 17, C# AppHosts add .NET projects by path with `AddDotnetProject`. The older `AddProject<T>` and the `Aspire.AppHost.Sdk` project SDK are obsolete but still work.
6. **Service defaults** give each .NET service the same OpenTelemetry, health checks, HTTP resilience and service discovery in one call.
7. **Integrations** come in two halves: a **hosting** integration in the AppHost (start a SQL Server container, emulate Service Bus) and a **client** integration in the service (register the client with health checks and telemetry).
8. **The dashboard** shows resources, console and structured logs, traces and metrics. It also runs on its own as a container, for any app that sends OTLP.
9. **Testing.** `Aspire.Hosting.Testing` starts the whole AppHost inside a test, for closed-box integration tests.
10. **Deployment.** `aspire publish` writes artefacts (Docker Compose files, Helm charts, Bicep). `aspire deploy` provisions and deploys to a **compute environment**: Azure Container Apps, Azure App Service, AKS, Kubernetes or Docker Compose. The **Azure Developer CLI (azd)** still works for existing workflows but is **no longer the recommended default**.

What Aspire is **not**: it is not a production orchestrator. On your laptop, Aspire starts and watches your processes. In production, Container Apps or Kubernetes do that, and the AppHost does not run at all.

ParcelPath's result after this chapter: the next new hire, due in January, goes from `git clone` to a traced tracking lookup in about **25 minutes** (illustrative, mostly container image pulls), with no shared dev broker, no secrets on the wiki, and no production code changed before peak.

## The three-day laptop

### Tuesday 1 December, 09:30: forty steps

The coffee was still too hot to drink when Prachi turned her laptop towards you. On the screen: a wiki page, a scroll bar the size of a fingernail, and a banner that read "Last verified: unknown". "Most of it works," she said. "Steps 14 and 22 are a bit special. I'll sit with you."

You started at ParcelPath on Tuesday 1 December 2026, two weeks before peak. You wanted to read the tracking API's code by running it, so you did what every new engineer does: you opened the wiki page **"Running ParcelPath locally"**. It had **40 steps**:

- Install SQL Server Developer edition, "the 2019 one, the 2022 installer breaks step 14".
- Install Redis through WSL, "any 6.x".
- Ask **Tushar Jadhav** for access to the shared dev Service Bus namespace.
- Copy `appsettings.Development.json` for seven services from a pinned Teams message.
- Set 23 environment variables, three of which contained connection strings with shared keys.
- Run seven services in seven terminals, in a fixed order, because `scan-ingest-worker` crashed if `tracking-api` wasn't up yet.
- "If ports clash, edit `launchSettings.json`, but don't commit it."

**Prachi Naik**, in her first year at ParcelPath, had written about half of the page. She had spent her own first week the same way and wrote down everything that had helped her. Nobody else had ever kept it up to date. The system had made her the owner of onboarding by accident, and she sat with you for most of the morning, apologising for steps she hadn't written.

The developer who joined in November had needed **three days** to get a working tracking lookup. The next new hire joins in January. ParcelPath has about 70 engineers, and every one of them had been through this page.

### Wednesday to Thursday: the drift

By Wednesday evening you could build everything but run nothing. `tracking-api` started, then failed on its first query: the wiki's SQL script created a schema two migrations behind `main`. On Thursday morning you got `label-print` running and it immediately began processing messages, which looked like progress until **Yatin Shirodkar** posted in the team channel:

> "Has anyone got label-print running against dev? My regression run just lost 300 label requests."

Your laptop was a competing consumer on the **shared dev queue**. It took Yatin's test messages, failed to print labels because the laptop had no printer stub configured, and dead-lettered them. Yatin's run went red for reasons that had nothing to do with the code under test. You had followed the wiki exactly; the wiki had told you to do it.

```mermaid
flowchart LR
  subgraph Laptops["Developer laptops, all different"]
    L1["Laptop A<br/>SQL 2019, Redis 6.0"]
    L2["Laptop B<br/>SQL 2022, Redis 6.2"]
    L3["Your laptop<br/>schema two migrations behind"]
  end
  subgraph Shared["Shared dev environment"]
    SB["Service Bus<br/>sb-parcelpath-dev"]
    QA["Yatin's regression run"]
  end
  Wiki["40-step wiki page<br/>keys pasted in step 22"] --> L1
  Wiki --> L2
  Wiki --> L3
  L1 -->|"competing consumer"| SB
  L3 -->|"competing consumer"| SB
  QA -->|"sends test messages"| SB
```

*Every laptop was a slightly different environment, and all of them shared one broker with the test team.*

### Friday 4 December: the review

On Friday, **Shirish Kamble** asked you to look at onboarding "after peak". You asked for an hour now instead, because the same problems were slowing the peak work too: every engineer who changed `tracking-api` spent the first part of each day getting their laptop back into a working state.

**Harshad Vyas** joined because of step 22. The shared access key for the dev Service Bus namespace had been on the wiki for 14 months, readable by every contractor with wiki access.

```mermaid
timeline
  title Week one, the three-day laptop
  section Tuesday
    09.30 : You open the 40-step wiki page with Prachi
    16.00 : SQL Server and Redis installed, services build
  section Wednesday
    11.00 : tracking-api fails, schema two migrations behind
    17.30 : Seven terminals, two port clashes, still no lookup
  section Thursday
    10.15 : label-print joins the shared dev queue
    10.40 : Yatin loses 300 test label requests
    15.00 : First successful local tracking lookup
  section Friday
    09.00 : Review with Shirish, Tushar, Harshad and Yatin
    11.00 : Shared dev key rotated, wiki step 22 deleted
```

*Three days to the first working lookup, and one regression run lost on the way.*

### What the review found

The findings, written up the same afternoon:

1. **The system description was prose.** The real dependency graph (which service needs which database, queue and URL, in which order) existed only in a wiki page and in people's heads. Prose can't be run, tested or diffed.
2. **Every laptop was different.** SQL Server and Redis versions, schema state and ports varied by laptop. "Works on my machine" was literally true.
3. **Shared dev infrastructure made laptops interfere.** Competing consumers on one queue is correct behaviour for a broker; it's wrong for 70 engineers and a test team.
4. **Secrets travelled by copy and paste.** Connection strings with shared keys lived in Teams messages and on the wiki.
5. **No telemetry locally.** When `tracking-api` failed on Wednesday, the only evidence was console output from one of seven terminals.
6. **Integration tests needed the shared environment.** Yatin's team couldn't run a realistic test of the tracking slice without the dev namespace, so their runs and developers' laptops collided.

**Sumedha Bhosle**, who owns the tracking API, put it plainly: "We don't have an onboarding problem. We have no executable description of our own system."

**Tushar** raised the obvious worry: "Two weeks before peak, I don't want anyone touching how 40 services start in production." That shaped the plan more than anything else.

The target you agreed with Shirish:

- **One command** from clone to a working tracking lookup, in under 30 minutes on a standard laptop.
- **No shared dev broker or cache** for local work: every laptop gets its own SQL Server, Redis and Service Bus emulator.
- **No secrets on the wiki**: local resources get generated passwords; anything real comes from user secrets or Entra ID.
- **Telemetry on day one**: every local run has traces, logs and metrics in one place.
- **The same app model in tests**: Yatin's slice tests start the same AppHost in CI.
- **No production change before 15 December**: the AppHost is a dev-time project, and service code changes wait until January.

## How it works under the hood

### The mental model: a recipe, a kitchen and a printed menu

**In plain English:** Aspire does three different jobs that people blur together. It **describes** your system (the AppHost), it **runs** that description on one machine for development and tests (the local orchestrator), and it **translates** the description for somewhere else (publish and deploy). Keep the three apart and most confusion about Aspire disappears.

Picture a restaurant kitchen.

- **The recipe card** is the **AppHost**: a short program listing ingredients (SQL Server, Redis, Service Bus, seven services) and the order and way they combine ("`tracking-api` needs the tracking database and the cache, and waits for migrations").
- **The kitchen** is the **local orchestrator**. It reads the recipe and does the work: pulls container images, starts containers, launches processes, assigns ports, passes each service its connection strings, and watches health. Aspire's docs call this part the Developer Control Plane (DCP).
- **The printed menu** is the **publish output**. The same recipe can be printed for another kitchen: a Docker Compose file, a Helm chart, or Bicep for Container Apps. That other kitchen (Docker, Kubernetes, Azure) does the cooking in production; Aspire's kitchen doesn't travel.

That last point is the one people get wrong most often, and it's why the "What Aspire is not" section later in this chapter exists.

Where the analogy breaks: a real recipe card is read by a cook who fills gaps with common sense. The AppHost is read by a machine that does exactly what it says. A missing `WaitFor` isn't something the kitchen will "just know"; it's a start-up race on every laptop.

Here is what happened to the wiki's chores once the recipe existed:

| Wiki step | Who did it before | Who does it now |
|---|---|---|
| Install SQL Server, "the 2019 one" | You, by hand, most of a morning | The orchestrator pulls a pinned container image |
| Ask Tushar for Service Bus access | Tushar, by Teams message | Nobody: every laptop gets its own emulator |
| Copy `appsettings.Development.json` from Teams | You | The AppHost injects configuration |
| Start seven terminals in a fixed order | You, from memory | The orchestrator, following `WaitFor` |
| "If ports clash, edit `launchSettings.json`" | You, and then you forget to undo it | The orchestrator allocates ports |

> **Boundary check:** the kitchen only cooks on one machine. Aspire's orchestrator is built for a developer's laptop and a build agent, not for keeping services alive for customers. The moment you ask "who restarts this at 3 a.m.?", the answer is a platform, not Aspire.

### What Aspire is in December 2026

| Fact | Detail |
|---|---|
| Name | **Aspire** (previously ".NET Aspire"); docs at aspire.dev |
| Current release | **17.0.1** (4 December 2026); 17.0.0 announced 17 November 2026, GitHub release dated 18 November |
| Previous line | 13.0 (November 2025) to 13.6.5 (November 2026); 14 to 16 skipped |
| Support | Latest release only, until the next major or minor; no LTS |
| Runtime | .NET 10 or later for C# AppHosts and Aspire library packages |
| AppHost languages | C# (project or file-based), TypeScript, Go (preview) |
| Container runtime | An OCI runtime such as Docker or Podman, for local resources |
| CLI install | `dotnet tool install -g Aspire.Cli`, or the install scripts on aspire.dev |

Aspire is not tied to the .NET release train any more. Microsoft describes roughly one major release a year, minor releases through the year and patch releases between them. For ParcelPath that means the AppHost packages, the CLI and any client integrations need an update every couple of months to stay supported. That's a platform job, not a per-team chore.

> **Boundary check:** every version in this table has a shelf life of months, not years. What stays true is the shape: latest-only support, a .NET 10 floor for Aspire's own packages, and a container runtime for local resources. Pin versions in files (the tool install line, the package references), never in a wiki sentence that will quietly go stale like the 40 steps did.

**Edge cases and exceptions:**

- **A repository-wide `global.json` pinned to an 8.0 SDK** stops the .NET 10 AppHost from building at all. Move the pin to a 10.0 SDK (a newer SDK still builds `net8.0` projects) or give the AppHost folder its own `global.json`.
- **Old samples and blog posts** say ".NET Aspire" and use `AddProject<T>`. They still compile with obsolete warnings. Don't mass-migrate during a peak freeze; migrate one AppHost at a time, after peak.
- **Build agents need the CLI too.** A laptop with Aspire 17 and an agent image with an older CLI will disagree about what a C# AppHost needs. Pin the CLI version in the pipeline, as section 4 of the implementation does.

> **Watch out!** Aspire 17 needs .NET 10 for its own packages. ParcelPath still has 11 services on .NET 8, which went out of support on 10 November 2026. The AppHost can still start those services, because it just launches their projects. What they can't do is reference Aspire 17 client integrations until they're upgraded. The upgrade plan is in [Ch 1](#net-modern-dotnet).

### The AppHost: your system as code

**In plain English:** the AppHost is a small program whose only job is to describe your system: what runs, what each thing needs, and what must be ready before what. It holds no business logic, and nothing in production calls it.

**The everyday analogy:** a theatre's prompt book. It lists every actor, prop and lighting cue, and the order they come in ("curtain, then lights, then the first line"). The stage manager follows the book; the actors never read it. Where the analogy breaks: a stage manager can improvise when an actor is late. The AppHost builds its model once, when it starts, and hands it to the orchestrator. Change the code and you restart the run.

An AppHost is a small .NET (or TypeScript, or Go) program. In C#, the core is three lines:

```csharp
var builder = DistributedApplication.CreateBuilder(args);
// add resources and say how they relate
builder.Build().Run();
```

Everything in between adds **resources** to an **application model**. A resource is anything with a lifecycle that Aspire can start, watch or describe:

| Resource kind | Examples | Locally it becomes |
|---|---|---|
| .NET project | `AddDotnetProject("tracking-api", "../src/Tracking.Api/Tracking.Api.csproj")` | A process, run with `dotnet` |
| Container | `AddContainer("partner-stub", "wiremock/wiremock")` | A container |
| Executable | `AddExecutable(...)`, `AddViteApp(...)`, Python and Java apps | A process |
| Infrastructure | `AddSqlServer`, `AddRedis`, `AddAzureServiceBus` | A container or emulator |
| Azure resource | `AddAzureManagedRedis`, `AddAzureKeyVault` | A container, emulator or real Azure resource |
| Parameter | `AddParameter("carrier-api-key", secret: true)` | A value from configuration or a prompt |
| Connection string | `AddConnectionString("legacy-db")` | A value you supply; Aspire doesn't run it |

Resources are linked with a handful of verbs:

- **`WithReference(x)`** passes `x`'s connection string or URL to this resource as configuration. It's how the tracking API learns where its database is.
- **`WaitFor(x)`** delays start until `x` is healthy. **`WaitForCompletion(x)`** waits for a run-to-completion resource, such as a migration job, to exit successfully.
- **`WithExternalHttpEndpoints()`** marks an endpoint as reachable from outside, which matters when you deploy.
- **`WithLifetime(ContainerLifetime.Persistent)`** keeps a container running between `aspire run` sessions, so SQL Server doesn't restart every time.
- **`WithDataVolume()`** keeps data in a named volume across container restarts.
- **`WithReplicas(n)`** runs several copies of a project locally, which is useful for flushing out "works with one instance" bugs.

Here is ParcelPath's tracking slice as an application model: the seven services a tracking change can touch, plus a migration job and a stub for the outside world. This is the picture the AppHost draws, and the picture the dashboard's graph view shows back to you:

```mermaid
flowchart LR
  subgraph Infra["Local infrastructure, one per laptop"]
    SQL["SQL Server container<br/>databases parcels and tracking"]
    RED["Redis container<br/>standing in for Azure Managed Redis"]
    SBE["Service Bus emulator<br/>topic parcel-events, queue label-requests"]
  end
  MIG["tracking-migrations<br/>runs once, then exits"]
  API["tracking-api<br/>2 replicas"]
  SCAN["scan-ingest-worker"]
  BOOK["booking-api"]
  CG["carrier-gateway"]
  LP["label-print"]
  WD["webhook-dispatcher"]
  RC["retailer-config-api"]
  STUB["partner-stub<br/>carriers and retailers"]
  MIG --> SQL
  API -->|"WaitForCompletion"| MIG
  API --> RED
  API --> SQL
  SCAN --> SBE
  SCAN --> SQL
  BOOK --> SBE
  BOOK --> CG
  CG --> STUB
  LP --> SBE
  WD --> SBE
  WD --> RC
  WD --> STUB
```

*Twelve resources, and every arrow is a line of reviewed code instead of a paragraph on a wiki.*

The worked example is the wiki itself. Each of the worst steps became one line, or nothing at all:

| Old wiki step | In the AppHost |
|---|---|
| Install SQL Server 2019, not 2022 | `builder.AddAzureSqlServer("sql").RunAsContainer(...)`: one pinned image for everyone |
| Ask Tushar for the dev Service Bus | `builder.AddAzureServiceBus("ServiceBus").RunAsEmulator(...)`: a private broker per laptop |
| Step 22: paste the shared key | Nothing. The emulator's connection string is injected |
| Step 31: start `tracking-api` before `scan-ingest-worker` | `.WaitFor(trackingApi)` |
| Run the SQL script from the wiki | `tracking-migrations`, with `.WaitForCompletion(migrations)` on the API |
| Edit `launchSettings.json` when ports clash | Nothing. Ports are allocated |

> **Boundary check:** the AppHost describes what to start and how to connect it. It doesn't describe scale rules, network policy, firewalls or production secrets, and it doesn't make a service correct. A resource name that doesn't match the key a service reads compiles happily and fails at runtime.

**Edge cases and exceptions:**

- **`WaitFor` is only as good as the health check behind it.** If the upstream resource has no health check, "ready" can mean little more than "the process started", which for a .NET service can be seconds before it listens. Give services that others wait for an HTTP health check in the AppHost (`WithHttpHealthCheck`; check the current docs for its overloads).
- **Waits can form a loop.** If A waits for B and B waits for A, both sit in the waiting state and neither starts. Use `WaitFor` for start-up dependencies only. A runtime call between two services should survive the other being briefly down, which is a resilience job, not an ordering one.
- **Persistent containers outlive your branch.** `WithLifetime(ContainerLifetime.Persistent)` plus `WithDataVolume` keep the database between runs, including migrations from the branch you were on yesterday. When a schema looks impossible, drop the volume (`docker volume rm parcelpath-sql`) and let the migration job rebuild it.
- **`WithReplicas(2)` finds real bugs.** In-memory caches, local file writes and "the first request warms it" assumptions all show up as "works on every second request". That's the point; don't turn replicas off to make the symptom go away.

#### Project-based, file-based and the Aspire 17 project model

Aspire 17 changed how C# AppHosts are built, so you'll see three styles in blogs and samples:

1. **Project-based, older style.** The AppHost project uses the `Aspire.AppHost.Sdk` project SDK and has a `ProjectReference` to each service. A source generator creates a `Projects` class, and you write `builder.AddProject<Projects.Tracking_Api>("tracking-api")`. This is what most code written before November 2026 looks like. In Aspire 17 it's **obsolete but still works** (warning `ASPIRE012` for the SDK).
2. **Project-based, Aspire 17 style.** The AppHost project uses the ordinary `Microsoft.NET.Sdk` with explicit `PackageReference`s to `Aspire.Hosting.AppHost` and `Aspire.Hosting.Dotnet`, and adds services **by path** with `AddDotnetProject`. No `ProjectReference`s. `AddDotnetProject` accepts a `.csproj`, a directory with one `.csproj`, or a single `.cs` file, and works for C#, F# and Visual Basic projects.
3. **File-based.** A single `apphost.cs` file (with an `apphost.run.json`) and no project file, created with `aspire init --language csharp --file-based`. Great for small systems and demos.

> **Watch out!** Aspire 17's release notes say `aspire run --watch` doesn't support the new `AddDotnetProject` model yet, and that `aspire update` doesn't remove the obsolete SDK for you. Migrate one AppHost, check the warnings, then roll out. Check the current docs before you migrate a large estate.

ParcelPath uses style 2 for new AppHosts, because tests reference project-based AppHosts most simply (more on that in the testing section).

**Edge case: a path is a string.** With `ProjectReference`s, renaming a service folder broke the build. With `AddDotnetProject` paths, it breaks when the AppHost starts. A slice test in CI turns that back into a pull-request failure.

### What happens when you type `aspire run`

**In plain English:** `aspire run` turns the description into running things, in dependency order, and hands you one URL from which to watch them all.

**The everyday analogy:** a stage manager on opening night. They don't act; they call each cue only when the one before it is ready ("house lights down... curtain... go"). Where the analogy breaks: a stage manager can see that an actor is missing. The orchestrator only knows what processes, containers and health checks tell it.

```mermaid
sequenceDiagram
  participant Dev as Developer
  participant CLI as Aspire CLI
  participant Host as AppHost process
  participant Orch as Local orchestrator
  participant Ctr as Container runtime
  participant Svc as tracking-api
  participant Dash as Dashboard
  Dev->>CLI: aspire run
  CLI->>Host: build and start the AppHost
  Host->>Host: build the application model
  Host->>Orch: desired resources, endpoints and dependencies
  Host->>Dash: start dashboard and OTLP endpoint
  Orch->>Ctr: pull and start SQL Server, Redis, Service Bus emulator
  Ctr-->>Orch: containers running
  Orch->>Orch: wait for health checks and the migration job
  Orch->>Svc: start process with injected environment variables
  Svc->>Dash: traces, logs and metrics over OTLP
  CLI-->>Dev: dashboard URL with login token
```

*The AppHost describes; the orchestrator does; the dashboard shows.*

Step by step:

1. **The CLI builds and starts the AppHost.** The AppHost is an ordinary process. It runs your C# (or TypeScript, or Go) to build the application model in memory.
2. **The AppHost hands the model to the orchestrator.** It says what should exist, which ports to allocate and which resources wait for which.
3. **Containers start.** The orchestrator asks Docker or Podman to pull and start images. First run is slow (image pulls); later runs are fast, especially with persistent containers.
4. **Health gates open.** Resources with `WaitFor` stay in a waiting state until their dependencies report healthy. Hosting integrations bring their own health checks (SQL Server accepting connections, Redis answering `PING`).
5. **Projects start with configuration injected.** Each project process gets environment variables for its references, plus OpenTelemetry settings pointing at the dashboard's OTLP endpoint.
6. **The dashboard opens.** It's secured with a browser token, printed as a login URL by the CLI.

Other CLI commands you'll use in the same loop: `aspire start` runs the AppHost in the background and returns; `aspire stop` stops it; `aspire ps` lists running AppHosts; `aspire logs` streams logs; `aspire wait` blocks until a named resource is healthy (useful in scripts); and `aspire describe --format mermaid` prints the running resource graph as a Mermaid diagram.

A worked example: what the January new hire's 25 minutes are actually spent on, compared with your second run the next morning. The timings are illustrative, for a typical laptop on office broadband.

| Step | First run, fresh laptop | Next morning, persistent containers |
|---|---|---|
| Build the AppHost and seven services | 2 to 3 minutes | Under a minute, incremental |
| Pull SQL Server, Redis and emulator images | Most of the 25 minutes | Nothing to pull |
| Start containers and wait for health | About a minute | Already running |
| Run migrations | The whole schema | Only new migrations |
| Start services, open the dashboard | Under a minute | Under a minute |

The lesson hidden in the table: almost all the waiting is image pulls, once. That's why persistent containers matter more for daily happiness than any other setting.

**Edge cases and exceptions:**

- **Docker or Podman isn't running.** Containers fail to start and services sit waiting for them. `aspire doctor` checks the container runtime first; put it in the README before `aspire run`, as Template 3 does.
- **The corporate network blocks public registries.** Image pulls fail behind a proxy that doesn't allow Docker Hub or the Microsoft registry. Mirror the images into an internal Azure Container Registry and point resources at it (`WithImageRegistry`; shape only, check the current docs).
- **Persistent containers keep running after you stop.** That's their purpose, and it also means SQL Server holds memory all week. Stop them when you switch to other work.

#### The resource lifecycle

Each resource moves through states that the dashboard and `aspire describe` show. The exact state names vary a little between releases, so treat this as the shape:

```mermaid
stateDiagram-v2
  [*] --> NotStarted
  NotStarted --> Waiting: has WaitFor dependencies
  NotStarted --> Starting: no dependencies
  Waiting --> Starting: dependencies healthy
  Starting --> Running
  Starting --> FailedToStart
  Running --> Exited: process or container stops
  Running --> Finished: run-to-completion job succeeds
  Exited --> Starting: restart from dashboard or CLI
  FailedToStart --> Starting: restart from dashboard or CLI
  Finished --> [*]
```

*"Running" is not the same as "healthy": health is a separate signal on a running resource.*

> **Mini-challenge:** To be "extra safe" before a demo, a developer adds `.WaitFor(scanIngest)` to `tracking-api` in the tracking-slice AppHost, where `scanIngest` is the `scan-ingest-worker` resource. `scan-ingest-worker` already has `.WaitFor(trackingApi)`. They run `aspire run`. What does the dashboard show, and what's the right fix?
>
> <details><summary>Answer</summary>
>
> Both resources stay in the waiting state forever: each is waiting for the other to become healthy, and neither can start. Everything else, including the containers and the migration job, starts normally, which makes it look like a slow start rather than a loop. The graph view shows the cycle. Remove the new wait: `WaitFor` expresses "I can't start without you", and `tracking-api` can start perfectly well before the worker. If the developer's real worry was the worker missing early messages, the broker already holds them until the worker connects.
>
> </details>

> **Aha!** The step-31 rule, "`scan-ingest-worker` crashes if `tracking-api` isn't up yet", was an ordering rule that lived only in the wiki. In the AppHost it's one call: `.WaitFor(trackingApi)`. The rule is now enforced by a machine, visible in a graph and reviewed in a pull request.

### Service discovery and configuration injection

**In plain English:** the AppHost gives each service a note saying where its dependencies live today. The service reads that note through ordinary .NET configuration, so no port or host name is ever written into its code.

**The everyday analogy:** asking the office receptionist for "the finance team" instead of memorising desk numbers. When finance moves floors, only the receptionist's list changes. Where the analogy breaks: the list is handed over when each process starts, and it's only as complete as the AppHost that wrote it. A missing `WithReference` means the receptionist has never heard of finance.

The AppHost passes configuration to each service as **environment variables**, which .NET's configuration system reads like any other source. Two shapes matter:

- **Connection strings.** `WithReference(trackingDb)` sets `ConnectionStrings__tracking`, which a .NET service reads as `ConnectionStrings:tracking`.
- **Service endpoints.** `WithReference(trackingApi)` sets variables such as `services__tracking-api__https__0`, holding the real URL with the port Aspire allocated.

On the client side, the **service discovery** library (`Microsoft.Extensions.ServiceDiscovery`) lets you write a logical URL instead of a real one:

```csharp
builder.Services.AddHttpClient<TrackingClient>(c =>
    c.BaseAddress = new("https+http://tracking-api"));
```

`https+http://` means "prefer HTTPS, fall back to HTTP". The resolver looks up `tracking-api` in configuration and substitutes the allocated endpoint. A named endpoint uses `https://_admin.tracking-api`.

In a deployed environment the same logical name resolves through whatever the platform provides: configuration written by the deployment, or DNS. On Container Apps, apps in one environment call each other by app name; on Kubernetes, service discovery can use DNS SRV records for named ports. The concepts behind this (client-side vs platform discovery, and what each Azure platform offers) are covered in [Service discovery: how does Ordering find Catalog?](#services-gateways/h-service-discovery-how-does-ordering-find-catalog) and [Service discovery on each Azure platform](#services-gateways/h-service-discovery-on-each-azure-platform).

> **Watch out!** Injected names are a contract. If ParcelPath's existing services read `ConnectionStrings:TrackingDb` and the AppHost resource is called `tracking`, the service won't find its database. Either name the resource to match the key the service already reads, or map it explicitly with `WithEnvironment`. ParcelPath chose to match existing keys, so not one line of service code changed before peak.

A worked example: following one name from the AppHost to a real request. The port is illustrative.

1. **AppHost:** `booking-api` is declared with `.WithReference(carrierGateway)`.
2. **Process environment:** `booking-api` starts with `services__carrier-gateway__https__0=https://localhost:7443`.
3. **Configuration:** .NET reads the double underscore as a separator, so the value sits at `services:carrier-gateway:https:0`.
4. **Code:** `https+http://carrier-gateway` asks the resolver for an HTTPS endpoint first, finds one, and a call to `/quotes` goes to `https://localhost:7443/quotes`.
5. **Deployed:** the same code runs on Container Apps, where the deployment supplies the address instead, and the line of code doesn't change.

> **Boundary check:** service discovery finds an address. It doesn't prove the thing at that address is healthy, the right version or willing to talk to you. Health checks, resilience and authentication still do those jobs.

**Edge cases and exceptions:**

- **Precedence decides who wins.** In the default host builder, environment variables override `appsettings*.json`, so an injected value beats a stale file. A stale file only bites when the AppHost injects nothing, which is exactly the trap in the Interview corner mini-challenge.
- **Keys are case-insensitive; words are not.** `ConnectionStrings:trackingdb` finds a resource called `TrackingDb`. A resource called `Tracking` doesn't, and the service fails on its first query.
- **`https+http` can hide a missing HTTPS endpoint.** It quietly falls back to HTTP. Where TLS between services is required, write `https://` so a missing endpoint fails loudly.
- **Hand-mapped keys need `__`, not `:`.** Colons aren't valid in environment variable names on Linux, so `WithEnvironment("Webhooks:BusConnection", ...)` isn't the same key as `Webhooks__BusConnection`.

### Service defaults

**In plain English:** service defaults are one method call that gives every service the same house kit: telemetry, health endpoints, service discovery and HTTP resilience. You write the kit once and every service gets it the same way.

**The everyday analogy:** the new-starter pack at an office: badge, laptop image, fire-drill card. Everyone gets an identical one on day one, which is the point. Where the analogy breaks: a second welcome pack is harmless. A second resilience layer isn't; it multiplies calls when a dependency struggles.

A new Aspire solution includes a **ServiceDefaults** project: one `Extensions.cs` file that each .NET service calls with `builder.AddServiceDefaults()` and `app.MapDefaultEndpoints()`. It's not a package; it's source code you own. In the current template it does four things:

1. **OpenTelemetry.** Logs, traces and metrics with ASP.NET Core, `HttpClient` and runtime instrumentation, exported over OTLP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set. Health check requests are filtered out of traces.
2. **Health checks.** A `self` check tagged `live`, and endpoints at `/health` (all checks) and `/alive` (live checks only).
3. **Service discovery.** `AddServiceDiscovery()` for every `HttpClient`.
4. **HTTP resilience.** `AddStandardResilienceHandler()` for every `HttpClient`, through `ConfigureHttpClientDefaults`.

Its project file references `Microsoft.Extensions.Http.Resilience`, `Microsoft.Extensions.ServiceDiscovery`, `OpenTelemetry.Extensions.Hosting`, the OTLP exporter and the ASP.NET Core, HTTP and runtime instrumentation packages, and sets `IsAspireSharedProject` to `true`.

Three things a principal engineer should notice:

- **Health endpoints are mapped only in Development.** The template's `MapDefaultEndpoints` checks `app.Environment.IsDevelopment()`, with a comment that exposing health endpoints elsewhere "has security implications". That's a sensible default for a template and a trap for production: if your Container Apps probes point at `/health`, they get 404 in production. You must decide deliberately how probes work in each environment ([Health endpoints: three different questions](#arch-resilience/h-health-endpoints-three-different-questions) covers what each probe should check).
- **Resilience is applied to every `HttpClient`.** That's good for a new service. For an existing service that already wraps calls in its own Polly pipeline, it can mean two layers of retries: a retry storm waiting to happen. [Ch 5](#net-http-resilience) shows how to configure one pipeline per client.
- **It's copied, not referenced.** With 40 services, 40 copies of `Extensions.cs` drift within months. ParcelPath turns it into an internal package, `ParcelPath.ServiceDefaults`, versioned and owned by Tushar's platform team. It ships beside the shared `ParcelPath.Common` library, not inside it, so a service can take one without the other.

The OpenTelemetry side follows the same rules as the rest of the Learning Lab: one SDK family per process, W3C propagation, export to a Collector or to Azure Monitor. If a service already uses the Azure Monitor OpenTelemetry Distro, add the distro inside the shared defaults rather than alongside them, and never initialise a distro next to the Application Insights SDK 3.x.

A worked example of the second trap, with illustrative numbers. `carrier-gateway` already wraps each carrier call in its own pipeline with 3 attempts. Service defaults then add the standard resilience handler to the same `HttpClient`, whose retry strategy allows several more attempts per call (check the current docs for its defaults). Say 3 retries, so 4 attempts. On a healthy day nobody notices. On the day a carrier slows down, one logical quote becomes up to 3 × 4 = 12 calls to the carrier, arriving at exactly the moment it can least take them. Turning the default off for that one service (Template 2's `UseStandardResilience = false`) takes it back to 3.

> **Boundary check:** service defaults standardise plumbing, not behaviour. They don't choose a timeout per dependency, don't secure health endpoints and don't update themselves: each service is only as current as the package version it references.

**Edge cases and exceptions:**

- **Worker services have no web app.** `AddServiceDefaults` works on any host builder, so `scan-ingest-worker` gets telemetry, but `MapDefaultEndpoints` needs a `WebApplication`. A worker on Container Apps needs a TCP probe, a tiny health listener or no HTTP probe at all; decide which on purpose.
- **Renaming health paths breaks the trace filter.** The template's OpenTelemetry setup filters `/health` and `/alive` out of traces by path segment. Move probes to `/healthz/live` and every probe request becomes a trace, unless you update the filter too.

> 🔗 **Deep dive:** OpenTelemetry's API and SDK split, propagation and sampling are taught in [OpenTelemetry end to end](#sre-otel); the Azure Monitor distro choices are in [Getting it into Azure: the distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp).

### Integrations: hosting and client halves

**In plain English:** an integration is a matched pair. One half teaches the AppHost how to run and describe a thing (SQL Server, Service Bus). The other half teaches your service how to talk to it, with sensible defaults.

**The everyday analogy:** a wall socket and a plug. The builder installs the socket and decides what arrives through it; your appliance carries the plug and only has to fit. You can wire your own plug to the socket, and you can plug into a socket someone else installed. Where the analogy breaks: a socket either works or it doesn't. An emulator behind the hosting half can work almost exactly like the real service, and the "almost" is where surprises live.

An integration is a pair of NuGet packages, and it helps to keep the halves apart in your head:

```mermaid
flowchart LR
  subgraph AppHostSide["In the AppHost"]
    H1["Hosting integration<br/>Aspire.Hosting.Azure.ServiceBus"]
    H2["Models the resource<br/>runs an emulator locally<br/>writes Bicep when deployed"]
  end
  subgraph ServiceSide["In the service"]
    C1["Client integration<br/>Aspire.Azure.Messaging.ServiceBus"]
    C2["Registers ServiceBusClient<br/>adds health check, tracing<br/>reads ConnectionStrings bus"]
  end
  H1 --> H2
  H2 -->|"injects connection info<br/>as configuration"| C1
  C1 --> C2
  C2 --> SB["Service Bus"]
```

*The hosting half knows how to run and deploy the thing; the client half knows how to talk to it.*

- **Hosting integrations** (`Aspire.Hosting.*`) live in the AppHost. They model a resource, run it locally as a container or emulator, add a health check, and know how to describe it for deployment.
- **Client integrations** (`Aspire.*`, without `Hosting`) live in the service. One call such as `builder.AddAzureServiceBusClient("bus")` registers the SDK client in DI with sensible defaults, a health check and telemetry, and reads its settings from the injected connection string.

You can use either half without the other. A service can take a plain connection string and register `ServiceBusClient` itself; that's how ParcelPath runs its .NET 8 services under the AppHost before they're upgraded.

`aspire add <name>` adds a hosting integration to the AppHost, for example `aspire add azure-appcontainers`.

The worked example is the Service Bus pair on a laptop and in Azure:

| | Laptop (`aspire run`) | Azure (`aspire deploy`) |
|---|---|---|
| The hosting half produces | The emulator plus its SQL Server container | Bicep: a namespace, `disableLocalAuth: true`, a data-plane role for the app's identity |
| Connection information injected | The emulator's connection string, with its fixed development key | The namespace endpoint, with no key |
| The client half authenticates with | The connection string | The app's managed identity |
| Service code | `builder.AddAzureServiceBusClient("ServiceBus")` | The same line |

> **Boundary check:** an integration gives you a working default, not a production design. SKU, networking, private endpoints, zone redundancy and data protection come from your platform's IaC, and at ParcelPath they still do.

#### The integrations ParcelPath needs

| ParcelPath dependency | Hosting call (AppHost) | Local behaviour | Client integration (service) |
|---|---|---|---|
| Azure SQL Database | `AddAzureSqlServer("sql").AddDatabase("tracking")` | `.RunAsContainer()` runs SQL Server in a container | `Aspire.Microsoft.EntityFrameworkCore.SqlServer`, `AddSqlServerDbContext<T>` |
| Azure Managed Redis | `AddAzureManagedRedis("cache")` | `.RunAsContainer()` runs Redis | `Aspire.StackExchange.Redis`, `AddRedisClient`; check the docs for the Entra ID option |
| Service Bus | `AddAzureServiceBus("bus")` with `AddServiceBusTopic`, `AddServiceBusQueue` | `.RunAsEmulator()` runs the Service Bus emulator plus a SQL Server container | `Aspire.Azure.Messaging.ServiceBus`, `AddAzureServiceBusClient` |
| App Configuration | `AddAzureAppConfiguration("config")` | `.RunAsEmulator()` runs the App Configuration emulator | The Azure App Configuration client integration |
| Blob storage for labels | `AddAzureStorage("storage").AddBlobs("labels")` | `.RunAsEmulator()` runs Azurite | `Aspire.Azure.Storage.Blobs` |
| Key Vault | `AddAzureKeyVault("kv")` | No official emulator: provision a real dev vault, or use parameters locally | `Aspire.Azure.Security.KeyVault` |
| Label-printing Functions app | `AddAzureFunctionsProject` (shape only, check the docs for the Aspire 17 project model) | Runs the Functions host locally | Not needed |

Some details worth knowing, all from the current Aspire docs:

- **`AddAzureRedis` is obsolete; use `AddAzureManagedRedis`.** That fits ParcelPath's move from Azure Cache for Redis to Azure Managed Redis. In Azure the default authentication is Microsoft Entra ID; `WithAccessKeyAuthentication` switches to keys.
- **The Azure SQL integration deploys Entra-only.** The generated Bicep sets Entra-only authentication with a user-assigned managed identity as administrator.
- **The Service Bus integration disables local auth when deployed.** The generated Bicep sets `disableLocalAuth: true` and assigns a data-plane role to the app's managed identity. So the step-22 key problem disappears in deployed environments too.
- **The Service Bus emulator needs SQL Server.** Aspire starts a companion SQL Server container for it. Since Aspire 17, you can pass your existing SQL Server resource to `WithSqlServer` and save a container per laptop.
- **Some Azure calls provision real resources.** Calling `AddAzureManagedRedis` adds Azure provisioning to the AppHost. Without `RunAsContainer`, a local run will try to create a real Azure Managed Redis in the subscription configured for local provisioning. That's useful for resources with no emulator (Key Vault, for example) and a nasty surprise otherwise.

**Edge cases and exceptions:**

- **`RunAsContainer` and `RunAsEmulator` only change local runs.** In publish and deploy mode, the same lines describe real Azure SQL, Azure Managed Redis and a Service Bus namespace. That's the design, and it's also why a review environment per pull request has a cost per pull request.
- **Emulators have their own limits.** The Service Bus emulator has entity and size limits and doesn't support every feature of the real service; check its current limitations page before trusting a test that depends on a specific feature.
- **Client integrations bring opinions.** Health checks, retries and telemetry are on by default. That's usually right, and occasionally a second copy of something your service already does (see the Watch out in section 1 of the implementation).

> **Interview tip:** When asked "what does an Aspire integration give you?", split the answer: hosting gives you local run, health and deployment description; client gives you DI registration, health check, telemetry and resilience defaults. Then say you can adopt them independently, which is what makes Aspire workable in an existing estate.

#### Resources Aspire doesn't run

Not every dependency belongs in a laptop container. ParcelPath's retailer webhooks, the national carrier APIs and the payments provider are third parties. The options, from best to worst:

1. **A stub as a resource.** A small WireMock container or a tiny ASP.NET Core project that returns recorded responses, started by the AppHost like any other resource.
2. **A parameter or connection string.** `AddConnectionString("carrier-sandbox")` or `AddParameter("carrier-api-key", secret: true)`, with the value in user secrets (`aspire secret set`). Aspire prompts for missing values.
3. **A shared real service.** Only when it has per-developer isolation, such as a sandbox tenant per developer.

> **Watch out!** Stubs drift. Recorded carrier responses describe the carrier as it was on the day you recorded them. Refresh the recordings on a schedule, and keep a small contract test against each carrier's sandbox in a nightly pipeline, so the stub's version of the world gets checked against the real one.

### The dashboard

**In plain English:** the dashboard is one web page that shows every resource in the run, its logs, and the traces and metrics your services send, so you stop hunting through seven terminals.

**The everyday analogy:** the bedside monitor in a hospital ward. It tells the nurse what's happening now, in this room, for this patient. It isn't the patient's medical record; that lives elsewhere, with retention, access control and an audit trail. For ParcelPath, the record is Azure Monitor. Where the analogy breaks: a bedside monitor is read-only. The dashboard can restart resources and shows configuration values, so treat it more like an admin console than a display.

The dashboard is where Aspire pays back fastest. It shows:

- **Resources**: every resource, its state, health, endpoints and environment variables, with start, stop and restart actions. Aspire 17 redesigned this view as a resource table with a graph view of dependencies.
- **Console logs** per resource, so you don't need seven terminals.
- **Structured logs**, **traces** and **metrics** from OpenTelemetry, across all services.

Since Aspire 13.6 the dashboard keeps telemetry and run history in SQLite: the AppHost-launched dashboard keeps up to ten completed runs per application by default, with bounded retention per signal. Aspire's docs warn that this database can contain sensitive values and has no separate encryption or authorisation layer.

**The standalone dashboard.** The dashboard also ships as a container image you can run without an AppHost, for any application that exports OTLP. That includes ParcelPath's two App Service apps when you run them locally, or a Python script that calls the tracking API:

```bash
docker run --rm -it -d --name aspire-dashboard \
  -p 18888:18888 -p 4317:18889 -p 4318:18890 \
  mcr.microsoft.com/aspire/dashboard:latest
```

Port 18888 is the UI; 4317 and 4318 on the host are OTLP over gRPC and HTTP. The browser login token is in the container logs. There's also `aspire dashboard run`, which persists data between restarts if you ask it to. Pin the image tag in anything shared rather than using `latest`.

A worked example: Wednesday, replayed with a dashboard. `tracking-api` fails its first query. Instead of scrolling one of seven terminals, you open the failed request in the trace view: the span for the SQL call is red, and its exception says a column doesn't exist. The structured log beside it names the migration the database last applied. Two clicks, and "my laptop is broken" becomes "the schema is two migrations behind". With the migration job in the AppHost, the error doesn't happen at all.

**Edge cases and exceptions:**

- **The login URL is a credential.** It carries the browser token. Pasting it into Teams to "show someone" gives them your dashboard; share a screenshot instead.
- **Configuration values are visible.** The resource details include environment variables, connection strings among them. A screen share of the dashboard is a screen share of your local secrets.
- **OTLP protocol and port must match.** gRPC on 4317, HTTP on 4318 in the standalone example. A service exporting HTTP to the gRPC port sends nothing and logs very little about it. Set `OTEL_EXPORTER_OTLP_PROTOCOL` to match the port.
- **Retention is bounded.** A long soak test on a laptop loses its early telemetry. Use Azure Monitor or the Collector for anything you need to keep.

The dashboard is built for development and short-term diagnostics, not production retention. Production telemetry for ParcelPath goes to Azure Monitor, as it does today. When you `aspire deploy` to Container Apps, the deployment includes a dashboard in the environment by default; Container Apps also offers its own Aspire dashboard option at the environment level (check its current status in the Container Apps docs). Treat both as debugging aids, behind Entra ID, not as your observability platform.

> 🔗 **Deep dive:** The case for "observability on day one, in dev" is made in [Step 10: Aspire dashboard for local development](#services-observability/h-step-10-aspire-dashboard-for-local-development). This chapter adds the how.

### Testing with `Aspire.Hosting.Testing`

**In plain English:** a slice test starts the same system you run every morning, inside a test, then checks it from the outside: send a message, call an API, look at the answer.

**The everyday analogy:** a dress rehearsal with the real set, real costumes and the real cast, but no audience. You learn whether the scene works as staged. What you can't do is stop the play and swap one actor for a cardboard cut-out mid-scene; that's what "closed-box" means. Where the analogy breaks: a rehearsal is on the real stage. A slice test runs on emulators and containers, which are very good stand-ins, not the theatre.

The `Aspire.Hosting.Testing` package starts your real AppHost inside a test: containers, emulators and service processes, with random ports, then gives you `HttpClient`s and connection strings to talk to it. The entry point is `DistributedApplicationTestingBuilder.CreateAsync<Projects.ParcelPath_AppHost>()`.

It's a **closed-box** test. The services run in separate processes, so you can't swap a DI registration or mock a class inside them. You influence them only through configuration and environment variables, and you observe them only through their public surface: HTTP, the database, the broker and telemetry.

```mermaid
sequenceDiagram
  participant Test as xUnit test
  participant TB as Testing builder
  participant Host as AppHost
  participant API as tracking-api
  participant Bus as Service Bus emulator
  Test->>TB: CreateAsync for ParcelPath AppHost
  TB->>Host: start in the background, random ports
  Host->>Bus: start emulator and SQL Server
  Host->>API: start with injected configuration
  Test->>TB: wait until tracking-api is healthy
  Test->>Bus: publish ParcelScanned event
  Test->>API: GET tracking for the parcel
  API-->>Test: 200 with the latest scan
  Test->>TB: dispose, containers and processes cleaned up
```

*One test exercises the real wiring: configuration, broker, scan-ingest-worker, database and API.*

Where it fits next to other test types:

| Test type | Tool | What it proves | Cost |
|---|---|---|---|
| Unit | xUnit v3 or MSTest | Logic in one class | Milliseconds |
| In-process API | `WebApplicationFactory` plus Testcontainers | One service with real dependencies, DI overridable | Seconds |
| Slice, closed-box | `Aspire.Hosting.Testing` | Several services wired as in the AppHost | Tens of seconds to minutes |
| Contract | Consumer-driven contracts | Two services agree on a message or API | Seconds |

The dashboard is off by default in tests; newer releases can turn it on for a failing test and return an authenticated URL. Port randomisation is on by default, so parallel test runs don't clash.

A worked example: four bugs ParcelPath hit last quarter, and the cheapest test that would have caught each.

| Bug | Cheapest test that catches it |
|---|---|
| The projector mapped `OutForDelivery` to `Delivered` | Unit test on the mapping |
| An EF Core query worked on SQLite and failed on SQL Server | `WebApplicationFactory` plus a SQL Server container |
| `booking-api` had no `WithReference` to `carrier-gateway` | Aspire slice test |
| A field rename in `ParcelScanned` broke `webhook-dispatcher` | Consumer-driven contract test |

Only one of the four needs the expensive tool. That's why the slice suite stays small.

> **Boundary check:** a green slice test proves the wiring on containers and emulators. It doesn't prove Azure behaviour: throttling, Entra ID authentication, private networking and real Service Bus limits need a few tests against a real non-production environment.

**Edge cases and exceptions:**

- **The first run on a clean agent pulls images.** That can take longer than the health wait in the test. Give the first wait a generous timeout, or pre-pull the images in an earlier pipeline step.
- **One AppHost per test class multiplies memory.** Ten test classes starting ten AppHosts in parallel will exhaust a build agent. Share one started AppHost across a collection with an xUnit fixture.
- **Killed runs leave containers behind.** Fresh agents don't care; long-lived self-hosted agents slowly fill up. Add a clean-up step, or use agents that start fresh every time.
- **Eventual consistency makes naive tests flaky.** Poll for the expected state with a deadline, as the test in section 3 does. Never `Task.Delay` and hope.

[Ch 10](#net-testing) covers the whole test strategy, Microsoft.Testing.Platform and quality gates. The point here is narrower: the AppHost you use every morning is the same one your slice tests start, so the tests can't drift from how the system is actually wired.

> **Watch out!** Slice tests are slow and need a container runtime on the build agent. ParcelPath runs a handful per slice on each pull request, not hundreds. The broker-level testing ideas in [Testing a system you can't see](#messaging-schemas/h-testing-a-system-you-can-t-see) still apply.

### Deployment: publish, deploy and the pipeline

**In plain English:** the same description you run locally can also be turned into files for another tool (publish) or used to build and update a real environment directly (deploy).

**The everyday analogy:** a restaurant opening a second branch. **Publish** is printing the recipes and the kitchen layout and handing them to the other branch's own chef. **Deploy** is sending your crew to build and stock that kitchen yourselves. Where the analogy breaks: the crew leaves when the kitchen is built. Nothing of Aspire's orchestrator stays behind in production; the platform does the cooking from then on.

Aspire's deployment model is pipeline-based. You add a **compute environment** to the AppHost, and it contributes the steps needed to deploy compatible resources there. Then you use one of three entry points:

- **`aspire publish`** writes target-specific artefacts to disk and stops. Parameters it can't resolve stay as placeholders. It's a one-way handoff to other tooling: Docker Compose files with a `.env` file, Helm charts, or Bicep.
- **`aspire deploy`** generates the same output, resolves parameters, provisions infrastructure and applies the deployment directly. It doesn't consume previously published files.
- **`aspire do <step>`** runs one named pipeline step and its dependencies, for when you want only part of the pipeline (build images, push, provision).

Deployment targets in the current docs, each with publish and deploy support: **Docker Compose**, **Kubernetes**, **AKS**, **Azure Container Apps** and **Azure App Service**. In Aspire 17 the Kubernetes and AKS hosting packages became stable; `aspire deploy` to Kubernetes applies Helm charts using your current Kubernetes context. One AppHost can hold several compute environments (a hybrid deployment); `WithComputeEnvironment` picks one when a resource could go to more than one.

For **Azure Container Apps**, the flow is: add `Aspire.Hosting.Azure.AppContainers` (`aspire add azure-appcontainers`), call `AddAzureContainerAppEnvironment("aca-env")`, sign in with `az login`, and run `aspire deploy`. It provisions the Container Apps environment, an Azure Container Registry (or uses an existing one), a user-assigned managed identity and a container app per compute resource. It builds and pushes images, grants pull access, maps volumes to Azure Files, and includes the dashboard. `AsExisting(...)` on the environment deploys into an environment someone else already provisioned. `PublishAsAzureContainerApp` customises the generated app (scale rules, replicas). `aspire destroy` tears it all down.

**Environments and secrets.** `--environment Staging` selects an Aspire environment (Development, Staging, Production), which is different from a compute environment. Aspire 17 added environment-scoped secrets (`aspire secret set ... --environment Staging`) stored under `~/.aspire/secrets`, and deployment state is isolated under `ASPIRE_HOME`.

**Where azd fits now.** For two years the standard answer was "deploy Aspire with `azd up`". That has changed. The current docs say azd is still supported for existing workflows but is **no longer the recommended default**; for new Azure deployments, use `aspire deploy`. azd consumes Aspire's legacy deployment manifest, a format the docs describe as deprecated and no longer evolving. If you move an existing azd deployment to `aspire deploy`, `WithAzdResourceNaming()` keeps azd's naming so you don't create duplicate Azure resources.

A worked example: what one review environment for the tracking slice would contain, deploying into Tushar's existing Container Apps environment. Counts come from Template 1; the rest is what the deploy flow above describes.

| What | How many | Why |
|---|---|---|
| Container apps | One per compute resource: the services, the stub and the migration job | Each `AddDotnetProject` is a compute resource |
| Azure SQL Database server and databases | One server, three databases | `RunAsContainer` applies only to local runs |
| Azure Managed Redis | One | Same reason |
| Service Bus namespace with topic and queue | One | Same reason |
| Registry and managed identity | One each, or existing ones | Images and pull access |

So a review environment per pull request is not "a few containers". It's real data services per pull request, which is why section 5 puts them in their own subscription with a budget and why `aspire destroy` runs on merge.

> **Boundary check:** `aspire deploy` makes the environment match the AppHost. It doesn't add approvals, change windows, drift detection or policy checks. Those come from the pipeline and the platform around it, which is why ParcelPath keeps production on the platform team's path.

**Edge cases and exceptions:**

- **Cancelled pipelines orphan environments.** If `aspire destroy` never runs, the resources stay and keep billing. Tag every review resource group with its pull request number and sweep anything older than a few days.
- **Publish leaves placeholders.** Parameters it can't resolve stay as placeholders in the output. A pipeline that publishes in one stage and deploys with other tooling later must supply them, or the deployment fails late.

> **Watch out!** In the current CLI reference, `aspire publish`, `aspire deploy`, `aspire destroy` and `aspire do` are still marked **Preview**. Aspire 17 also changed the default AKS control-plane tier for clusters Aspire creates from Free to Standard, which has a cluster-management charge, and redeploying infrastructure can change existing clusters. Pin settings explicitly and read the breaking-changes list before every upgrade.

```mermaid
flowchart TB
  AH["AppHost<br/>one application model"]
  subgraph Paths["Three ways out"]
    PUB["aspire publish<br/>Compose, Helm or Bicep on disk"]
    DEP["aspire deploy<br/>provision and apply"]
    AZD["azd up<br/>legacy manifest, existing workflows"]
  end
  subgraph Targets["Compute environments"]
    ACA["Azure Container Apps"]
    APP["Azure App Service"]
    AKS["Azure Kubernetes Service"]
    DC["Docker Compose"]
  end
  PIPE["ParcelPath production path<br/>Bicep plus Azure DevOps pipelines"]
  AH --> PUB
  AH --> DEP
  AH --> AZD
  DEP --> ACA
  DEP --> APP
  DEP --> AKS
  DEP --> DC
  PUB -->|"reviewed artefacts<br/>for new services"| PIPE
  PIPE --> ACA
```

*Aspire can deploy directly. ParcelPath uses it for dev and review environments, and feeds production through the platform team's pipeline.*

#### ParcelPath's deployment decision

ParcelPath already has a production path that works: Bicep for the Container Apps environments, owned by Tushar's team, and multi-stage Azure DevOps pipelines with approvals ([Ch 9](#net-azure-devops)). Aspire's deployment tooling is good, but it would create a second way to change production, owned by whoever runs the command. Two weeks before peak, that's the wrong trade.

The decision record says:

1. **Local development and slice tests**: Aspire, now.
2. **Per-pull-request review environments** for the tracking slice: `aspire deploy --environment Review` into a dedicated non-production subscription, from a pipeline, with `aspire destroy` on merge. January.
3. **Production**: unchanged. The platform Bicep stays the source of truth. For new services, `aspire publish` output is a starting point that the platform team reviews and folds into their modules.
4. **Review again** when the deploy commands leave Preview, and after a quarter of review-environment use.

> **Mini-challenge:** In February, the first month of review environments, the non-production bill shows 23 Azure Managed Redis instances and 23 Azure SQL servers. The AppHost uses `RunAsContainer` for both, and the developers swear they never create Azure resources. What happened, and what would you change?
>
> <details><summary>Answer</summary>
>
> `RunAsContainer` only applies to `aspire run`. In deploy mode, `AddAzureManagedRedis` and `AddAzureSqlServer` describe real Azure resources, so every pull request's `aspire deploy` created its own. Twenty-three is the open pull requests plus the ones whose clean-up never ran. Fixes, cheapest first: sweep and destroy orphans by tag; only create review environments when someone asks for one (a label on the pull request); and point review environments at shared, existing data services with `AsExisting` on those resources, with a database per pull request, so a review environment costs a few container apps instead of a full data tier. Check the current docs for `AsExisting` on each resource type.
>
> </details>

> 🔗 **Deep dive:** Bicep, Terraform, what-if and deployment stacks are in [Bicep vs Terraform](#az-iac); choosing between Container Apps and AKS is in [AKS vs Azure Container Apps](#k8s-aks-vs-aca).

### What Aspire is not

**In plain English:** most Aspire disappointments come from asking it to do a job that belongs to something else. This list is the "something else".

```mermaid
mindmap
  root((Aspire))
    Is
      An app model in code
      A local orchestrator for dev and test
      Service defaults for telemetry and health
      Integrations with sensible client defaults
      A dashboard for dev and short diagnostics
      A publisher and deployer for several targets
    Is not
      A production orchestrator
      A service mesh or sidecar runtime
      A runtime dependency of your services
      A replacement for platform owned IaC
      An observability backend
      A way to make 40 services fit on one laptop
```

*Everything on the right is something a team has tried to make Aspire be.*

- **Not a production orchestrator.** The AppHost and the local orchestrator don't run in production. Container Apps, App Service or Kubernetes run your containers, restart them, scale them and route traffic. Aspire describes what to deploy; the platform keeps it running.
- **Not a runtime dependency.** Your services don't call Aspire at runtime. Service defaults and client integrations are ordinary libraries (OpenTelemetry, Polly-based resilience, SDK clients), and a service with them runs fine without any AppHost.
- **Not a service mesh or Dapr.** Aspire doesn't put a sidecar next to your app or intercept traffic. It wires configuration. If you need mTLS between services or traffic splitting, that's the platform's job ([Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda) covers the sidecar model).
- **Not a replacement for platform IaC.** It can generate and apply Bicep, but in an estate where a platform team owns landing zones, networking and policy, its output is an input to that process, not a replacement for it.
- **Not an observability backend.** The dashboard is for the developer at the keyboard. Production telemetry needs retention, access control, alerting and sampling.
- **Not magic for 40 services on one laptop.** Forty .NET processes plus SQL Server, Redis and the emulators won't fit comfortably on a developer laptop. You need slices.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Any system with more than two moving parts that developers run locally.** The AppHost is the executable description you didn't have.
- **Onboarding and inner-loop speed.** One command, one dashboard, generated local secrets, persistent containers.
- **Removing shared dev infrastructure from the inner loop**, especially brokers, where shared queues make laptops interfere.
- **Closed-box slice tests** that need the real wiring (configuration, broker, database) without a shared environment.
- **New services and greenfield systems**, where `aspire deploy` to Container Apps is a fast, sane default for non-production and, with care, production.
- **A paved road.** Aspire 17 lets a platform team publish shared AppHost defaults and templates from a Git source (`ASPIRE_INIT_SOURCE_URL`, `aspire new --template-repository`), offered to developers as "shared defaults, not enforced policy".

### When NOT to use it

- **As a second, unofficial path to production** alongside a platform-owned pipeline. Pick one source of truth per environment.
- **One AppHost for all 40 services.** Laptops will crawl and every change to the AppHost touches everyone. Use one AppHost per domain slice, plus stubs for the rest.
- **Copying the ServiceDefaults template into each service.** It drifts. Package it.
- **The template's health endpoints in production as-is.** They're mapped only in Development; plan probes deliberately.
- **Standard resilience on top of an existing resilience pipeline.** Two retry layers multiply calls under failure.
- **Local runs that silently provision Azure.** Any Azure resource without `RunAsContainer` or `RunAsEmulator` may be created for real in the configured subscription.
- **Mocking-heavy tests through `Aspire.Hosting.Testing`.** It can't replace services in DI; use `WebApplicationFactory` for that.
- **Pinning to an old Aspire release "for stability".** Only the latest release is supported.

### Hard boundaries and costs

- **Support window**: latest release only, so budget a recurring upgrade (AppHosts, ServiceDefaults package, client integrations, CLI on agents).
- **.NET 10 minimum** for Aspire 17's C# AppHosts and library packages; older services can be orchestrated but can't use Aspire client integrations.
- **A container runtime is required** on every laptop and build agent that runs the AppHost with container resources. Licensing for Docker Desktop in larger organisations is a separate question for your procurement team.
- **Emulators are not the service.** The Service Bus, App Configuration and Azurite emulators cover the common API surface, not every feature, limit or failure mode. Keep a small set of tests against real Azure resources in a non-production environment.
- **Laptop resources.** Each SQL Server container wants memory; the Service Bus emulator brings another SQL Server unless you share one.
- **Deploy commands are Preview** in the current CLI reference, and breaking changes arrive with each major release.
- **The dashboard's persisted data is sensitive** and unprotected beyond file permissions.

> **How to choose:** use Aspire for the inner loop and slice tests in any multi-service .NET estate, one AppHost per domain slice, with a packaged ServiceDefaults and deliberate probe and resilience settings. Use `aspire deploy` freely for dev and review environments. For production, deploy with Aspire only if Aspire is your single source of truth for that environment; if a platform team already owns IaC and pipelines, feed them `aspire publish` output instead.

> **Mini-challenge:** On Monday 7 December, eight days before the freeze, four requests reach you. Which do you approve now?
>
> 1. Sumedha: "Add `tracking-api` to the AppHost with `WithReplicas(2)`."
> 2. A developer: "Switch `tracking-api` to `ParcelPath.ServiceDefaults` so its probes match the AppHost."
> 3. Yatin: "Run three slice tests on every pull request that touches tracking."
> 4. Tushar's team member: "Use `aspire deploy` for the production hotfix path, since it's faster."
>
> <details><summary>Answer</summary>
>
> Approve 1 and 3: both change only dev-time projects and CI, with no production impact. Defer 2 to January: adopting service defaults changes telemetry and probes in production, which is exactly what the "no production change before 15 December" rule protects, and `tracking-api` would need its .NET 10 upgrade first anyway. Decline 4: it creates a second, unofficial way to change production during peak, owned by whoever runs the command. The fastest hotfix path is the one that's already rehearsed.
>
> </details>

## Templates, commands and adoption plan

### Template 1: the tracking-slice AppHost

The full AppHost for the tracking slice, Aspire 17 style. Resource names match the configuration keys the services already read, so no service code changed before peak. API shapes are from the current docs; treat lambda parameter types as "shape only — check the current docs".

```xml
<!-- ParcelPath.Tracking.AppHost.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <UserSecretsId>parcelpath-tracking-apphost</UserSecretsId>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Aspire.Hosting.AppHost" Version="17.0.1" />
    <PackageReference Include="Aspire.Hosting.Dotnet" Version="17.0.1" />
    <PackageReference Include="Aspire.Hosting.Azure.Sql" Version="17.0.1" />
    <PackageReference Include="Aspire.Hosting.Azure.Redis" Version="17.0.1" />
    <PackageReference Include="Aspire.Hosting.Azure.ServiceBus" Version="17.0.1" />
    <PackageReference Include="Aspire.Hosting.Azure.Storage" Version="17.0.1" />
    <PackageReference Include="Aspire.Hosting.Azure.Functions" Version="17.0.1" />
  </ItemGroup>
</Project>
```

```csharp
// AppHost.cs
var builder = DistributedApplication.CreateBuilder(args);

// One SQL Server per laptop; persistent so it survives restarts.
var sql = builder.AddAzureSqlServer("sql")
    .RunAsContainer(c => c
        .WithLifetime(ContainerLifetime.Persistent)
        .WithDataVolume("parcelpath-sql"));
var trackingDb = sql.AddDatabase("TrackingDb");
var parcelsDb = sql.AddDatabase("ParcelsDb");
var retailerConfigDb = sql.AddDatabase("RetailerConfigDb");

// Azure Managed Redis in Azure, a Redis container locally.
var cache = builder.AddAzureManagedRedis("Cache")
    .RunAsContainer(c => c.WithLifetime(ContainerLifetime.Persistent));

// Service Bus emulator (it brings its own SQL Server container).
var bus = builder.AddAzureServiceBus("ServiceBus")
    .RunAsEmulator(e => e.WithLifetime(ContainerLifetime.Persistent));
var parcelEvents = bus.AddServiceBusTopic("parcel-events");
parcelEvents.AddServiceBusSubscription("scan-ingest");
parcelEvents.AddServiceBusSubscription("webhooks");
bus.AddServiceBusQueue("label-requests");

// Azurite for the label PDFs label-print writes.
var labels = builder.AddAzureStorage("Storage")
    .RunAsEmulator()
    .AddBlobs("labels");

// Third parties (carrier APIs, retailer webhook endpoints) are a stub,
// never shared sandboxes.
var partnerStub = builder.AddDotnetProject(
    "partner-stub", "../tools/PartnerStub/PartnerStub.csproj");

// Migrations run once and exit; the API waits for success.
var migrations = builder.AddDotnetProject(
        "tracking-migrations", "../src/Tracking.Migrations/Tracking.Migrations.csproj")
    .WithReference(trackingDb)
    .WaitFor(trackingDb);

var trackingApi = builder.AddDotnetProject(
        "tracking-api", "../src/Tracking.Api/Tracking.Api.csproj")
    .WithReference(trackingDb)
    .WithReference(cache)
    .WaitFor(cache)
    .WaitForCompletion(migrations)
    .WithReplicas(2)
    .WithExternalHttpEndpoints();

builder.AddDotnetProject(
        "scan-ingest-worker", "../src/ScanIngest.Worker/ScanIngest.Worker.csproj")
    .WithReference(bus)
    .WithReference(trackingDb)
    .WaitFor(bus)
    .WaitFor(trackingApi);          // the old wiki step 31, now code

var carrierGateway = builder.AddDotnetProject(
        "carrier-gateway", "../src/Carrier.Gateway/Carrier.Gateway.csproj")
    .WithReference(partnerStub);

builder.AddDotnetProject(
        "booking-api", "../src/Booking.Api/Booking.Api.csproj")
    .WithReference(parcelsDb)
    .WithReference(bus)
    .WithReference(carrierGateway)
    .WaitFor(bus);

var retailerConfig = builder.AddDotnetProject(
        "retailer-config-api", "../src/RetailerConfig.Api/RetailerConfig.Api.csproj")
    .WithReference(retailerConfigDb)
    .WaitFor(retailerConfigDb);

// The label-printing Functions app.
// Shape only: check the current docs for AddAzureFunctionsProject
// under the Aspire 17 project model.
builder.AddAzureFunctionsProject<Projects.LabelPrint>("label-print")
    .WithReference(bus)
    .WithReference(labels)
    .WaitFor(bus);

// webhook-dispatcher is still on .NET 8: wired through the config keys
// it already reads (see "Azure and code implementation", section 2).
builder.AddDotnetProject(
        "webhook-dispatcher", "../src/Webhook.Dispatcher/Webhook.Dispatcher.csproj")
    .WithEnvironment("Webhooks__BusConnection", bus)
    .WithEnvironment("Webhooks__RetailerConfigUrl", retailerConfig.GetEndpoint("https"))
    .WithEnvironment("Webhooks__PartnerUrl", partnerStub.GetEndpoint("http"))
    .WaitFor(bus);

builder.Build().Run();
```

Notes for reviewers:

- The SQL Server and the Service Bus emulator's SQL Server are separate in this version. Once everyone is on Aspire 17, pass the `sql` container to the emulator's `WithSqlServer` to save memory.
- `WithReplicas(2)` on the tracking API catches in-memory state bugs on day one, at the cost of one more process.
- `partner-stub` replays recorded carrier and retailer responses, including a slow mode used in [Ch 5](#net-http-resilience) to rehearse the carrier slowdown through `carrier-gateway`.
- `label-print` is the one non-ASP.NET Core resource; the Functions hosting integration's API under the new project model is the line to check first when you upgrade.
- Shared libraries such as `ParcelPath.Common` aren't resources. Only things that run appear in the AppHost.

### Template 2: the packaged service defaults

`ParcelPath.ServiceDefaults` is an internal NuGet package built from the Aspire template, with three deliberate changes: probes work in every environment on paths the ingress doesn't route, resilience can be switched off per service, and Azure Monitor export is added in one place.

```csharp
namespace Microsoft.Extensions.Hosting;

public static class ParcelPathServiceDefaults
{
    public static TBuilder AddServiceDefaults<TBuilder>(
        this TBuilder builder,
        Action<ServiceDefaultsOptions>? configure = null)
        where TBuilder : IHostApplicationBuilder
    {
        var options = new ServiceDefaultsOptions();
        configure?.Invoke(options);

        builder.ConfigureOpenTelemetry();   // template code, with the
                                            // trace filter moved to /healthz
        builder.Services.AddHealthChecks()
            .AddCheck("self", () => HealthCheckResult.Healthy(), ["live"]);

        builder.Services.AddServiceDiscovery();
        builder.Services.ConfigureHttpClientDefaults(http =>
        {
            http.AddServiceDiscovery();
            if (options.UseStandardResilience)
            {
                http.AddStandardResilienceHandler();
            }
        });
        return builder;
    }

    public static WebApplication MapDefaultEndpoints(this WebApplication app)
    {
        // Always mapped: Container Apps probes need them in every environment.
        // Liveness checks only the process; readiness checks dependencies.
        app.MapHealthChecks("/healthz/live",
            new() { Predicate = r => r.Tags.Contains("live") });
        app.MapHealthChecks("/healthz/ready",
            new() { Predicate = r => r.Tags.Contains("ready") });
        return app;
    }
}

public sealed class ServiceDefaultsOptions
{
    // Services with their own resilience pipelines set this to false.
    public bool UseStandardResilience { get; set; } = true;
}
```

Inside `ConfigureOpenTelemetry`, the package adds Azure Monitor export only when a connection string is configured, so local runs export OTLP to the dashboard and deployed runs export to Azure Monitor (or to the Collector). The health paths aren't routed by the public ingress, and the health responses carry no detail; [Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness) covers why readiness and liveness must check different things.

### Template 3: the one-page README that replaced the wiki

```text
ParcelPath tracking slice: run it locally
-----------------------------------------
Needs: .NET 10 SDK, Docker or Podman, Aspire CLI 17

1. Install the CLI (pinned):
   dotnet tool install -g Aspire.Cli --version 17.0.1
2. Check your machine:
   aspire doctor
3. Run the slice:
   cd hosts/Tracking.AppHost
   aspire run
4. Open the dashboard link the CLI prints.
5. Try a lookup:
   GET {tracking-api}/parcels/PP-DEMO-0001

No keys, no shared queues, no Teams messages.
Problems: #platform-help, not the wiki.
```

### Template 4: the adoption plan for 40 services

Adopting Aspire in an existing 40-service estate is mostly a sequencing problem. ParcelPath ranked services by two things: how painful they are to run locally today, and how risky any change to them is during peak.

```mermaid
quadrantChart
  title Which services join an AppHost first
  x-axis Low local setup pain --> High local setup pain
  y-axis Low change risk --> High change risk
  quadrant-1 AppHost now, service code after peak
  quadrant-2 Leave until after peak
  quadrant-3 Low value, do last
  quadrant-4 Start here
  scan ingest worker: [0.85, 0.35]
  booking api: [0.7, 0.3]
  label print: [0.8, 0.25]
  tracking api: [0.9, 0.85]
  webhook dispatcher: [0.6, 0.7]
  carrier gateway: [0.45, 0.75]
  retailer config api: [0.25, 0.2]
  App Service apps: [0.3, 0.6]
```

*High pain and low risk first; the tracking API joins the AppHost now, but its code doesn't change until January.*

> **Boundary check:** the quadrant is a judgement made in one meeting, not a measurement. Revisit it after each phase; a service's "change risk" drops sharply once it has slice tests and a rehearsed rollback.

| Phase | When | What changes | Production impact |
|---|---|---|---|
| 0. Tracking-slice AppHost | Week of 8 December | New AppHost project, stubs, README; resource names match existing config keys | None: no service code changes |
| 1. Slice tests in CI | Week of 8 December | `Aspire.Hosting.Testing` project for the tracking slice, run on pull requests | None |
| 2. Peak freeze | 15 December to early January | Only fixes to the AppHost and stubs | None |
| 3. `ParcelPath.ServiceDefaults` | January | Package published; services adopt it one at a time, after their .NET 10 upgrade | Telemetry and probes change, deployed through normal pipelines |
| 4. More slices | January to March | Booking, labels, retailer integrations AppHosts; a shared `ParcelPath.Hosting` library of extension methods | None |
| 5. Client integrations | As services are touched | Replace hand-rolled client registration where it adds health checks and telemetry | Per service, through normal pipelines |
| 6. Review environments | February | `aspire deploy` per pull request into a non-production subscription | None to production |
| 7. Production decision | After a quarter | Decide whether Aspire publish output feeds the platform Bicep for new services | Platform team's decision |

The shared `ParcelPath.Hosting` library holds extension methods such as `AddParcelPathSql()` and `AddParcelPathBus()`, so every slice's AppHost configures SQL Server, Redis and the emulator the same way. That's the same "golden path" idea taught in [How would you set up a platform team and golden paths for 40+ engineers?](#services-interview-principal/h-q50-how-would-you-set-up-a-platform-team-and-golden-paths-for-40-engineers).

### Commands

```bash
# Install and check
dotnet tool install -g Aspire.Cli --version 17.0.1
aspire --version
aspire doctor

# Add Aspire to an existing repository (scaffolds an AppHost)
aspire init

# Add a hosting integration to the AppHost
aspire add azure-servicebus

# Inner loop
aspire run                         # foreground, prints the dashboard URL
aspire start                       # background
aspire ps                          # running AppHosts and dashboard URLs
aspire wait tracking-api           # block until healthy (shape only)
aspire logs                        # stream logs
aspire describe --format mermaid   # resource graph as Mermaid
aspire stop

# Secrets for parameters
aspire secret set carrier-api-key  # prompts for the value (shape only)

# Updates
aspire update --self               # the CLI
aspire update                      # the Aspire packages in this repo

# Deployment (Preview in the current CLI reference)
aspire publish --environment Staging
aspire deploy --environment Review
aspire destroy --environment Review
```

> **Try this yourself:** In any multi-service .NET solution you have, run `aspire init`, add two services with `AddDotnetProject`, add Redis with `RunAsContainer`, and run `aspire describe --format mermaid`. Compare the graph with the architecture diagram in your team's wiki. Every difference is either a wiki error or a missing line in the AppHost.

## Azure and code implementation

### 1. A service using client integrations

Once the booking API is on .NET 10 (January), its `Program.cs` uses the shared defaults and client integrations. Names match the AppHost resources.

```csharp
var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();

// Registers BookingDb with pooling, a health check, tracing and retries,
// reading ConnectionStrings:ParcelsDb.
builder.AddSqlServerDbContext<BookingDb>("ParcelsDb");

// Registers ServiceBusClient from ConnectionStrings:ServiceBus.
builder.AddAzureServiceBusClient("ServiceBus");

// Logical name resolved by service discovery.
builder.Services.AddHttpClient<CarrierClient>(c =>
    c.BaseAddress = new("https+http://carrier-gateway"));

var app = builder.Build();

app.MapDefaultEndpoints();
app.MapPost("/bookings", BookingEndpoints.CreateAsync);

app.Run();
```

In Azure, the connection string for Service Bus is a namespace endpoint with no key, and the client integration authenticates with the app's managed identity. Locally it's the emulator's connection string. The service code is the same in both. The credential side, including why `DefaultAzureCredential` needs care in production, is in [DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential) and [Ch 6](#net-azure-sdk-identity).

> **Watch out!** Client integrations add their own retries and health checks. If the EF Core client integration retries and your code also wraps `SaveChangesAsync` in a retry loop, you've built the double-retry problem again, this time against SQL. Check each integration's settings; [Ch 4](#net-efcore) covers EF Core's execution strategy.

### 2. Running a .NET 8 service under the AppHost without changing it

Eleven services are still on .NET 8 and can't take Aspire 17 packages. They don't need to. The AppHost launches their projects and injects configuration under the keys they already read:

```csharp
// webhook-dispatcher reads Webhooks:BusConnection, Webhooks:RetailerConfigUrl
// and Webhooks:PartnerUrl. Map to those keys; change nothing in it.
// Shape only: check the current docs for WithEnvironment overloads.
builder.AddDotnetProject(
        "webhook-dispatcher", "../src/Webhook.Dispatcher/Webhook.Dispatcher.csproj")
    .WithEnvironment("Webhooks__BusConnection", bus)
    .WithEnvironment("Webhooks__RetailerConfigUrl", retailerConfig.GetEndpoint("https"))
    .WithEnvironment("Webhooks__PartnerUrl", partnerStub.GetEndpoint("http"))
    .WaitFor(bus);
```

It won't send telemetry to the dashboard unless it already exports OTLP. Setting `OTEL_EXPORTER_OTLP_ENDPOINT` helps only if the service has an OpenTelemetry SDK configured. That's an acceptable gap until its upgrade.

**Edge cases and exceptions:**

- **`WithEnvironment` with a resource passes its connection string**, so `Webhooks__BusConnection` receives the emulator's string locally. If the service builds its own client with a key-based constructor, that's fine locally and must change before it meets a deployed namespace with local auth disabled.
- **A missing key fails late.** If `webhook-dispatcher` reads a fourth key the AppHost doesn't set, it starts, looks healthy and fails on its first webhook. Read the service's options class before writing the mapping, and add a validate-on-start check when it's upgraded.

### 3. A slice test with `Aspire.Hosting.Testing`

```csharp
using Azure.Messaging.ServiceBus;
using Aspire.Hosting.Testing;

public sealed class TrackingSliceTests
{
    [Fact]
    public async Task Scan_event_appears_in_tracking_lookup()
    {
        var ct = TestContext.Current.CancellationToken; // xUnit v3

        var appHost = await DistributedApplicationTestingBuilder
            .CreateAsync<Projects.ParcelPath_Tracking_AppHost>(ct);
        await using var app = await appHost.BuildAsync(ct);
        await app.StartAsync(ct);

        await app.ResourceNotifications
            .WaitForResourceHealthyAsync("tracking-api", ct)
            .WaitAsync(TimeSpan.FromMinutes(3), ct);

        // Publish to the emulator, exactly as the carrier gateway would.
        var busConnection = await app.GetConnectionStringAsync("ServiceBus", ct);
        await using var client = new ServiceBusClient(busConnection);
        await using var sender = client.CreateSender("parcel-events");
        await sender.SendMessageAsync(new ServiceBusMessage(
            BinaryData.FromObjectAsJson(new
            {
                ParcelId = "PP-TEST-0042",
                Status = "OutForDelivery",
                ScannedAt = DateTimeOffset.UtcNow
            }))
        { Subject = "ParcelScanned" }, ct);

        // The projector is eventually consistent: poll, don't sleep.
        using var http = app.CreateHttpClient("tracking-api");
        var status = await Eventually.ReturnsAsync(async () =>
        {
            var parcel = await http.GetFromJsonAsync<ParcelView>(
                "/parcels/PP-TEST-0042", ct);
            return parcel?.Status;
        }, expected: "OutForDelivery", timeout: TimeSpan.FromSeconds(30), ct);

        Assert.Equal("OutForDelivery", status);
    }
}
```

`Eventually.ReturnsAsync` is a small helper in ParcelPath's test library that polls until a value matches or a timeout passes. The test project references the AppHost project, which is why ParcelPath keeps project-based AppHosts; check the current docs if you want to test a file-based one. Method names such as `WaitForResourceHealthyAsync` have been stable for several releases, but treat the exact signatures as "shape only — check the current docs".

### 4. Slice tests in Azure DevOps

Microsoft-hosted Ubuntu agents have Docker, so the slice tests run on every pull request that touches the tracking slice. Tushar's template pins the CLI version rather than piping an install script into a shell, which keeps the supply chain reviewable ([Secure SDLC and incident response](#sec-devsecops)).

```yaml
# templates/aspire-slice-tests.yml (shape only)
parameters:
  - name: testProject
    type: string

steps:
  - task: UseDotNet@2
    displayName: Use .NET 10 SDK
    inputs:
      packageType: sdk
      version: 10.0.x

  - script: dotnet tool install -g Aspire.Cli --version 17.0.1
    displayName: Install Aspire CLI (pinned)

  - script: >
      dotnet test ${{ parameters.testProject }}
      --configuration Release
      --logger trx
    displayName: Run slice tests
    timeoutInMinutes: 20

  - task: PublishTestResults@2
    condition: always()
    inputs:
      testResultsFormat: VSTest
      testResultsFiles: '**/*.trx'
```

Aspire 17's release notes say C# AppHosts require the Aspire CLI bundle (diagnostic `ASPIRE013`), which is why the CLI is installed even though the tests run through `dotnet test`. Check the current docs for exactly what a test run needs. The full pipeline structure, environments and approvals are in [Ch 9](#net-azure-devops).

### 5. Review environments with `aspire deploy` into an existing Container Apps environment

For per-pull-request review environments, the AppHost adds a Container Apps compute environment that points at an environment Tushar's Bicep already created in the non-production subscription:

```csharp
// Only in the review publish path; local runs are unaffected.
// Shape only: check the current docs for AsExisting's parameters.
var envName = builder.AddParameter("review-aca-env");
var envRg = builder.AddParameter("review-resource-group");

builder.AddAzureContainerAppEnvironment("review")
    .AsExisting(envName, envRg);

trackingApi.PublishAsAzureContainerApp((infra, app) =>
{
    app.Template.Scale.MinReplicas = 0;
    app.Template.Scale.MaxReplicas = 2;
});
```

The pipeline signs in through a workload identity federation service connection (Azure CLI task), sets the subscription and location for unattended runs, and runs `aspire deploy --environment Review`; a cleanup stage runs `aspire destroy` when the pull request closes. The review subscription has its own budget and policy, so a mistake in an AppHost can't touch production.

### 6. Standalone dashboard for the App Service apps

The two older App Service apps aren't in any AppHost yet. To debug them locally, developers run the standalone dashboard (from the dashboard section) and point the apps at it:

```bash
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317
export OTEL_SERVICE_NAME="$APP_NAME"    # the App Service app's name
dotnet run --project "src/$APP_PROJECT"
```

That works because both apps already use the OpenTelemetry SDK through the Azure Monitor distro, which also exports OTLP when configured. Without an SDK, the environment variables do nothing.

### Production checklist

- [ ] One AppHost per domain slice; no AppHost tries to run all 40 services.
- [ ] Resource names match the configuration keys services already read, or are mapped explicitly.
- [ ] Every Azure resource in a local run uses `RunAsContainer` or `RunAsEmulator`, or deliberately provisions into a dev subscription.
- [ ] Third parties are stubs or parameters, never shared sandboxes or pasted keys.
- [ ] `ParcelPath.ServiceDefaults` is a versioned package; no copied `Extensions.cs`.
- [ ] Health endpoints are mapped in every environment on internal paths, with liveness and readiness checking different things.
- [ ] Standard resilience is off for services with their own pipelines; no double retries.
- [ ] Only one OpenTelemetry setup per process; Azure Monitor export added inside the shared defaults.
- [ ] Slice tests run on pull requests with a pinned CLI and a timeout.
- [ ] `aspire deploy` targets only non-production subscriptions until the production decision is made.
- [ ] An owner and a calendar reminder for Aspire upgrades, since only the latest release is supported.
- [ ] Breaking changes read before every major upgrade (Aspire 17's included the AKS tier default and obsolete APIs).

## War stories

> **War story:** *The three-day laptop.* ParcelPath's own week one. A 40-step wiki page, seven terminals, a schema two migrations behind and a shared dev queue that turned a new laptop into a competing consumer, losing 300 of Yatin's test messages. The developer did nothing wrong; the system had no executable description of itself. **Lesson:** if your system's wiring lives in prose, every laptop is a different environment. Put it in an AppHost and give every developer their own broker.

> **War story:** *The probes that only worked on laptops.* A team adopted the Aspire template's service defaults across a dozen services and pointed their Container Apps health probes at `/health`. It worked in every local run and every Development deployment. In Production, `MapDefaultEndpoints` mapped nothing, the probes got 404, and the first rollout's new revision never became healthy. Because the old revision kept serving, nobody noticed for a day, until a hotfix couldn't ship. **Lesson:** read what the template does in each environment. Map probe endpoints deliberately, on internal paths, in every environment.

> **War story:** *The AppHost that bought a cache.* A developer added `AddAzureManagedRedis("cache")` to an AppHost and forgot `RunAsContainer()`. Their machine had local Azure provisioning configured for another experiment, so the next `aspire run` created a real Azure Managed Redis in a shared development subscription. The same thing happened on two colleagues' machines after they pulled. **Lesson:** Azure resources in an AppHost are real unless you say otherwise. Code review for AppHosts should look for `RunAsContainer` and `RunAsEmulator` the way it looks for missing `await`. Keep local provisioning in a sandbox subscription with a budget alert.

> **War story:** *Retries times retries.* A service already had a carefully tuned retry and circuit-breaker pipeline for a partner API. Adopting service defaults added the standard resilience handler to every `HttpClient`, so each logical call could become several attempts, each with its own inner retries. When the partner slowed down, the service multiplied its load at exactly the wrong moment. **Lesson:** resilience defaults are defaults, not additions. One pipeline per client; turn the default off where a tuned one exists.

## Interview corner

**Q1. What is Aspire, and what problem does it solve?**

Aspire is Microsoft's code-first toolkit for distributed applications. You describe services and their dependencies in an AppHost (C#, TypeScript or Go), and Aspire runs it locally, with containers or emulators for infrastructure, injected configuration, health-gated start-up order and a dashboard with logs, traces and metrics. It also gives you shared service defaults, integrations with sensible client defaults, a testing package that starts the real AppHost, and publish and deploy commands for Container Apps, App Service, Kubernetes, AKS and Docker Compose. The core problem it solves is that most systems' wiring lives in wikis and people's heads; Aspire makes it executable, reviewable code. As of December 2026 it's Aspire 17, the ".NET" prefix has gone, and only the latest release is supported.

**Q2. Is Aspire a production orchestrator? How does it relate to Container Apps or Kubernetes?**

No. Locally, Aspire's orchestrator starts and watches processes and containers for development and tests. In production, the platform (Container Apps, App Service, Kubernetes) runs, restarts, scales and routes traffic, and the AppHost doesn't run at all. Aspire's role in production is to describe what to deploy: `aspire publish` writes Compose, Helm or Bicep artefacts, and `aspire deploy` provisions and applies them. Your services carry only ordinary libraries from it (OpenTelemetry, resilience, SDK clients), so they have no runtime dependency on Aspire.

**Q3. You're the principal at a company with 40 services. How would you adopt Aspire?**

Sequence it by pain and risk. First, one AppHost per domain slice, with resource names that match the configuration keys services already read, so no service code changes; stubs for third parties; a one-page README. Second, closed-box slice tests with `Aspire.Hosting.Testing` in CI. Third, package the service defaults as an internal NuGet package with deliberate probe, resilience and telemetry settings, and adopt it service by service through normal pipelines, after each service is on .NET 10. Fourth, client integrations as services are touched. Last, deployment: `aspire deploy` for review environments in a non-production subscription; for production, keep the platform team's IaC and pipeline as the single source of truth unless you're ready to make Aspire that source. Throughout, a platform owner keeps Aspire current, because only the latest release is supported.

**Q4. What do service defaults give you, and what would you change before production?**

The template adds OpenTelemetry (logs, traces, metrics, OTLP export, health checks filtered from traces), health checks with `/health` and `/alive`, service discovery for every `HttpClient`, and the standard resilience handler for every `HttpClient`. Before production I'd change three things: map health endpoints in every environment on internal paths, because the template maps them only in Development; make standard resilience opt-out per service so it never stacks on an existing pipeline; and add Azure Monitor export inside the defaults so there's one OpenTelemetry setup per process. Then I'd ship it as a versioned package instead of copied source.

**Q5. How would you deploy an Aspire app to Azure Container Apps today, and where does azd fit?**

Add the Container Apps hosting integration, call `AddAzureContainerAppEnvironment`, sign in with the Azure CLI and run `aspire deploy`. It provisions the environment, a registry, a user-assigned managed identity and a container app per compute resource, builds and pushes images, and includes the dashboard; `AsExisting` targets an environment someone else owns, and `PublishAsAzureContainerApp` customises each app. azd still works for existing workflows, but Aspire's docs no longer recommend it as the default: it consumes the legacy deployment manifest, which is deprecated. When moving from azd, `WithAzdResourceNaming()` avoids duplicate resources. I'd also note the deploy commands are still marked Preview in the CLI reference, so in a regulated estate I'd start with non-production environments.

> **Mini-challenge:** An early version of the tracking-slice AppHost worked on every laptop. In the first review environment on Container Apps, `booking-api` failed every booking with a name-resolution error for `https+http://carrier-gateway`. Both services were in the AppHost with `AddDotnetProject`. The developers who wrote the slice had, months earlier, put a `services__carrier-gateway__https__0` entry in their `appsettings.Development.json` from the old wiki. What's the most likely cause, and what's the fix?
>
> <details><summary>Answer</summary>
>
> The AppHost never called `.WithReference(carrierGateway)` on `booking-api`, so Aspire never injected the discovery configuration for it. Locally the stale entry in `appsettings.Development.json` hid the gap; in the review environment there was no such file, so the logical name resolved to nothing. Fix the AppHost, not the service: add the reference, delete the local override so laptops behave like deployments, and add a slice test that books a parcel through `booking-api`, so the wiring is tested rather than assumed.
>
> </details>

## Check your understanding

1. **What are the three jobs Aspire does, and which of them happens in production?**

<details><summary>Answer</summary>

It describes the system (the AppHost), runs it locally for development and tests (the orchestrator), and translates the description for other targets (publish and deploy). None of them runs in production: the platform runs the containers, and the AppHost doesn't start at all.

</details>

2. **A service reads `ConnectionStrings:TrackingDb`. The AppHost resource is named `tracking`. What happens, and what are your two fixes?**

<details><summary>Answer</summary>

The service starts and fails on its first query, because the injected key is `ConnectionStrings:tracking`. Either rename the resource to `TrackingDb` (ParcelPath's choice, so no service code changes) or map the value explicitly with `WithEnvironment`.

</details>

3. **Your AppHost uses `AddAzureManagedRedis("Cache").RunAsContainer()`. What does `aspire deploy` create for it?**

<details><summary>Answer</summary>

A real Azure Managed Redis. `RunAsContainer` only changes local runs; in deploy mode the resource is provisioned in Azure, with Entra ID authentication by default.

</details>

4. **Container Apps probes return 404 in Production but work in Development. Which line of the service defaults template would you look at first?**

<details><summary>Answer</summary>

`MapDefaultEndpoints`, which maps the health endpoints only when `app.Environment.IsDevelopment()` is true. Map probe endpoints deliberately in every environment, on internal paths, as `ParcelPath.ServiceDefaults` does.

</details>

5. **You need to test that `booking-api` really reaches `carrier-gateway` through the AppHost's wiring. Slice test or `WebApplicationFactory`?**

<details><summary>Answer</summary>

A slice test with `Aspire.Hosting.Testing`. The bug lives in the wiring between processes, which `WebApplicationFactory` (one service, in-process) never sees. Use `WebApplicationFactory` when you need to replace a DI registration inside one service.

</details>

6. **A platform team owns Bicep and approval-gated pipelines for production. Do you deploy production with `aspire deploy`?**

<details><summary>Answer</summary>

Not while the platform's pipeline is the source of truth. Two ways to change production means two truths and a hotfix path nobody rehearsed. Feed `aspire publish` output into the platform's modules for new services, and use `aspire deploy` for dev and review environments.

</details>

## Key takeaways

1. **Aspire turns your system's wiring into code.** The AppHost replaces wiki prose with a reviewed, runnable application model.
2. **It's "Aspire" now, version 17**, .NET 10 minimum for its own packages, and only the latest release is supported: give upgrades an owner.
3. **The AppHost describes; the local orchestrator runs; the dashboard shows.** None of them is a production orchestrator.
4. **Every developer gets their own infrastructure**: SQL Server and Redis containers, the Service Bus emulator, stubs for third parties. No shared dev queues.
5. **Integrations have two halves.** Hosting in the AppHost, client in the service; adopt them independently.
6. **Service defaults are a template you own.** Package them, map probes in every environment and never stack retries.
7. **Slice tests start the same AppHost** with `Aspire.Hosting.Testing`; they're closed-box, slower and worth a few per slice.
8. **`aspire deploy` is the default deployment path now, not azd**, and it's still marked Preview. Use it freely for dev and review; for production, keep one source of truth.
9. **Adopt by slice, by pain and by risk.** Two weeks before peak, ParcelPath changed no production code and still cut onboarding from three days to about 25 minutes.

## Sources

- Aspire: [What's new in Aspire 17](https://aspire.dev/whats-new/aspire-17/), [What's new in Aspire 13.6](https://aspire.dev/whats-new/aspire-13-6/) and [Support policy](https://aspire.dev/support/)
- Aspire blog: [Aspire 17 is ready for primetime](https://devblogs.microsoft.com/aspire/whats-new-aspire-17/) and [Aspire 13](https://devblogs.microsoft.com/aspire/aspire13/)
- GitHub: [microsoft/aspire releases](https://github.com/microsoft/aspire/releases)
- Aspire: [What is the AppHost?](https://aspire.dev/get-started/app-host/), [Install the Aspire CLI](https://aspire.dev/get-started/install-cli/) and [CLI reference](https://aspire.dev/reference/cli/overview/)
- Aspire: [C# service defaults](https://aspire.dev/get-started/csharp-service-defaults/) and [Service discovery](https://aspire.dev/fundamentals/service-discovery/)
- Aspire: [Azure Service Bus hosting integration](https://aspire.dev/integrations/cloud/azure/azure-service-bus/azure-service-bus-host/), [Azure SQL Database hosting integration](https://aspire.dev/integrations/cloud/azure/azure-sql-database/azure-sql-database-host/), [Azure Cache for Redis and Azure Managed Redis hosting integration](https://aspire.dev/integrations/cloud/azure/azure-cache-redis/azure-cache-redis-host/) and [Azure App Configuration integration](https://aspire.dev/integrations/cloud/azure/azure-app-configuration)
- Aspire: [Standalone dashboard](https://aspire.dev/dashboard/standalone/)
- Aspire: [Testing overview](https://aspire.dev/testing/overview/)
- Aspire: [Deploy with Aspire](https://aspire.dev/deployment/deploy-with-aspire/), [Deploy to Azure Container Apps](https://aspire.dev/deployment/azure/container-apps/) and [Use existing azd workflows](https://aspire.dev/deployment/azure/azure-developer-cli/)
- Microsoft Learn: [Aspire dashboard in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/aspire-dashboard)
- Microsoft Learn: [Azure App Configuration emulator overview](https://learn.microsoft.com/azure/azure-app-configuration/emulator-overview)
- .NET: [.NET and .NET Core support policy](https://dotnet.microsoft.com/platform/support/policy/dotnet-core)
