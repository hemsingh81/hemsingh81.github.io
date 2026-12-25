---
title: Ch 7 · Containers, Native AOT and where .NET runs
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath cut the time a new tracking API replica needs to serve from 25 seconds to about 6, and fixed the slow first start of the label-printing Functions app. Covers SDK container publishing without a Dockerfile, .NET 10 base images (chiseled, composite, Alpine, Azure Linux distroless), non-root by default, ReadyToRun, trimming and Native AOT (what works in ASP.NET Core and why EF Core AOT is still experimental), start-up and memory trade-offs, honest startup, readiness and liveness probes, and how to choose between App Service, Container Apps, Azure Functions isolated worker on Flex Consumption and AKS.
---

At 06:00, millions of phones show the same message, and people tap it. ParcelPath's platform calls for help in time, and the help really comes. Only, it comes too late. After this page, you can find where a new copy of your service loses its time. Then you can choose an image, a compile mode and a host that give it back.

## Learning objectives

After reading this page, you'll be able to:

- Explain what time-to-serve is made of
- Choose a base image and a compilation mode
- Fix health probes so readiness means warm
- Choose between Container Apps, App Service, Functions and AKS

## In short

A new replica (one more running copy of your service) is useless until it serves traffic. **Time-to-serve** is the time from "the platform decided to add a replica" to "that replica answered its first real request well".

At peak (the busiest time), this time matters a lot. It decides whether scale-out (adding replicas) saves you or arrives too late.

The things you can change, from the outside in:

1. **Image size.** The machine must download every megabyte before your process starts. Build images with the .NET SDK's own container support (`dotnet publish /t:PublishContainer`) or a multi-stage Dockerfile. Use a small base image.
2. **Base image choice.** For .NET 10, Microsoft publishes these images:
   - Ubuntu 24.04 `noble` (the default);
   - **chiseled** distroless variants, with almost no extra tools (`10.0-noble-chiseled`, and `-chiseled-extra` with ICU and time-zone data);
   - **composite** variants, with the framework compiled ahead of time as one unit (`10.0-noble-chiseled-composite`);
   - **Alpine** (`10.0-alpine`);
   - **Azure Linux 3.0** and its distroless variant;
   - Ubuntu 26.04 `resolute`.

   Microsoft no longer publishes Debian images for .NET 10.
3. **Non-root.** Chiseled and distroless images run as the non-root `app` user (UID 1654) on port 8080. So do images made by SDK container publishing. The ordinary `aspnet` images include that user. But they still run as root unless you say `USER $APP_UID`.
4. **Start-up code.** Several things cost time before the first good response: the JIT (the compiler that runs while the app runs), and dependency injection. Then come configuration and secrets, the EF Core model and connection pools.
5. **Compilation mode.**
   - **ReadyToRun** ships compiled code next to the IL (the .NET intermediate code). The JIT has less work at start-up. It still optimises busy code later.
   - **Trimming** removes unused code from self-contained apps.
   - **Native AOT** compiles the whole app into one native program file. It starts fastest and uses the least memory. But it cannot generate new code while running.
6. **Compatibility in .NET 10.** ASP.NET Core supports Native AOT for minimal APIs (partly), gRPC and worker services. It does not support MVC, Blazor Server, Session, SPA and OData. **EF Core's Native AOT and precompiled queries are still marked highly experimental and not for production.**
7. **Probes** (health checks that the platform calls). A **startup** probe says "still booting". **Readiness** says "send me traffic". **Liveness** says "restart me". Readiness must mean *warm* (ready to work fast), not just *listening*.
8. **Where it runs.**
   - **Container Apps** for most APIs in containers (KEDA scale rules, revisions).
   - **App Service** for web apps that do not need containers, or that need Windows.
   - **Azure Functions** on the **isolated worker model** with **Flex Consumption** for sudden bursts of events.
   - **AKS** when you need Kubernetes itself.

   The Functions **in-process model reached end of support on 10 November 2026**, the same day as .NET 8.

ParcelPath's result after this chapter (illustrative, from its own peak rehearsals):

- The tracking API image went from **900 MB to about 120 MB**.
- A new replica went from **25 s to about 6 s** to serve warm traffic.
- A Native AOT edge service (a small service at the front) starts in **well under a second**.
- The label-printing app moved from the in-process model on Linux Consumption to the isolated worker on Flex Consumption, with two always-ready instances.

## Words you need

| Word | Simple meaning |
|---|---|
| Replica | One running copy of a service |
| Scale-out | Adding more replicas to handle more load |
| Time-to-serve | Time from "add a replica" until it answers well |
| Container image | A package with your app and the files it needs |
| Base image | The ready-made image that yours is built on |
| Layer | One part of an image. Machines can reuse layers. |
| JIT | The compiler that turns IL into machine code while the app runs |
| Native AOT | Compiling the whole app to machine code before it runs |
| Trimming | Removing code that the app does not use |
| Probe | A health check that the platform calls on your app |
| Cold start | The slow first request after nothing was running |
| Warm-up | Doing the slow first-time work before real users arrive |
| p99 | 99 out of 100 requests are faster than this time |
| Peak | The busiest time |

## The peak rehearsal that scaled too slowly

This story shows new replicas arriving too late. It breaks the delay into parts you can fix.

### Thursday 3 December, 06:00: the second rehearsal

It is 05:58. The meeting room smells of instant coffee. One screen shows the load generator (a tool that creates fake traffic), paused on a countdown.

The other shows a flat green p99 line and a replica count of 12. Deepak has his hand on the trackpad. "Last December this was the worst ninety seconds of the year," he says. "Let's see if it still is." He presses play.

Peak week starts on Tuesday 15 December. **Deepak** leads testing and quality at ParcelPath. Every Thursday since the end of November, he runs a peak rehearsal (a practice run). It runs against the pre-production Container Apps environment. It replays a recorded morning from last year at this year's expected volume.

The important case is the **06:00 push**. Big retailers send "out for delivery today" notifications to millions of phones at once. People tap them.

In about 90 seconds, tracking lookups jump from about 700 a second to about 2,600 a second (illustrative, scaled from last December). The top of peak is 9 million lookups an hour, about 2,500 a second.

So the push takes ParcelPath straight from quiet to its peak rate.

It is your third day. **Kavita** owns the tracking API and its speed. She has the dashboards open. **Manoj** owns the Container Apps environments and the pipelines. He is watching the replica count.

The first minute looks fine. Then the p99 latency (delay) line starts to climb. It should be under 300 ms.

It reaches 600 ms, then 1.4 s, then 3.9 s at the worst point. It stays above a second for about four minutes. The retailer tracking widget gives up after 2 seconds.

So for those four minutes, a few per cent of shoppers see "tracking unavailable".

The replica count does exactly what it was told. It goes from its minimum of 12 to 13, then 17, then 25, then 30, its maximum. The scale rule worked. The platform added replicas. But for a long time, the new ones did not help.

### What 25 seconds were made of

Kavita gets the container system logs and the app's own start-up logs for one new replica. You put them side by side. From "replica scheduled" to "first request answered in under 300 ms" took **25 seconds** (illustrative, one replica, typical of the rest):

```text
Replica time-to-serve, tracking-api, before

image pull 900 MB   |###########            | 11.0 s
runtime + host      |##                     |  2.5 s
config and secrets  |###                    |  3.0 s
EF model + 1st JIT  |##                     |  2.5 s
probe wait          |######                 |  6.0 s
                                       total 25.0 s
```

Each line had a reason:

