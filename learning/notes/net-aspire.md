---
title: Ch 8 · Aspire for local development and deployment
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath replaced a 40-step wiki page and a three-day laptop setup with one command. Covers what Aspire is in December 2026 (version 17, no longer ".NET Aspire"), the AppHost and its resource model, what happens when you type aspire run, service discovery and configuration injection, service defaults and their production traps, hosting and client integrations for SQL Server, Azure Managed Redis, the Service Bus emulator and other Azure resources, the dashboard on a laptop and on its own, closed-box tests with Aspire.Hosting.Testing, aspire publish and aspire deploy to Container Apps (and why azd is no longer the default), what Aspire is not, and a step-by-step adoption plan for 40 services two weeks before peak.
---

Day one: a new laptop, hot coffee and a wiki page with 40 steps. Day two: everything builds, and nothing runs. Day three: the first parcel on the screen, and a message in the team channel that nobody wants to get. After this page, you can describe a system of many services in code, start it with one command, and say where Aspire must stop.

## Learning objectives

After reading this page, you'll be able to:

- Explain what the AppHost, the dashboard and service defaults do
- Explain the two halves of an integration
- Compare local running and testing with production hosting
- Plan how to adopt Aspire one slice at a time

## In short

**Aspire** is Microsoft's toolkit, driven by code, for running, testing and describing a distributed application (one made of many services). You write one small program, the **AppHost**. It lists your services, databases, caches and brokers (message queues), and says how they connect. Then one command, `aspire run`, starts everything on your laptop:

- containers for the infrastructure;
- processes for your services;
- connection strings and URLs, given to each service for you;
- a **dashboard** that shows every log, trace and measurement.

Think of it as a recipe card for your whole system. Today, ParcelPath's recipe is in a 40-step wiki page and in the heads of three people. Aspire turns it into code. Code can be reviewed, versioned and run by a machine.

What it is, in December 2026:

1. **The name.** It started as ".NET Aspire" (first full release as version 8, in 2024). Since Aspire 13 (November 2025), Microsoft calls it just **Aspire**, with its docs at aspire.dev. Older blogs and Microsoft Learn pages still say ".NET Aspire".
2. **The version.** **Aspire 17.0** was announced on 17 November 2026 (the GitHub release is dated 18 November). **17.0.2** came out on 16 December 2026. The 13.x versions ran from November 2025 to 13.6.5 in November 2026. The numbers 14 to 16 were skipped.
3. **Support.** Only the latest release is supported, until the next major or minor release comes out. There is no LTS (long-term support). Plan to update every few months.
4. **.NET 10 is the minimum.** Aspire 17's C# AppHosts and Aspire library packages need .NET 10. Services that do not use Aspire packages can still target older .NET. (.NET 11 came out on 10 November 2026 as an STS, short-term support, release. Aspire 17 runs on .NET 10 or later, and ParcelPath keeps its AppHosts on .NET 10 LTS.)
5. **The AppHost** can be written in C# (a project or a single file), TypeScript, or Go (preview). In Aspire 17, C# AppHosts add .NET projects by their path with `AddDotnetProject`. The older `AddProject<T>` and the `Aspire.AppHost.Sdk` project SDK are obsolete (replaced) but still work.
6. **Service defaults** give each .NET service the same things in one call. These are OpenTelemetry (standard logs, traces and measurements) and health checks. They are also HTTP resilience and service discovery (finding other services by name).
7. **Integrations** have two halves. A **hosting** integration lives in the AppHost (it starts a SQL Server container, or a fake local Service Bus). A **client** integration lives in the service (it registers the client with health checks and telemetry).
8. **The dashboard** shows resources, console and structured logs, traces and measurements. It can also run alone as a container, for any app that sends OTLP (the OpenTelemetry format).
9. **Testing.** `Aspire.Hosting.Testing` starts the whole AppHost inside a test. These are closed-box tests (they only use the system from outside).
10. **Deployment.** `aspire publish` writes output files (Docker Compose files, Helm charts, Bicep). `aspire deploy` creates the resources and deploys to a **compute environment** (a place to run containers): Azure Container Apps, Azure App Service, AKS, Kubernetes or Docker Compose. The **Azure Developer CLI (azd)** still works for existing setups, but it is **no longer the recommended default**.

What Aspire is **not**: it is not a production orchestrator (a system that keeps services running). On your laptop, Aspire starts and watches your processes. In production, Container Apps or Kubernetes do that, and the AppHost does not run at all.

ParcelPath's result after this chapter: the next new hire, due in January, goes from `git clone` to a traced tracking lookup in about **25 minutes**. That figure is illustrative, and the time is mostly downloading container images. There is no shared dev broker, no secrets on the wiki, and no production code changes before peak.

## Words you need

| Word | Simple meaning |
|---|---|
| AppHost | A small program that describes your whole system |
| Resource | One thing in that system: a service, database, cache or queue |
| Orchestrator | The part that starts and watches everything |
| Container | A packaged program that runs the same on any machine |
| Broker | A server that passes messages between programs |
| Emulator | A local fake of a cloud service |
| Connection string | Text that says where a service is and how to sign in |
| Service discovery | Finding another service by its name, not a fixed URL |
| Telemetry | Logs, traces and measurements from running code |
| Dashboard | A web page that shows everything that is running |
| Integration | A ready-made package that connects Aspire to a product |
| Publish and deploy | Write the deployment files, then put them into the cloud |
| Secret | A password or key that must stay private |

## The three-day laptop

This story shows why setup took three days. The steps lived in a wiki and in people's heads.

### Tuesday 1 December, 09:30: forty steps

The coffee was still too hot to drink when Neha turned her laptop towards you. On the screen was a wiki page with a very long scroll bar and a banner: "Last verified: unknown". "Most of it works," she said. "Steps 14 and 22 are a bit special. I'll sit with you."

You started at ParcelPath on Tuesday 1 December 2026, two weeks before peak. You wanted to learn the tracking API's code by running it. So you did what every new engineer does. You opened the wiki page **"Running ParcelPath locally"**. It had **40 steps**:

- Install SQL Server Developer edition, "the 2019 one, the 2022 installer breaks step 14".
- Install Redis through WSL (Linux inside Windows), "any 6.x".
- Ask **Manoj** for access to the shared dev Service Bus namespace.
- Copy `appsettings.Development.json` for seven services from a pinned Teams message.
- Set 23 environment variables. Three of them held connection strings with shared keys.
- Run seven services in seven terminals, in a fixed order, because `scan-ingest-worker` crashed if `tracking-api` was not up yet.
- "If ports clash, edit `launchSettings.json`, but don't commit it."

**Neha**, in her first year at ParcelPath, had written about half of the page. She had spent her own first week the same way, and she wrote down everything that had helped her. Nobody else had ever kept it up to date.

Without any plan, this made her the owner of onboarding (getting new people started). She sat with you for most of the morning and said sorry for steps she had not written.

The developer who joined in November had needed **three days** to get a working tracking lookup. The next new hire joins in January. ParcelPath has about 70 engineers, and every one of them had used this page.

### Wednesday to Thursday: the drift

By Wednesday evening you could build everything but run nothing. `tracking-api` started, then failed on its first query. The wiki's SQL script created a database schema two migrations behind `main`. On Thursday morning you got `label-print` running. It immediately started processing messages. That looked like progress until **Deepak** wrote in the team channel:

> "Has anyone got label-print running against dev? My regression run just lost 300 label requests."

Your laptop was a competing consumer (one of several readers that share the messages) on the **shared dev queue**. It took Deepak's test messages. It failed to print labels, because the laptop had no fake printer set up.

So it moved them to the dead-letter queue (the place for failed messages). Deepak's test run failed for reasons unrelated to the code being tested. You had followed the wiki exactly. The wiki had told you to do it.

```mermaid
flowchart LR
  subgraph Laptops["Developer laptops, all different"]
    L1["Laptop A<br/>SQL 2019, Redis 6.0"]
    L2["Laptop B<br/>SQL 2022, Redis 6.2"]
    L3["Your laptop<br/>schema two migrations behind"]
  end
  subgraph Shared["Shared dev environment"]
    SB["Service Bus<br/>sb-parcelpath-dev"]
    QA["Deepak's regression run"]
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

On Friday, **Vikram** asked you to look at onboarding "after peak". You asked for an hour now instead. The same problems were slowing the peak work too. Every engineer who changed `tracking-api` spent the first part of each day getting their laptop working again.

"How many engineers use this page?" Vikram asked. "All 70," Manoj said. Vikram moved the next meeting.

**Sanjay** joined because of step 22. The shared access key for the dev Service Bus namespace had been on the wiki for 14 months. Every contractor with wiki access could read it.

```mermaid
timeline
  title Week one, the three-day laptop
  section Tuesday
    09.30 : You open the 40-step wiki page with Neha
    16.00 : SQL Server and Redis installed, services build
  section Wednesday
    11.00 : tracking-api fails, schema two migrations behind
    17.30 : Seven terminals, two port clashes, still no lookup
  section Thursday
    10.15 : label-print joins the shared dev queue
    10.40 : Deepak loses 300 test label requests
    15.00 : First successful local tracking lookup
  section Friday
    09.00 : Review with Vikram, Manoj, Sanjay and Deepak
    11.00 : Shared dev key rotated, wiki step 22 deleted