- **Image pull, 11 s.** The image was 900 MB. A node (a machine) that had not seen this image version had to download all of it from Azure Container Registry.
- **Runtime and host, 2.5 s.** The .NET runtime started. The JIT compiled the start-up code of the host, DI and Kestrel (the web server) from IL.
- **Configuration and secrets, 3 s.** At start-up, the app read App Configuration and several Key Vault secrets one after another, waiting for each. Pre-production never had the old service principal variables. So this morning run did not see the much bigger credential delay that the production-settings rehearsal found that afternoon. [Chapter 6](#net-azure-sdk-identity) tells that story. The 3 s here comes from simply doing too much before listening.
- **EF Core model and first JIT, 2.5 s.** The first query built the EF Core model for a large `DbContext`. It opened the first SQL connections. The JIT compiled the busy query code.
- **Probe wait, 6 s.** The readiness probe was copied from an old template. It waited 10 seconds before its first check, then checked every 10 seconds. A replica that was ready at second 19 did nothing until the next check.

There was also a hidden sixth cost: the **cold replica tax** (new replicas are slow at first). After a replica was marked ready, its first few hundred requests ran on tier-0 JIT code (fast to compile, slow to run).

Its connection pools were half empty. So these requests were slower than those on warm replicas. For a short time, the new replicas made p99 worse before they made it better.

```mermaid
sequenceDiagram
  participant K as KEDA scaler
  participant P as Container Apps platform
  participant R as Azure Container Registry
  participant C as New replica
  participant I as Ingress
  K->>P: Desired replicas 25, current 17
  P->>R: Pull tracking-api image, 900 MB
  R-->>P: Layers, about 11 s
  P->>C: Start container as root, dotnet Tracking.Api.dll
  C->>C: JIT host and DI, read config and secrets
  C->>C: First query builds the EF model
  P->>C: Readiness probe after 10 s initial delay
  C-->>P: 200 OK, then every 10 s
  P->>I: Add replica to rotation
  I->>C: First requests on tier-0 code and cold pools
```

*Scale-out worked as designed. Every step after the decision was slow.*

### Where 900 MB came from

You and Manoj opened the image with a tool that shows each layer. The `tracking-api` Dockerfile was written in 2022. It had been copied into 30 other services:

```mermaid
pie title tracking-api image, about 900 MB, illustrative
  "SDK base image used at run time" : 58
  "obj, bin and NuGet cache copied in" : 14
  "Test projects and tools" : 6
  "apt packages: curl, vim, procps, fonts" : 7
  "App and NuGet dependencies" : 15
```

*Almost nothing in the image was needed to run the app. The runtime was there only because the SDK contains it.*

What you found:

1. **One stage, on the SDK image.** The Dockerfile was `FROM mcr.microsoft.com/dotnet/sdk`, then `COPY . .`, `dotnet publish`, and `ENTRYPOINT`. The compiler, MSBuild, the NuGet cache and every source file went to production.
2. **`apt-get install` for debugging tools**, so someone could `exec` into the container and `curl` an endpoint. That needed root, so the image ran as **root**. **Sanjay**, the security engineer, had raised this twice.
3. **No `.dockerignore`.** So when someone built on a laptop, the local `bin/` and `obj/` folders went in too.
4. **No fixed base version.** The tag could move. So two builds a day apart could ship different base layers.

"So we send a compiler to production, and no parcel ever needs it?" Neha asked. She is a developer in her first year.

"In thirty services," Manoj said. "It worked in 2022, so everybody copied it. I'd have copied it too."

Nobody had done anything unusual. Nobody had measured what that template cost at large scale.

### The label printer that fell asleep

The same morning, a second problem appeared. **Divya** is product manager for retailer integrations. She passed on a complaint from a large retailer's warehouse.

The first "print label" click of each shift took **8 to 12 seconds** (illustrative). Sometimes the handheld printer client gave up waiting. Then the packer clicked again and printed two labels.

The label-printing service is an Azure Functions app. You found that it was:

- on the **in-process model**, on **.NET 8**;
- on the **Linux Consumption plan**. It goes down to zero instances overnight and between busy periods.

Both facts mattered more than the slow first start:

- **The in-process model reached end of support on 10 November 2026.** That was three weeks before you arrived, the same day as .NET 8. It still runs, but it gets no security fixes.
- **You cannot run .NET 10 on Linux in the Consumption plan.** Microsoft says to move Linux Consumption apps to **Flex Consumption**. The Linux Consumption option itself ends on 30 September 2028.

So the "fix the cold start" task really meant "move the app to a new platform", two weeks before peak.

### Friday: the whiteboard

On Friday, **Vikram**, the CTO, asked one question: "Can we be sure about the 06:00 push by next Thursday's rehearsal?" You wrote four goals on the board:

| Goal | Before | Target for 10 December |
|---|---|---|
| tracking-api image | 900 MB, root, SDK base | under 150 MB, non-root, chiseled |
| tracking-api time-to-serve | 25 s | under 8 s, warm when marked ready |
| Capacity before the push | 12 replicas, reactive | pre-scaled for the morning, reactive on top |
| label-print cold start | 8 to 12 s, unsupported model | isolated worker, .NET 10, Flex Consumption, always ready |

And one thing you will not do: **no large move of hosting platforms before peak.** The two App Service apps stay on App Service. Their move to Container Apps is planned for January. Nothing moves to AKS.

```mermaid
timeline
  title One week from rehearsal to rehearsal
  section Thu 3 Dec
    06.00 rehearsal : p99 3.9 s during the push, 25 s time-to-serve
  section Fri 4 Dec
    Whiteboard : four goals, no platform migrations
  section Mon 7 Dec
    tracking-api : SDK container publish, chiseled composite extra, ReadyToRun
    label-print : isolated worker on .NET 10 in a new Flex Consumption app
  section Tue 8 Dec
    Probes : startup, readiness and liveness rewritten
    tracking-edge : Native AOT spike passes with zero warnings
  section Wed 9 Dec
    Scale : cron pre-scale rule and a higher warm minimum
  section Thu 10 Dec
    06.00 rehearsal : p99 stays under 300 ms, time-to-serve about 6 s
```

## How it works under the hood

You follow start-up from the image download to the first good response. Then you see compilation choices, probes and hosting.

> [!IMPORTANT]
> Keep dependencies out of the liveness probe. Readiness should pass only after a real warm-up.

### Recap: layers, and why size is time

An image is a stack of compressed layers. A node downloads the layers it does not already have and unpacks them. Only then does it start your process.

The Kubernetes track teaches multi-stage builds and chiseled images in full, in [Building small images: multi-stage .NET 10](#k8s-containers/h-building-small-images-multi-stage-net-10) and [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images). This chapter covers what is special to .NET:

- how the SDK builds images for you;
- which .NET 10 tags to choose;
- what happens *inside* the container after it starts.

**In plain English:** an image is a package of files in layers. A machine cannot start your service until it has all the layers. So a bigger image means a longer wait, every time you scale onto a new machine.

**The everyday analogy:** a new depot (a warehouse for parcels) opens for the Christmas rush. The depot may already have the standard shelves and forklifts (the shared base layers). Then the van brings only this week's stock (your app layer). Or every delivery may come as one giant box with shelves, forklifts and stock together. Then the depot waits for the whole box. Where the analogy fails: a depot can start unloading while the van is still arriving. A node must download and unpack the layers before your process starts at all.

"On my laptop it starts at once," Neha said. "Why does the cloud need 11 seconds only to download?"

"Your laptop already has the layers," Manoj said. "A new node has an empty shelf."

ParcelPath's numbers show this. The old image was 900 MB, with almost nothing shared. So a new node downloaded all of it: about 11 seconds.

The new image is about 120 MB. Most of that is Microsoft's base and framework layers. Suppose a node already runs another service with the *same* base digest (the exact ID of an image).

Then a new `tracking-api` replica downloads only its own app layer, a few tens of megabytes (illustrative).

> **Where this stops:** a smaller image makes the download shorter, and nothing after it. A 40 MB image with a 10-second readiness check is still slow to serve. Also, services share layers only if they use the same base digest. If their bases differ by even one patch, they share nothing below the app layer.

**Special cases:**

- **Images for more than one CPU type.** A node downloads only the version for its own CPU type. So adding arm64 does not double the download. It does double the build and the security scanning.
- **A registry in another region** adds delay to every download. Keep Azure Container Registry in the same region as the environment. If you run in two regions, copy it to both (geo-replicate).
- **Zone failure and node replacement** put replicas on nodes with empty caches. That is exactly when the full download happens again. So ParcelPath's rehearsal forces new nodes.

> **Aha!** Download time matters most at the worst moments: scale-out onto new nodes, after a new image version, or after a zone failure. A warm node that already has the layers downloads nothing. So your rehearsal must include new nodes and a new image version. If not, it measures only the easy case.

### From "scale out" to "serving well": the start-up chain

Split time-to-serve into steps. Each step has a different fix:

| Step | What happens | What you can change |
|---|---|---|
| Decide | The scaler sees load and asks for replicas | Scale rule, polling, scaling ahead of time |
| Place | The platform finds free space | Warm minimum, workload profile |
| Pull | Layers are downloaded and unpacked | Image size, shared base layers, registry in the same region |
| Start | The process starts and the runtime loads | Native AOT, fewer dependencies |
| Initialise | JIT, DI, config, secrets, EF model | ReadyToRun, composite images, load secrets only when needed, compiled models |
| Warm | Pools fill and busy code is compiled | Warm up on purpose before saying "ready" |
| Admit | The probe passes and ingress adds the replica | Probe period, honest readiness |

**In plain English:** "scale out" is not one event. It is seven steps, one after another. Users get the benefit only when the last step is done.

**The everyday analogy:** a supermarket opens one more till in the Saturday rush.

- The manager sees the queue (decide).
- The manager finds a free till (place).
- A cashier walks over from the stockroom (pull).
- The cashier logs in (start).
- The cashier counts the cash and loads the price list (initialise).
- The first few baskets are scanned slowly (warm).
- Only then does the cashier switch on the "till open" light (admit).

Shoppers do not care how fast the manager saw the queue. They care when the light comes on. Where the analogy fails: a cashier who switches the light on too early only looks slow.

A replica admitted too early gets its full share of requests from the ingress, ready or not. That makes p99 worse for everyone.

Here is the rehearsal of 3 December in these steps:

- Decide and Place took a few seconds. They were fine.
- Pull took 11 s. Start and Initialise took 8 s. Admit took 6 s.
- Nobody had measured Warm at all. It appeared only as the cold replica tax after admission.

The rule that came from this: if a step is not in your logs, you are not planning time for it either. For example, the logs of the 3 December rehearsal had no line for "warm". So nobody could say why the new replicas made p99 worse.

> **Where this stops:** these steps tell you how long one replica takes. They do not tell you how many you need. That is the headroom (spare capacity) formula later in this chapter. Making steps shorter also has a limit. Decide and Place mostly belong to the platform. After a point, the only thing left is to have the capacity before the load arrives.

**Special cases:**

- **Placing a replica can stop.** On a dedicated workload profile, a new replica waits if the profile already has its maximum number of nodes. Check that maximum before peak, not during it.
- **Slow steps make the scaler add too many.** While one group of replicas is still starting, the scaler sees the same high load. So it asks for the next group. That is how the 3 December rehearsal went straight to its maximum of 30.
- **Crash loops look like slow starts.** A replica that fails and restarts shows up as a long time-to-serve in averages. Count restarts separately. Otherwise a bug hides inside a delay number.

> **Watch out!** The "Decide" step has its own delay. On Container Apps, KEDA checks HTTP concurrency (requests being handled at the same time) every 15 seconds. It adds replicas in steps (1, then 4, 8, 16, 32 and so on). For event sources, it checks every 30 seconds. A slow time-to-serve makes this worse. Each step's replicas are late, so the scaler sees more load and asks for more.

### Publishing images without a Dockerfile

Since .NET 7, the SDK can build an OCI (standard format) image directly from `dotnet publish`. It does not run Docker to build. It takes the published output and puts it in a layer on top of a Microsoft base image.

Then it writes the image settings and pushes to a registry or your local container tool.

**In plain English:** the .NET SDK can package your published app as a container image by itself. You get a small, non-root image on a Microsoft base. There is no Dockerfile to copy, change by mistake or forget.

**The everyday analogy:** a furniture factory and a home workshop. The workshop (a Dockerfile) can build anything, including mistakes, like a saw left inside a cupboard. The factory (SDK publishing) builds only the models in its list. But every item comes out the same, measured and packed. Where the analogy fails: the factory will not make special changes. If you really need an operating system package, go back to a workshop. Or ask the platform team to add a model to the list: a reviewed custom base image.

```bash
# Build and push an image for an ASP.NET Core project, no Dockerfile
dotnet publish src/Tracking.Api/Tracking.Api.csproj \
  -c Release -r linux-x64 \
  /t:PublishContainer \
  -p ContainerRegistry=crparcelpath.azurecr.io \
  -p ContainerImageTag=1.42.0
```

How it decides what to build:

- **Base image.** The SDK works it out from the project. It uses `mcr.microsoft.com/dotnet/aspnet` for ASP.NET Core. It uses `runtime` for other apps that need the runtime, and `runtime-deps` for self-contained and Native AOT apps. The tag follows your `TargetFramework`, so `net10.0` gives `10.0`.
- **`ContainerFamily`** adds a variant to that tag. `noble-chiseled` turns `10.0` into `10.0-noble-chiseled`. It is ignored when you set `ContainerBaseImage` yourself.
- **`ContainerRepository`** names the image (default: the assembly name, in lower case). **`ContainerImageTag`** or `ContainerImageTags` set the tags. Since .NET 8 the default is `latest`, which you should never deploy.
- **`ContainerUser`** is the non-root `app` user (by UID) by default on Linux, when you target .NET 8 or later with Microsoft's images.
- **`ContainerPort`** is worked out from `ASPNETCORE_HTTP_PORTS` and similar settings in the base image.
- **`ContainerRuntimeIdentifiers`** (plural) builds an image for more than one CPU type, such as `linux-x64;linux-arm64`, as an OCI image index.
- **`ContainerArchiveOutputPath`** writes a `.tar.gz` file instead of pushing. So your pipeline can scan the image before it reaches the registry.
- **`ContainerImageFormat`** is new in .NET 10. It forces `OCI` or `Docker` manifests, instead of using the base image's format.
- **Console apps** no longer need `EnableSdkContainerSupport` in .NET 10. They behave like web and worker projects.

What it cannot do: **`RUN` commands**. You cannot `apt-get install` anything. If you really need operating system packages, Microsoft says to build a custom base image. Then point `ContainerBaseImage` at it.

> **Aha!** For a platform team, "no `RUN`" is a good thing. Manoj's view: if a service needs operating system packages, that should be a reviewed base image owned by the platform team. It should not be a line that a developer adds to a Dockerfile on a Friday. With SDK publishing, the easy way is also the safe way.

When do you still need a Dockerfile? When you need operating system packages, a custom user, or files from outside the project. Also when a build must run inside a specific container (for example, Native AOT on a CI agent without the native build tools).

The Kubernetes track has a ParcelPath-style [multi-stage .NET 10 Dockerfile](#k8s-containers/h-1-the-net-10-dockerfile) if you need one.

Read the first row and the last row first. Less to look after also means less to download:

| | 2022 Dockerfile | SDK container publish |
|---|---|---|
| What you maintain | A Dockerfile per service, copied into 30 services | One `dotnet publish` and shared settings |
| Base at run time | `sdk`, compiler included | `aspnet:10.0-noble-chiseled-composite-extra` |
| User | root | UID 1654 |
| Tag | A base tag that can move, an app tag typed by hand | Build number, base fixed by digest |
| Size | about 900 MB | about 120 MB |

> **Where this stops:** SDK publishing builds the image. It does not make the image correct. A wrong `ContainerFamily`, missing time-zone data, or start-up code that loads every secret will ship just as easily. It also needs the SDK on the build agent, and registry login details it can find. It has no `RUN` steps or custom build logic at all.

**Special cases:**

- **No tag means `latest`.** A pipeline that forgets `ContainerImageTag` pushes `latest` and writes over yesterday's image. The pipeline sets the tag from the build number, as the notes for Template 1 say.
- **Registry login.** The SDK uses your local stored login (for example after `az acr login`) or the pipeline's sign-in. A publish that works on a laptop fails on an agent that never logged in. The pipeline step in section 4 logs in first.
- **`ContainerBaseImage` beats `ContainerFamily`.** If you set both, the family is ignored without any message. That is how a service "on chiseled" ends up on the full image. Check the base in the published image's settings, not in the project file.

### Choosing a base image for .NET 10

All of these are under `mcr.microsoft.com/dotnet/`. The tags below are minor-version tags that can move. In production, fix the version by digest, and let Renovate or Dependabot (update bots) move you forward.

**In plain English:** the base image is everything under your app. It is the operating system files, and usually the .NET runtime. Choose the smallest one that still has what your code uses.

**The everyday analogy:** renting a flat.

- The full `noble` image is a flat with furniture and a tool box.
- Chiseled is a flat with no furniture. It is clean, with no spare keys left around.
- `-extra` is no furniture plus a kitchen, for people who cook (culture formatting and time zones).
- `runtime-deps` is only walls and water pipes, for people who bring everything with them (self-contained and Native AOT apps).

Where the analogy fails: you cannot bring furniture into a chiseled flat later. There is no package manager. If something is missing, you need a different base.

| Tag family (aspnet unless noted) | What is in it | Use it for |
|---|---|---|
| `10.0` or `10.0-noble` | Ubuntu 24.04, shell, package manager, ICU, tzdata | Development, or when you really need OS packages |
| `10.0-noble-chiseled` | Distroless Ubuntu: no shell, no package manager, no ICU or tzdata, non-root | Most APIs with `InvariantGlobalization` |
| `10.0-noble-chiseled-extra` | Chiseled plus ICU and tzdata | APIs that need culture formatting or `TimeZoneInfo` |
| `10.0-noble-chiseled-composite` and `-composite-extra` | Chiseled. The runtime and ASP.NET Core are compiled ahead of time together as one composite ReadyToRun image | Framework-dependent APIs where start-up matters |
| `10.0-alpine` and `-alpine-composite` | Alpine (musl libc), small, has a shell | Small images where musl is acceptable |
| `10.0-azurelinux3.0-distroless` and variants | Microsoft's Azure Linux, distroless | Teams that use Azure Linux as their standard |
| `10.0-resolute` and `-resolute-chiseled` | Ubuntu 26.04 | Newer OS base, same .NET |
| `runtime-deps:10.0-noble-chiseled` | Only the native libraries, no .NET runtime | Self-contained and Native AOT apps |
| `sdk:10.0-noble-aot` and other `-aot` SDK tags | SDK plus the native build tools for Native AOT | Building AOT apps in a container |

Some things that often surprise teams:

- **Chiseled images have no ICU (culture data) and no time-zone data.** Either set `InvariantGlobalization` to `true` (and handle times in UTC), or use the `-extra` variant. ParcelPath's tracking API shows delivery times in UK local time, so it uses `-extra`.
- **Alpine uses musl, not glibc** (two different C libraries). Most managed code does not care. Native libraries that you depend on might.
- **Composite images** contain the framework compiled as one composite ReadyToRun image. So the runtime and ASP.NET Core start with very little JIT work. Your app's own code is separate. Publish it with ReadyToRun too if you want the same effect there. Check the image docs for composite limits before you mix in self-contained publishing.
- **There are no SDK images for chiseled or distroless.** You build on a normal SDK image and run on a chiseled one.

ParcelPath's three common cases:

| Service | What it needs | Tag it got |
|---|---|---|
| `tracking-api` | EF Core, UK local delivery times, fast start-up | `aspnet:10.0-noble-chiseled-composite-extra` |
| `tracking-edge` | Native AOT, UTC only, invariant culture | `runtime-deps:10.0-noble-chiseled` |
| A rarely used internal admin API | Nothing special | `aspnet:10.0-noble-chiseled` |

> **Where this stops:** a smaller base has fewer operating system packages for you to patch. It does nothing for your own NuGet dependencies. Also, a fixed digest never changes. The image gets no fixes until you rebuild on a newer digest. So the update bot's pull requests must really be merged.

**Special cases:**

- **Invariant mode is stricter than it sounds.** With `InvariantGlobalization` on, creating a culture such as `en-GB` throws a `CultureNotFoundException` by default. It does not silently format dates the invariant way. Find code that depends on a culture before you turn it on.

> **Interview tip:** If asked "which base image?", do not name one tag. Name the questions you would answer:
> - framework-dependent or self-contained;
> - is globalisation (culture support) needed or not;
> - does start-up time matter or not;
> - does anyone need a shell. In production they should not. They get a temporary debug container instead.

### Non-root by default, and what breaks

Since .NET 8, every Linux .NET image has a user called `app` with UID 1654, available as `APP_UID`. The default port moved from 80 to **8080**, because using a port below 1024 needs root.

**In plain English:** the process inside your container runs as a normal user, not as root (the user that can do everything). If someone breaks in through your app, they get only a normal user's rights.

**The everyday analogy:** a hotel key card. Your card opens your room and the lift. It does not open the machine room or the safe behind reception. Where the analogy fails: a guest with a key card can still cause harm in the corridor. A non-root process can still reach the network, the secrets mounted for it, and the database that its identity can sign in to.

Who runs as `app` by default?

- **Chiseled and distroless images: yes.** There is no root shell to use anyway.
- **Images made by SDK container publishing: yes**, because `ContainerUser` is the `app` UID by default.
- **Ordinary `aspnet`, `runtime` and `runtime-deps` images in your own Dockerfile: no.** They run as root by default. Add `USER $APP_UID`.

> **Watch out!** In Dockerfiles, use the **numeric UID**, not the name. The Kubernetes `runAsNonRoot` check can only check a user given as a number. The SDK already refers to `app` by its UID.

What stops working when you move to non-root:

- **Writing to the app folder.** In most images, `/app` belongs to root. Write temporary files to `/tmp` or a mounted volume.
- **Port 80 or 443 in settings.** A fixed `ASPNETCORE_URLS=http://+:80` will fail to open the port. Use `ASPNETCORE_HTTP_PORTS=8080` and set the ingress target port to 8080.
- **Data Protection keys on the local file system.** They disappear with the container anyway. On Container Apps, if you run more than one replica, you must store and protect them in one central place (Blob Storage plus Key Vault).
- **Debugging habits.** `exec` into a chiseled container fails because there is no shell. That is on purpose. Use a temporary debug container or `dotnet-monitor` instead. The rules for that are in [Governing production dumps after a root debug container](#sa-m20/h-q981-governing-production-dumps-after-a-root-debug-container).

Sanjay's rule for ParcelPath is now in the service template: non-root, no shell, no package manager and a base fixed by digest. Each image also gets an SBOM (a list of parts). The supply-chain side is in [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label).

When `tracking-api` moved to non-root in staging, two things failed in the first hour. A diagnostics page wrote a temporary file under `/app`. One environment still set `ASPNETCORE_URLS=http://+:80`. Each took minutes to fix in staging, not hours in production.

> **Where this stops:** non-root is one layer of defence, not a full safety box. It does not stop data theft through the app's own permissions. Use it together with identities that have only the rights they need, and no secrets in environment variables.

**Special cases:**

- **Mounted volumes** may belong to a different user, so writes fail with "permission denied". Check the mount's owner settings in the current docs before you blame the app.
- **Custom CA certificates** (extra trusted certificates) are usually installed with a root command. Do it at build time in a reviewed custom base image, never at start-up.
- **Diagnostics tools** such as `dotnet-monitor` must run as the same user as the app to connect to it. A sidecar (helper container) running as a different UID sees nothing.

### JIT, tiers and why first requests are slow

**In plain English:** .NET ships your code only half compiled, on purpose. The server does the last compile step, one method at a time, the first time each method runs. So the first seconds are slow, and the long run is fast.

A normal .NET app ships **IL**, not machine code. While it runs:

1. The first call to a method makes the **JIT** compile it. It does this quickly, with few optimisations (**tier 0**).
2. Methods that are called often, or have busy loops, are compiled again later with full optimisations (**tier 1**). This uses **dynamic PGO** data (notes on how the code really behaves). The runtime collects it while running tier-0 code.
3. Start-up code runs once. So it never needs tier 1, but it still pays the tier-0 compile time.

This is why a .NET service that runs for a long time can be *very* fast, and why its first seconds are slow. A big ASP.NET Core app compiles thousands of methods before the first response: DI, reading configuration, routing, turning objects into JSON, EF Core, the Azure SDK.

Think of a restaurant kitchen. JIT cooks every dish when it is ordered: perfect once the kitchen is warm, slow for the first guests. **ReadyToRun** prepares the sauces in advance, then finishes each dish when ordered. **Native AOT** is a vending machine: instant and small, but it sells only what was put into it.

Where the analogy fails: a restaurant has slow first guests once a day. A .NET process has them at every start. So every new replica, restart and deployment goes through the slow start again.

A worked example for `tracking-api` (illustrative): the first request to the status endpoint uses several thousand methods across routing, DI, `System.Text.Json`, EF Core and SqlClient. Each takes a fraction of a millisecond to compile at tier 0.

Together that is a second or two of compiling, spread over the first requests, on top of the real work.

"Then let's send one request ourselves before the shoppers come," Neha said.

"One isn't enough, but the idea is right," Kavita said. "That's a warm-up. The readiness probe has to wait for it."

> **Where this stops:** tiers make busy code fast. They do nothing for code that runs once. Turning tiers off does not help either. Then every method is compiled with full optimisation on its first call, which makes start-up slower.

**Special cases:**

- **A long loop in a method called once** would stay at tier 0. So the runtime uses on-stack replacement (it swaps in faster code while the loop is running). This explains why a batch job sometimes speeds up halfway.
- **Profile data does not move between processes.** Dynamic PGO learns inside one process. Every new replica starts learning from zero.

### ReadyToRun: precompiled, still JIT-capable

**In plain English:** ReadyToRun does most of the compiling at build time, so start-up has less to do. It also keeps the original code, so .NET can still optimise the busy parts later.

**The everyday analogy:** part-baked bread. The bakery bakes it most of the way. Your oven finishes it in minutes. The bakery can also bake the popular ones fresh (tier 1) once it knows which they are. Where the analogy fails: part-baked bread works in any oven. R2R code works only on the CPU type and operating system it was built for (the runtime identifier).

ReadyToRun (R2R) compiles your assemblies (compiled .NET files) into native code ahead of time, and **keeps the IL** next to it.

- **Start-up gets faster**, because most methods do not need the JIT the first time.
- **Busy methods are still compiled again** at tier 1 with dynamic PGO. So speed after warm-up stays close to a JIT build. R2R code itself is about tier-0 quality.
- **Assemblies get bigger**, often two to three times, because they hold both IL and native code.
- **It is per platform.** You must publish for a runtime identifier (`-r linux-x64`). A wrong CPU type fails at start-up.
- **Nothing in your code changes.** Reflection (code that inspects code), dynamic loading and expression compilation keep working.

```xml
<PropertyGroup>
  <RuntimeIdentifier>linux-x64</RuntimeIdentifier>
  <PublishReadyToRun>true</PublishReadyToRun>
</PropertyGroup>
```

On a composite base image, the framework is already compiled ahead of time. R2R on your app covers the rest. These two together moved ParcelPath's "runtime and host" step from 2.5 s to under a second (illustrative).

> **Where this stops:** R2R reduces JIT work at start-up. It does not make the download shorter (assemblies get bigger). It does not speed up configuration loading or EF model building. In ParcelPath's 25 seconds it could only help the 2.5-second step, and it did.

**Special cases:**

- **Some code still uses the JIT.** Some generic types that cross assembly boundaries cannot be compiled ahead of time. So an R2R app still compiles a little at start-up. If one path stays slow, look at the runtime's JIT events before you blame R2R.
- **Composite images are more tightly tied.** Ordinary R2R code is designed to keep working after framework updates. A composite image ties your process to the exact framework build inside it. So you patch by rebuilding (see the hard limits below).

### Trimming: removing what you don't call

**In plain English:** trimming removes the parts of your app and the framework that nothing seems to call, so the output is smaller.

**The everyday analogy:** packing for a trip from a list. Anything not on the list stays at home. That is fine until you need the travel adaptor that you use only in emergencies. Code that is reached only through reflection was never on the list. Where the analogy fails: the trimmer warns you about many things it cannot see. A packing list does not.

**Trimming** (`PublishTrimmed`) studies your app and removes code that is never referenced, from your assemblies and the framework. It works only for **self-contained** apps (apps that carry their own runtime). The framework must be part of the output to be trimmed.

- **It makes the output much smaller**, and smaller output downloads faster.
- **It only reads the code, without running it.** Code reached only by reflection, `Type.GetType("...")`, or dynamic loading may be removed. The analyser warns (`IL2026`, `IL2070` and similar) where it cannot prove the code is safe.
- **Libraries must be marked for trimming.** The usual problems are mapping libraries that use a lot of reflection, older serialisers and plug-in loaders.
- **Since .NET 8 the default `TrimMode` is `full`** for all apps. `partial` trims only assemblies that ask for it. Check the current docs if you depend on the old behaviour.

> **Aha!** Trimming alone is a middle step that you rarely want to stop at. If your app is safe to trim, it is nearly ready for Native AOT. That gives a bigger start-up and memory gain. If it is not safe to trim, trimming gives you warnings and risk. For a framework-dependent API on a composite image, do not use trimming at all.

ParcelPath decided quickly. `tracking-api` is framework-dependent, so trimming is not even possible there. `tracking-edge` is trimmed, but only as part of Native AOT, where it is required.

> **Where this stops:** trimming can only prove what reading the code can show. A clean publish with hidden warnings proves nothing.

**Special cases:**

- **A warning from a library you cannot change.** Hiding the warning does not make the code safe. Test that path in the published app, or replace the library.
- **Tell the trimmer what reflection needs.** `[DynamicallyAccessedMembers]` and `[DynamicDependency]` keep exactly what your code inspects with reflection. Keeping a whole assembly also works, but you lose much of the size you saved.
- **Rare paths fail first.** Suppose an error handler formats an exception using reflection. It breaks only when something else has already gone wrong. Test the published app's failure paths too.

### Native AOT: one native binary, a closed world

**Native AOT** (`PublishAot`) compiles your app *and the parts of the runtime it uses* into one native program file, with no JIT while running.

**In plain English:** Native AOT does *all* the compiling at build time and ships no compiler. The result starts almost instantly and uses little memory. But it can only run code that the build could see.

**The everyday analogy:** a printed phrase book and a live translator. The phrase book opens instantly and fits in your pocket. But if you need a sentence that was not printed, you are stuck. The translator (the JIT) can say anything, after they arrive and sit down. Where the analogy fails: at publish time, the AOT compiler tells you about most sentences it could not print. A phrase book never warns you.

What you get:

- **Start-up in tens to low hundreds of milliseconds**, because there is nothing to JIT and no IL to load.
- **Lower memory**, because there is no JIT, no IL, and less runtime data about types.
- **Small images**, because the base is `runtime-deps` (no .NET runtime) and the program file holds only what it uses.

What it costs:

- **A closed world** (nothing new can be added while running). No dynamic loading (`Assembly.LoadFile`). No code generation at run time (`System.Reflection.Emit`). Trimming is required. `System.Linq.Expressions` runs in interpreted mode, so compiled expression trees get slower, not faster.
- **Source generators (code written at build time) instead of reflection.** `System.Text.Json` must use a `JsonSerializerContext`. Minimal APIs use the Request Delegate Generator. Configuration binding uses its source generator.
- **You cannot build for another operating system.** You can build for x64 or arm64 from the other, but you must build Linux programs on Linux. A program built on one Linux version works on that version or newer. So build on the oldest version you support, or inside Microsoft's `-aot` SDK image.
- **Speed after warm-up can be a little lower** than a JIT build with dynamic PGO. There is no tier-1 compile using data from the running app. Measure your own service.
- **Diagnostics change.** Many common tools work, but some do not. You also need the separate symbol file to read native call stacks. Read the Native AOT diagnostics docs before your first incident, not during it.

A project with `PublishAot` still runs with the JIT when you `dotnet run` it or test it on your machine. The full AOT check happens at **publish**. This gap caused a well-known failure, studied in [Native AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed).

The tests passed with the JIT, and production ran a different program.

> **Watch out!** Microsoft's promise has a condition. If the publish shows **no AOT warnings**, the app should behave like the JIT build. Treat AOT and trim warnings as errors in the publish job. Test the published container, not the source code.

The two side by side, from ParcelPath's rehearsal environment (illustrative):

| | `tracking-api`, R2R on composite | `tracking-edge`, Native AOT |
|---|---|---|
| Image | about 120 MB | about 40 MB |
| Process start to listening | about a second | tens of milliseconds |
| Memory in use at the same request rate | the starting point | well under half |
| Uses EF Core | yes | no |

> **Where this stops:** Native AOT fixes start-up and memory. It does not fix a slow probe, a slow dependency or a slow algorithm. It does not make requests faster after warm-up. If replicas live for days, you hardly notice AOT's main gain.

**Special cases:**

- **`Assembly.Location` is an empty string** in a Native AOT app. Code that finds files "next to the DLL" breaks. Use `AppContext.BaseDirectory`.
- **Generic types created at run time** with `MakeGenericType` give warning `IL3050`, and may throw when they run. Fix the code. Do not just hide the warning.
- **Keep the symbol file.** To read native call stacks in a crash dump, you need the separate symbol file from the *same* build. Save it with the pipeline artefact, or you cannot read the dump.

### What works with Native AOT in .NET 10

**ASP.NET Core.** The supported app types are **minimal APIs, gRPC and worker services**. This is the feature table on Learn, at the time of writing:

| Supported | Partial | Not supported |
|---|---|---|
| CORS, gRPC, health checks, HTTP logging, JWT bearer authentication, localisation, output caching, rate limiting, request decompression, response caching, response compression, URL rewrite, static files, WebSockets | Minimal APIs, SignalR | MVC, Blazor Server, OData, Session, SPA, other authentication schemes |

`WebApplication.CreateSlimBuilder` starts with the minimum:

- no HTTPS or HTTP/3 in Kestrel (TLS ends at the ingress);
- no IIS integration;
- no hosting startup assemblies;
- fewer logging providers;
- no regex route constraints.

You can add HTTPS back with `UseKestrelHttpsConfiguration`. The `webapiaot` template sets all of this up, including the JSON source generator.

**EF Core.** Teams often get this part wrong. EF Core's Native AOT support depends on **precompiled queries**. At publish time, EF finds your LINQ queries and writes C# interceptors (code that replaces each call).

They hold the final SQL and the code that builds objects from rows. The EF docs say clearly that NativeAOT and query precompilation are **"highly experimental"** and **not yet suited for production use**. They list real limits:

- **Dynamic queries cannot be precompiled**, such as a `Where` added only when a filter is set.
- **LINQ query syntax** (`from ... select`) is not supported.
- **Providers must support it.**
- **Value converters that capture state** are not supported.
- **Publishing still shows trim and AOT warnings.**

So ParcelPath's tracking API, which uses EF Core on Azure SQL Database, **stays on the JIT**, with ReadyToRun and a composite image. EF's **compiled model** (`dotnet ef dbcontext optimize`) *is* ready for production. It reduces model-building time at start-up for big models.

That is what Kavita used. Check the EF Core 10 docs for any change in AOT status before you make plans. The current page still shows the experimental warning.

> **Where this stops:** "supported" in the feature table means the feature can work with AOT. It does not mean every way of using it works. "Partial" means some ways of using the API are not supported. Read the notes on Learn before you assume your case is covered.

**Special cases:**

- **Regex route constraints** are not registered by `CreateSlimBuilder`. A route such as `{trackingNumber:regex(...)}` fails when the endpoints are built. Check the value in the handler, or add the constraint back as the docs show.
- **Anonymous types and `object` returns** cannot be described by the source generators. Return named records through `TypedResults`.
- **Azure SDK clients and other packages** differ. Many are marked as safe for trimming and AOT, and some still warn. Each package's publish warnings tell the truth for your build.

> **Mini-challenge:** Neha made a first trial of `tracking-edge`. It used `CreateBuilder`, returned `Results.Ok(new { status, eta })`, and published with four warnings that nobody read. All the unit tests passed. What happens when it runs as Native AOT, and what are the three fixes?
>
> <details><summary>Answer</summary>
>
> The tests ran with the JIT, where JSON made by reflection still works. So they proved nothing about the AOT program. In the published app, the anonymous type cannot be in any `JsonSerializerContext`. So turning that response into JSON fails at run time. It is the same kind of failure as the empty-JSON story below. The three fixes:
> - a named record registered in the context, with `TypedResults` so the generator knows the type;
> - AOT and trim warnings as build errors;
> - contract tests (tests of the agreed request and response) against the published container.
>
> </details>

> **Interview tip:** "Can we use Native AOT with EF Core?" The honest answer in December 2026: "It exists, it is experimental, and the docs say not for production. For services with EF, I would use ReadyToRun plus a compiled model. I would use Native AOT for small services that do not use EF. Examples are an edge cache, a gRPC fan-out or a queue worker." Then show that you know *why*: dynamic LINQ cannot be analysed before it runs.

### Start-up, memory and throughput: the trade-off

Each option gives you something and costs you something:

| Option | Start-up | Memory | Speed after warm-up | Image | What works |
|---|---|---|---|---|---|
| JIT, framework-dependent | Slowest | Highest | Best, with dynamic PGO | Medium (shared runtime layer) | Everything |
| JIT on a composite image | Faster | High | Best | Medium | Everything framework-dependent |
| ReadyToRun on a composite image | Fast | High | Near best | Medium-plus | Everything, per RID |
| Self-contained and trimmed | Medium | Medium | Near best | Small | Trim-safe code only |
| Native AOT | Fastest | Lowest | Good, sometimes slightly lower | Smallest | Closed world, no EF Core in production |

**In plain English:** every publish option moves work between build time and run time. Work done at build time makes start-up fast. Work left for run time keeps your code flexible.

**The everyday analogy:** choosing delivery vehicles. A large van (JIT) carries anything but takes a while to load. A cargo bike (Native AOT) leaves as soon as you get on, but takes only small parcels. A delivery company uses both, chosen for the route. Where the analogy fails: you cannot change vehicle for each trip. The publish mode is fixed for each build. So you choose per service, not per request.

```mermaid
quadrantChart
  title Publish options for ParcelPath services, illustrative
  x-axis Low compatibility --> High compatibility
  y-axis Slow start-up --> Fast start-up
  quadrant-1 Best of both, rare
  quadrant-2 Fast but restrictive
  quadrant-3 Avoid
  quadrant-4 Safe default, slow start
  JIT on SDK image: [0.95, 0.1]
  JIT on chiseled: [0.92, 0.3]
  R2R on composite: [0.88, 0.62]
  Trimmed self-contained: [0.45, 0.5]
  Native AOT: [0.2, 0.95]
  AOT with EF Core: [0.08, 0.9]
```

*ReadyToRun on a composite image is the sensible default for APIs that use EF a lot. Native AOT is for small services that can live in a closed world.*

The decision, per service:

```mermaid
flowchart TD
  A["Service to publish"] --> B{"MVC, Blazor Server,<br/>OData or plug-ins?"}
  B -->|"Yes"| R2R["JIT plus ReadyToRun<br/>on a composite image"]
  B -->|"No"| C{"EF Core LINQ<br/>on the hot path?"}
  C -->|"Yes"| R2R
  C -->|"No"| D{"Many replicas or<br/>frequent scale from zero?"}
  D -->|"No"| R2R
  D -->|"Yes"| E{"Zero AOT warnings<br/>after publish?"}
  E -->|"No"| F["Fix or replace dependencies,<br/>stay on R2R meanwhile"]
  E -->|"Yes"| AOT["Native AOT on<br/>runtime-deps chiseled"]
```

*Native AOT is a choice for each service, not a rule for all. The leadership version of this argument is in [Native AOT as a mandate versus service by service](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service).*

> **Mini-challenge:** ParcelPath's `notification-worker` reads Service Bus messages. It builds a push message from a small template and calls a push provider over HTTP. It has no EF Core and uses `System.Text.Json`. It scales from 2 to 80 replicas by queue length during the 06:00 push. Which publish option would you choose, and what would you check first?
>
> <details><summary>Answer</summary>
>
> It is a strong choice for Native AOT: a worker service with no EF Core and sharp changes in replica count. Its scaler adds replicas exactly when delay matters. First check that `dotnet publish` with `PublishAot` gives zero warnings, especially from the Service Bus client and the template library. Check that every message and data type is registered in a `JsonSerializerContext`. Then run the published container against a real queue in the pipeline. If the template library uses reflection or `Reflection.Emit`, replace it, or stay on ReadyToRun until it is fixed.
>
> </details>

### Memory in containers, in one paragraph

Native AOT and fewer dependencies reduce the basic memory use. But the GC (garbage collector, which frees unused memory) still decides how much memory you use under load. Since .NET 9, Server GC uses **DATAS** by default.

DATAS changes the number of memory areas (heaps) to match the load. The GC also respects container memory limits. GC modes and limits are the subject of [Chapter 2](#net-async-memory).

The Kubernetes view is in [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter). What matters here is how you measure. Compare memory in use per replica at the *same* request rate. For example, a replica that rests at night always looks small. Compare two replicas at 100 requests a second each.

A cheaper replica lets you keep more warm replicas for the same money.

### Probes for .NET: startup, readiness and liveness

[Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) teaches probes in depth. In one line each:

- **Startup**: "Am I still starting?" Until it passes, the other probes do not run. If it fails for too long, the container restarts.
- **Readiness**: "Should you send me traffic?" If it fails, the replica gets no more traffic, but it is not restarted.
- **Liveness**: "Am I stuck for good?" If it fails, the container restarts.

**In plain English:** with probes, the platform asks your replica three questions again and again on a timer. The answers decide whether it waits, gets traffic or is restarted.

**The everyday analogy:** a restaurant opening for the evening.

- Startup asks: "Are the lights on and the doors open?"
- Readiness asks: "Is the kitchen ready to take orders?" If not, the host sends guests to the other branch.
- Liveness asks: "Has the chef fallen down?" If so, call another chef.

Where the analogy fails: a host sees a struggling kitchen at once. A probe looks only once in each period. So a replica can be ready but waiting for up to a whole period.

What is special to .NET and to Container Apps:

1. **Readiness must mean warm.** ASP.NET Core starts listening as soon as the `StartAsync` methods of hosted services return. In .NET 10, `BackgroundService.ExecuteAsync` runs fully on a background thread. So warm-up code written there no longer delays listening (the story is in [Cache warm-up no longer blocks start-up in .NET 10](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10)). Let readiness pass only after a clear "warm-up finished" flag is set.
2. **Container Apps adds default probes** when ingress is on and you define none. These are a TCP startup probe (1 s period, 240 failures allowed) and a TCP liveness probe. There is also a TCP readiness probe (5 s period, 3 s initial delay, 48 failures). A **TCP** probe passes as soon as Kestrel accepts connections. That is before your app is warm. Define HTTP probes yourself.
3. **Liveness must not check dependencies** (other services you call). Suppose Azure SQL Database is slow and liveness checks it. Then every replica restarts at once. You have turned a slow database into a full failure. See [Why a liveness probe that checks the database kills the whole cluster](#k8s-pod-lifecycle/h-why-a-liveness-probe-that-checks-the-database-kills-the-whole-cluster).
4. **Readiness can say "no" while shutting down.** When the container gets `SIGTERM` (the stop signal), set readiness to unhealthy. Keep serving the requests already in progress, and let `HostOptions.ShutdownTimeout` finish the rest. Keep that timeout shorter than the platform's termination grace period (the time it waits before killing the process). Check the current Container Apps docs for its default.
5. **Probe timing is part of time-to-serve.** A 10-second readiness period adds up to 10 seconds to every new replica. Use a short period for readiness. For startup, allow many failures.

```mermaid
stateDiagram-v2
  [*] --> Booting
  Booting --> Warming: startup probe passes, process listening
  Warming --> Ready: warm-up done, readiness passes
  Ready --> NotReady: readiness fails or SIGTERM
  NotReady --> Ready: readiness passes again
  NotReady --> Draining: SIGTERM received
  Ready --> Restarting: liveness fails 3 times
  Booting --> Restarting: startup threshold exceeded
  Draining --> [*]: in-flight requests done
  Restarting --> Booting
```

*Only the Ready state gets traffic. ParcelPath's old probe let replicas become Ready only on a 10-second check. The TCP default would have let them in before they were warm.*

The period matters more than it seems. With a 10-second readiness period, a replica that becomes warm just after a check waits almost 10 seconds. On average it waits about 5.

During the 06:00 push, ParcelPath added 18 replicas. At 5 waiting seconds each, that is 90 replica-seconds of warm capacity doing nothing at the worst moment (illustrative). With a 1-second period, the worst case is one second.

> **Where this stops:** a probe sees one replica. It cannot tell you that the whole service is healthy. A readiness check that calls shared dependencies can remove every replica from traffic at once. It is the same trap as liveness, only without the restarts.

**Special cases:**

- **Busy replicas can fail probes.** Under heavy load, a probe can time out. It marks a busy but healthy replica as not ready. That moves its load to the others, which then fail too. Keep the readiness check cheap. Give it a timeout of more than a second. Do not run it through work that waits behind user requests.
- **The startup limit is shorter than the warm-up.** Suppose the startup probe gives up before the warm-up's own timeout. Then a slow database day becomes a restart loop. ParcelPath's startup probe allows about 45 seconds. Its warm-up stops after 30 at most.
- **Ingress may still send requests after `SIGTERM`.** Keep serving during shutdown instead of stopping at once. That is why the shutdown timeout is 20 seconds, not zero. The general pattern is in [Graceful shutdown: leaving without slamming the door](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door).

> **Mini-challenge:** another team makes readiness check both Azure Cache for Redis and Azure SQL Database, "so we never send traffic to a broken replica". Redis then has a 40-second failover (switch to a backup). What do users see, and what should readiness check instead?
>
> <details><summary>Answer</summary>
>
> All replicas share the same Redis, so all fail readiness at the same moment. The ingress has no ready replicas left. Users get errors for 40 seconds, even for requests that never needed Redis. Readiness should check only things local to this replica: warm-up has finished, and it is not shutting down. Handle dependency failures in the request path, with timeouts, circuit breakers (which stop calls to a failing service) and fallbacks. There, a cache miss can go to SQL instead.
>
> </details>

> **Try this yourself:** Start any ASP.NET Core app in a container. Send it load with a test tool the moment the port opens. Draw the delay of the first 500 requests. Then add a warm-up that runs one real request path before readiness passes, and do it again. The difference is the cold replica tax that your users pay on every scale-out.

### Where .NET runs on Azure

"Why don't we put everything in one place?" Vikram asked. Manoj pointed at the label printer. "That one works in waves and sleeps at night. The tracking API never sleeps."

ParcelPath uses three of the four main places to run .NET on Azure. The general comparison of Azure compute is in [Azure App Service](#azs-compute/h-azure-app-service), [Azure Container Apps](#azs-compute/h-azure-container-apps) and [Azure Functions](#azs-compute/h-azure-functions). Here is the .NET view.

**The everyday analogy:** four ways to give a team a place to work.

- App Service is an office with services included: desks, cleaning and reception. You bring the people.
- Container Apps is a shared work floor. It adds desks as the team grows and takes them back at night.
- Functions is a desk booked for one task. Nobody is there until a task arrives.
- AKS is renting the whole building and running the building staff yourself.

Where the analogy fails: an office does not change how you work. A host does change your code. Triggers, probes, start-up limits and keeping no local state all affect it.

#### App Service, on Linux or Windows

App Service runs your app on managed VMs (virtual machines) in an **App Service plan**. You deploy code (or a container). You get deployment slots (separate copies you can swap), built-in sign-in, autoscale and a health check feature.

- **Linux** is the default for new .NET apps. It runs your code on Microsoft's .NET image, or your own container.
- **Windows** is for apps that need Windows-only libraries, IIS features, or .NET Framework. You can run Windows containers too, but the images are much bigger.
- **Health check** calls a path you choose on every instance once a minute. After 10 failures by default, the instance is removed from the load balancer. You can set this from 2 to 10 with `WEBSITE_HEALTHCHECK_MAXPINGFAILURES`. An instance that is unhealthy for an hour is replaced. It is useful only with two or more instances. It is also used to check new instances during scale-out.
- **Slot swaps warm up first.** Point the warm-up at a real path (`WEBSITE_SWAP_WARMUP_PING_PATH`), so a swap does not give users cold instances.

The App Service settings that matter at peak are in [App Service: affinity off, health check on, autoscale that scales out fast](#sd-scaling/h-app-service-affinity-off-health-check-on-autoscale-that-scales-out-fast).

> **Where this stops:** Health check removes bad instances. It does not warm up new ones. Warm-up is a separate job, done by the swap warm-up path and by your own code.

**Special cases:**

- **Session affinity (send a user to the same instance) is on by default.** APIs that keep no state should turn it off. If not, new instances only get new users. The details are in [Sticky sessions: how they work, and why they hurt](#sd-scaling/h-sticky-sessions-how-they-work-and-why-they-hurt).

#### Container Apps: scale rules and revisions

Container Apps runs containers on a managed platform built on Kubernetes, with KEDA (event-based scaling) and Envoy (a proxy). You do not see Kubernetes itself. ParcelPath runs 37 of its 40 services here. The two App Service apps move here in January, after peak.

**Scale rules.** There are three kinds:

- **HTTP** (requests at the same time per replica, default 10);
- **TCP** (connections at the same time);
- **custom**, which is any KEDA `ScaledObject` scaler: Service Bus queue length, CPU, memory, or the **cron** (timed) scaler for planned capacity.

Defaults to know:

- Minimum replicas are **0** by default, and the maximum is **10**. You can set it up to 1,000.
- If there are several rules, scaling starts when **any** rule's condition is met.
- Scale-up has no waiting window. Scale-down waits **300 seconds**.
- The wanted number is `ceil(current metric / target)` (rounded up). Each step is limited to about double.
- With ingress off and no rule or minimum, an app scales to zero and never wakes up.

**Revisions.** A revision is a fixed copy of the `template` section: image, containers, probes, scale rules. Any change in `template` creates a new revision. A change in `configuration` (secrets, ingress, revision mode) does not.

- **Single** revision mode (the default) keeps the old revision serving until the new one is ready. The new one must be created, scaled to the old replica count, and pass startup and readiness probes. So there is no downtime by default, *if* readiness is honest.
- **Multiple** revision mode lets you split traffic by percentage. You can use **labels** to get a stable URL for each revision. This gives blue-green releases (two full versions, then switch) and canaries (a small share first).
- **Deployment labels** mode is in preview at the time of writing.

> **Watch out!** Microsoft's scale docs say to use **single** revision mode with event scale rules that are not HTTP, such as Service Bus or cron. Do you want canaries for a service with a cron rule that scales ahead? Read the current guidance first, or do the canary for that service another way.

**The everyday analogy:** KEDA is a shift manager. Every few seconds the manager looks at the queue and calls in more staff, at most about double each time. A revision is a numbered version of the staff plan. The old one stays on the wall until the new one is checked. Where the analogy fails: a manager can see a bus full of customers arriving. The scaler reacts only to load that has already arrived. That is why ParcelPath adds a cron rule for the push it knows is coming.

Take the HTTP rule in the rehearsal on 10 December. Little's law (requests in progress = requests per second × time each takes) gives the number:

- About 2,600 requests a second, each about 86 ms, is about 224 requests in progress.
- With a target of 8 per replica, the wanted count is `ceil(224 / 8)` = **28**.
- The cron rule already kept 24, so the HTTP rule added 4.
- At 260 in progress it would have asked for 33, and stopped at the maximum of 30 (illustrative).

> **Where this stops:** `maxReplicas` is a fixed upper limit, on purpose. Above it, delay rises instead of the replica count. That is a good choice only if the limit protects something real. ParcelPath's limit protects the number of connections that Azure SQL Database allows.

**Special cases:**

- **A cron rule repeats.** It keeps its replicas every morning until someone removes it. A forgotten peak-week rule can keep 24 replicas all January. Put its removal in a task with a date.
- **Time zones in cron rules.** With `Europe/London`, 05:30 stays 05:30 local time when the clocks change. With UTC, the push and the minimum replicas are an hour apart for half the year.
- **Scale-down waits 300 seconds.** That keeps replicas between waves of traffic, which is good. But after a load test, you keep paying for five more minutes.

Choosing between Container Apps and AKS for all your services is a separate chapter: [AKS vs Azure Container Apps](#k8s-aks-vs-aca). Scale rules for HTTP APIs, with a warm minimum, are in [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum).

#### Azure Functions: isolated worker and Flex Consumption

**Two process models, one supported.**

- The **in-process model** ran your code inside the Functions host's own .NET process. Its last version was .NET 8, and **support ended on 10 November 2026**. Apps keep running but get no security updates or fixes.
- The **isolated worker model** runs your code in a separate .NET process. That process talks to the host over gRPC. You choose your .NET version (.NET 8, 9, 10 and 11 are listed for Functions 4.x). You use normal `IHostApplicationBuilder` DI and middleware. You can use **ASP.NET Core integration** (`ConfigureFunctionsWebApplication`) for HTTP triggers. New projects use `Azure.Functions.Sdk` as the project SDK.

The isolated model starts a little slower, because there are two processes. Microsoft's improvements win back most of that time:

- up-to-date worker packages;
- ReadyToRun built for the host's runtime identifier;
- on plans that use `netFrameworkVersion`, **placeholders** (`WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED=1`).

The full story of the slower start is in [Isolated worker cold start regression](#sa-m01/h-q23-isolated-worker-cold-start-regression).

**Flex Consumption** is now the serverless plan (you do not manage servers) that Microsoft recommends:

- **Linux only.** It does not support the in-process model.
- **Instance sizes** of 512 MB, 2,048 MB (the recommended default) and 4,096 MB.
- **Scales to zero**, up to **1,000** instances, with **per-function scaling**. HTTP triggers scale as one group. Blob triggers scale as another group, Durable Functions as another, and every other function on its own.
- **Always-ready instances** for each group or function. They are warm before load arrives, and the on-demand scale-out rate does not limit them. You pay a basic fee for them.
- **VNet integration** (connect to your private network), and **one app per plan**.
- **No deployment slots.** Use the site update strategy (rolling updates are in preview) and the documented way to roll back.
- **The host must start within 30 seconds**, and you cannot change this. A slow `Program.cs` fails here. It is not just slow.
- **A default limit of 250 cores per region.** All Flex apps in one subscription and region share it, including always-ready instances.

How a cold start works, and the comparison between always-ready and Premium, are in [Cold start anatomy on Windows Consumption](#sa-m01/h-q12-cold-start-anatomy-on-windows-consumption) and [Flex always-ready versus Premium pre-warmed](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed).

**The everyday analogy:** taxis at a station late at night. If no taxi is waiting, the first passenger waits for one to arrive. That is the cold start. Always-ready instances are like paying two drivers to wait there. Where the analogy fails: a taxi takes one passenger group at a time. One Functions instance runs many tasks at once. So two warm instances can handle the whole first wave of packers.

> **Where this stops:** always-ready removes the cold start for the first requests of a group. It does not help with a burst bigger than those instances can handle. Past that, on-demand instances still start cold, only faster with ReadyToRun.

**Special cases:**

- **Per-function scaling also has a bad side.** Always-ready instances for the `http` group do not warm the app's queue-triggered functions. Those scale on their own.
- **The regional limit is shared.** A load test on another Flex app in the same subscription and region can use up the cores that label-print needs. Ask for a bigger limit before peak, not on the day.
- **No slots means rollback is a new deploy.** Keep the previous package where the pipeline can find it.

> **Watch out!** Native AOT is not a documented option for the Functions isolated worker. Microsoft's speed guidance for .NET functions is ReadyToRun plus the platform improvements above. Do not promise AOT cold starts on Functions.

#### AKS

AKS gives you Kubernetes itself. You size the node pools. You get DaemonSets, operators, service meshes, admission control, and image caching and tuning on each node.

Choose AKS when you need those things, not only because you use containers. For example, a team that must run its own operator on every node needs AKS. A team with 37 quiet APIs doesn't. ParcelPath does not run AKS. Two weeks before peak is not the time to start.

The full comparison, with scores on twelve points, is in [The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook).

#### The chooser

```mermaid
flowchart TD
  A["A .NET workload to host"] --> B{"Event-driven, bursty,<br/>short executions?"}
  B -->|"Yes"| FN["Azure Functions<br/>isolated worker, Flex Consumption"]
  B -->|"No"| C{"Needs Kubernetes APIs,<br/>operators or node control?"}
  C -->|"Yes"| AKS["Azure Kubernetes Service"]
  C -->|"No"| D{"Containerised service,<br/>KEDA scaling or revisions?"}
  D -->|"Yes"| ACA["Azure Container Apps"]
  D -->|"No"| E{"Windows-only dependencies<br/>or .NET Framework?"}
  E -->|"Yes"| ASW["App Service on Windows"]
  E -->|"No"| ASL["App Service on Linux"]
```

*Start at the top and stop at the first yes. Most ParcelPath APIs stop at Container Apps. The label printer stops at Functions.*

> **Mini-challenge:** Divya asks for a nightly job that works out delivery estimates again for about 2 million open parcels (illustrative). It runs for about 40 minutes at 01:00. It needs EF Core, and nobody waits for it. Where does it run?
>
> <details><summary>Answer</summary>
>
> Not as an API replica that is always on. It would do nothing 23 hours a day. Not on AKS, which ParcelPath does not run. The natural choice is a scheduled job on the Container Apps environment that the team already runs. It runs a container until the work is done, on a cron schedule, and costs nothing in between. Functions on Flex Consumption could also work. But one 40-minute run does not fit well with limits on how long one run may take, so check the current limits first. Start-up time hardly matters here. So plain JIT or ReadyToRun is fine: no Native AOT, and EF Core stays.
>
> </details>

| | App Service | Container Apps | Functions, Flex Consumption | AKS |
|---|---|---|---|---|
| What you deploy | Code or container | Container | Code package, container in preview | Container |
| What triggers scaling | Autoscale rules on plan metrics | KEDA: HTTP, TCP, events, cron | Events, for each function group | HPA, KEDA, cluster autoscaler |
| Scale to zero | No | Yes | Yes | With add-ons |
| Warm minimum | Minimum instances | `minReplicas` | Always-ready instances | Minimum replicas and nodes |
| Safe rollout | Slots and swap | Revisions, traffic split | Site update strategy | Deployments, Argo or Flux |
| Windows | Yes | No | No | Windows node pools |
| You run | Plan | Environment | Almost nothing | Cluster, nodes, add-ons |

### Treat a memory dump like a copy of production data

A **dump** is a file with the memory of a running process. It's very useful for finding a fault. It can also hold anything the process held: names, addresses, access tokens and passwords.

Think of photographing every desk in an office to find one lost paper. You find the paper, and you also keep a picture of everything else.

Capturing a dump in a container often needs extra tools or extra rights. A temporary debug container with high rights can reach far more than the one process. So agree the rules **before** an incident.

| Question | A good rule |
|---|---|
| Who may capture? | A small named group, with access that ends by itself |
| Who approves? | A second person, noted in the incident record |
| Is a smaller capture enough? | Try counters, a trace or `dotnet-gcdump` first |
| Where is it stored? | Encrypted storage in the same region, never a laptop or chat |
| Who can read it? | Only the people working on the fault |
| When is it deleted? | On a set date, and someone checks |

A `gcdump` holds object types and sizes, not the field values, so it's the safer first step for a memory question. It does start a full collection, which can pause a large app for a long time.

**After the work,** remove the debug container and the extra rights. Write down who captured what, when and why. If secrets may have left the safe place, change them.

**The common mistake** is to ban dumps completely. Then, in the next incident, someone takes one anyway, without any rules. A short, approved path is safer than a ban.

## Boundaries, trade-offs and anti-patterns

Each choice has a price, and somebody pays it. Often it's the person who has to repair the service at night.

### When to use it

"So Native AOT everywhere?" Neha asked. "It starts in no time."

"Ask first who waits for the start," Kavita said. "`tracking-edge` starts often, and it's small. The admin API starts rarely, and nobody waits."

Go through the list with one service of your own in mind:

- **SDK container publishing** for every standard ASP.NET Core, worker and console service. You get non-root images on Microsoft bases, with no Dockerfile to fall out of date.
- **Chiseled images** for production by default. **`-extra`** when you need ICU or time zones. **composite** when start-up matters and you are framework-dependent.
- **ReadyToRun** for any service that scales out under load or restarts often, especially on a composite image.
- **Native AOT** for small services that keep no state, with many replicas or frequent starts from zero. Examples are edge caches and gRPC fan-outs (one request sent to many services). Also queue workers, command-line tools and sidecars.
- **EF Core compiled models** for big models in services that start often.
- **A warm-up that readiness waits for**, for every API that users call.
- **Scaling ahead of time** for traffic you can predict, such as a 06:00 push or a sale start. Add rules that react to load on top.
- **The isolated worker on Flex Consumption** for new and moved .NET functions.

### When NOT to use it

Divya wanted the retailer portal on the new platform before the rush. "Two weeks before peak?" Manoj asked. "Then we learn the new platform's surprises together with the retailers." The portal stayed where it was. Most points below are good ideas at the wrong time or place.

- **The SDK image to run the app.** Never.
- **Native AOT for EF Core services in production**, while EF's support is experimental.
- **Native AOT as a rule for every service.** Decide for each service with a scoring guide.
- **Trimming a framework-dependent app** (it is not possible). Or trimming an app that uses a lot of reflection, to save a few megabytes.
- **TCP or default probes for APIs** whose first requests are slow. They let cold replicas take traffic.
- **Liveness checks that call databases or other services.**
- **Scale-to-zero for APIs where delay matters a lot**, at peak. A user pays the cold start. The comparison is in [Scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost).
- **Moving to a new platform two weeks before peak.** Fix the image, the start-up and the probes on the platform you have.
- **`latest` as a deploy tag**, or base tags that can move in production.

### Hard boundaries and costs

You can't argue with these limits. You can only know them early. For example, a developer with a Windows laptop can't build the Linux AOT program there.

- **Native AOT cannot build for another operating system.** Linux AOT builds need a Linux agent with the native build tools, or the `-aot` SDK image.
- **AOT programs depend on the libc (C library) version of the build machine.** Build on the oldest Linux version you will run on.
- **ReadyToRun output is for one runtime identifier** and takes more disk space. A wrong RID fails at start-up.
- **Chiseled images have no shell.** Your incident tools must work without `exec`. Practise this on a calm afternoon, not at 06:05 in peak week.
- **Composite images tie your app to the exact framework build in the image.** Patch by rebuilding on the new base.
- **Flex Consumption is Linux-only.** It allows one app per plan, has no slots, has a 30-second limit for host start-up, and shares a regional core limit.
- **The in-process Functions model and .NET 8 have had no support since 10 November 2026.** Linux Consumption cannot run .NET 10, and ends on 30 September 2028.
- **Container Apps advises single revision mode with scale rules that are not HTTP.** That limits traffic-split canaries for those apps.

> **Mini-challenge:** `returns-api` moves to Container Apps in January. Someone then suggests scale-to-zero for it to save money. At night it gets a few requests an hour. By day, `retailer-portal` calls it and waits for the answer while a retailer waits. Yes or no?
>
> <details><summary>Answer</summary>
>
> Not as one rule for all hours. By day, a retailer would hit a cold start just after clicking. So keep a warm minimum of at least one replica. Keep two if you want a zone failure to pass unnoticed. At night, scale-to-zero is acceptable if the portal can accept a slow first call and nothing else depends on it. A cron rule can keep the daytime minimum and release it at night. That saves most of the money, without cold starts in working hours.
>
> </details>

> **How to choose:**
> - Ship every service as a non-root chiseled image built by the SDK, fixed by digest.
> - For services that use EF a lot, or MVC, publish ReadyToRun on a composite image. Let readiness pass only after a real warm-up.
> - For small services with no state and many replicas, publish Native AOT on `runtime-deps` chiseled. Make zero AOT warnings a build rule, and test the published container.
> - Host container APIs on Container Apps with HTTP probes, a warm minimum and a cron rule that scales ahead of known peaks.
> - Run event-driven .NET code on the isolated worker on Flex Consumption with always-ready instances.
> - Leave App Service apps where they are until a planned move.

## Templates, formulas and checklists

These give you safe container defaults, publish profiles, a start-up budget and commands to measure it.

### Template 1: container defaults for every service

"Last time, a template gave us thirty bad images," Sanjay said. "Why a template again?" Manoj had an answer: "Because now we repair one file, not thirty."

ParcelPath puts this in the `Directory.Build.props` file at the top of the repository. So every service gets the same image rules. A service changes only what it must.

```xml
<Project>
  <PropertyGroup Condition="'$(IsPublishable)' != 'false'">
    <!-- Registry and naming: one place, no drift -->
    <ContainerRegistry>crparcelpath.azurecr.io</ContainerRegistry>
    <ContainerRepository>parcelpath/$(MSBuildProjectName.ToLowerInvariant())</ContainerRepository>

    <!-- Production default: distroless, non-root, Ubuntu 24.04 -->
    <ContainerFamily>noble-chiseled</ContainerFamily>
    <ContainerUser>1654</ContainerUser>
    <ContainerImageFormat>OCI</ContainerImageFormat>

    <!-- Every image says where it came from -->
    <ContainerVendor>ParcelPath</ContainerVendor>
    <PublishRepositoryUrl>true</PublishRepositoryUrl>

    <!-- Linux x64 by default; services opt in to arm64 after testing -->
    <RuntimeIdentifier>linux-x64</RuntimeIdentifier>
  </PropertyGroup>
</Project>
```

Notes:

- **Setting `ContainerUser` clearly** is extra safety. The SDK already uses the `app` UID by default.
- **The tag is never set here.** The pipeline passes `ContainerImageTag` with the build number. So `latest` never exists in the registry.
- **Fixing the base by digest:** set `ContainerBaseImage` with an `@sha256:` digest in a generated props file that Renovate updates. This shows only the idea. Check how your update tool handles MSBuild properties.

### Template 2: the publish profiles

| Profile | Project properties | Base image | Used by |
|---|---|---|---|
| `jit-chiseled` | (none extra) | `aspnet:10.0-noble-chiseled` | Rarely used internal APIs |
| `r2r-composite` | `PublishReadyToRun=true` | `aspnet:10.0-noble-chiseled-composite`, or `-composite-extra` | tracking-api, booking-api, most EF services |
| `aot` | `PublishAot=true`, `InvariantGlobalization=true` | `runtime-deps:10.0-noble-chiseled` (worked out by the SDK) | tracking-edge, notification-worker |
| `functions-r2r` | `PublishReadyToRun=true`, `RuntimeIdentifier=linux-x64` | Flex Consumption code package | label-print |

### Template 3: the start-up budget

Every service that users call writes a time budget (a limit for each step) in its README. It is measured in the rehearsal environment on a **new node and a new image version**:

| Step | Budget | How measured |
|---|---|---|
| Pull | 3 s | Container Apps system logs: pulling to pulled |
| Process start to listening | 1.5 s | App log: process start to "Now listening on" |
| Listening to warm | 2 s | App log: warm-up finished |
| Warm to ready | 1 s | Readiness period |
| **Total time-to-serve** | **under 8 s** | Replica scheduled to first response under 300 ms |

### Formulas

**Spare warm capacity you need before a ramp (a steady rise in traffic).** Replicas added during a ramp are useless until they are ready. So the capacity you already have must handle everything that arrives during that time:

```text
headroom replicas >= ramp rate x time-to-serve
                     -----------------------------
                       requests/s per replica

ParcelPath 06:00 push, illustrative:
  ramp = (2,600 - 700) / 90 s  ~= 21 req/s per second
  per replica                   ~= 100 req/s
  time-to-serve 25 s:  21 x 25 / 100 ~= 5 replicas
  time-to-serve  6 s:  21 x  6 / 100 ~= 2 replicas
```

Cutting time-to-serve from 25 s to 6 s cut the spare capacity needed for the same ramp by almost four times.

> **Where this stops:** the formula assumes a smooth, straight ramp. It also assumes replicas serve their full rate as soon as they are ready. Real ramps are uneven, cold replicas serve less, and the scaler checks only every 15 seconds. Round up and add some extra.

> **Mini-challenge:** next year's forecast doubles the ramp. It rises by about 42 requests a second, every second. Each replica still handles about 100 requests a second. How much spare capacity do you need at a 6-second time-to-serve? And how much if a bad change makes it 25 seconds again?
>
> <details><summary>Answer</summary>
>
> At 6 seconds: 42 x 6 / 100 = 2.52, so 3 replicas, plus some extra.
> At 25 seconds: 42 x 25 / 100 = 10.5, so 11 replicas.
> The slow start needs eight extra warm replicas for the same ramp. That is why time-to-serve belongs in the budget that the pipeline checks.
>
> </details>

**Replicas for a steady rate** (use Little's law to set the HTTP concurrency target):

```text
concurrent requests = arrival rate x mean latency
replicas            = concurrent requests / target
                      concurrency per replica

2,500 req/s x 0.08 s = 200 concurrent
200 / 8 per replica  = 25 replicas at the top of peak
```

**Image download time** (rough, for planning only): divide the compressed layer size by the real download speed from the registry to a new node. Measure your own number in the rehearsal environment. Do not trust a number from a blog.

### Commands: measure, don't guess

```bash
# Image size and layers, after an SDK publish to a local container tool
docker image ls parcelpath/tracking-api
docker history parcelpath/tracking-api:1.42.0

# Replica start events on Container Apps (system logs), last 30 minutes
az containerapp logs show -n ca-tracking-api -g rg-tracking-uks \
  --type system --tail 200

# Revision and replica state during a rehearsal
az containerapp revision list -n ca-tracking-api -g rg-tracking-uks -o table
az containerapp replica list -n ca-tracking-api -g rg-tracking-uks -o table

# Start-up timestamps from the app itself, in Log Analytics (KQL)
# ContainerAppConsoleLogs_CL
# | where ContainerAppName_s == "ca-tracking-api"
# | where Log_s has_any ("Now listening on", "Warm-up finished")
# | project TimeGenerated, ContainerName_s, Log_s
```

The table and column names in the KQL comment depend on how your environment sends logs. This shows only the shape, so check the current docs. KQL itself is taught in the coming Observability and SRE track.

### Production checklist

Deepak reads each line aloud and asks one question: "Who has seen it?" A tick without a name doesn't count.

- [ ] Image built by SDK container publishing or a reviewed multi-stage Dockerfile. Never run on the SDK image.
- [ ] Chiseled base (or `-extra` when ICU or tzdata is needed), fixed by digest, rebuilt automatically when Microsoft patches it.
- [ ] Runs as the numeric non-root UID on port 8080. Nothing writes to `/app`.
- [ ] SBOM created and image signed in the pipeline.
- [ ] Publish profile chosen with the scoring guide: ReadyToRun on composite, or Native AOT with zero warnings, or plain JIT with a reason.
- [ ] Native AOT services tested as the published container. AOT and trim warnings fail the build.
- [ ] Start-up work has limits: no secret loading that blocks, compiled EF model for large models, no database migrations at start-up.
- [ ] HTTP startup, readiness and liveness probes defined. Readiness waits for warm-up. Liveness checks no dependencies.
- [ ] `HostOptions.ShutdownTimeout` shorter than the platform's grace period. Readiness fails on `SIGTERM`.
- [ ] Warm minimum and cron scale-ahead sized with the spare-capacity formula for known ramps.
- [ ] Time-to-serve measured on new nodes with a new image version, and compared with the budget.
- [ ] Functions on the isolated worker, .NET 10, Flex Consumption, ReadyToRun, always-ready sized for the first wave.

## Azure and code implementation

Here you see each service's setup, from a ReadyToRun image to a Native AOT edge service and Functions.

> [!TIP]
> Measure start-up before and after each change. Fix the biggest step first.

### 1. tracking-api: ReadyToRun on a composite image, with honest readiness

The project file changes only what differs from the repository defaults:

```xml
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <!-- Delivery windows are shown in UK local time: needs tzdata and ICU -->
    <ContainerFamily>noble-chiseled-composite-extra</ContainerFamily>
    <PublishReadyToRun>true</PublishReadyToRun>
  </PropertyGroup>
</Project>
```

`Program.cs`. The start-up path does only what must happen before listening. A warm-up runs a real query. There are three probe endpoints:

```csharp
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using ParcelPath.Tracking;
using ParcelPath.Tracking.CompiledModels;

var builder = WebApplication.CreateBuilder(args);

// Compiled EF model: generated in CI by `dotnet ef dbcontext optimize`
builder.Services.AddDbContextPool<TrackingDbContext>(o => o
    .UseSqlServer(builder.Configuration.GetConnectionString("Tracking"))
    .UseModel(TrackingDbContextModel.Instance));

builder.Services.AddSingleton<WarmupState>();
builder.Services.AddHostedService<WarmupService>();

builder.Services.AddHealthChecks()
    .AddCheck("process", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddCheck<WarmupHealthCheck>("warm", tags: ["startup", "ready"]);

// Finish in-flight requests inside the platform's grace period
builder.Services.Configure<HostOptions>(o => o.ShutdownTimeout = TimeSpan.FromSeconds(20));

var app = builder.Build();

app.MapHealthChecks("/healthz/live", new() { Predicate = r => r.Tags.Contains("live") });
app.MapHealthChecks("/healthz/startup", new() { Predicate = r => r.Tags.Contains("startup") });
app.MapHealthChecks("/healthz/ready", new() { Predicate = r => r.Tags.Contains("ready") });

// Stop admitting traffic as soon as shutdown starts
app.Lifetime.ApplicationStopping.Register(
    () => app.Services.GetRequiredService<WarmupState>().IsReady = false);

app.MapTrackingEndpoints();
app.Run();
```

The warm-up and the check:

```csharp
using System.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace ParcelPath.Tracking;

public sealed class WarmupState
{
    private volatile bool _isReady;
    public bool IsReady { get => _isReady; set => _isReady = value; }
}

// .NET 10 runs all of ExecuteAsync on a background thread, so this never
// delays listening. Readiness, not start-up order, protects users.
public sealed class WarmupService(
    IServiceScopeFactory scopes,
    WarmupState state,
    ILogger<WarmupService> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        var sw = Stopwatch.StartNew();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(30)); // illustrative bound

        await using (var scope = scopes.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<TrackingDbContext>();

            // One real query shape from the hot path: opens pooled connections,
            // loads the compiled model and compiles the query pipeline.
            _ = await db.Parcels.AsNoTracking()
                .Where(p => p.TrackingNumber == "PP-WARMUP-0000")
                .Select(p => new { p.Status, p.UpdatedAt })
                .FirstOrDefaultAsync(timeout.Token);
        }

        state.IsReady = true;
        log.LogInformation("Warm-up finished in {ElapsedMs} ms", sw.ElapsedMilliseconds);
    }
}

public sealed class WarmupHealthCheck(WarmupState state) : IHealthCheck
{
    public Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context, CancellationToken cancellationToken = default) =>
        Task.FromResult(state.IsReady
            ? HealthCheckResult.Healthy("warm")
            : HealthCheckResult.Unhealthy("warming up or draining"));
}
```

What Kavita changed, and what each change gave (illustrative, rehearsal environment):

| Change | Step it made shorter | Before | After |
|---|---|---|---|
| SDK publish on `noble-chiseled-composite-extra` | Pull | 11 s | 1.8 s |
| ReadyToRun plus composite framework | Runtime and host | 2.5 s | 0.9 s |
| Key Vault read only when needed, App Configuration snapshot | Config and secrets | 3 s | 1.0 s |
| Compiled EF model plus warm-up query | EF and first JIT | 2.5 s | 1.3 s |
| HTTP readiness, 1 s period | Probe wait | 6 s | about 1 s |
| **Time-to-serve** | | **25 s** | **about 6 s** |

The image went from 900 MB to about 120 MB. The cold replica tax mostly went away. The warm-up query ran the busy code before readiness passed.

**Special cases:**

- **The warm-up throws.** Suppose the warm-up query fails or reaches its 30-second limit. Then `ExecuteAsync` throws. By default, the host stops when a `BackgroundService` has an exception that nobody handles. The container exits and restarts. That is right for one bad replica. But during a SQL outage it becomes a restart loop on every new replica. So set an alert for the warm-up failing, by name.
- **Warm-up warms only what it runs.** The parcel-history endpoint uses a different kind of query. So its first call is still cold. Add one warm-up call for each busy kind of query, not for each endpoint.

> **War story:** Removing EF database migrations from start-up was a small change with a big benefit. One service in the company still ran `Database.Migrate()` in `Program.cs`. So during scale-out, 20 new replicas all tried to migrate the same database at once. Migrations belong in the pipeline ([Chapter 4](#net-efcore), and [Start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)).

### 2. tracking-edge: a Native AOT service in front of the cache

Retailer tracking widgets ask one question again and again: "What is the latest status of this parcel?" **Neha** is in her first year. On Tuesday, she wrote a small edge service together with Kavita.

It answers from the output cache (saved responses). If the answer is not there (a miss), it calls `tracking-api`. It has no EF Core and no MVC, so it is a clear choice for AOT.

```xml
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <PublishAot>true</PublishAot>
    <InvariantGlobalization>true</InvariantGlobalization>
    <OptimizationPreference>Speed</OptimizationPreference>
    <!-- Base inferred as runtime-deps:10.0; the family picks the chiseled variant -->
    <ContainerFamily>noble-chiseled</ContainerFamily>
    <!-- Fail the publish on trim and AOT warnings (shape only: confirm the
         codes reach the AOT compiler in your SDK version) -->
    <WarningsAsErrors>$(WarningsAsErrors);IL2026;IL2067;IL2070;IL3050</WarningsAsErrors>
  </PropertyGroup>
</Project>
```

```csharp
using System.Net;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Http.HttpResults;

var builder = WebApplication.CreateSlimBuilder(args);

builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.TypeInfoResolverChain.Insert(0, EdgeJsonContext.Default));

builder.Services.AddOutputCache(o =>
    o.AddBasePolicy(p => p.Expire(TimeSpan.FromSeconds(15))));

builder.Services.AddHttpClient<TrackingApiClient>(c =>
    c.BaseAddress = new Uri("http://ca-tracking-api"));

builder.Services.AddHealthChecks();

var app = builder.Build();
app.UseOutputCache();

app.MapGet("/v1/parcels/{trackingNumber}/status",
    async Task<Results<Ok<ParcelStatusDto>, NotFound>> (
        string trackingNumber, TrackingApiClient api, CancellationToken ct) =>
        await api.GetStatusAsync(trackingNumber, ct) is { } dto
            ? TypedResults.Ok(dto)
            : TypedResults.NotFound())
   .CacheOutput();

app.MapHealthChecks("/healthz/ready");
app.MapHealthChecks("/healthz/live");

app.Run();

public sealed record ParcelStatusDto(
    string TrackingNumber, string Status, DateTimeOffset UpdatedAt, string? EtaWindow);

[JsonSerializable(typeof(ParcelStatusDto))]
internal partial class EdgeJsonContext : JsonSerializerContext
{
}

public sealed class TrackingApiClient(HttpClient http)
{
    public async Task<ParcelStatusDto?> GetStatusAsync(string trackingNumber, CancellationToken ct)
    {
        using var response = await http.GetAsync(
            $"/internal/parcels/{Uri.EscapeDataString(trackingNumber)}/status", ct);

        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }

        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync(EdgeJsonContext.Default.ParcelStatusDto, ct);
    }
}
```

Why it is built this way:

- **`CreateSlimBuilder`**: HTTP only, because TLS ends at the Container Apps ingress.
- **Every type sent over the network is in `EdgeJsonContext`**, added first in the resolver chain. The client reads with the generated `JsonTypeInfo`, never with reflection.
- **`TypedResults`**, so the Request Delegate Generator knows the exact response types. No anonymous types.
- **Output caching and health checks** are both on the list that AOT supports.
- **Resilience (retries and timeouts) on the `HttpClient`** belongs here too. The pattern is in [Chapter 5](#net-http-resilience). Check that anything you add publishes without AOT warnings.

Build it on a Linux agent with the native build tools, or inside Microsoft's AOT SDK image:

```bash
# On a Linux build agent (no cross-OS AOT): image straight to ACR
dotnet publish src/Tracking.Edge/Tracking.Edge.csproj -c Release -r linux-x64 \
  /t:PublishContainer -p ContainerImageTag="$BUILD_BUILDNUMBER"
```

Then Deepak's pipeline stage starts the **published** container. It runs the contract tests against it over HTTP and compares responses with the OpenAPI schema. So an empty `{}` fails. Results in the rehearsal environment (illustrative):

- the image is about 40 MB;
- process start to listening takes tens of milliseconds;
- memory in use is well under half of the JIT build at the same request rate.

**Special cases:**

- **"Not found" is not cached.** By default, output caching saves only `200` responses to `GET` and `HEAD` requests without sign-in. A wrongly typed tracking number goes to `tracking-api` every time. If that matters, add a short, clear policy for `404`s.
- **Each replica has its own cache.** Thirty replicas have thirty caches, and a new replica starts empty. A shared store changes that. The comparison is in [Output caching for the public tracking endpoint](#net-http-resilience/h-output-caching-for-the-public-tracking-endpoint).
- **Data up to fifteen seconds old is a product decision.** A "delivered" status can appear up to 15 seconds late. Agree this with the product manager, not only in code review.

> **Mini-challenge:** in January, Neha adds a `ParcelHistoryDto` and a new endpoint that returns it. She forgets to add it to `EdgeJsonContext`. Which step of the pipeline finds the problem: the compiler, the AOT publish warnings, or something else?
>
> <details><summary>Answer</summary>
>
> Probably something else. The compiler and the AOT analysis do not check that every returned type is registered in a `JsonSerializerContext`. The unit tests run with the JIT, so they pass. The published app fails when that endpoint turns its response into JSON. Deepak's stage finds it: contract tests against the published container, compared with the OpenAPI schema. That is exactly why the stage exists.
>
> </details>

### 3. Container Apps: probes, scale rules and a cron pre-scale

ParcelPath describes its infrastructure in Bicep (choosing between Bicep and Terraform is in [Bicep vs Terraform](#az-iac)). Here is the tracking API's app, cut down to the parts this chapter changed. This shows only the shape, so check property names against the current API version:

```bicep
param location string = resourceGroup().location
param envId string
param uamiId string
param image string // crparcelpath.azurecr.io/parcelpath/tracking-api@sha256:...

resource trackingApi 'Microsoft.App/containerApps@2025-07-01' = {
  name: 'ca-tracking-api'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${uamiId}': {} }
  }
  properties: {
    environmentId: envId
    configuration: {
      activeRevisionsMode: 'Single' // advised with non-HTTP (cron) scale rules
      ingress: {
        external: false
        targetPort: 8080
        transport: 'http'
      }
      registries: [
        { server: 'crparcelpath.azurecr.io', identity: uamiId } // pull with managed identity
      ]
    }
    template: {
      containers: [
        {
          name: 'tracking-api'
          image: image
          resources: { cpu: json('1.0'), memory: '2Gi' }
          env: [
            { name: 'ASPNETCORE_HTTP_PORTS', value: '8080' }
          ]
          probes: [
            {
              type: 'Startup'
              httpGet: { path: '/healthz/startup', port: 8080 }
              initialDelaySeconds: 1
              periodSeconds: 1
              timeoutSeconds: 2
              failureThreshold: 45 // up to about 45 s to boot before a restart
            }
            {
              type: 'Readiness'
              httpGet: { path: '/healthz/ready', port: 8080 }
              periodSeconds: 1
              timeoutSeconds: 2
              failureThreshold: 3
            }
            {
              type: 'Liveness'
              httpGet: { path: '/healthz/live', port: 8080 }
              periodSeconds: 10
              timeoutSeconds: 2
              failureThreshold: 3
            }
          ]
        }
      ]
      scale: {
        minReplicas: 12
        maxReplicas: 30
        rules: [
          {
            name: 'http-concurrency'
            http: { metadata: { concurrentRequests: '8' } }
          }
          {
            // Peak weeks only: hold a morning floor before the push arrives
            name: 'morning-push-floor'
            custom: {
              type: 'cron'
              metadata: {
                timezone: 'Europe/London'
                start: '30 5 * * *'
                end: '0 10 * * *'
                desiredReplicas: '24'
              }
            }
          }
        ]
      }
    }
  }
}
```

How the pieces fit together:

- **The cron rule** keeps 24 replicas from 05:30 to 10:00 UK time. The HTTP rule adds more on top, up to 30, when each replica handles more than 8 requests at once. Container Apps follows whichever rule asks for more.
- **`minReplicas: 12`** is the night-time minimum. It was sized with the spare-capacity formula for a sudden unplanned ramp, using the new 6-second time-to-serve. **`maxReplicas: 30`** is a limit set on purpose. It protects Azure SQL Database from too many connection pools. The rehearsal on 3 December reached it, and the one on 10 December did not.
- **Probes** are all HTTP. Readiness checks every second, so a warm replica waits at most a second to join.
- **Single revision mode** means a new image gets traffic only after its replicas pass startup and readiness, at the old replica count.
- **The image is named by its digest**, set by the pipeline.

```mermaid
flowchart LR
  subgraph build["Azure DevOps pipeline"]
    PUB["dotnet publish<br/>PublishContainer"] --> SCAN["Scan, SBOM, sign"]
  end
  SCAN --> ACR["Azure Container Registry"]
  ACR -->|"pull by digest,<br/>managed identity"| ACA["Azure Container Apps"]
  ACA -->|"probes on 8080"| REP["tracking-api replicas<br/>non-root, warm-gated"]
  ACA --> EDGE["tracking-edge replicas<br/>Native AOT"]
  EDGE -->|"cache miss"| REP
  REP --> SQL["Azure SQL Database"]
  ACA -.->|"logs and metrics"| LA["Log Analytics"]
```

*Only the pipeline builds images. The platform only downloads them, by digest, with its own identity.*

The managed identity (a sign-in without passwords, managed by Azure) that downloads from the registry is explained in [App Service, Functions and Container Apps: the identity endpoint](#sec-managed-identity/h-app-service-functions-and-container-apps-the-identity-endpoint).

### 4. The pipeline step

The full multi-stage pipeline is in [Chapter 9](#net-azure-devops). The container part is short, because the SDK does the work. This shows only the shape, so check task versions and your service connection name.

```yaml
- task: AzureCLI@2
  displayName: Publish tracking-api image
  inputs:
    azureSubscription: sc-parcelpath-wif   # workload identity federation
    scriptType: bash
    scriptLocation: inlineScript
    inlineScript: |
      set -euo pipefail
      az acr login --name crparcelpath
      dotnet publish src/Tracking.Api/Tracking.Api.csproj \
        -c Release -r linux-x64 \
        /t:PublishContainer \
        -p ContainerImageTag=$(Build.BuildNumber)
```

Signing the image and checking the signature is covered in [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images). If you need to scan before pushing, publish to `ContainerArchiveOutputPath`, scan that file, then push it.

### 5. label-print: isolated worker on Flex Consumption

Manoj created a **new** Flex Consumption app next to the old one, because you cannot change another plan into Flex in place. The project:

```xml
<Project Sdk="Azure.Functions.Sdk/1.0.0">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <!-- Flex Consumption is Linux x64: ReadyToRun must match it -->
    <RuntimeIdentifier>linux-x64</RuntimeIdentifier>
    <PublishReadyToRun>true</PublishReadyToRun>
  </PropertyGroup>
  <ItemGroup>
    <FrameworkReference Include="Microsoft.AspNetCore.App" />
    <PackageReference Include="Microsoft.Azure.Functions.Worker" Version="2.52.0" />
    <PackageReference Include="Microsoft.Azure.Functions.Worker.Extensions.Http.AspNetCore" Version="2.1.0" />
  </ItemGroup>
</Project>
```

These are the versions that Microsoft's isolated worker guide shows for .NET 10 in December 2026. Let Dependabot or Renovate keep them up to date.

```csharp
using Microsoft.Azure.Functions.Worker.Builder;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using ParcelPath.Labels;

var builder = FunctionsApplication.CreateBuilder(args);
builder.ConfigureFunctionsWebApplication();

// Keep start-up cheap: Flex gives the host 30 seconds to initialise
builder.Services.AddSingleton<LabelRenderer>();

builder.Build().Run();
```

```csharp
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;

namespace ParcelPath.Labels;

public sealed class PrintLabel(LabelRenderer renderer, ILogger<PrintLabel> log)
{
    [Function("PrintLabel")]
    public async Task<IActionResult> Run(
        [HttpTrigger(AuthorizationLevel.Function, "post", Route = "labels")] HttpRequest req,
        CancellationToken ct)
    {
        var request = await req.ReadFromJsonAsync<LabelRequest>(ct);
        if (request is null)
        {
            return new BadRequestResult();
        }

        // Idempotent by consignment: a double click returns the same label
        var zpl = renderer.RenderZpl(request);
        log.LogInformation("Rendered label for {Consignment}", request.ConsignmentId);
        return new ContentResult { Content = zpl, ContentType = "text/plain", StatusCode = 200 };
    }
}
```

The plan and app, in Bicep. This shows only the shape. `functionAppConfig` is the section special to Flex that replaces several old app settings, so check the current schema.

```bicep
resource flexPlan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: 'plan-labelprint-uks'
  location: location
  kind: 'functionapp'
  sku: { name: 'FC1', tier: 'FlexConsumption' }
  properties: { reserved: true }
}

resource labelPrint 'Microsoft.Web/sites@2024-04-01' = {
  name: 'func-labelprint-uks'
  location: location
  kind: 'functionapp,linux'
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${uamiId}': {} } }
  properties: {
    serverFarmId: flexPlan.id
    functionAppConfig: {
      deployment: {
        storage: {
          type: 'blobContainer'
          value: '${storage.properties.primaryEndpoints.blob}deployments'
          authentication: { type: 'UserAssignedIdentity', userAssignedIdentityResourceId: uamiId }
        }
      }
      scaleAndConcurrency: {
        instanceMemoryMB: 2048
        maximumInstanceCount: 100
        alwaysReady: [ { name: 'http', instanceCount: 2 } ]
      }
      runtime: { name: 'dotnet-isolated', version: '10.0' }
    }
  }
}
```

The choices and their reasons:

- **Two always-ready instances for the HTTP group.** Warehouses start shifts in waves, and the first click of a shift must not be a cold start. Two instances also survive the loss of a zone if you turn on zone redundancy, which needs at least two.
- **2,048 MB instances.** This is Microsoft's recommended default. Each instance can handle enough work at once for a wave of packers.
- **Label creation is idempotent for each consignment** (parcel shipment). So the double click that used to print two labels now returns the same label. That is a fix in the code, not in the platform.
- **ReadyToRun for `linux-x64`.** The placeholder setting is documented for plans that use `netFrameworkVersion`. On Flex, `functionAppConfig.runtime` replaces that property, so the team did not set it. Check the current Flex guidance before you do.
- **Bursts and database connections.** When Flex scales fast, the number of connection pools multiplies. See [Connection storms from Flex Consumption bursts](#sa-m13/h-q620-connection-storms-from-flex-consumption-bursts).

Result in the rehearsal (illustrative): the first label of a wave took under a second, because an always-ready instance handled it. Scaling out above the minimum added instances in a few seconds each.

### 6. The two App Service apps: leave them, but warm them

ParcelPath's two older services stay on App Service until after peak. Then they move to Container Apps in January:

- **retailer-portal**, an MVC app on App Service on Windows. MVC means Native AOT is not possible.
- **returns-api**, on App Service on Linux.

Three changes, all with low risk:

1. **Health check** on `/healthz/ready`, with `WEBSITE_HEALTHCHECK_MAXPINGFAILURES` reduced to 3, and at least two instances. With only one instance, Health check has nowhere else to send traffic.
2. **Slot swap warm-up** pointed at the same path, so a swap does not give users cold instances.
3. **ReadyToRun** on both, built for the plan's CPU type. Also a timed autoscale profile that adds instances before the morning, like the cron rule on Container Apps.

> **War story:** Every new App Service instance got its sign-in token only when the first request arrived. So it stopped for several seconds on its first real call, exactly during scale-out. The fix is a warm-up that runs the real path, including getting the token. The full study is in [Lazy token fetch stalls new App Service instances](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances).

### The rehearsal on Thursday 10 December

At 06:00, the push ran again at the same volume. The cron rule had already raised `tracking-api` to 24 replicas at 05:30. During the ramp, the HTTP rule added 4 more, to 28.

Each one served warm traffic about 6 seconds after it was scheduled. The highest p99 was **270 ms** (illustrative). `tracking-edge` answered most repeat lookups from cache, so `tracking-api` got fewer requests than on 3 December.

The first label of the 06:00 warehouse wave printed in under a second.

Vikram's reply to the summary was one line: "Make the template the default for all 40." Manoj's task for that is in the January list, after peak.

## War stories

These short stories show what goes wrong when the ideas in this chapter are missed. Each one ends with a lesson you can reuse.

> **War story:** *The 25-second replica.* This was ParcelPath's own rehearsal. Scale-out started on time, but each replica needed 25 seconds to serve. The reasons: an 11-second download of a 900 MB image built on the SDK. Also, start-up code loaded every secret one by one, with a readiness probe that checked every 10 seconds. p99 reached 3.9 s for four minutes. **Lesson:** measure time-to-serve step by step, on new nodes, and fix the biggest step first. Scale rules cannot make up for slow replicas.

> **War story:** *Tests passed, empty JSON.* A team moved a minimal API to Native AOT. Every test passed, because the tests ran the JIT build. In production, some responses were empty objects and one endpoint threw an error. Two response types were not in the `JsonSerializerContext`. **Lesson:** treat AOT warnings as errors, and run the contract tests against the published container. The full study is in [Native AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed).

> **War story:** *The missing time zone.* To save a few megabytes, a service moved to a plain chiseled image. In production, `TimeZoneInfo.FindSystemTimeZoneById("Europe/London")` threw an error, because chiseled images have no tzdata. The delivery time showed an error instead of "between 10:00 and 12:00". **Lesson:** choose `-extra` when you need ICU or time zones. Run a quick test of culture and time-zone code against the real image.

> **War story:** *The liveness probe that called the database.* A team made liveness check Azure SQL Database "to be safe". During a short failover, every replica failed liveness at once and restarted. So the recovery became an outage, with cold starts on top. **Lesson:** liveness checks the process. Readiness can check what this replica needs. Nothing should restart because a shared dependency is slow.

> **War story:** *Nine hundred images and no SBOMs.* When a critical security flaw (CVE) like the big OpenSSL ones appears, the question is "which images contain it?". A company with SDK-based images, apt packages and no SBOMs takes days to answer. Chiseled bases have fewer parts that can be attacked, and SBOMs turn the answer into a simple query. The full incident is in [Friday CVE across 900 images without SBOMs](#sa-m19/h-q938-friday-cve-across-900-images-without-sboms).

## Interview corner

Use this section to practise. Each question comes with a model answer, so try your own answer first.

**Q1. A service scales out on time, but new replicas do not help for 25 seconds. How do you find where the time goes?**

I would split time-to-serve into steps: decision, placement, image pull, process start, initialisation, warm-up and admission.

- I would read the platform's system logs for scheduling and download times.
- I would read the app's own logs for "process started", "now listening" and "warm-up finished".
- I would read the probe settings to find the admission delay.

At ParcelPath the split was 11 s pull, 2.5 s runtime and 3 s config and secrets. Then 2.5 s EF model and JIT, and 6 s probe wait. Then I would fix the biggest step.

A chiseled composite image built by the SDK cut the pull to under 2 s. ReadyToRun and a compiled EF model cut initialisation. A 1-second HTTP readiness probe that waits for warm-up cut admission.

I would measure on new nodes with a new image version, because a warm node hides the download.

**Q2. ReadyToRun, trimming or Native AOT for an EF Core API?**

ReadyToRun, on a composite chiseled image. It compiles most start-up code ahead of time but keeps the IL. So busy methods still reach tier 1 with dynamic PGO, and you do not change any code.

Trimming needs a self-contained app. It has trouble with the reflection in EF Core and other libraries, for a small gain. Native AOT gives the best start-up and memory.

But EF Core's NativeAOT support depends on precompiled queries. The EF docs still call that highly experimental and not for production, and dynamic LINQ cannot be precompiled. For EF services I would add a compiled model to cut model-building time.

I would use Native AOT for small services: an edge cache, a gRPC fan-out, a queue worker. The build must have zero AOT warnings.

**Q3. What does "non-root by default" mean for .NET containers, exactly?**

Since .NET 8, every Linux .NET image has an `app` user with UID 1654, available as `APP_UID`. The default port is 8080, so that user can open it. Chiseled and distroless images run as that user by default.

So do images made by SDK container publishing, because `ContainerUser` is that user by default. The ordinary `aspnet` and `runtime` images still run as root in your own Dockerfile. So you add `USER $APP_UID`, using the number, because `runAsNonRoot` can only check users given as numbers.

Then I would check what stops working: writes to `/app`, a fixed port 80, local Data Protection keys, and the habit of using `exec`. Chiseled images make that impossible because they have no shell.

**Q4. The label-printing function starts slowly and runs on the in-process model. What do you do?**

First, I would see that this is a support problem, not only a speed problem. The in-process model and .NET 8 both reached end of support on 10 November 2026, and Linux Consumption cannot run .NET 10.

So I would move it to the isolated worker on .NET 10 in a new Flex Consumption app. It must be a new app because you cannot move to Flex in place. Then I would fix the cold start:

- always-ready instances for the HTTP group, enough for the first wave;
- ReadyToRun built for `linux-x64`;
- a light `Program.cs`, because the host has 30 seconds to start;
- up-to-date worker packages.

I would also make label creation idempotent, because cold starts had caused double prints. I would not promise Native AOT. It is not a documented option for the isolated worker.

**Q5. Container Apps, App Service, Functions or AKS for a new .NET service?**

Stop at the first yes.

- Event-driven, bursty, short tasks: Functions on the isolated worker, Flex Consumption.
- Needs Kubernetes APIs, operators or control of the nodes: AKS, with a team to run it.
- An API or worker in a container that wants KEDA scaling, scale to zero and revisions: Container Apps. Most of ParcelPath's 40 services live there.
- A web app with Windows dependencies, or one that does not need containers: App Service, Windows or Linux.

Then the second question is the same everywhere. What is the time-to-serve? Is there a warm minimum big enough for the ramps you know about? The choice of platform rarely fixes a 900 MB image.

## Check your understanding

1. **Recall.** Name the seven steps of time-to-serve, in order.

<details><summary>Answer</summary>

Decide, place, pull, start, initialise, warm, admit. Each has a different fix. That is why you measure them separately.

</details>

2. **What happens if** you set `InvariantGlobalization` to `true` on `tracking-api` to use the plain chiseled image?

<details><summary>Answer</summary>

Code that creates the `en-GB` culture throws an error. UK delivery times that need time-zone data fail, because plain chiseled has no ICU or tzdata. Use `-extra`. Or first change all times to UTC and format them on the client.

</details>

3. **Which would you choose** for an EF Core API that scales from 12 to 30 replicas every morning: Native AOT or ReadyToRun on a composite image?

<details><summary>Answer</summary>

ReadyToRun on a composite image, plus a compiled EF model and a real warm-up. EF Core's Native AOT support is still experimental and not for production, and dynamic LINQ cannot be precompiled.

</details>

4. **What happens if** the readiness probe uses Container Apps' default TCP probe?

<details><summary>Answer</summary>

It passes as soon as Kestrel accepts connections, before the app is warm. New replicas get traffic while still cold, and they push the p99 up during every scale-out.

</details>

5. **Recall.** Why does Native AOT need tests against the published container, not just the source?

<details><summary>Answer</summary>

`dotnet run` and unit tests use the JIT, where reflection works. The AOT program is a different program. Gaps such as a JSON type that was not registered appear only there.

</details>

6. **Which would you choose:** a higher `minReplicas` all day, or a cron rule for the morning push?

<details><summary>Answer</summary>

The cron rule, for a ramp you can predict. Size it with the spare-capacity formula, and keep a sensible minimum under it for ramps you cannot predict. A higher minimum all day also pays for the morning's capacity at three in the afternoon.

</details>

## Key takeaways

1. **Time-to-serve is the number that matters at peak.** Split it into steps and fix the biggest first.
2. **Never run on the SDK image.** Use SDK container publishing or a multi-stage build on a chiseled base, fixed by digest.
3. **Choose the .NET 10 tag on purpose:** chiseled by default, `-extra` for ICU or time zones, composite for start-up, `runtime-deps` for AOT.
4. **Non-root is the default only for chiseled images and images published by the SDK.** Say `USER $APP_UID` everywhere else, and use port 8080.
5. **ReadyToRun on a composite image** is the sensible default for EF Core and MVC services.
6. **Decide Native AOT for each service**: small services with no state and many replicas, zero warnings, tested as the published container. EF Core AOT is still experimental.
7. **Readiness means warm.** Let it pass only after a real warm-up. Keep dependencies out of liveness, and keep probe periods short.
8. **Scale ahead for ramps you can predict.** Size the warm minimum with ramp rate times time-to-serve.
9. **Functions: isolated worker on Flex Consumption.** Support for in-process and .NET 8 ended on 10 November 2026. Linux Consumption cannot run .NET 10.
10. **Do not move platforms before peak.** Fix images, start-up and probes where you are.

## Next steps

- [Ch 8 · Aspire for local development and deployment](#net-aspire)
- [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops)

## Sources

- Microsoft Learn: [Containerize a .NET app reference](https://learn.microsoft.com/en-us/dotnet/core/containers/publish-configuration) (SDK container properties, base image inference, `ContainerFamily`, `ContainerUser`, `ContainerImageFormat`)
- Microsoft Learn: [What's new in the SDK and tooling for .NET 10](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-10/sdk) (console apps publish containers natively, `ContainerImageFormat`)
- Microsoft Learn: [.NET container images](https://learn.microsoft.com/en-us/dotnet/core/docker/container-images) and [.NET 10 default images use Ubuntu](https://learn.microsoft.com/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu)
- GitHub dotnet/dotnet-docker: [aspnet image tags](https://github.com/dotnet/dotnet-docker/blob/main/README.aspnet.md), [runtime-deps image tags](https://github.com/dotnet/dotnet-docker/blob/main/README.runtime-deps.md) and [sdk image tags](https://github.com/dotnet/dotnet-docker/blob/main/README.sdk.md), checked December 2026
- Microsoft Learn: [New non-root app user in Linux images](https://learn.microsoft.com/dotnet/core/compatibility/containers/8.0/app-user) and .NET Blog: [Secure your container build and publish with .NET 8](https://devblogs.microsoft.com/dotnet/secure-your-container-build-and-publish-with-dotnet-8/)
- Microsoft Learn: [ReadyToRun compilation](https://learn.microsoft.com/dotnet/core/deploying/ready-to-run) and [Trim self-contained deployments](https://learn.microsoft.com/dotnet/core/deploying/trimming/trim-self-contained)
- Microsoft Learn: [Native AOT deployment](https://learn.microsoft.com/dotnet/core/deploying/native-aot) and [Cross-compilation for Native AOT](https://learn.microsoft.com/dotnet/core/deploying/native-aot/cross-compile)
- Microsoft Learn: [ASP.NET Core support for Native AOT](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/native-aot) (feature compatibility table, `CreateSlimBuilder`, `webapiaot`)
- Microsoft Learn: [EF Core NativeAOT support and precompiled queries (experimental)](https://learn.microsoft.com/en-us/ef/core/performance/nativeaot-and-precompiled-queries) and [EF Core compiled models](https://learn.microsoft.com/ef/core/performance/advanced-performance-topics#compiled-models)
- Microsoft Learn: [Health probes in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/health-probes), [Scaling in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/scale-app) and [Update and deploy changes with revisions](https://learn.microsoft.com/en-us/azure/container-apps/revisions)
- KEDA: [Cron scaler](https://keda.sh/docs/latest/scalers/cron/)
- Microsoft Learn: [Monitor the health of App Service instances](https://learn.microsoft.com/en-us/azure/app-service/monitor-instances-health-check)
- Microsoft Learn: [Guide for running C# Azure Functions in an isolated worker process](https://learn.microsoft.com/en-us/azure/azure-functions/dotnet-isolated-process-guide) (supported versions, `Azure.Functions.Sdk`, performance optimisations). Also [Migrate .NET apps from the in-process model to the isolated worker model](https://learn.microsoft.com/en-us/azure/azure-functions/migrate-dotnet-to-isolated-model)
- Microsoft Learn: [Azure Functions Flex Consumption plan hosting](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan), [App settings reference: Flex Consumption plan deprecations](https://learn.microsoft.com/en-us/azure/azure-functions/functions-app-settings) and [Migrate Consumption plan apps to Flex Consumption](https://learn.microsoft.com/azure/azure-functions/migration/migrate-plan-consumption-to-flex)
- Microsoft Learn: [.NET support policy](https://dotnet.microsoft.com/platform/support/policy)
- Microsoft Learn: [dotnet-gcdump diagnostic tool](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-gcdump)