```

*Three days to the first working lookup, and one test run lost on the way.*

### What the review found

The findings, written up the same afternoon:

1. **The system was described only in words.** The real list of dependencies says who needs which database, queue and URL, in which order. It existed only in a wiki page and in people's heads. You cannot run, test or compare text like that.
2. **Every laptop was different.** SQL Server and Redis versions, database schema and ports were different on each laptop. "Works on my machine" was literally true.
3. **Shared dev infrastructure made laptops disturb each other.** Several readers sharing one queue is correct behaviour for a broker. It is wrong for 70 engineers and a test team.
4. **Secrets were copied and pasted.** Connection strings with shared keys were in Teams messages and on the wiki.
5. **No telemetry on laptops.** When `tracking-api` failed on Wednesday, the only clue was console output from one of seven terminals.
6. **Integration tests needed the shared environment.** Deepak's team could not run a realistic test of the tracking part without the dev namespace. So their test runs and developers' laptops clashed.

**Kavita**, who owns the tracking API, said it clearly: "We don't have an onboarding problem. We have no executable description of our own system." (Executable means a machine can run it.)

**Manoj** raised the obvious worry: "Two weeks before peak, I don't want anyone touching how 40 services start in production." That shaped the plan more than anything else.

The target you agreed with Vikram:

- **One command** from clone to a working tracking lookup, in under 30 minutes on a standard laptop.
- **No shared dev broker or cache** for local work. Every laptop gets its own SQL Server, Redis and Service Bus emulator.
- **No secrets on the wiki.** Local resources get generated passwords. Anything real comes from user secrets or Entra ID.
- **Telemetry on day one.** Every local run has traces, logs and measurements in one place.
- **The same description of the system in tests.** Deepak's slice tests (tests of one part of the system) start the same AppHost in CI.
- **No production change before 15 December.** The AppHost is a project used only in development. Changes to service code wait until January.

## How it works under the hood

You learn the AppHost first. Then you see what runs, how services find each other, how to test and how to deploy.

> [!NOTE]
> Aspire is not a production orchestrator. In production, Container Apps or Kubernetes keeps services running.

### The mental model: a recipe, a kitchen and a printed menu

**In plain English:** Aspire does three different jobs that people often mix up.

- It **describes** your system (the AppHost).
- It **runs** that description on one machine, for development and tests (the local orchestrator).
- It **translates** the description for somewhere else (publish and deploy).

Keep these three separate, and most confusion about Aspire goes away.

Think of a restaurant kitchen.

- **The recipe card** is the **AppHost**. It is a short program that lists the ingredients (SQL Server, Redis, Service Bus, seven services) and how they fit together. For example: "`tracking-api` needs the tracking database and the cache, and waits for migrations".
- **The kitchen** is the **local orchestrator**. It reads the recipe and does the work. It downloads container images, starts containers, starts processes, chooses ports, gives each service its connection strings, and watches health. Aspire's docs call this part the Developer Control Plane (DCP).
- **The printed menu** is the **publish output**. The same recipe can be printed for another kitchen: a Docker Compose file, a Helm chart, or Bicep for Container Apps. That other kitchen (Docker, Kubernetes, Azure) does the cooking in production. Aspire's kitchen does not go with it.

People get that last point wrong more than any other. That is why this chapter has a "What Aspire is not" section later.

Where the analogy fails: a cook reads a recipe card and fills gaps with common sense. A machine reads the AppHost and does exactly what it says. If a `WaitFor` is missing, the kitchen will not "just know". It becomes a start-up race on every laptop.

Here is what happened to the wiki's manual tasks after the recipe existed:

| Wiki step | Who did it before | Who does it now |
|---|---|---|
| Install SQL Server, "the 2019 one" | You, by hand, most of a morning | The orchestrator downloads a fixed version of the container image |
| Ask Manoj for Service Bus access | Manoj, by Teams message | Nobody: every laptop gets its own emulator |
| Copy `appsettings.Development.json` from Teams | You | The AppHost supplies the settings |
| Start seven terminals in a fixed order | You, from memory | The orchestrator, following `WaitFor` |
| "If ports clash, edit `launchSettings.json`" | You, and then you forget to undo it | The orchestrator chooses the ports |

> **Where this stops:** the kitchen cooks on one machine only. Aspire's orchestrator is built for a developer's laptop and a build machine, not for keeping services running for customers. When you ask "who restarts this at 3 a.m.?", the answer is a platform, not Aspire.

### What Aspire is in December 2026

| Fact | Detail |
|---|---|
| Name | **Aspire** (previously ".NET Aspire"); docs at aspire.dev |
| Current release | **17.0.2** (16 December 2026). 17.0.0 was announced 17 November 2026, and the GitHub release is dated 18 November |
| Previous versions | 13.0 (November 2025) to 13.6.5 (November 2026). 14 to 16 were skipped |
| Support | Latest release only, until the next major or minor. No LTS |
| Runtime | .NET 10 or later for C# AppHosts and Aspire library packages |
| AppHost languages | C# (a project or a single file), TypeScript, Go (preview) |
| Container runtime | An OCI runtime such as Docker or Podman, for local resources |
| CLI install | `dotnet tool install -g Aspire.Cli`, or the install scripts on aspire.dev |

Aspire no longer follows the .NET release schedule. Microsoft describes about one major release a year, minor releases during the year and patch releases between them. For ParcelPath, the AppHost packages, the CLI and any client integrations need an update every couple of months to stay supported.

"So I get a second calendar," Manoj said. "Who pays for that time?"

"Forty services on a version without support cost more," you said. The platform team took the job, so not every team has to do it.

> **Where this stops:** every version number in this table is good for months, not years. These things stay true: only the latest is supported, Aspire's own packages need at least .NET 10, and local resources need a container runtime. Write versions in files (the tool install line, the package references). Never write them in a wiki sentence, which will quietly go out of date like the 40 steps did.

**Special cases:**

- **A `global.json` for the whole repository that fixes an 8.0 SDK** stops the .NET 10 AppHost from building at all. Move it to a 10.0 SDK (a newer SDK still builds `net8.0` projects). Or give the AppHost folder its own `global.json`.
- **Old samples and blog posts** say ".NET Aspire" and use `AddProject<T>`. They still compile, with warnings that the code is obsolete. Do not change them all during a peak freeze. Change one AppHost at a time, after peak.
- **Build machines need the CLI too.** A laptop with Aspire 17 and a build image with an older CLI will disagree about what a C# AppHost needs. Fix the CLI version in the pipeline, as section 4 of the implementation does.

> **Watch out!** Aspire 17 needs .NET 10 for its own packages. ParcelPath still has 11 services on .NET 8, which lost support on 10 November 2026. The AppHost can still start those services, because it only starts their projects. But they cannot use Aspire 17 client integrations until they are upgraded. The upgrade plan is in [Ch 1](#net-modern-dotnet).

### The AppHost: your system as code

**In plain English:** the AppHost is a small program with one job: to describe your system. It says what runs, what each thing needs, and what must be ready first. It has no business logic, and nothing in production calls it.

**The everyday analogy:** a theatre's script notes for the stage manager. They list every actor, object and light change, in order ("curtain, then lights, then the first line"). The stage manager follows them. The actors never read them. Where the analogy fails: a stage manager can change the plan when an actor is late. The AppHost builds its model once, when it starts, and gives it to the orchestrator. If you change the code, you must restart the run.

An AppHost is a small .NET (or TypeScript, or Go) program. In C#, the basic part is three lines:

```csharp
var builder = DistributedApplication.CreateBuilder(args);
// add resources and say how they relate
builder.Build().Run();
```

Everything between those lines adds **resources** to an **application model** (the description of your system). A resource is anything with a start and a stop that Aspire can start, watch or describe:

| Resource kind | Examples | On your laptop it becomes |
|---|---|---|
| .NET project | `AddDotnetProject("tracking-api", "../src/Tracking.Api/Tracking.Api.csproj")` | A process, run with `dotnet` |
| Container | `AddContainer("partner-stub", "wiremock/wiremock")` | A container |
| Executable | `AddExecutable(...)`, `AddViteApp(...)`, Python and Java apps | A process |
| Infrastructure | `AddSqlServer`, `AddRedis`, `AddAzureServiceBus` | A container or emulator |
| Azure resource | `AddAzureManagedRedis`, `AddAzureKeyVault` | A container, emulator or real Azure resource |
| Parameter | `AddParameter("carrier-api-key", secret: true)` | A value from settings or typed when asked |
| Connection string | `AddConnectionString("legacy-db")` | A value you give. Aspire does not run it |

A few methods link resources together:

- **`WithReference(x)`** passes `x`'s connection string or URL to this resource as configuration (settings). This is how the tracking API learns where its database is.
- **`WaitFor(x)`** delays the start until `x` is healthy. **`WaitForCompletion(x)`** waits until a resource that runs once, such as a database migration job, ends successfully.
- **`WithExternalHttpEndpoints()`** marks an address as reachable from outside. This matters when you deploy.
- **`WithLifetime(ContainerLifetime.Persistent)`** keeps a container running between `aspire run` sessions, so SQL Server does not restart every time.
- **`WithDataVolume()`** keeps data in a named volume (container disk storage) when the container restarts.
- **`WithReplicas(n)`** runs several copies of a project on your laptop. This helps you find bugs that appear only with more than one copy.

Here is ParcelPath's tracking slice (the part that handles tracking) as an application model. It has the seven services that a tracking change can affect, plus a migration job and a stub (a fake) for the outside world. The AppHost draws this picture, and the graph view of the dashboard shows it to you:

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

*Twelve resources. Every arrow is a line of reviewed code, not a paragraph on a wiki.*

Neha read the new file and searched for step 22. "Where do I paste the key?"

"You don't," you said. "There's no key any more." Each of the worst steps became one line, or nothing at all:

| Old wiki step | In the AppHost |
|---|---|
| Install SQL Server 2019, not 2022 | `builder.AddAzureSqlServer("sql").RunAsContainer(...)`: one fixed image for everyone |
| Ask Manoj for the dev Service Bus | `builder.AddAzureServiceBus("ServiceBus").RunAsEmulator(...)`: a private broker for each laptop |
| Step 22: paste the shared key | Nothing. The emulator's connection string is supplied |
| Step 31: start `tracking-api` before `scan-ingest-worker` | `.WaitFor(trackingApi)` |
| Run the SQL script from the wiki | `tracking-migrations`, with `.WaitForCompletion(migrations)` on the API |
| Edit `launchSettings.json` when ports clash | Nothing. Ports are chosen for you |

> **Where this stops:** the AppHost describes what to start and how to connect it. It does not describe scale rules, network rules, firewalls or production secrets. It does not make a service correct. If a resource name does not match the setting name that a service reads, the code still compiles and then fails while running.

**Special cases:**

- **`WaitFor` is only as good as the health check behind it.** If the other resource has no health check, "ready" may mean only "the process started". For a .NET service, that can be seconds before it starts listening. Give services that others wait for an HTTP health check in the AppHost (`WithHttpHealthCheck`; check the current docs for its forms).
- **Waits can form a circle.** If A waits for B and B waits for A, both stay waiting and neither starts. Use `WaitFor` only for what is needed at start-up. A call between two running services should cope when the other is down for a short time. That is a job for resilience (retries and timeouts), not for start order.
- **Persistent containers stay after you change branch.** `WithLifetime(ContainerLifetime.Persistent)` plus `WithDataVolume` keep the database between runs, including migrations from yesterday's branch. When a schema looks impossible, delete the volume (`docker volume rm parcelpath-sql`) and let the migration job build it again.
- **`WithReplicas(2)` finds real bugs.** Data cached in memory, files written locally and "the first request warms it up" ideas all appear as "works on every second request". That is the purpose. Do not turn replicas off to hide the problem.

#### Project-based, file-based and the Aspire 17 project model

Aspire 17 changed how C# AppHosts are built. So you will see three styles in blogs and samples:

1. **Project-based, older style.** The AppHost project uses the `Aspire.AppHost.Sdk` project SDK and has a `ProjectReference` to each service. A source generator creates a `Projects` class, and you write `builder.AddProject<Projects.Tracking_Api>("tracking-api")`. Most code written before November 2026 looks like this. In Aspire 17 it is **obsolete but still works** (warning `ASPIRE012` for the SDK).
2. **Project-based, Aspire 17 style.** The AppHost project uses the ordinary `Microsoft.NET.Sdk`. It has clear `PackageReference`s to `Aspire.Hosting.AppHost` and `Aspire.Hosting.Dotnet`, and adds services **by path** with `AddDotnetProject`. There are no `ProjectReference`s. `AddDotnetProject` accepts a `.csproj`, a folder with one `.csproj`, or a single `.cs` file. It works for C#, F# and Visual Basic projects.
3. **File-based.** A single `apphost.cs` file (with an `apphost.run.json`) and no project file. You create it with `aspire init --language csharp --file-based`. It is very good for small systems and demos.

> **Watch out!** Aspire 17's release notes say that `aspire run --watch` does not yet support the new `AddDotnetProject` model. They also say that `aspire update` does not remove the obsolete SDK for you. Change one AppHost, check the warnings, then change the rest. Check the current docs before you change many projects.

ParcelPath uses style 2 for new AppHosts, because tests can refer to project-based AppHosts most simply (more on this in the testing section).

**Special case: a path is only text.** With `ProjectReference`s, renaming a service folder broke the build. With `AddDotnetProject` paths, it breaks when the AppHost starts. A slice test in CI turns that back into a failed pull request.

### What happens when you type `aspire run`

**In plain English:** `aspire run` turns the description into running things, in the right dependency order. It gives you one URL where you can watch them all.

**The everyday analogy:** a stage manager on the first night of a play. They do not act. They give each signal only when the step before it is ready ("house lights down... curtain... go"). Where the analogy fails: a stage manager can see that an actor is missing. The orchestrator knows only what processes, containers and health checks tell it.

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

*The AppHost describes, the orchestrator does the work, and the dashboard shows it.*

Step by step:

1. **The CLI builds and starts the AppHost.** The AppHost is a normal process. It runs your C# (or TypeScript, or Go) to build the application model in memory.
2. **The AppHost gives the model to the orchestrator.** It says what should exist, which ports to use and which resources wait for which.
3. **Containers start.** The orchestrator asks Docker or Podman to download and start images. The first run is slow (image downloads). Later runs are fast, especially with persistent containers.
4. **Health checks pass.** Resources with `WaitFor` stay waiting until their dependencies report healthy. Hosting integrations bring their own health checks (SQL Server accepting connections, Redis answering `PING`).
5. **Projects start with settings supplied.** Each project process gets environment variables for its references. It also gets OpenTelemetry settings that point at the dashboard's OTLP address.
6. **The dashboard opens.** It is protected by a token (a secret code) for the browser. The CLI prints it as a sign-in URL.

Other CLI commands you will use in the same way:

- `aspire start` runs the AppHost in the background and returns;
- `aspire stop` stops it;
- `aspire ps` lists running AppHosts;
- `aspire logs` shows logs as they arrive;
- `aspire wait` waits until a named resource is healthy (useful in scripts);
- `aspire describe --format mermaid` prints the running resources as a Mermaid diagram.

An example: where the January new hire's 25 minutes go, compared with your second run the next morning. The times are illustrative, for a typical laptop on office internet.

| Step | First run, new laptop | Next morning, persistent containers |
|---|---|---|
| Build the AppHost and seven services | 2 to 3 minutes | Under a minute, only changes |
| Download SQL Server, Redis and emulator images | Most of the 25 minutes | Nothing to download |
| Start containers and wait until healthy | About a minute | Already running |
| Run migrations | The whole schema | Only new migrations |
| Start services, open the dashboard | Under a minute | Under a minute |

The lesson in the table: almost all the waiting is image downloads, and it happens once. That is why persistent containers matter more for daily comfort than any other setting.

**Special cases:**

- **Docker or Podman is not running.** Containers fail to start, and services wait for them. `aspire doctor` checks the container runtime. Put it in the README before `aspire run`, as Template 3 does.
- **The company network blocks public registries.** Image downloads fail behind a proxy (a network gateway) that does not allow Docker Hub or the Microsoft registry. Copy the images into an internal Azure Container Registry and point resources at it (`WithImageRegistry`; this shows only the idea, check the current docs).
- **Persistent containers keep running after you stop.** That is their purpose. It also means SQL Server uses memory all week. Stop them when you move to other work.

#### The resource lifecycle

Each resource moves through states that the dashboard and `aspire describe` show. The exact state names differ a little between releases, so treat this as the general shape:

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

*"Running" is not the same as "healthy". Health is a separate signal on a running resource.*

> **Mini-challenge:** To be "extra safe" before a demo, a developer adds `.WaitFor(scanIngest)` to `tracking-api` in the tracking-slice AppHost. Here `scanIngest` is the `scan-ingest-worker` resource. `scan-ingest-worker` already has `.WaitFor(trackingApi)`. They run `aspire run`. What does the dashboard show, and what is the right fix?
>
> <details><summary>Answer</summary>
>
> Both resources stay waiting for ever. Each waits for the other to become healthy, so neither can start. Everything else starts normally, including the containers and the migration job. So it looks like a slow start, not a circle. The graph view shows the circle. Remove the new wait. `WaitFor` means "I cannot start without you", and `tracking-api` can start perfectly well before the worker. If the developer's real worry was that the worker might miss early messages, the broker already keeps them until the worker connects.
>
> </details>

> **Aha!** The step-31 rule, "`scan-ingest-worker` crashes if `tracking-api` isn't up yet", was a start-order rule that lived only in the wiki. In the AppHost it is one call: `.WaitFor(trackingApi)`. Now a machine enforces the rule, a graph shows it and a pull request reviews it.

### Service discovery and configuration injection

**In plain English:** the AppHost gives each service a note that says where its dependencies are today. The service reads that note through normal .NET configuration. So no port or host name is ever written into its code.

**The everyday analogy:** asking the office receptionist for "the finance team" instead of remembering desk numbers. When finance moves to another floor, only the receptionist's list changes. Where the analogy fails: the list is given when each process starts, and it is only as complete as the AppHost that wrote it. A missing `WithReference` means the receptionist has never heard of finance.

The AppHost gives settings to each service as **environment variables**. .NET's configuration system reads them like any other source. Two shapes matter:

- **Connection strings.** `WithReference(trackingDb)` sets `ConnectionStrings__tracking`. A .NET service reads it as `ConnectionStrings:tracking`.
- **Service addresses.** `WithReference(trackingApi)` sets variables such as `services__tracking-api__https__0`. It holds the real URL with the port that Aspire chose.

On the calling side, the **service discovery** library (`Microsoft.Extensions.ServiceDiscovery`) lets you write a logical URL instead of a real one. A logical URL uses the service name:

```csharp
builder.Services.AddHttpClient<TrackingClient>(c =>
    c.BaseAddress = new("https+http://tracking-api"));
```

`https+http://` means "use HTTPS first, and HTTP if there is none". The library looks up `tracking-api` in configuration and puts in the chosen address. A named address uses `https://_admin.tracking-api`.

In a deployed environment, the same logical name is found through what the platform provides: settings written by the deployment, or DNS. On Container Apps, apps in one environment call each other by app name.

On Kubernetes, service discovery can use DNS SRV records for named ports. You can find services in the client or in the platform. For these ideas, and what each Azure platform offers, see [Service discovery: how does Ordering find Catalog?](#services-gateways/h-service-discovery-how-does-ordering-find-catalog). Also see [Service discovery on each Azure platform](#services-gateways/h-service-discovery-on-each-azure-platform).

> **Watch out!** The supplied names are a contract (an agreement both sides must follow). Suppose ParcelPath's existing services read `ConnectionStrings:TrackingDb` and the AppHost resource is called `tracking`. Then the service will not find its database. Either name the resource to match the setting the service already reads, or set it clearly with `WithEnvironment`. ParcelPath chose to match the existing names. So not one line of service code changed before peak.

An example that follows one name from the AppHost to a real request. The port is illustrative.

1. **AppHost:** `booking-api` is declared with `.WithReference(carrierGateway)`.
2. **Process environment:** `booking-api` starts with `services__carrier-gateway__https__0=https://localhost:7443`.
3. **Configuration:** .NET reads the double underscore as a separator, so the value is at `services:carrier-gateway:https:0`.
4. **Code:** `https+http://carrier-gateway` asks for an HTTPS address first and finds one. A call to `/quotes` goes to `https://localhost:7443/quotes`.
5. **Deployed:** the same code runs on Container Apps. There the deployment supplies the address, and the line of code does not change.

> **Where this stops:** service discovery finds an address. It does not prove that the thing at that address is healthy, is the right version or will talk to you. Health checks, resilience and authentication still do those jobs.

**Special cases:**

- **The order of sources decides which value wins.** In the default host builder, environment variables beat `appsettings*.json`. So a supplied value beats an old file. An old file causes trouble only when the AppHost supplies nothing. That is exactly the trap in the mini-challenge in the Interview corner.
- **Upper and lower case do not matter, but the words do.** `ConnectionStrings:trackingdb` finds a resource called `TrackingDb`. A resource called `Tracking` does not match, and the service fails on its first query.
- **`https+http` can hide a missing HTTPS address.** It moves to HTTP without telling you. Where TLS (encryption) between services is required, write `https://`, so a missing address fails clearly.
- **Names you set by hand need `__`, not `:`.** Colons are not allowed in environment variable names on Linux. So `WithEnvironment("Webhooks:BusConnection", ...)` is not the same setting as `Webhooks__BusConnection`.

### Service defaults

**In plain English:** service defaults are one method call that gives every service the same basic kit: telemetry, health endpoints, service discovery and HTTP resilience. You write the kit once, and every service gets it in the same way.

**The everyday analogy:** the welcome pack for a new office worker: badge, laptop setup, fire safety card. Everyone gets the same one on day one, and that is the purpose. Where the analogy fails: a second welcome pack does no harm. A second resilience layer does. It multiplies calls when a dependency is struggling.

A new Aspire solution includes a **ServiceDefaults** project. It is one `Extensions.cs` file. Each .NET service calls it with `builder.AddServiceDefaults()` and `app.MapDefaultEndpoints()`. It is not a package. It is source code that you own. In the current template it does four things:

1. **OpenTelemetry.** Logs, traces and measurements for ASP.NET Core, `HttpClient` and the runtime, sent over OTLP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set. Health check requests are removed from traces.
2. **Health checks.** A `self` check tagged `live`, and addresses at `/health` (all checks) and `/alive` (only live checks).
3. **Service discovery.** `AddServiceDiscovery()` for every `HttpClient`.
4. **HTTP resilience.** `AddStandardResilienceHandler()` for every `HttpClient`, through `ConfigureHttpClientDefaults`.

Its project file refers to `Microsoft.Extensions.Http.Resilience`, `Microsoft.Extensions.ServiceDiscovery`, `OpenTelemetry.Extensions.Hosting`, the OTLP exporter and the ASP.NET Core, HTTP and runtime instrumentation packages. It sets `IsAspireSharedProject` to `true`.

A principal engineer (a very senior engineer) should notice three things:

- **Health addresses exist only in Development.** The template's `MapDefaultEndpoints` checks `app.Environment.IsDevelopment()`. A comment there says that showing health addresses elsewhere "has security implications". That is a sensible default for a template and a trap for production. If your Container Apps probes point at `/health`, they get 404 in production. You must decide on purpose how probes work in each environment ([Health endpoints: three different questions](#arch-resilience/h-health-endpoints-three-different-questions) covers what each probe should check).
- **Resilience is added to every `HttpClient`.** That is good for a new service. An existing service may already wrap calls in its own Polly (a .NET resilience library) pipeline. Then it can get two layers of retries, which can cause a retry storm (a flood of repeated calls). [Ch 5](#net-http-resilience) shows how to set one pipeline for each client.
- **The code is copied, not referenced.** With 40 services, 40 copies of `Extensions.cs` become different within months. ParcelPath turns it into an internal package, `ParcelPath.ServiceDefaults`, with versions, owned by Manoj's platform team. It ships next to the shared `ParcelPath.Common` library, not inside it, so a service can use one without the other.

The OpenTelemetry side follows the same rules as the rest of the Learning Lab:

- one SDK family in each process;
- W3C propagation (the standard way to pass trace IDs);
- send to a Collector or to Azure Monitor.

If a service already uses the Azure Monitor OpenTelemetry Distro (Microsoft's ready-made setup), add the distro inside the shared defaults, not next to them. Never set up a distro next to the Application Insights SDK 3.x.

An example of the second trap, with illustrative numbers. `carrier-gateway` already wraps each carrier call in its own pipeline with 3 attempts. Then service defaults add the standard resilience handler to the same `HttpClient`.

Its retry rule allows several more attempts for each call (check the current docs for its defaults). Say 3 retries, so 4 attempts. On a good day nobody notices.

On the day a carrier becomes slow, one quote becomes up to 3 × 4 = 12 calls to the carrier. This happens exactly when the carrier can least handle them. Turning the default off for that one service (Template 2's `UseStandardResilience = false`) brings it back to 3.

> **Where this stops:** service defaults make the technical setup the same, not the behaviour. They do not choose a timeout for each dependency, do not protect health addresses and do not update themselves. Each service is only as new as the package version it uses.

**Special cases:**

- **Worker services have no web app.** `AddServiceDefaults` works with any host builder, so `scan-ingest-worker` gets telemetry. But `MapDefaultEndpoints` needs a `WebApplication`. A worker on Container Apps needs a TCP probe, a very small health listener, or no HTTP probe at all. Decide which on purpose.
- **Renaming health paths breaks the trace filter.** The template's OpenTelemetry setup removes `/health` and `/alive` from traces by path. If you move probes to `/healthz/live`, every probe request becomes a trace, unless you also update the filter.

> 🔗 **Deep dive:** OpenTelemetry's API and SDK split, passing trace IDs and sampling are taught in [OpenTelemetry end to end](#sre-otel). The Azure Monitor distro choices are in [Getting it into Azure: the distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp).

### Integrations: hosting and client halves

**In plain English:** an integration is a matching pair. One half teaches the AppHost how to run and describe something (SQL Server, Service Bus). The other half teaches your service how to talk to it, with sensible default settings.

**The everyday analogy:** a wall socket and a plug. The builder installs the socket and decides what comes through it. Your machine has the plug and only has to fit. You can connect your own plug to the socket, and you can use a socket that someone else installed. Where the analogy fails: a socket either works or it does not. An emulator behind the hosting half can work almost exactly like the real service. The word "almost" is where surprises come from.

An integration is a pair of NuGet packages. It helps to keep the two halves separate in your mind:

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

*The hosting half knows how to run and deploy the thing. The client half knows how to talk to it.*

- **Hosting integrations** (`Aspire.Hosting.*`) live in the AppHost. They describe a resource, run it locally as a container or emulator, add a health check, and know how to describe it for deployment.
- **Client integrations** (`Aspire.*`, without `Hosting`) live in the service. One call such as `builder.AddAzureServiceBusClient("bus")` registers the SDK client in DI (dependency injection) with sensible defaults, a health check and telemetry. It reads its settings from the supplied connection string.

You can use either half without the other. A service can take a plain connection string and register `ServiceBusClient` itself. That is how ParcelPath runs its .NET 8 services under the AppHost before they are upgraded.

`aspire add <name>` adds a hosting integration to the AppHost, for example `aspire add azure-appcontainers`.

Compare the Service Bus pair on a laptop and in Azure. The last row is the surprise:

| | Laptop (`aspire run`) | Azure (`aspire deploy`) |
|---|---|---|
| The hosting half produces | The emulator plus its SQL Server container | Bicep: a namespace, `disableLocalAuth: true`, a data access role for the app's identity |
| Connection details supplied | The emulator's connection string, with its fixed development key | The namespace address, with no key |
| The client half signs in with | The connection string | The app's managed identity |
| Service code | `builder.AddAzureServiceBusClient("ServiceBus")` | The same line |

> **Where this stops:** an integration gives you a working default, not a production design. The SKU (price level), networking, private endpoints, zone redundancy and data protection come from your platform's IaC (infrastructure written as code). At ParcelPath they still do.

#### The integrations ParcelPath needs

| ParcelPath dependency | Hosting call (AppHost) | How it works locally | Client integration (service) |
|---|---|---|---|
| Azure SQL Database | `AddAzureSqlServer("sql").AddDatabase("tracking")` | `.RunAsContainer()` runs SQL Server in a container | `Aspire.Microsoft.EntityFrameworkCore.SqlServer`, `AddSqlServerDbContext<T>` |
| Azure Managed Redis | `AddAzureManagedRedis("cache")` | `.RunAsContainer()` runs Redis | `Aspire.StackExchange.Redis`, `AddRedisClient`. Check the docs for the Entra ID option |
| Service Bus | `AddAzureServiceBus("bus")` with `AddServiceBusTopic`, `AddServiceBusQueue` | `.RunAsEmulator()` runs the Service Bus emulator plus a SQL Server container | `Aspire.Azure.Messaging.ServiceBus`, `AddAzureServiceBusClient` |
| App Configuration | `AddAzureAppConfiguration("config")` | `.RunAsEmulator()` runs the App Configuration emulator | The Azure App Configuration client integration |
| Blob storage for labels | `AddAzureStorage("storage").AddBlobs("labels")` | `.RunAsEmulator()` runs Azurite | `Aspire.Azure.Storage.Blobs` |
| Key Vault | `AddAzureKeyVault("kv")` | No official emulator: create a real dev vault, or use parameters locally | `Aspire.Azure.Security.KeyVault` |
| Label-printing Functions app | `AddAzureFunctionsProject` (shows only the idea, check the docs for the Aspire 17 project model) | Runs the Functions host locally | Not needed |

Some details worth knowing, all from the current Aspire docs:

- **`AddAzureRedis` is obsolete. Use `AddAzureManagedRedis`.** That suits ParcelPath's move from Azure Cache for Redis to Azure Managed Redis. In Azure the default sign-in is Microsoft Entra ID. `WithAccessKeyAuthentication` changes to keys.
- **The Azure SQL integration deploys with Entra sign-in only.** The generated Bicep allows only Entra sign-in, with a user-assigned managed identity as administrator.
- **The Service Bus integration turns off key sign-in when deployed.** The generated Bicep sets `disableLocalAuth: true` and gives a data access role to the app's managed identity. So the step-22 key problem also disappears in deployed environments.
- **The Service Bus emulator needs SQL Server.** Aspire starts a second SQL Server container for it. Since Aspire 17, you can pass your existing SQL Server resource to `WithSqlServer`, which saves one container on each laptop.
- **Some Azure calls create real resources.** Calling `AddAzureManagedRedis` adds Azure resource creation to the AppHost. Without `RunAsContainer`, a local run will try to create a real Azure Managed Redis in the subscription set up for local creation. That is useful for resources with no emulator (Key Vault, for example), and an unpleasant surprise otherwise.

> **Why a managed identity, and not a key in the settings?** The wiki had 23 environment variables, and three held connection strings with shared keys. Anyone with the pinned message could copy them. With a managed identity, Azure looks after the credential, and nobody can copy it or forget its end date. **I'd change when** the program runs outside Azure, such as on a partner's server. Then I'd use a federated credential. [Duel in detail](#why-identity/h-managed-identity-or-service-principal-with-a-secret)

**Special cases:**

- **`RunAsContainer` and `RunAsEmulator` change only local runs.** In publish and deploy mode, the same lines describe real Azure SQL, Azure Managed Redis and a Service Bus namespace. That is the design. It is also why a review environment for each pull request costs money for each pull request.
- **Emulators have their own limits.** The Service Bus emulator has limits on queues, topics and sizes, and does not support every feature of the real service. Check its current limits page before you trust a test that depends on one feature.
- **Client integrations make choices for you.** Health checks, retries and telemetry are on by default. That is usually right. Sometimes it is a second copy of something your service already does (see the Watch out in section 1 of the implementation).

> **Interview tip:** If asked "what does an Aspire integration give you?", answer in two parts. Hosting gives you local run, health checks and a description for deployment. Client gives you DI registration, a health check, telemetry and resilience defaults. Then say you can adopt each part on its own. That is what makes Aspire practical in an existing system.

#### Resources Aspire doesn't run

Not every dependency belongs in a container on a laptop. ParcelPath's retailer webhooks (messages sent to the retailer's server), the national carrier APIs and the payments provider belong to other companies. The options, from best to worst:

1. **A stub as a resource.** A small WireMock container or a tiny ASP.NET Core project that returns recorded responses. The AppHost starts it like any other resource.
2. **A parameter or connection string.** `AddConnectionString("carrier-sandbox")` or `AddParameter("carrier-api-key", secret: true)`, with the value in user secrets (`aspire secret set`). Aspire asks for missing values.
3. **A shared real service.** Only when each developer has a separate space, such as a test account (sandbox tenant) for each developer.

> **Watch out!** Stubs go out of date. Recorded carrier responses show the carrier as it was on the day you recorded them. Record them again on a schedule. Also run a small contract test against each carrier's sandbox in a nightly pipeline, so the stub is checked against the real service.

### The dashboard

**In plain English:** the dashboard is one web page. It shows every resource in the run, its logs, and the traces and measurements your services send. So you stop searching through seven terminals.

**The everyday analogy:** the monitor next to a hospital bed. It tells the nurse what is happening now, in this room, for this patient. It is not the patient's medical record. The record is kept somewhere else, with rules for how long to keep it, who may see it and a history of changes. For ParcelPath, the record is Azure Monitor. Where the analogy fails: a bed monitor only shows things. The dashboard can restart resources and shows setting values. So treat it more like an admin screen than a display.

The dashboard is where Aspire gives value fastest. It shows:

- **Resources**: every resource, its state, health, addresses and environment variables, with buttons to start, stop and restart. Aspire 17 redesigned this page as a table of resources with a graph of dependencies.
- **Console logs** for each resource, so you do not need seven terminals.
- **Structured logs**, **traces** and **metrics** (measurements) from OpenTelemetry, across all services.

Since Aspire 13.6 the dashboard saves telemetry and run history in SQLite (a small file database). By default, the dashboard started by the AppHost keeps up to ten finished runs for each application. Each kind of data has a size limit.

Aspire's docs warn that this database can contain sensitive values, and it has no separate encryption or access control.

**The dashboard on its own.** The dashboard also comes as a container image that you can run without an AppHost, for any application that sends OTLP. That includes ParcelPath's two App Service apps when you run them locally, or a Python script that calls the tracking API:

```bash
docker run --rm -it -d --name aspire-dashboard \
  -p 18888:18888 -p 4317:18889 -p 4318:18890 \
  mcr.microsoft.com/aspire/dashboard:latest
```

Port 18888 is the web page. 4317 and 4318 on your machine receive OTLP over gRPC and HTTP. The sign-in token for the browser is in the container logs. There is also `aspire dashboard run`, which keeps data between restarts if you ask. In anything shared, fix the image tag instead of using `latest`.

An example: Wednesday again, this time with a dashboard. `tracking-api` fails its first query. You do not search through seven terminals.

You open the failed request in the trace view. The span (one step of the request) for the SQL call is red, and its error says a column does not exist. The log next to it names the last migration applied to the database.

Two clicks, and "my laptop is broken" becomes "the schema is two migrations behind". With the migration job in the AppHost, the error does not happen at all.

**Special cases:**

- **The sign-in URL is a password.** It contains the browser token. If you paste it into Teams to "show someone", you give them your dashboard. Share a screenshot instead.
- **Setting values are visible.** The resource details include environment variables, including connection strings. If you share your screen with the dashboard open, you share your local secrets.
- **The OTLP protocol and port must match.** In the standalone example, gRPC uses 4317 and HTTP uses 4318. A service that sends HTTP to the gRPC port sends nothing, and logs very little about it. Set `OTEL_EXPORTER_OTLP_PROTOCOL` to match the port.
- **Stored data has a limit.** A long load test on a laptop loses its early telemetry. Use Azure Monitor or the Collector for anything you must keep.

The dashboard is made for development and short-term problem finding, not for keeping production data. ParcelPath's production telemetry goes to Azure Monitor, as it does today. When you `aspire deploy` to Container Apps, the deployment includes a dashboard in the environment by default.

Container Apps also has its own Aspire dashboard option for the whole environment (check its current status in the Container Apps docs). Treat both as debugging help, behind Entra ID sign-in, not as your monitoring platform.

> 🔗 **Deep dive:** The reasons for "observability (seeing what your system does) on day one, in dev" are in [Step 10: Aspire dashboard for local development](#services-observability/h-step-10-aspire-dashboard-for-local-development). This chapter adds how to do it.

### Testing with `Aspire.Hosting.Testing`

**In plain English:** a slice test starts the same system you run every morning, inside a test. Then it checks it from outside: send a message, call an API, look at the answer.

**The everyday analogy:** the last practice of a play, with the real stage set, real costumes and the real actors, but no audience. You learn whether the scene works as planned. What you cannot do is stop the play and replace one actor with a cardboard copy in the middle. That is what "closed-box" means. Where the analogy fails: a practice is on the real stage. A slice test runs on emulators and containers. They are very good copies, but not the real theatre.

The `Aspire.Hosting.Testing` package starts your real AppHost inside a test: containers, emulators and service processes, with random ports. Then it gives you `HttpClient`s and connection strings to talk to it. You start with `DistributedApplicationTestingBuilder.CreateAsync<Projects.ParcelPath_AppHost>()`.

It is a **closed-box** test. The services run in separate processes. So you cannot replace a DI registration or fake a class inside them. You can change their behaviour only through settings and environment variables. You can watch them only from outside: HTTP, the database, the broker and telemetry.

Deepak wanted to replace the carrier's answer inside `booking-api`. "Not here," Kavita said. "Change the stub outside. What's inside the service stays closed." For example, the stub can answer "no van today", and the test checks what the API makes of it.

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

*One test checks the real connections: settings, broker, scan-ingest-worker, database and API.*

How it fits with other kinds of test:

| Test type | Tool | What it proves | Cost |
|---|---|---|---|
| Unit | xUnit v3 or MSTest | Logic in one class | Milliseconds |
| API test in the same process | `WebApplicationFactory` plus Testcontainers | One service with real dependencies, and you can replace DI registrations | Seconds |
| Slice, closed-box | `Aspire.Hosting.Testing` | Several services connected as in the AppHost | Tens of seconds to minutes |
| Contract | Consumer-driven contracts | Two services agree on a message or API | Seconds |

The dashboard is off by default in tests. Newer releases can turn it on for a failing test and give you a URL that needs sign-in. Random ports are on by default, so tests running at the same time do not clash.

An example: four bugs that ParcelPath had last quarter, and the cheapest test that would have found each one.

| Bug | Cheapest test that finds it |
|---|---|
| The projector (code that builds the read view) turned `OutForDelivery` into `Delivered` | Unit test on the mapping |
| An EF Core query worked on SQLite and failed on SQL Server | `WebApplicationFactory` plus a SQL Server container |
| `booking-api` had no `WithReference` to `carrier-gateway` | Aspire slice test |
| Renaming a field in `ParcelScanned` broke `webhook-dispatcher` | Consumer-driven contract test |

Only one of the four needs the expensive tool. That is why the set of slice tests stays small.

> **Where this stops:** a passing slice test proves the connections work with containers and emulators. It does not prove how Azure behaves: throttling (slowing you down), Entra ID sign-in, private networking or real Service Bus limits. Those need a few tests against a real environment that is not production.

**Special cases:**

- **The first run on a new build machine downloads images.** That can take longer than the health wait in the test. Give the first wait a long timeout, or download the images in an earlier pipeline step.
- **One AppHost for each test class uses a lot of memory.** Ten test classes that start ten AppHosts at once will use up a build machine. Share one started AppHost across a group of tests with an xUnit fixture.
- **Stopped runs leave containers behind.** New build machines do not care. Long-lived machines that you host yourself slowly fill up. Add a clean-up step, or use machines that start fresh each time.
- **Eventual consistency (data arrives a little later) makes simple tests unreliable.** Check again and again for the expected state, with a time limit. The test in section 3 does this. Never use `Task.Delay` and hope.

[Ch 10](#net-testing) covers the whole test plan, Microsoft.Testing.Platform and quality gates. The point here is smaller. The AppHost you use every morning is the same one your slice tests start. So the tests cannot become different from how the system is really connected.

> **Watch out!** Slice tests are slow and need a container runtime on the build machine. ParcelPath runs a few for each slice on each pull request, not hundreds. The ideas for testing with a broker in [Testing a system you can't see](#messaging-schemas/h-testing-a-system-you-can-t-see) still apply.

### Deployment: publish, deploy and the pipeline

**In plain English:** the same description you run on your laptop can also be turned into files for another tool (publish). Or it can be used to build and update a real environment directly (deploy).

**The everyday analogy:** a restaurant opening a second branch. **Publish** means printing the recipes and the kitchen plan and giving them to the other branch's own chef. **Deploy** means sending your own team to build and stock that kitchen. Where the analogy fails: the team leaves when the kitchen is built. Nothing of Aspire's orchestrator stays in production. The platform does the cooking from then on.

Aspire's deployment works as a pipeline of steps. You add a **compute environment** to the AppHost. It adds the steps needed to deploy suitable resources there. Then you use one of three commands:

- **`aspire publish`** writes files for the target to disk and stops. Values that it cannot fill in stay as placeholders (empty spaces to fill later). It is a one-way handover to other tools: Docker Compose files with a `.env` file, Helm charts, or Bicep.
- **`aspire deploy`** creates the same output, fills in the values, creates the infrastructure and applies the deployment directly. It does not use files that were published before.
- **`aspire do <step>`** runs one named pipeline step and the steps it needs. Use it when you want only part of the pipeline (build images, push, create resources).

The deployment targets in the current docs, each with publish and deploy support, are **Docker Compose**, **Kubernetes**, **AKS**, **Azure Container Apps** and **Azure App Service**. In Aspire 17 the Kubernetes and AKS hosting packages became stable.

`aspire deploy` to Kubernetes applies Helm charts using your current Kubernetes context. One AppHost can have several compute environments (a mixed deployment). `WithComputeEnvironment` chooses one when a resource could go to more than one.

For **Azure Container Apps**, the steps are:

1. Add `Aspire.Hosting.Azure.AppContainers` (`aspire add azure-appcontainers`).
2. Call `AddAzureContainerAppEnvironment("aca-env")`.
3. Sign in with `az login`.
4. Run `aspire deploy`.

It creates the Container Apps environment, an Azure Container Registry (or uses an existing one) and a user-assigned managed identity. It also creates one container app for each compute resource. It builds and pushes images, gives permission to download them, connects volumes to Azure Files, and includes the dashboard.

`AsExisting(...)` on the environment deploys into an environment that someone else already created. `PublishAsAzureContainerApp` changes the generated app (scale rules, replicas). `aspire destroy` removes everything.

**Environments and secrets.** `--environment Staging` chooses an Aspire environment (Development, Staging, Production). This is not the same as a compute environment. Aspire 17 added secrets for each environment (`aspire secret set ... --environment Staging`), stored under `~/.aspire/secrets`. Deployment state is kept separate under `ASPIRE_HOME`.

**Where azd fits now.** For two years the usual answer was "deploy Aspire with `azd up`". That has changed. The current docs say azd is still supported for existing setups but is **no longer the recommended default**.

For new Azure deployments, use `aspire deploy`. azd reads Aspire's old deployment manifest (a description file), a format that the docs call deprecated (being phased out) and no longer changing. If you move an existing azd deployment to `aspire deploy`, `WithAzdResourceNaming()` keeps azd's names, so you do not create the same Azure resources twice.

An example: what one review environment for the tracking slice would contain, when deployed into Manoj's existing Container Apps environment. The counts come from Template 1. The rest is what the deploy steps above describe.

| What | How many | Why |
|---|---|---|
| Container apps | One for each compute resource: the services, the stub and the migration job | Each `AddDotnetProject` is a compute resource |
| Azure SQL Database server and databases | One server, three databases | `RunAsContainer` applies only to local runs |
| Azure Managed Redis | One | Same reason |
| Service Bus namespace with topic and queue | One | Same reason |
| Registry and managed identity | One each, or existing ones | Images and permission to download them |

So a review environment for each pull request is not "a few containers". It is real data services for each pull request. That is why section 5 puts them in their own subscription with a spending limit. It is also why `aspire destroy` runs when the pull request is merged.

> **Where this stops:** `aspire deploy` makes the environment match the AppHost. It does not add approvals, allowed times for changes, detection of manual changes (drift) or policy checks. Those come from the pipeline and the platform around it. That is why ParcelPath keeps production on the platform team's path.

**Special cases:**

- **Cancelled pipelines leave environments behind.** If `aspire destroy` never runs, the resources stay and keep costing money. Tag every review resource group with its pull request number, and remove anything older than a few days.
- **Publish leaves placeholders.** Values it cannot fill in stay as placeholders in the output. If one pipeline stage publishes and other tools deploy later, they must supply the values. If not, the deployment fails late.

> **Watch out!** In the current CLI reference, `aspire publish`, `aspire deploy`, `aspire destroy` and `aspire do` are still marked **Preview**. Aspire 17 also changed the default control-plane (cluster management) tier for AKS clusters that Aspire creates, from Free to Standard. Standard has a cluster management charge. Running the infrastructure deployment again can change existing clusters. Set the settings clearly, and read the list of breaking changes before every upgrade.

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

*Aspire can deploy directly. ParcelPath uses it for dev and review environments, and sends production through the platform team's pipeline.*

#### ParcelPath's deployment decision

ParcelPath already has a way to production that works: Bicep for the Container Apps environments, owned by Manoj's team, and multi-stage Azure DevOps pipelines with approvals ([Ch 9](#net-azure-devops)). Aspire's deployment tools are good. But they would create a second way to change production, owned by whoever runs the command. Two weeks before peak, that is the wrong choice.

The written decision says:

1. **Local development and slice tests**: Aspire, now.
2. **Review environments for each pull request** for the tracking slice: `aspire deploy --environment Review` into a separate non-production subscription. Run it from a pipeline, with `aspire destroy` on merge. January.
3. **Production**: no change. The platform team's Bicep stays the source of truth (the official description). For new services, the `aspire publish` output is a starting point. The platform team reviews it and adds it into their modules.
4. **Review again** when the deploy commands leave Preview, and after three months of using review environments.

> **Mini-challenge:** In February, the first month of review environments, the non-production bill shows 23 Azure Managed Redis instances and 23 Azure SQL servers. The AppHost uses `RunAsContainer` for both, and the developers are sure they never create Azure resources. What happened, and what would you change?
>
> <details><summary>Answer</summary>
>
> `RunAsContainer` applies only to `aspire run`. In deploy mode, `AddAzureManagedRedis` and `AddAzureSqlServer` describe real Azure resources. So each pull request's `aspire deploy` created its own. Twenty-three is the open pull requests plus the ones whose clean-up never ran. Fixes, cheapest first:
> - find and remove leftover resources by their tags;
> - create a review environment only when someone asks for one (a label on the pull request);
> - point review environments at shared, existing data services with `AsExisting` on those resources, with one database for each pull request.
>
> Then a review environment costs a few container apps instead of a whole set of data services. Check the current docs for `AsExisting` on each resource type.
>
> </details>

> 🔗 **Deep dive:** Bicep, Terraform, what-if and deployment stacks are in [Bicep vs Terraform](#az-iac). Choosing between Container Apps and AKS is in [AKS vs Azure Container Apps](#k8s-aks-vs-aca).

### What Aspire is not

**In plain English:** people are usually disappointed with Aspire because they ask it to do a job that belongs to something else. For example, they ask it to restart a service at night. That's the job of Container Apps.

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

*Everything on the right is something that a team has tried to make Aspire be.*

- **Not a production orchestrator.** The AppHost and the local orchestrator do not run in production. Container Apps, App Service or Kubernetes run your containers, restart them, scale them and send traffic to them. Aspire describes what to deploy. The platform keeps it running.
- **Not needed while services run.** Your services do not call Aspire at run time. Service defaults and client integrations are normal libraries (OpenTelemetry, resilience built on Polly, SDK clients). A service with them runs fine without any AppHost.
- **Not a service mesh or Dapr.** Aspire does not put a sidecar (helper process) next to your app or catch its traffic. It connects settings. If you need mTLS (two-way encryption) between services or traffic splitting, that is the platform's job ([Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda) covers the sidecar model).
- **Not a replacement for platform IaC.** It can create and apply Bicep. But where a platform team owns landing zones (prepared Azure setups), networking and policy, Aspire's output is an input to their process. It does not replace it.
- **Not a monitoring platform.** The dashboard is for the developer at the keyboard. Production telemetry needs long storage, access control, alerts and sampling.
- **It cannot fit 40 services on one laptop.** Forty .NET processes plus SQL Server, Redis and the emulators will not fit well on a developer laptop. You need slices.

## Boundaries, trade-offs and anti-patterns

The question isn't whether Aspire is good. It's which job you give it, and who looks after it next year.

### When to use it

"My service has one database and nothing else," a developer said in the channel. "Do I need this too?" Kavita answered: "No. You need it when your morning starts with three terminals."

- **Any system with more than two parts that developers run on their laptops.** The AppHost is the runnable description you did not have.
- **Faster onboarding and daily work** (code, run, check). One command, one dashboard, generated local secrets, persistent containers.
- **Removing shared dev infrastructure from daily work**, especially brokers, where shared queues make laptops disturb each other.
- **Closed-box slice tests** that need the real connections (settings, broker, database) without a shared environment.
- **New services and new systems**, where `aspire deploy` to Container Apps is a fast, sensible default for non-production and, with care, production.
- **A standard, supported way of working (paved road).** Aspire 17 lets a platform team publish shared AppHost defaults and templates from a Git source. See `ASPIRE_INIT_SOURCE_URL` and `aspire new --template-repository`. Developers get them as "shared defaults, not enforced policy".

### When NOT to use it

The first wish came the same week. "It starts seven services with one command," Neha said. "Then let's start all 40!"

"On which laptop?" Manoj asked. Someone who works on labels doesn't need the invoices running next to them.

- **As a second, unofficial way to production** next to a pipeline that the platform team owns. Choose one source of truth for each environment. For example, if both can change `booking-api`, nobody knows on Friday evening which version is live.
- **One AppHost for all 40 services.** Laptops will be very slow, and every change to the AppHost affects everyone. Use one AppHost for each business area, plus stubs for the rest.
- **Copying the ServiceDefaults template into each service.** The copies become different. Make it a package.
- **The template's health addresses in production as they are.** They exist only in Development. Plan probes on purpose.
- **Standard resilience on top of a resilience pipeline that already exists.** Two retry layers multiply calls when things fail.
- **Local runs that create Azure resources without telling you.** Any Azure resource without `RunAsContainer` or `RunAsEmulator` may be created for real in the set subscription.
- **Tests that need many fakes, through `Aspire.Hosting.Testing`.** It cannot replace services in DI. Use `WebApplicationFactory` for that.
- **Staying on an old Aspire release "for stability".** Only the latest release is supported.

### Hard boundaries and costs

The start is quick, so these costs are easy to forget. For example, an AppHost that nobody updates for a year still starts. It just has no support any more.

- **Support window**: only the latest release. So plan time for regular upgrades (AppHosts, ServiceDefaults package, client integrations, CLI on build machines).
- **.NET 10 is the minimum** for Aspire 17's C# AppHosts and library packages. Aspire can run older services, but they cannot use Aspire client integrations.
- **A container runtime is required** on every laptop and build machine that runs the AppHost with container resources. The licence for Docker Desktop in large companies is a separate question for your purchasing team.
- **Emulators are not the real service.** The Service Bus, App Configuration and Azurite emulators cover the common parts of the API. They do not cover every feature, limit or way of failing. Keep a few tests against real Azure resources in a non-production environment.
- **Laptop resources.** Each SQL Server container needs memory. The Service Bus emulator adds another SQL Server unless you share one.
- **Deploy commands are Preview** in the current CLI reference, and each major release brings breaking changes.
- **The dashboard's saved data is sensitive**, and only file permissions protect it.

> **How to choose:**
> - Use Aspire for daily development and slice tests in any .NET system with many services.
> - Use one AppHost for each business area, with a packaged ServiceDefaults and probe and resilience settings chosen on purpose.
> - Use `aspire deploy` freely for dev and review environments.
> - For production, deploy with Aspire only if Aspire is your single source of truth for that environment. If a platform team already owns IaC and pipelines, give them the `aspire publish` output instead.

> **Mini-challenge:** On Monday 7 December, eight days before the freeze (when changes stop), four requests reach you. Which do you approve now?
>
> 1. Kavita: "Add `tracking-api` to the AppHost with `WithReplicas(2)`."
> 2. A developer: "Change `tracking-api` to `ParcelPath.ServiceDefaults` so its probes match the AppHost."
> 3. Deepak: "Run three slice tests on every pull request that touches tracking."
> 4. A member of Manoj's team: "Use `aspire deploy` for urgent production fixes (hotfixes), because it is faster."
>
> <details><summary>Answer</summary>
>
> Approve 1 and 3. Both change only development projects and CI, with no effect on production. Move 2 to January. Adding service defaults changes telemetry and probes in production. That is exactly what the "no production change before 15 December" rule protects. Also, `tracking-api` would need its .NET 10 upgrade first. Say no to 4. It creates a second, unofficial way to change production during peak, owned by whoever runs the command. The fastest way to ship a hotfix is the one that has already been practised.
>
> </details>

## Templates, commands and adoption plan

These give you an AppHost, shared service defaults, a short README, a plan for 40 services and the commands.

### Template 1: the tracking-slice AppHost

The full AppHost for the tracking slice, in Aspire 17 style. Resource names match the setting names that the services already read, so no service code changed before peak. The method forms come from the current docs. Treat lambda parameter types as "shape only — check the current docs".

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
    <PackageReference Include="Aspire.Hosting.AppHost" Version="17.0.2" />
    <PackageReference Include="Aspire.Hosting.Dotnet" Version="17.0.2" />
    <PackageReference Include="Aspire.Hosting.Azure.Sql" Version="17.0.2" />
    <PackageReference Include="Aspire.Hosting.Azure.Redis" Version="17.0.2" />
    <PackageReference Include="Aspire.Hosting.Azure.ServiceBus" Version="17.0.2" />
    <PackageReference Include="Aspire.Hosting.Azure.Storage" Version="17.0.2" />
    <PackageReference Include="Aspire.Hosting.Azure.Functions" Version="17.0.2" />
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

- In this version, SQL Server and the Service Bus emulator's SQL Server are separate. Once everyone is on Aspire 17, pass the `sql` container to the emulator's `WithSqlServer` to save memory.
- `WithReplicas(2)` on the tracking API finds bugs with data kept in memory on day one. The cost is one more process.
- `partner-stub` replays recorded carrier and retailer responses. It includes a slow mode, used in [Ch 5](#net-http-resilience) to practise a carrier slowdown through `carrier-gateway`.
- `label-print` is the one resource that is not ASP.NET Core. When you upgrade, check the Functions hosting integration's API under the new project model first.
- Shared libraries such as `ParcelPath.Common` are not resources. Only things that run appear in the AppHost.

### Template 2: the packaged service defaults

"It's one file. Why don't I just copy it?" Neha asked. "Copy it 40 times," Manoj said, "and then change the health path in all of them."

`ParcelPath.ServiceDefaults` is an internal NuGet package built from the Aspire template, with three changes on purpose:

- probes work in every environment, on paths that the ingress does not expose;
- resilience can be turned off for each service;
- Azure Monitor export is added in one place.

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

Inside `ConfigureOpenTelemetry`, the package adds Azure Monitor export only when a connection string is set. So local runs send OTLP to the dashboard, and deployed runs send to Azure Monitor (or to the Collector). The public ingress does not expose the health paths, and the health responses give no details.

[Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness) explains why readiness and liveness must check different things.

### Template 3: the one-page README that replaced the wiki

```text
ParcelPath tracking slice: run it locally
-----------------------------------------
Needs: .NET 10 SDK, Docker or Podman, Aspire CLI 17

1. Install the CLI (pinned):
   dotnet tool install -g Aspire.Cli --version 17.0.2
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

Adding Aspire to an existing system of 40 services is mostly a question of order. ParcelPath ranked services by two things. How hard are they to run locally today? How risky is any change to them during peak? For example, `label-print` took messages from the shared queue. In an AppHost it takes only its own, and no customer sees the change.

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

*Start with high pain and low risk. The tracking API joins the AppHost now, but its code does not change until January.*

> **Where this stops:** the chart is an opinion from one meeting, not a measurement. Look at it again after each phase. A service's "change risk" drops a lot once it has slice tests and a practised rollback.

| Phase | When | What changes | Effect on production |
|---|---|---|---|
| 0. Tracking-slice AppHost | Week of 8 December | New AppHost project, stubs, README. Resource names match existing setting names | None: no service code changes |
| 1. Slice tests in CI | Week of 8 December | `Aspire.Hosting.Testing` project for the tracking slice, run on pull requests | None |
| 2. Peak freeze | 15 December to early January | Only fixes to the AppHost and stubs | None |
| 3. `ParcelPath.ServiceDefaults` | January | Package published. Services adopt it one at a time, after their .NET 10 upgrade | Telemetry and probes change, deployed through normal pipelines |
| 4. More slices | January to March | AppHosts for booking, labels and retailer integrations. A shared `ParcelPath.Hosting` library of extension methods | None |
| 5. Client integrations | When services are changed anyway | Replace hand-written client registration where it adds health checks and telemetry | For each service, through normal pipelines |
| 6. Review environments | February | `aspire deploy` for each pull request into a non-production subscription | None on production |
| 7. Production decision | After three months | Decide whether Aspire publish output goes into the platform Bicep for new services | The platform team decides |

The shared `ParcelPath.Hosting` library holds extension methods such as `AddParcelPathSql()` and `AddParcelPathBus()`. So every slice's AppHost sets up SQL Server, Redis and the emulator in the same way. It is the same "golden path" (recommended standard way) idea taught in [How would you set up a platform team and golden paths for 40+ engineers?](#services-interview-principal/h-q50-how-would-you-set-up-a-platform-team-and-golden-paths-for-40-engineers).

### Commands

```bash
# Install and check
dotnet tool install -g Aspire.Cli --version 17.0.2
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

> **Try this yourself:** In any .NET solution you have with many services, run `aspire init`. Add two services with `AddDotnetProject`, add Redis with `RunAsContainer`, and run `aspire describe --format mermaid`. Compare the graph with the architecture diagram in your team's wiki. Every difference is a mistake in the wiki or a missing line in the AppHost.

## Azure and code implementation

Here you see client integrations, slice tests, review environments and the standalone dashboard in code.

> [!IMPORTANT]
> Only the latest Aspire release is supported. Give upgrades an owner.

### 1. A service using client integrations

When the booking API moves to .NET 10 (January), its `Program.cs` uses the shared defaults and client integrations. Names match the AppHost resources.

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

In Azure, the Service Bus connection string is a namespace address with no key, and the client integration signs in with the app's managed identity. On a laptop it is the emulator's connection string. The service code is the same in both.

The sign-in side, including why `DefaultAzureCredential` needs care in production, is in [DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential) and [Ch 6](#net-azure-sdk-identity).

> **Watch out!** Client integrations add their own retries and health checks. Suppose the EF Core client integration retries, and your code also wraps `SaveChangesAsync` in a retry loop. Then you have made the double-retry problem again, this time against SQL. Check each integration's settings. [Ch 4](#net-efcore) covers EF Core's execution strategy (its retry rule).

### 2. Running a .NET 8 service under the AppHost without changing it

Eleven services are still on .NET 8 and cannot use Aspire 17 packages. They do not need to. The AppHost starts their projects and supplies settings under the names they already read:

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

It will not send telemetry to the dashboard unless it already exports OTLP. Setting `OTEL_EXPORTER_OTLP_ENDPOINT` helps only if the service has an OpenTelemetry SDK set up. That is an acceptable gap until its upgrade.

**Special cases:**

- **`WithEnvironment` with a resource passes its connection string.** So on a laptop, `Webhooks__BusConnection` gets the emulator's string. If the service creates its own client with a key, that is fine locally. It must change before it connects to a deployed namespace with key sign-in turned off.
- **A missing setting fails late.** Suppose `webhook-dispatcher` reads a fourth setting that the AppHost does not set. It starts, looks healthy, and fails on its first webhook. Read the service's options class before you write the mapping. Add a check at start-up when it is upgraded.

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

`Eventually.ReturnsAsync` is a small helper in ParcelPath's test library. It checks again and again until a value matches or time runs out. The test project references the AppHost project, so ParcelPath keeps project-based AppHosts.

If you want to test a file-based one, check the current docs. Method names such as `WaitForResourceHealthyAsync` have not changed for several releases. But treat the exact method forms as "shape only — check the current docs".

### 4. Slice tests in Azure DevOps

Microsoft-hosted Ubuntu build machines have Docker, so the slice tests run on every pull request that changes the tracking slice. Manoj's template fixes the CLI version. It does not send an install script straight into a shell. "I want to read what we install," Sanjay said, "before it runs." This keeps the supply chain (everything that goes into your software) reviewable ([Secure SDLC and incident response](#sec-devsecops)).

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

  - script: dotnet tool install -g Aspire.Cli --version 17.0.2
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

Aspire 17's release notes say C# AppHosts need the Aspire CLI bundle (diagnostic `ASPIRE013`). That is why the CLI is installed even though the tests run through `dotnet test`. Check the current docs for exactly what a test run needs. The full pipeline structure, environments and approvals are in [Ch 9](#net-azure-devops).

### 5. Review environments with `aspire deploy` into an existing Container Apps environment

For review environments for each pull request, the AppHost adds a Container Apps compute environment. It points at an environment that Manoj's Bicep already created in the non-production subscription:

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

The pipeline signs in through a workload identity federation service connection (sign-in without a stored password), in an Azure CLI task. It sets the subscription and location for runs with no person watching, and runs `aspire deploy --environment Review`.

A clean-up stage runs `aspire destroy` when the pull request closes. The review subscription has its own budget and rules, so a mistake in an AppHost cannot touch production.

### 6. Standalone dashboard for the App Service apps

The two older App Service apps are not in any AppHost yet. To debug them on a laptop, developers run the standalone dashboard (from the dashboard section) and point the apps at it:

```bash
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317
export OTEL_SERVICE_NAME="$APP_NAME"    # the App Service app's name
dotnet run --project "src/$APP_PROJECT"
```

That works because both apps already use the OpenTelemetry SDK through the Azure Monitor distro, which also sends OTLP when set up to. Without an SDK, the environment variables do nothing.

### Production checklist

Start with the second-last line, the named owner. Without that person, the other ticks are true only until spring.

- [ ] One AppHost for each business area. No AppHost tries to run all 40 services.
- [ ] Resource names match the setting names that services already read, or are mapped clearly.
- [ ] Every Azure resource in a local run uses `RunAsContainer` or `RunAsEmulator`, or creates resources in a dev subscription on purpose.
- [ ] Other companies' systems are stubs or parameters, never shared test accounts or pasted keys.
- [ ] `ParcelPath.ServiceDefaults` is a versioned package. No copied `Extensions.cs`.
- [ ] Health addresses exist in every environment on internal paths, with liveness and readiness checking different things.
- [ ] Standard resilience is off for services with their own pipelines. No double retries.
- [ ] Only one OpenTelemetry setup in each process. Azure Monitor export is added inside the shared defaults.
- [ ] Slice tests run on pull requests with a fixed CLI version and a timeout.
- [ ] `aspire deploy` targets only non-production subscriptions until the production decision is made.
- [ ] A named owner and a calendar reminder for Aspire upgrades, since only the latest release is supported.
- [ ] Breaking changes are read before every major upgrade (Aspire 17's included the AKS tier default and obsolete APIs).

## War stories

These short stories show what goes wrong when the ideas in this chapter are missed. Each one ends with a lesson you can reuse.

> **War story:** *The three-day laptop.* This was ParcelPath's own week one. There was a 40-step wiki page, seven terminals, a schema two migrations behind, and a shared dev queue. The new laptop became a competing consumer and lost 300 of Deepak's test messages. The developer did nothing wrong. The system had no runnable description of itself. **Lesson:** if the connections in your system are described only in words, every laptop is a different environment. Put them in an AppHost and give every developer their own broker.

> **War story:** *The probes that worked only on laptops.* A team added the Aspire template's service defaults to about a dozen services. They pointed their Container Apps health probes at `/health`. It worked in every local run and every Development deployment. In Production, `MapDefaultEndpoints` added nothing, the probes got 404, and the new revision of the first rollout never became healthy. The old revision kept serving, so nobody noticed for a day, until an urgent fix could not ship. **Lesson:** read what the template does in each environment. Add probe addresses on purpose, on internal paths, in every environment.

> **War story:** *The AppHost that bought a cache.* A developer added `AddAzureManagedRedis("cache")` to an AppHost and forgot `RunAsContainer()`. Their machine was set up to create Azure resources locally, from another experiment. So the next `aspire run` created a real Azure Managed Redis in a shared development subscription. The same thing happened on two colleagues' machines after they got the change. **Lesson:** Azure resources in an AppHost are real unless you say otherwise. Code review for AppHosts should check for `RunAsContainer` and `RunAsEmulator`, the same way it checks for a missing `await`. Keep local resource creation in a sandbox (safe test) subscription with a budget alert.

> **War story:** *Retries times retries.* A service already had a carefully set retry and circuit-breaker pipeline for a partner API. Adding service defaults put the standard resilience handler on every `HttpClient`. So each logical call could become several attempts, each with its own inner retries. When the partner became slow, the service multiplied its load at exactly the wrong moment. **Lesson:** resilience defaults are defaults, not extras. Use one pipeline for each client. Turn the default off where a tuned pipeline already exists.

## Interview corner

Use this section to practise. Each question comes with a model answer, so try your own answer first.

**Q1. What is Aspire, and what problem does it solve?**

Aspire is Microsoft's code-based toolkit for distributed applications. You describe services and their dependencies in an AppHost (C#, TypeScript or Go). Aspire runs it locally, with containers or emulators for the infrastructure and supplied settings.

It gives a start order based on health, and a dashboard with logs, traces and metrics. It also gives you shared service defaults, and integrations with sensible client defaults. There is a testing package that starts the real AppHost.

There are publish and deploy commands for Container Apps, App Service, Kubernetes, AKS and Docker Compose.

The main problem it solves: in most systems, how things connect is written in wikis and kept in people's heads. Aspire turns it into code that runs and can be reviewed. In December 2026 it is Aspire 17, the ".NET" at the front is gone, and only the latest release is supported.

**Q2. Is Aspire a production orchestrator? How does it relate to Container Apps or Kubernetes?**

No. On a laptop, Aspire's orchestrator starts and watches processes and containers for development and tests. In production, the platform (Container Apps, App Service, Kubernetes) runs, restarts, scales and sends traffic, and the AppHost does not run at all.

In production, Aspire's job is only to describe what to deploy. `aspire publish` writes Compose, Helm or Bicep files, and `aspire deploy` creates and applies them. Your services use only normal libraries from it (OpenTelemetry, resilience, SDK clients), so they do not depend on Aspire while running.

**Q3. You're the principal at a company with 40 services. How would you adopt Aspire?**

I would order it by pain and risk.

1. One AppHost for each business area, with resource names that match the setting names services already read, so no service code changes. Stubs for other companies' systems. A one-page README.
2. Closed-box slice tests with `Aspire.Hosting.Testing` in CI.
3. Package the service defaults as an internal NuGet package, with probe, resilience and telemetry settings chosen on purpose. Add it service by service through normal pipelines, after each service is on .NET 10.
4. Client integrations when services are changed anyway.
5. Deployment last: `aspire deploy` for review environments in a non-production subscription. For production, keep the platform team's IaC and pipeline as the single source of truth, unless you are ready to make Aspire that source.

All the time, a platform owner keeps Aspire up to date, because only the latest release is supported.

**Q4. What do service defaults give you, and what would you change before production?**

The template adds:

- OpenTelemetry (logs, traces, metrics, OTLP export, with health checks removed from traces);
- health checks with `/health` and `/alive`;
- service discovery for every `HttpClient`;
- the standard resilience handler for every `HttpClient`.

Before production I would change three things. First, add health addresses in every environment on internal paths, because the template adds them only in Development. Second, let each service turn standard resilience off, so it never sits on top of an existing pipeline.

Third, add Azure Monitor export inside the defaults, so there is one OpenTelemetry setup in each process. Then I would ship it as a versioned package instead of copied source code.

**Q5. How would you deploy an Aspire app to Azure Container Apps today, and where does azd fit?**

Add the Container Apps hosting integration, call `AddAzureContainerAppEnvironment`, sign in with the Azure CLI and run `aspire deploy`. It creates the environment, a registry, a user-assigned managed identity and a container app for each compute resource.

It also builds and pushes images, and includes the dashboard. `AsExisting` targets an environment that someone else owns, and `PublishAsAzureContainerApp` changes each app's settings. azd still works for existing setups, but Aspire's docs no longer recommend it as the default.

It reads the old deployment manifest, which is deprecated. When moving from azd, `WithAzdResourceNaming()` avoids creating resources twice. I would also say that the deploy commands are still marked Preview in the CLI reference.

So in a company with strict rules, I would start with non-production environments.

> **Mini-challenge:** An early version of the tracking-slice AppHost worked on every laptop. In the first review environment on Container Apps, every booking in `booking-api` failed with a name-lookup error for `https+http://carrier-gateway`. Both services were in the AppHost with `AddDotnetProject`. Months earlier, the developers of the slice had put a `services__carrier-gateway__https__0` entry in their `appsettings.Development.json`, from the old wiki. What is the most likely cause, and what is the fix?
>
> <details><summary>Answer</summary>
>
> The AppHost never called `.WithReference(carrierGateway)` on `booking-api`. So Aspire never supplied the address settings for it. On laptops, the old entry in `appsettings.Development.json` hid the gap. The review environment had no such file, so the logical name pointed to nothing. Fix the AppHost, not the service. Add the reference, and delete the local setting so laptops behave like deployments. Add a slice test that books a parcel through `booking-api`, so the connection is tested, not assumed.
>
> </details>

## Check your understanding

1. **What are the three jobs Aspire does, and which of them happens in production?**

<details><summary>Answer</summary>

It describes the system (the AppHost), runs it locally for development and tests (the orchestrator), and translates the description for other targets (publish and deploy). None of them runs in production. The platform runs the containers, and the AppHost does not start at all.

</details>

2. **A service reads `ConnectionStrings:TrackingDb`. The AppHost resource is named `tracking`. What happens, and what are your two fixes?**

<details><summary>Answer</summary>

The service starts and fails on its first query, because the supplied setting is `ConnectionStrings:tracking`. Either rename the resource to `TrackingDb` (ParcelPath's choice, so no service code changes), or map the value clearly with `WithEnvironment`.

</details>

3. **Your AppHost uses `AddAzureManagedRedis("Cache").RunAsContainer()`. What does `aspire deploy` create for it?**

<details><summary>Answer</summary>

A real Azure Managed Redis. `RunAsContainer` changes only local runs. In deploy mode, the resource is created in Azure, with Entra ID sign-in by default.

</details>

4. **Container Apps probes return 404 in Production but work in Development. Which line of the service defaults template would you look at first?**

<details><summary>Answer</summary>

`MapDefaultEndpoints`. It adds the health addresses only when `app.Environment.IsDevelopment()` is true. Add probe addresses on purpose in every environment, on internal paths, as `ParcelPath.ServiceDefaults` does.

</details>

5. **You need to test that `booking-api` really reaches `carrier-gateway` through the AppHost's wiring. Slice test or `WebApplicationFactory`?**

<details><summary>Answer</summary>

A slice test with `Aspire.Hosting.Testing`. The bug is in the connections between processes. `WebApplicationFactory` (one service, in one process) never sees them. Use `WebApplicationFactory` when you need to replace a DI registration inside one service.

</details>

6. **A platform team owns Bicep and approval-gated pipelines for production. Do you deploy production with `aspire deploy`?**

<details><summary>Answer</summary>

Not while the platform's pipeline is the source of truth. Two ways to change production means two sources of truth, and a path for urgent fixes that nobody has practised. For new services, put the `aspire publish` output into the platform team's modules. Use `aspire deploy` for dev and review environments.

</details>

## Key takeaways

1. **Aspire turns the connections in your system into code.** The AppHost replaces wiki text with a reviewed, runnable application model.
2. **It is called "Aspire" now, version 17.** Its own packages need at least .NET 10, and only the latest release is supported, so give upgrades an owner.
3. **The AppHost describes, the local orchestrator runs, the dashboard shows.** None of them is a production orchestrator.
4. **Every developer gets their own infrastructure**: SQL Server and Redis containers, the Service Bus emulator, stubs for other companies' systems. No shared dev queues.
5. **Integrations have two halves.** Hosting in the AppHost, client in the service. You can adopt each one on its own.
6. **Service defaults are a template that you own.** Package them, add probes in every environment and never stack retries.
7. **Slice tests start the same AppHost** with `Aspire.Hosting.Testing`. They are closed-box and slower, and worth having a few for each slice.
8. **`aspire deploy` is the default way to deploy now, not azd**, and it is still marked Preview. Use it freely for dev and review. For production, keep one source of truth.
9. **Adopt slice by slice, by pain and by risk.** This was two weeks before peak. ParcelPath changed no production code and still cut onboarding from three days to about 25 minutes.

## Next steps

- [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops)
- [Ch 10 · Testing and quality gates for .NET services](#net-testing)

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
