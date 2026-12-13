---
title: Ch 7 · Containers, Native AOT and where .NET runs
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath cut the tracking API's time-to-serve for a new replica from 25 seconds to about 6, and fixed the cold-starting label-printing Functions app, covering SDK container publishing without a Dockerfile, .NET 10 base images (chiseled, composite, Alpine, Azure Linux distroless), non-root by default, ReadyToRun, trimming and Native AOT (what works in ASP.NET Core and why EF Core AOT is still experimental), start-up and memory trade-offs, honest startup, readiness and liveness probes, and a hosting chooser across App Service, Container Apps, Azure Functions isolated worker on Flex Consumption and AKS.
---

## In short

A new replica is useless until it serves traffic. **Time-to-serve** is everything between "the platform decided to add a replica" and "that replica answered its first real request well". At peak, that number decides whether scale-out rescues you or arrives too late.

The levers, from outside in:

1. **Image size.** Every megabyte is pulled before your process starts. Build images with the .NET SDK's own container support (`dotnet publish /t:PublishContainer`) or a multi-stage Dockerfile, on a small base image.
2. **Base image choice.** For .NET 10, Microsoft publishes Ubuntu 24.04 `noble` images (the default), **chiseled** distroless variants (`10.0-noble-chiseled`, `-chiseled-extra` with ICU and time-zone data), **composite** variants with the framework precompiled together (`10.0-noble-chiseled-composite`), **Alpine** (`10.0-alpine`), **Azure Linux 3.0** and its distroless variant, and Ubuntu 26.04 `resolute`. Debian images are no longer published for .NET 10.
3. **Non-root.** Chiseled and distroless images, and images made by SDK container publishing, run as the non-root `app` user (UID 1654) on port 8080. The ordinary `aspnet` images include that user but still default to root unless you say `USER $APP_UID`.
4. **Start-up code.** The JIT, dependency injection, configuration and secret loading, the EF Core model and connection pools all cost time before the first good response.
5. **Compilation mode.** **ReadyToRun** ships precompiled code next to the IL, so less JIT at start-up, and the JIT still optimises hot code later. **Trimming** removes unused code from self-contained apps. **Native AOT** compiles the whole app to one native executable: fastest start-up and smallest memory, but a closed world with no runtime code generation.
6. **Compatibility in .NET 10.** ASP.NET Core supports Native AOT for minimal APIs (partially), gRPC and worker services; MVC, Blazor Server, Session, SPA and OData are not supported. **EF Core's Native AOT and precompiled queries are still marked highly experimental and not for production.**
7. **Probes.** A **startup** probe says "still booting", **readiness** says "send me traffic", **liveness** says "restart me". Readiness must mean *warm*, not just *listening*.
8. **Where it runs.** **Container Apps** for most containerised APIs (KEDA scale rules, revisions), **App Service** for web apps that don't need containers or need Windows, **Azure Functions** on the **isolated worker model** with **Flex Consumption** for event-driven bursts, and **AKS** when you need Kubernetes itself. The Functions **in-process model reached end of support on 10 November 2026**, the same day as .NET 8.

ParcelPath's result after this chapter (illustrative, from its own peak rehearsals): the tracking API image went from **900 MB to about 120 MB**, a new replica went from **25 s to about 6 s** to serve warm traffic, a Native AOT edge service starts in **well under a second**, and the label-printing app moved from the in-process model on Linux Consumption to the isolated worker on Flex Consumption with two always-ready instances.

## The peak rehearsal that scaled too slowly

### Thursday 3 December, 06:00: the second rehearsal

It is 05:58, and the meeting room smells of instant coffee. One screen shows the load generator, paused on a countdown. The other shows a flat green p99 line and a replica count of 12. Yatin has his hand on the trackpad. "Last December this was the worst ninety seconds of the year," he says. "Let's see if it still is." He presses play.

Peak week starts on Tuesday 15 December. **Yatin Shirodkar**, ParcelPath's test and quality lead, runs a peak rehearsal every Thursday in December against the pre-production Container Apps environment, replaying a recorded morning from last year at this year's forecast volume.

The scenario that matters is the **06:00 push**. Big retailers send "out for delivery today" notifications to millions of phones at once, and people tap them. Tracking lookups jump from about 700 a second to about 2,600 a second in roughly 90 seconds (illustrative, scaled from last December). The top of peak is 9 million lookups an hour, about 2,500 a second, so the push takes ParcelPath straight to its peak rate from a standing start.

It is your third day. **Sumedha Bhosle**, who owns the tracking API and its performance, has the dashboards up. **Tushar Jadhav**, who owns the Container Apps environments and the pipelines, is watching the replica count.

The first minute looks fine. Then the p99 latency line, which should sit under 300 ms, starts to climb: 600 ms, 1.4 s, 3.9 s at the worst point. It stays above a second for about four minutes. The retailer tracking widget gives up after 2 seconds, so for those four minutes a few per cent of shoppers see "tracking unavailable".

Meanwhile the replica count does exactly what it was told. It goes from its minimum of 12 to 13, then 17, then 25, then 30, its maximum. The scale rule fired. The platform added replicas. They just weren't any use for a long time.

### What 25 seconds were made of

Sumedha pulls the container system logs and the app's own start-up logs for one new replica, and you lay them side by side. From "replica scheduled" to "first request answered in under 300 ms" took **25 seconds** (illustrative, one replica, typical of the rest):

```text
Replica time-to-serve, tracking-api, before

image pull 900 MB   |###########            | 11.0 s
runtime + host      |##                     |  2.5 s
config and secrets  |###                    |  3.0 s
EF model + 1st JIT  |##                     |  2.5 s
probe wait          |######                 |  6.0 s
                                       total 25.0 s
```

Each line had a story:

- **Image pull, 11 s.** The image was 900 MB. Every new replica on a node that hadn't seen this image version pulled all of it from Azure Container Registry.
- **Runtime and host, 2.5 s.** The .NET runtime started, and the JIT compiled the host, DI and Kestrel start-up paths from IL.
- **Configuration and secrets, 3 s.** The app read App Configuration and several Key Vault secrets synchronously at start-up. (Pre-production never carried the leftover service principal variables, so this morning run missed the much bigger credential stall that the production-settings rehearsal hit that afternoon; [Chapter 6](#net-azure-sdk-identity) tells that story. The 3 s here is simply doing too much before listening.)
- **EF Core model and first JIT, 2.5 s.** The first query built the EF Core model for a large `DbContext`, opened the first SQL connections and JIT-compiled the hot query path.
- **Probe wait, 6 s.** The readiness probe, copied from an old template, waited 10 seconds before its first check and then checked every 10 seconds. A replica that was ready at second 19 sat idle until the next probe.

Then there was a hidden sixth cost: the **cold replica tax**. Once a replica was marked ready, its first few hundred requests ran on tier-0 JIT code with half-filled connection pools, so they were slower than the warm replicas'. The new replicas briefly made p99 worse before they made it better.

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

You and Tushar opened the image with a layer explorer. The `tracking-api` Dockerfile dated from 2022 and was copied into 30 other services:

```mermaid
pie title tracking-api image, about 900 MB, illustrative
  "SDK base image used at run time" : 58
  "obj, bin and NuGet cache copied in" : 14
  "Test projects and tools" : 6
  "apt packages: curl, vim, procps, fonts" : 7
  "App and NuGet dependencies" : 15
```

*Almost nothing in the image was needed at run time. The runtime itself was there only because the SDK contains it.*

The findings:

1. **Single stage on the SDK image.** The Dockerfile was `FROM mcr.microsoft.com/dotnet/sdk`, then `COPY . .`, `dotnet publish`, and `ENTRYPOINT`. The compiler, MSBuild, NuGet cache and every source file shipped to production.
2. **`apt-get install` for debugging tools**, so someone could `exec` in and `curl` an endpoint. That required root, so the image ran as **root**. **Harshad Vyas**, the security engineer, had raised this twice.
3. **No `.dockerignore`**, so local `bin/` and `obj/` folders went in too when someone built on a laptop.
4. **No pinned base.** The tag was floating, so two builds a day apart could ship different base layers.

Nobody had done anything unusual. Thirty services were built from a template that worked, and nobody had measured what "worked" cost at scale.

### The label printer that fell asleep

The same morning, a second problem appeared. **Devika Menon**, product manager for retailer integrations, forwarded a complaint from a large retailer's warehouse: the first "print label" click of each shift took **8 to 12 seconds** (illustrative), and sometimes the handheld printer client timed out and the packer clicked again, printing two labels.

The label-printing service is an Azure Functions app. It turned out to be:

- on the **in-process model**, on **.NET 8**;
- on the **Linux Consumption plan**, scaling to zero overnight and between waves.

Both facts mattered more than the cold start:

- **The in-process model reached end of support on 10 November 2026**, three weeks before you arrived, the same day as .NET 8. It still runs, but gets no security fixes.
- **You can't run .NET 10 on Linux in the Consumption plan.** Microsoft's guidance is to move Linux Consumption apps to **Flex Consumption**, and the Linux Consumption option itself retires on 30 September 2028.

So the "fix the cold start" ticket was really "re-platform the app", two weeks before peak.

### Friday: the whiteboard

On Friday, **Shirish Kamble**, the CTO, asked one question: "Can we be confident of the 06:00 push by next Thursday's rehearsal?" You wrote four goals on the board:

| Goal | Before | Target for 10 December |
|---|---|---|
| tracking-api image | 900 MB, root, SDK base | under 150 MB, non-root, chiseled |
| tracking-api time-to-serve | 25 s | under 8 s, warm when marked ready |
| Capacity before the push | 12 replicas, reactive | pre-scaled for the morning, reactive on top |
| label-print cold start | 8 to 12 s, unsupported model | isolated worker, .NET 10, Flex Consumption, always ready |

And one non-goal: **no big-bang migration of hosting platforms before peak.** The two App Service apps stay on App Service until their planned move to Container Apps in January. Nothing moves to AKS.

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

### Recap: layers, and why size is time

An image is a stack of compressed layers. A node pulls the layers it doesn't already have, unpacks them, and only then starts your process. Multi-stage builds and chiseled images are taught in full in the Kubernetes track, in [Building small images: multi-stage .NET 10](#k8s-containers/h-building-small-images-multi-stage-net-10) and [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images). This chapter covers what is specific to .NET: how the SDK builds images for you, which .NET 10 tags to pick, and what happens *inside* the container after it starts.

**In plain English:** an image is a parcel of files packed in layers. A machine can't start your service until it has fetched every layer it doesn't already hold, so a bigger parcel means a longer wait, every time you scale onto a fresh machine.

**The everyday analogy:** a new depot opening for the Christmas rush. If the depot already has the standard shelving and forklifts (the shared base layers), the van only brings this week's stock (your app layer). If every delivery arrives as one giant crate holding shelving, forklifts and stock together, the depot waits for the whole crate. Where the analogy breaks: a depot can start unloading while the van is still reversing in. A node must download and unpack the layers before your process starts at all.

ParcelPath's numbers make it concrete. The old image was 900 MB with almost nothing shared, so a fresh node pulled all of it: about 11 seconds. The new one is about 120 MB, and most of that is Microsoft's base and framework layers. On a node that already runs another service pinned to the *same* base digest, a new `tracking-api` replica pulls only its own app layer, a few tens of megabytes (illustrative).

> **Boundary check:** a smaller image shortens the pull and nothing after it. A 40 MB image with a 10-second readiness tick is still slow to serve. And layer sharing only works between services on the identical base digest: two services whose bases are one patch apart share nothing below the app layer.

**Edge cases and exceptions:**

- **Multi-architecture images.** A node pulls only the variant for its own architecture from the image index, so adding arm64 doesn't double the pull. It does double the build and the scanning.
- **A registry in another region** adds latency to every pull. Keep Azure Container Registry in the environment's region, or geo-replicate it if you run in two.
- **Zone failover and node replacement** put replicas on nodes with empty caches. That's exactly when the full pull comes back, which is why ParcelPath's rehearsal forces fresh nodes.

> **Aha!** Pull time matters most exactly when you need it least to: during a scale-out onto fresh nodes, after a new image version, or after a zone failover. A warm node that already has the layers pulls nothing. Your rehearsal must include fresh nodes and a fresh image version, or it measures the easy case.

### From "scale out" to "serving well": the start-up chain

Break time-to-serve into links, because each has a different fix:

| Link | What happens | Main levers |
|---|---|---|
| Decide | The scaler notices load and asks for replicas | Scale rule, polling, pre-scaling |
| Place | The platform finds capacity | Warm minimum, workload profile |
| Pull | Layers downloaded and unpacked | Image size, shared base layers, registry in-region |
| Start | Process starts, runtime loads | Native AOT, smaller dependency graph |
| Initialise | JIT, DI, config, secrets, EF model | ReadyToRun, composite images, lazy secret loading, compiled models |
| Warm | Pools filled, hot paths compiled | Explicit warm-up before readiness |
| Admit | Probe passes, ingress adds the replica | Probe period, honest readiness |

**In plain English:** "scale out" isn't one event. It's a relay of seven hand-offs, and users only benefit when the last runner crosses the line.

**The everyday analogy:** a supermarket opening an extra till during the Saturday rush. The manager notices the queue (decide), finds a free till (place), a cashier walks over from the stockroom (pull), logs in (start), counts the float and loads the price list (initialise), scans the first few baskets slowly while finding a rhythm (warm), and only then switches on the "till open" light (admit). Shoppers don't care how fast the manager noticed; they care when the light comes on. Where the analogy breaks: a cashier who switches the light on too early just looks slow. A replica admitted too early gets its full share of requests from the ingress, warm or not, and drags the p99 up for everyone.

Rehearsal one, mapped onto the chain: Decide and Place took a few seconds and were fine. Pull was 11 s, Start and Initialise 8 s, Admit 6 s. Nobody had measured Warm at all; it showed up only as the cold replica tax after admission. The rule that came out of it: if a link isn't in your logs, it isn't in your budget either.

> **Boundary check:** the chain tells you how long one replica takes, not how many you need; that's the headroom formula later in this chapter. Shortening links also has a floor. Decide and Place belong mostly to the platform, so past a point the only lever left is having the capacity before the load arrives.

**Edge cases and exceptions:**

- **Placement can stall.** On a dedicated workload profile, a new replica waits if the profile has reached its maximum node count. Check that maximum before peak, not during it.
- **Slow links make the scaler overshoot.** While one step's replicas are still booting, the scaler sees the same high load and asks for the next step. That's how rehearsal one went straight to its maximum of 30.
- **Crash loops look like slow starts.** A replica that fails and restarts shows up as a long time-to-serve in averages. Count restarts separately, or a bug hides inside a latency number.

> **Watch out!** The "Decide" link has its own delay. On Container Apps, KEDA evaluates HTTP concurrency every 15 seconds and adds replicas in steps (1, then 4, 8, 16, 32 and so on). For event sources the polling interval is 30 seconds. A slow time-to-serve multiplies with that: each step's replicas are late, so the scaler sees more load and asks for more.

### Publishing images without a Dockerfile

Since .NET 7, the SDK can build an OCI image directly from `dotnet publish`. It doesn't run Docker to build; it takes the published output, puts it in a layer on top of a Microsoft base image, writes the image config, and pushes to a registry or your local container tool.

**In plain English:** the .NET SDK can package your published app as a container image by itself. You get a small, non-root image on a Microsoft base, and there's no Dockerfile to copy, drift or forget.

**The everyday analogy:** a flat-pack furniture factory versus a home workshop. The workshop (a Dockerfile) can build anything, including mistakes, like the saw left inside the wardrobe. The factory line (SDK publishing) only builds models in its catalogue, but every unit comes out the same, measured and packed. Where the analogy breaks: the factory won't customise. If you truly need an OS package, you go back to a workshop, or ask the platform team to add a model to the catalogue: a reviewed custom base image.

```bash
# Build and push an image for an ASP.NET Core project, no Dockerfile
dotnet publish src/Tracking.Api/Tracking.Api.csproj \
  -c Release -r linux-x64 \
  /t:PublishContainer \
  -p ContainerRegistry=crparcelpath.azurecr.io \
  -p ContainerImageTag=1.42.0
```

How it decides what to build:

- **Base image.** Inferred from the project: `mcr.microsoft.com/dotnet/aspnet` for ASP.NET Core, `runtime` for other framework-dependent apps, and `runtime-deps` for self-contained and Native AOT apps. The tag follows your `TargetFramework`, so `net10.0` gives `10.0`.
- **`ContainerFamily`** appends a variant to that tag. `noble-chiseled` turns `10.0` into `10.0-noble-chiseled`. It's ignored when you set `ContainerBaseImage` explicitly.
- **`ContainerRepository`** names the image (default: the assembly name, lower-cased). **`ContainerImageTag`** or `ContainerImageTags` set tags; the default since .NET 8 is `latest`, which you should never deploy.
- **`ContainerUser`** defaults to the non-root `app` user (by UID) on Linux when you target .NET 8 or later with Microsoft's images.
- **`ContainerPort`** is inferred from `ASPNETCORE_HTTP_PORTS` and friends in the base image.
- **`ContainerRuntimeIdentifiers`** (plural) builds a multi-architecture image, such as `linux-x64;linux-arm64`, as an OCI image index.
- **`ContainerArchiveOutputPath`** writes a `.tar.gz` instead of pushing, so your pipeline can scan the image before it reaches the registry.
- **`ContainerImageFormat`** is new in .NET 10: force `OCI` or `Docker` manifests instead of inheriting the base image's format.
- **Console apps** no longer need `EnableSdkContainerSupport` in .NET 10; they behave like web and worker projects.

What it can't do: **`RUN` commands**. You can't `apt-get install` anything. Microsoft's advice is to build a custom base image if you truly need OS packages, and point `ContainerBaseImage` at it.

> **Aha!** "No `RUN`" is a feature for a platform team. Tushar's view: if a service needs OS packages, that should be a reviewed base image owned by the platform, not a line a developer adds to a Dockerfile on a Friday. SDK publishing makes the easy path the safe path.

When do you still want a Dockerfile? When you need OS packages, a custom user, files from outside the project, or a build that must run inside a specific container (Native AOT on a CI agent without the native toolchain, for example). The Kubernetes track has ParcelPath-style [multi-stage .NET 10 Dockerfile](#k8s-containers/h-1-the-net-10-dockerfile) if you need one.

The worked example is `tracking-api`'s old build next to its new one:

| | 2022 Dockerfile | SDK container publish |
|---|---|---|
| What you maintain | A Dockerfile per service, copied into 30 services | One `dotnet publish` and shared properties |
| Base at run time | `sdk`, compiler included | `aspnet:10.0-noble-chiseled-composite-extra` |
| User | root | UID 1654 |
| Tag | floating base, hand-typed app tag | build number, base pinned by digest |
| Size | about 900 MB | about 120 MB |

> **Boundary check:** SDK publishing builds the image; it doesn't make the image right. A wrong `ContainerFamily`, missing time-zone data or a start-up path that loads every secret ships just as happily. It also needs the SDK on the build agent and registry credentials it can find, and it has no `RUN` steps or custom build logic at all.

**Edge cases and exceptions:**

- **No tag means `latest`.** A pipeline that forgets `ContainerImageTag` pushes `latest` and overwrites yesterday's. The pipeline sets the tag from the build number, as Template 1's notes say.
- **Registry login.** The SDK uses your local credential store (for example after `az acr login`) or the pipeline's sign-in. A publish that works on a laptop fails on an agent that never logged in; section 4's pipeline step logs in first.
- **`ContainerBaseImage` beats `ContainerFamily`.** Set both and the family is silently ignored, which is how a service "on chiseled" ends up on the full image. Check the base in the published image's config, not in the project file.

### Choosing a base image for .NET 10

All of these live under `mcr.microsoft.com/dotnet/`. Tags below are the floating minor-version tags; in production, pin by digest and let Renovate or Dependabot move you.

**In plain English:** the base image is everything under your app: the operating system files, and usually the .NET runtime. Pick the smallest one that still has what your code calls.

**The everyday analogy:** renting a flat. The full `noble` image is furnished, toolbox included. Chiseled is unfurnished but clean, with no spare keys lying around. `-extra` is unfurnished plus a kitchen, for tenants who cook (culture formatting and time zones). `runtime-deps` is four walls and plumbing, for tenants who bring everything with them (self-contained and Native AOT apps). Where the analogy breaks: you can't carry furniture into a chiseled flat later. There's no package manager, so anything missing means a different base.

| Tag family (aspnet unless noted) | What's in it | Use it for |
|---|---|---|
| `10.0` or `10.0-noble` | Ubuntu 24.04, shell, package manager, ICU, tzdata | Development, or when you truly need OS packages |
| `10.0-noble-chiseled` | Distroless Ubuntu: no shell, no package manager, no ICU or tzdata, non-root | Most APIs with `InvariantGlobalization` |
| `10.0-noble-chiseled-extra` | Chiseled plus ICU and tzdata | APIs that need culture formatting or `TimeZoneInfo` |
| `10.0-noble-chiseled-composite` and `-composite-extra` | Chiseled, with the runtime and ASP.NET Core precompiled together as one composite ReadyToRun image | Framework-dependent APIs where start-up matters |
| `10.0-alpine` and `-alpine-composite` | Alpine (musl libc), small, has a shell | Small images where musl is acceptable |
| `10.0-azurelinux3.0-distroless` and variants | Microsoft's Azure Linux, distroless | Teams standardising on Azure Linux |
| `10.0-resolute` and `-resolute-chiseled` | Ubuntu 26.04 | Newer OS base, same .NET |
| `runtime-deps:10.0-noble-chiseled` | Only the native dependencies, no .NET runtime | Self-contained and Native AOT apps |
| `sdk:10.0-noble-aot` and other `-aot` SDK tags | SDK plus the native toolchain for Native AOT | Building AOT apps in a container |

A few things that catch teams out:

- **Chiseled images have no ICU and no time-zone data.** Either set `InvariantGlobalization` to `true` (and handle times in UTC), or use the `-extra` variant. ParcelPath's tracking API shows delivery windows in UK local time, so it uses `-extra`.
- **Alpine uses musl, not glibc.** Most managed code doesn't care. Native libraries you depend on might.
- **Composite images** contain the framework compiled as a single composite ReadyToRun image, so the runtime and ASP.NET Core start with very little JIT. Your app's own code is separate: publish it with ReadyToRun as well if you want the same effect there. Check the image docs for composite constraints before you mix in self-contained publishing.
- **SDK images aren't produced for chiseled or distroless.** You build on a normal SDK image and run on a chiseled one.

ParcelPath's three common cases, worked through:

| Service | What it needs | Tag it got |
|---|---|---|
| `tracking-api` | EF Core, UK local delivery windows, fast start-up | `aspnet:10.0-noble-chiseled-composite-extra` |
| `tracking-edge` | Native AOT, UTC only, invariant culture | `runtime-deps:10.0-noble-chiseled` |
| A low-traffic internal admin API | Nothing special | `aspnet:10.0-noble-chiseled` |

> **Boundary check:** a smaller base removes OS packages you'd otherwise have to patch. It does nothing for your own NuGet dependencies. And a digest pin is frozen: the image gets no fixes until you rebuild on a newer digest, so the update bot's pull requests must actually merge.

**Edge cases and exceptions:**

- **Invariant mode is stricter than it sounds.** With `InvariantGlobalization` on, creating a culture such as `en-GB` throws a `CultureNotFoundException` by default, rather than quietly formatting dates the invariant way. Find culture-specific code before you flip the switch.

> **Interview tip:** If asked "which base image?", don't name one tag. Name the decision: framework-dependent or self-contained, globalisation needed or not, start-up sensitive or not, and whether anyone needs a shell (they shouldn't, in production; they get an ephemeral debug container instead).

### Non-root by default, and what breaks

Since .NET 8, every Linux .NET image contains a user called `app` with UID 1654, exposed as `APP_UID`. The default port moved from 80 to **8080**, because binding below 1024 needs root.

**In plain English:** the process inside your container runs as an ordinary user, not as the all-powerful root. If someone breaks in through your app, they get an ordinary user's keys.

**The everyday analogy:** a hotel keycard. Your card opens your room and the lift, not the plant room or the safe behind reception. Where the analogy breaks: a guest with a keycard can still do harm in the corridor. A non-root process can still reach the network, the secrets mounted for it, and the database its identity can sign in to.

Who runs as `app` by default?

- **Chiseled and distroless images: yes.** There's no root shell to fall back on anyway.
- **Images made by SDK container publishing: yes**, because `ContainerUser` defaults to the `app` UID.
- **Ordinary `aspnet`, `runtime` and `runtime-deps` images in your own Dockerfile: no.** They default to root. Add `USER $APP_UID`.

> **Watch out!** Use the **numeric UID**, not the name, in Dockerfiles. Kubernetes' `runAsNonRoot` check can only verify a numeric user. The SDK already references `app` by its UID.

What breaks when you go non-root:

- **Writing to the app folder.** `/app` belongs to root in most images. Write temporary files to `/tmp` or a mounted volume.
- **Port 80 or 443 in config.** Anything that hard-codes `ASPNETCORE_URLS=http://+:80` fails to bind. Use `ASPNETCORE_HTTP_PORTS=8080` and set the ingress target port to 8080.
- **Data Protection keys on the local file system.** They vanish with the container anyway; on Container Apps you must persist and protect them centrally (Blob Storage plus Key Vault) when you run more than one replica.
- **Debugging habits.** `exec` into a chiseled container fails because there's no shell. That is the point. Use an ephemeral debug container or `dotnet-monitor` instead; the governance for that is in [Governing production dumps after a root debug container](#sa-m20/h-q981-governing-production-dumps-after-a-root-debug-container).

Harshad's rule for ParcelPath, now in the service template: non-root, no shell, no package manager, base pinned by digest, and an SBOM per image (the supply-chain side is in [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label)).

When `tracking-api` went non-root in staging, two things failed in the first hour: a diagnostics page that wrote a temporary file under `/app`, and one environment that still set `ASPNETCORE_URLS=http://+:80`. Both took minutes to fix in staging, not hours in production.

> **Boundary check:** non-root is one layer of defence, not a sandbox. It doesn't stop data theft through the app's own permissions. Pair it with least-privilege identities and no secrets in environment variables.

**Edge cases and exceptions:**

- **Mounted volumes** may be owned by a different user, so writes fail with "permission denied". Check the mount's ownership options in the current docs before you blame the app.
- **Custom CA certificates** are usually installed with a root command. Do it at build time in a reviewed custom base image, never at start-up.
- **Diagnostics tools** such as `dotnet-monitor` must run as the same user as the app to attach to it. A sidecar running as a different UID sees nothing.

### JIT, tiers and why first requests are slow

**In plain English:** .NET ships your code half-finished, on purpose. The last step of compiling happens on the server, method by method, the first time each one runs. That makes the first seconds slow and the long run fast.

A normal .NET app ships **IL**, not machine code. At run time:

1. The first call to a method makes the **JIT** compile it, quickly and with few optimisations (**tier 0**).
2. Methods called often, or with hot loops, are recompiled later with full optimisations (**tier 1**), guided by **dynamic PGO** data the runtime collected while running tier-0 code.
3. Start-up code runs once, so it never deserves tier 1, but it still pays tier-0 compile time.

This is why a long-running .NET service can be *very* fast, and why its first seconds are slow. A big ASP.NET Core app JIT-compiles thousands of methods before the first response: DI, configuration binding, routing, serialisation, EF Core, the Azure SDK.

Think of it like a restaurant kitchen. JIT is cooking every dish to order: perfect once the kitchen is warm, slow for the first sitting. **ReadyToRun** is having the sauces prepared in advance, then finishing dishes to order. **Native AOT** is a vending machine: instant and compact, but it only sells what was loaded into it.

Where the analogy breaks: a restaurant pays for its slow first sitting once a day. A .NET process pays at every start, so every new replica, restart and deployment cooks its first sitting again.

A worked count for `tracking-api` (illustrative): the first request to the status endpoint touches several thousand methods across routing, DI, `System.Text.Json`, EF Core and SqlClient. At a fraction of a millisecond each to compile at tier 0, that's a second or two of compiling spread over the first requests, on top of the real work.

> **Boundary check:** tiering makes hot code fast; it does nothing for code that runs once. Turning tiering off doesn't help either: every method is then compiled fully optimised on first call, which makes start-up slower.

**Edge cases and exceptions:**

- **A long loop in a method called once** would be stuck at tier 0, so the runtime uses on-stack replacement to switch to optimised code mid-loop. It explains odd speed-ups halfway through a batch job.
- **Profile data doesn't travel.** Dynamic PGO learns inside one process. Every new replica starts learning from zero.

### ReadyToRun: precompiled, still JIT-capable

**In plain English:** ReadyToRun does most of the compiling at build time, so start-up has less to do, but keeps the original code too, so .NET can still optimise the busy parts later.

**The everyday analogy:** part-baked bread. The bakery bakes it most of the way; your oven finishes it in minutes. And the bakery can still bake the bestsellers fresh (tier 1) once it knows which they are. Where the analogy breaks: part-baked bread works in any oven. R2R code only works on the CPU architecture and operating system it was built for, the runtime identifier.

ReadyToRun (R2R) compiles your assemblies ahead of time into native code, and **keeps the IL** next to it.

- **Start-up gets faster**, because most methods don't need the JIT the first time.
- **Hot methods still get rejitted** at tier 1 with dynamic PGO, so steady-state throughput stays close to a JIT build. R2R code itself is roughly tier-0 quality.
- **Assemblies get bigger**, often two to three times, because they carry both IL and native code.
- **It's per platform.** You must publish for a runtime identifier (`-r linux-x64`). A mismatched architecture fails at start-up.
- **Nothing in your code changes.** Reflection, dynamic loading and expression compilation keep working.

```xml
<PropertyGroup>
  <RuntimeIdentifier>linux-x64</RuntimeIdentifier>
  <PublishReadyToRun>true</PublishReadyToRun>
</PropertyGroup>
```

On a composite base image, the framework is already precompiled; R2R on your app covers the rest. That pairing is what moved ParcelPath's "runtime and host" link from 2.5 s to under a second (illustrative).

> **Boundary check:** R2R cuts JIT work at start-up. It doesn't shorten the pull (assemblies get bigger), configuration loading or EF model building. In ParcelPath's 25 seconds it could only ever win the 2.5-second link, and it did.

**Edge cases and exceptions:**

- **Some code still JITs.** Certain generic instantiations across assembly boundaries can't be precompiled, so an R2R app still compiles a little at start-up. If one path stays cold, look at the runtime's JIT events before blaming R2R.
- **Composite images bind tighter.** Ordinary R2R code is designed to survive framework servicing updates. A composite image ties your process to the exact framework build inside it, which is why you patch by rebuilding (see the hard boundaries below).

### Trimming: removing what you don't call

**In plain English:** trimming throws away the parts of your app and the framework that nothing seems to call, so the output is smaller.

**The everyday analogy:** packing for a trip from a list. Anything not on the list stays at home. That's great until you need the travel adaptor you only use in emergencies: code reached only through reflection was never on the list. Where the analogy breaks: the trimmer warns you about many of the things it can't see. A packing list doesn't.

**Trimming** (`PublishTrimmed`) analyses your app and removes code that's never referenced, from both your assemblies and the framework. It only works for **self-contained** apps, because the framework must be part of the output to be trimmed.

- **It shrinks the output a lot**, and smaller output pulls faster.
- **It's static analysis.** Anything reached only by reflection, `Type.GetType("...")`, or dynamic loading may be removed. The analyser warns (`IL2026`, `IL2070` and friends) where it can't prove safety.
- **Libraries must be annotated.** Reflection-heavy mappers, older serialisers and plug-in loaders are the usual trouble.
- **Since .NET 8 the default `TrimMode` is `full`** for all apps; `partial` trims only assemblies that opt in. Check the current docs if you depend on the old behaviour.

> **Aha!** Trimming is the half-way house nobody stops at. If your app is trim-safe, it's most of the way to Native AOT, which gives the bigger start-up and memory win. If it isn't trim-safe, trimming gives you warnings and risk. For a framework-dependent API on a composite image, skip trimming entirely.

ParcelPath's decision was quick: `tracking-api` is framework-dependent, so trimming isn't even possible there. `tracking-edge` is trimmed, but only as part of Native AOT, where it's mandatory.

> **Boundary check:** trimming proves only what static analysis can see. A clean publish with suppressed warnings proves nothing.

**Edge cases and exceptions:**

- **A warning from a library you can't change.** Suppressing it doesn't make the code safe. Test that path in the published app, or replace the library.
- **Tell the trimmer what reflection needs.** `[DynamicallyAccessedMembers]` and `[DynamicDependency]` keep exactly what your code reflects over. Rooting a whole assembly also works, but gives back much of the size you saved.
- **Rare paths fail first.** An error handler that formats an exception by reflection breaks only when something has already gone wrong. Test the published app's unhappy paths too.

### Native AOT: one native binary, a closed world

**Native AOT** (`PublishAot`) compiles your app *and the parts of the runtime it uses* into a single native executable, with no JIT at run time.

**In plain English:** Native AOT does *all* the compiling at build time and leaves no compiler behind. The result starts almost instantly and uses little memory, but it can only run code the build could see.

**The everyday analogy:** a printed phrasebook versus a live interpreter. The phrasebook opens instantly and fits in your pocket, but if you need a sentence nobody printed, you're stuck. The interpreter (the JIT) can say anything, once they've arrived and sat down. Where the analogy breaks: the AOT compiler tells you at publish time about most sentences it couldn't print. A phrasebook never warns you.

What you get:

- **Start-up in tens to low hundreds of milliseconds**, because there's nothing to JIT and nothing to load from IL.
- **Lower memory**, because there's no JIT, no IL, and less runtime metadata.
- **Small images**, because the base is `runtime-deps` (no .NET runtime) and the executable carries only what it uses.

What it costs:

- **A closed world.** No dynamic loading (`Assembly.LoadFile`), no runtime code generation (`System.Reflection.Emit`), and trimming is mandatory. `System.Linq.Expressions` runs in interpreted mode, so compiled expression trees get slower, not faster.
- **Source generators instead of reflection.** `System.Text.Json` must use a `JsonSerializerContext`. Minimal APIs use the Request Delegate Generator. Configuration binding uses its source generator.
- **No cross-OS compilation.** You can cross-compile between x64 and arm64, but you must build Linux binaries on Linux. A binary built on a given Linux works on that version or newer, so build on the oldest distribution you target, or inside Microsoft's `-aot` SDK image.
- **Steady-state throughput can be a little lower** than a JIT build with dynamic PGO, because there's no tier-1 recompilation with run-time profile data. Measure your own service.
- **Diagnostics change.** Many familiar tools work, but some don't, and you need the separate symbol file to read native stacks. Check the Native AOT diagnostics docs before your first incident, not during it.

A project with `PublishAot` still runs under the JIT when you `dotnet run` or test it locally. Full AOT analysis happens at **publish**. That gap caused a classic failure, analysed in [Native AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed): the tests passed on JIT, and production ran a different program.

> **Watch out!** Microsoft's promise is conditional: if the publish produces **no AOT warnings**, the app should behave like the JIT build. Treat AOT and trim warnings as errors in the publish job, and test the published container, not the source.

Side by side, from ParcelPath's rehearsal environment (illustrative):

| | `tracking-api`, R2R on composite | `tracking-edge`, Native AOT |
|---|---|---|
| Image | about 120 MB | about 40 MB |
| Process start to listening | about a second | tens of milliseconds |
| Working set at the same request rate | baseline | well under half |
| Uses EF Core | yes | no |

> **Boundary check:** Native AOT fixes start-up and memory. It doesn't fix a slow probe, a slow dependency or a slow algorithm, and it doesn't make steady-state requests faster. If replicas live for days, AOT's main win barely shows.

**Edge cases and exceptions:**

- **`Assembly.Location` is an empty string** in a Native AOT app. Code that finds files "next to the DLL" breaks; use `AppContext.BaseDirectory`.
- **Generic types made at run time** with `MakeGenericType` raise `IL3050`, and may throw when they run. Fix the code rather than suppressing the warning.
- **Keep the symbol file.** Native stacks in a crash dump need the separate symbol file from the *same* build. Archive it with the pipeline artefact, or the dump is unreadable.

### What works with Native AOT in .NET 10

**ASP.NET Core.** The supported app types are **minimal APIs, gRPC and worker services**. The feature table on Learn, at the time of writing:

| Supported | Partial | Not supported |
|---|---|---|
| CORS, gRPC, health checks, HTTP logging, JWT bearer authentication, localisation, output caching, rate limiting, request decompression, response caching, response compression, URL rewrite, static files, WebSockets | Minimal APIs, SignalR | MVC, Blazor Server, OData, Session, SPA, other authentication schemes |

`WebApplication.CreateSlimBuilder` starts with the minimum: no HTTPS or HTTP/3 in Kestrel (TLS ends at the ingress), no IIS integration, no hosting startup assemblies, fewer logging providers, and no regex route constraints. You can add HTTPS back with `UseKestrelHttpsConfiguration`. The `webapiaot` template wires all of this up, including the JSON source generator.

**EF Core.** This is the part teams get wrong. EF Core's Native AOT support depends on **precompiled queries**: at publish time, EF finds your LINQ queries and generates C# interceptors containing the final SQL and materialisation code. The EF docs say plainly that NativeAOT and query precompilation are **"highly experimental"** and **not yet suited for production use**, and they list real limits:

- **Dynamic queries can't be precompiled**, such as a `Where` added only when a filter is set.
- **LINQ query syntax** (`from ... select`) isn't supported.
- **Providers must support it.**
- **Value converters with captured state** aren't supported.
- **Publishing still reports trim and AOT warnings.**

So for ParcelPath, the tracking API, which is EF Core on Azure SQL Database, **stays on the JIT** with ReadyToRun and a composite image. EF's **compiled model** (`dotnet ef dbcontext optimize`) *is* production-ready and cuts model-building time at start-up for big models; that's what Sumedha used. Check the EF Core 10 docs for any change in AOT status before you plan around it; the current page still carries the experimental warning.

> **Boundary check:** "supported" in the feature table means the feature can work under AOT, not that every way of using it does. "Partial" means some shapes of the API aren't supported; read the notes on Learn before you assume yours is covered.

**Edge cases and exceptions:**

- **Regex route constraints** aren't registered by `CreateSlimBuilder`. A route such as `{trackingNumber:regex(...)}` fails when the endpoints are built. Validate in the handler, or add the constraint back as the docs show.
- **Anonymous types and `object` returns** can't be described by the source generators. Return named records through `TypedResults`.
- **Azure SDK clients and other packages** vary: many are annotated for trimming and AOT, some still warn. Each package's publish warnings are the truth for your build.

> **Mini-challenge:** Prachi's first spike of `tracking-edge` used `CreateBuilder`, returned `Results.Ok(new { status, eta })`, and published with four warnings that nobody read. All the unit tests passed. What happens when it runs as Native AOT, and what are the three fixes?
>
> <details><summary>Answer</summary>
>
> The tests ran on the JIT, where reflection-based JSON still works, so they proved nothing about the AOT binary. In the published app, the anonymous type can't be in any `JsonSerializerContext`, so serialising that response fails at run time; it's the same family of failure as the empty-JSON war story below. The fixes: a named record registered in the context, with `TypedResults` so the generator knows the type; AOT and trim warnings as build errors; and contract tests against the published container.
>
> </details>

> **Interview tip:** "Can we use Native AOT with EF Core?" The honest answer in December 2026: "It exists, it's experimental, and the docs say not for production. I'd use ReadyToRun plus a compiled model for EF services, and Native AOT for thin services that don't use EF, such as an edge cache, a gRPC fan-out or a queue worker." Then show you know *why*: dynamic LINQ can't be statically analysed.

### Start-up, memory and throughput: the trade-off

Each option buys something and charges for it:

| Option | Start-up | Memory | Steady throughput | Image | Compatibility |
|---|---|---|---|---|---|
| JIT, framework-dependent | Slowest | Highest | Best, with dynamic PGO | Medium (shared runtime layer) | Everything |
| JIT on a composite image | Faster | High | Best | Medium | Everything framework-dependent |
| ReadyToRun on a composite image | Fast | High | Near best | Medium-plus | Everything, per RID |
| Self-contained and trimmed | Medium | Medium | Near best | Small | Trim-safe code only |
| Native AOT | Fastest | Lowest | Good, sometimes slightly lower | Smallest | Closed world, no EF Core in production |

**In plain English:** every publish option moves work between build time and run time. Work done at build time makes start-up fast; work left for run time keeps your code flexible.

**The everyday analogy:** choosing delivery vehicles. A long-wheelbase van (JIT) carries anything but takes a while to load. A cargo bike (Native AOT) is off the moment you jump on, but only takes small parcels. A courier firm runs both, matched to the route. Where the analogy breaks: you can't swap vehicles per trip. The publish mode is fixed per build, so the choice is per service, not per request.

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

*ReadyToRun on a composite image is the pragmatic default for EF-heavy APIs. Native AOT is for the thin services that can live in a closed world.*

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

*Native AOT is a per-service decision, not a mandate. The board-level version of this argument is in [Native AOT as a mandate versus service by service](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service).*

> **Mini-challenge:** ParcelPath's `notification-worker` reads Service Bus messages, renders a push payload with a small template, and calls a push provider over HTTP. It has no EF Core, uses `System.Text.Json`, and scales from 2 to 80 replicas on queue length during the 06:00 push. Which publish option, and what would you check first?
>
> <details><summary>Answer</summary>
>
> It's a strong Native AOT candidate: a worker service with no EF Core, spiky replica counts, and a scaler that adds replicas exactly when latency matters. Check first that `dotnet publish` with `PublishAot` gives zero warnings, especially from the Service Bus client and the template library, and that every message and payload type is registered in a `JsonSerializerContext`. Then run the published container against a real queue in the pipeline. If the template library uses reflection or `Reflection.Emit`, replace it or stay on ReadyToRun until it's fixed.
>
> </details>

### Memory in containers, in one paragraph

Native AOT and smaller dependency graphs lower the baseline, but the GC still decides how much heap you use under load. Since .NET 9, Server GC uses **DATAS** by default, which adapts heap count to load, and the GC respects container memory limits. GC modes and limits are [Chapter 2's](#net-async-memory) subject; the Kubernetes view is in [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter). What matters here is the measurement: compare working set per replica at the *same* request rate, because a cheaper replica lets you hold a bigger warm minimum for the same money.

### Probes for .NET: startup, readiness and liveness

Probes are taught in depth in [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences). In one line each:

- **Startup**: "Am I still booting?" While it hasn't passed, the others don't run. Failing it too long restarts the container.
- **Readiness**: "Should you send me traffic?" Failing removes the replica from rotation, without a restart.
- **Liveness**: "Am I stuck beyond repair?" Failing restarts the container.

**In plain English:** probes are the platform asking your replica three questions on a timer. The answers decide whether it waits, gets traffic or gets restarted.

**The everyday analogy:** a restaurant opening for the evening. Startup is "are the lights on and the doors unlocked?" Readiness is "is the kitchen ready to take orders?"; if not, the host seats guests at the other branch. Liveness is "has the chef collapsed?"; if so, call a replacement. Where the analogy breaks: a host notices a struggling kitchen at once. A probe only looks once per period, so a replica can sit ready-but-idle for up to a whole period.

What's specific to .NET and to Container Apps:

1. **Readiness must mean warm.** ASP.NET Core starts listening as soon as hosted services' `StartAsync` methods return. In .NET 10, `BackgroundService.ExecuteAsync` runs entirely on a background thread, so warm-up written there no longer delays listening (the story is in [Cache warm-up no longer blocks start-up in .NET 10](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10)). Gate readiness on an explicit "warm-up finished" flag.
2. **Container Apps adds default probes** when ingress is on and you define none: a TCP startup probe (1 s period, 240 failures allowed), a TCP liveness probe and a TCP readiness probe (5 s period, 3 s initial delay, 48 failures). A **TCP** probe passes the moment Kestrel accepts connections, which is before your app is warm. Define HTTP probes yourself.
3. **Liveness must not check dependencies.** If Azure SQL Database is slow and liveness checks it, every replica restarts at once and you've turned a slow database into an outage. See [Why a liveness probe that checks the database kills the whole cluster](#k8s-pod-lifecycle/h-why-a-liveness-probe-that-checks-the-database-kills-the-whole-cluster).
4. **Readiness can fail closed during drain.** When the container gets `SIGTERM`, flip readiness to unhealthy, keep serving in-flight requests, and let `HostOptions.ShutdownTimeout` finish the rest. Keep that timeout below the platform's termination grace period (check the current Container Apps docs for its default).
5. **Probe timing is part of time-to-serve.** A 10-second readiness period adds up to 10 seconds to every new replica. Use a short period for readiness and a generous failure threshold for startup.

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

*Only the Ready state receives traffic. ParcelPath's old probe let replicas reach Ready only on a 10-second tick, and its TCP default would have let them in before they were warm.*

The period matters more than it looks. With a 10-second readiness period, a replica that becomes warm just after a check waits almost 10 seconds, and about 5 on average. During the 06:00 push, ParcelPath added 18 replicas; at 5 idle seconds each, that's 90 replica-seconds of warm capacity standing idle at the worst moment (illustrative). With a 1-second period, the worst case is a second.

> **Boundary check:** a probe sees one replica. It can't tell you the service as a whole is healthy. And a readiness check that calls shared dependencies can take every replica out of rotation at once: the same trap as liveness, just without the restarts.

**Edge cases and exceptions:**

- **Busy replicas can fail probes.** Under heavy load, a probe that times out marks a busy-but-fine replica as not ready, which pushes its load onto the others, which then fail too. Keep readiness cheap, give it a timeout above a second, and don't run it through work that queues behind user requests.
- **Startup allowance shorter than the warm-up.** If the startup probe gives up before the warm-up's own timeout, a slow database day becomes a restart loop. ParcelPath's startup probe allows about 45 seconds; its warm-up is bounded at 30.
- **The ingress may still send requests after `SIGTERM`.** Keep serving during the drain instead of stopping at once; that's why the shutdown timeout is 20 seconds, not zero. The general pattern is in [Graceful shutdown: leaving without slamming the door](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door).

> **Mini-challenge:** a team elsewhere in the estate makes readiness check both Azure Cache for Redis and Azure SQL Database, "so we never route to a broken replica". During a 40-second Redis failover, what do users see, and what should readiness check instead?
>
> <details><summary>Answer</summary>
>
> Every replica fails readiness at the same moment, because they all share the same Redis. The ingress has no ready replicas left, so users get errors for 40 seconds, even for requests that never needed Redis. Readiness should check what's local to this replica: warm-up finished, not draining. Dependency failures belong to timeouts, circuit breakers and fallbacks in the request path, where a cache miss can fall through to SQL.
>
> </details>

> **Try this yourself:** Start any ASP.NET Core app in a container and hit it with a load tool the moment the port opens. Plot latency for the first 500 requests. Then add a warm-up that runs one real request path before readiness passes, and repeat. The difference is the cold replica tax your users pay on every scale-out.

### Where .NET runs on Azure

ParcelPath uses three of the four main homes for .NET on Azure. The general comparison of Azure compute is in [Azure App Service](#azs-compute/h-azure-app-service), [Azure Container Apps](#azs-compute/h-azure-container-apps) and [Azure Functions](#azs-compute/h-azure-functions); here is the .NET-specific view.

**The everyday analogy:** four ways to house a team. App Service is a serviced office: desks, cleaning and reception, you bring the people. Container Apps is a co-working floor that adds desks as the team grows and hands them back at night. Functions is hot-desking booked per task, with nobody in until a task arrives. AKS is leasing the whole building and running its facilities team yourself. Where the analogy breaks: an office doesn't change how you work. A host does change your code: triggers, probes, start-up limits and statelessness all leak into it.

#### App Service, on Linux or Windows

App Service runs your app on managed VMs in an **App Service plan**. You deploy code (or a container) and get deployment slots, built-in authentication, autoscale and a health check feature.

- **Linux** is the default for new .NET apps. It runs code on Microsoft's .NET stack image or your own container.
- **Windows** is for apps with Windows-only dependencies, IIS features, or .NET Framework. You can run Windows containers too, at a cost in image size.
- **Health check** pings a path you choose on every instance once a minute; after 10 failures by default (configurable from 2 to 10 with `WEBSITE_HEALTHCHECK_MAXPINGFAILURES`) the instance leaves the load balancer, and an instance unhealthy for an hour is replaced. It's only useful with two or more instances, and it's also used to check new instances on scale-out.
- **Slot swaps warm up first.** Point the warm-up at a real path (`WEBSITE_SWAP_WARMUP_PING_PATH`) so a swap doesn't hand cold instances to users.

The App Service settings that matter at peak are in [App Service: affinity off, health check on, autoscale that scales out fast](#sd-scaling/h-app-service-affinity-off-health-check-on-autoscale-that-scales-out-fast).

> **Boundary check:** Health check removes bad instances; it doesn't warm new ones. Warm-up is a separate job, done by the swap warm-up path and by your own code.

**Edge cases and exceptions:**

- **Session affinity is on by default.** Stateless APIs should turn it off, or new instances only ever get new users. The mechanics are in [Sticky sessions: how they work, and why they hurt](#sd-scaling/h-sticky-sessions-how-they-work-and-why-they-hurt).

#### Container Apps: scale rules and revisions

Container Apps runs containers on a managed Kubernetes-based platform with KEDA and Envoy, without exposing Kubernetes. ParcelPath runs 37 of its 40 services here; the two App Service apps move here in January, after peak.

**Scale rules.** Three kinds: **HTTP** (concurrent requests per replica, default 10), **TCP** (concurrent connections) and **custom**, which is any KEDA `ScaledObject` scaler: Service Bus queue length, CPU, memory, or the **cron** scaler for planned capacity. Defaults worth knowing:

- Minimum replicas default to **0**, maximum to **10**, configurable up to 1,000.
- If several rules exist, scaling starts when **any** rule's condition is met.
- Scale-up has no stabilisation window; scale-down waits **300 seconds**.
- The desired count is `ceil(current metric / target)`, limited per step to roughly doubling.
- With ingress off and no rule or minimum, an app scales to zero and never wakes up.

**Revisions.** A revision is an immutable snapshot of the `template` section: image, containers, probes, scale rules. Changing anything in `template` creates a new revision; changing `configuration` (secrets, ingress, revision mode) doesn't.

- **Single** revision mode (the default) keeps the old revision serving until the new one has provisioned, scaled to the old replica count and passed startup and readiness probes. That's zero-downtime by default, *if* readiness is honest.
- **Multiple** revision mode lets you split traffic by percentage and use **labels** for stable per-revision URLs: blue-green and canaries.
- **Deployment labels** mode is in preview at the time of writing.

> **Watch out!** Microsoft's scale docs say to use **single** revision mode when you use non-HTTP event scale rules, such as Service Bus or cron. If you want canaries for a service with a cron pre-scale rule, read the current guidance first, or canary that service by other means.

**The everyday analogy:** KEDA is a shift manager who looks at the queue every few seconds and calls in more staff, roughly doubling at most per call. A revision is a numbered edition of the rota: the old one stays on the wall until the new one has been checked. Where the analogy breaks: a manager can see a coach party pull into the car park. The scaler only reacts to load that has already arrived, which is why ParcelPath adds a cron rule for the push it knows is coming.

The worked example is the HTTP rule during the second rehearsal. Little's law gives the concurrency: about 2,600 requests a second at about 86 ms each is about 224 requests in flight. With a target of 8 per replica, the desired count is `ceil(224 / 8)` = **28**. The cron rule was already holding 24, so the HTTP rule added 4. At 260 in flight it would have asked for 33 and been capped at the maximum of 30 (illustrative).

> **Boundary check:** `maxReplicas` is a hard ceiling, by design. Above it, latency rises instead of replica count. That's the right trade only if the ceiling protects something real, as ParcelPath's protects Azure SQL Database's connection limits.

**Edge cases and exceptions:**

- **A cron rule repeats.** It holds its replicas every morning until someone removes it. A forgotten peak-week rule can hold 24 replicas all January; put its removal in a ticket with a date.
- **Time zones in cron rules.** With `Europe/London`, 05:30 stays 05:30 local time when the clocks change. With UTC, the push and the floor drift an hour apart for half the year.
- **Scale-down waits 300 seconds.** That keeps replicas between waves, which is good, but a load test leaves the bill running for five minutes afterwards.

Container Apps vs AKS for a whole estate is its own chapter: [AKS vs Azure Container Apps](#k8s-aks-vs-aca). Scale rules for HTTP APIs, with a warm minimum, are in [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum).

#### Azure Functions: isolated worker and Flex Consumption

**Two process models, one supported.**

- The **in-process model** ran your class library inside the Functions host's own .NET process. Its last version was .NET 8, and **support ended on 10 November 2026**. Apps keep running but get no security updates or fixes.
- The **isolated worker model** runs your code in a separate .NET process that talks to the host over gRPC. You choose your .NET version (.NET 8, 9, 10 and 11 are listed for Functions 4.x), use normal `IHostApplicationBuilder` DI and middleware, and can use **ASP.NET Core integration** (`ConfigureFunctionsWebApplication`) for HTTP triggers. New projects use `Azure.Functions.Sdk` as the project SDK.

Isolated costs a little at cold start, because there are two processes. Microsoft's optimisations recover most of it: up-to-date worker packages, ReadyToRun built for the host's runtime identifier, and, on plans that use `netFrameworkVersion`, **placeholders** (`WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED=1`). The full regression story is in [Isolated worker cold start regression](#sa-m01/h-q23-isolated-worker-cold-start-regression).

**Flex Consumption** is now Microsoft's recommended serverless plan:

- **Linux only.** It doesn't support the in-process model.
- **Instance sizes** of 512 MB, 2,048 MB (the recommended default) and 4,096 MB.
- **Scales to zero**, up to **1,000** instances, with **per-function scaling**: HTTP triggers scale as one group, blob triggers as another, Durable Functions as another, and every other function on its own.
- **Always-ready instances** per group or function: they're warm before load arrives and aren't limited by the on-demand scale-out rate. You pay a baseline for them.
- **VNet integration**, and **one app per plan**.
- **No deployment slots.** Use the site update strategy (rolling updates are in preview) and the documented rollback.
- **The host must initialise within 30 seconds**, which isn't configurable. A slow `Program.cs` fails here, not just slowly.
- **A default regional quota of 250 cores** shared by all Flex apps in a subscription and region, including always-ready instances.

The cold-start anatomy and the always-ready versus Premium comparison are in [Cold start anatomy on Windows Consumption](#sa-m01/h-q12-cold-start-anatomy-on-windows-consumption) and [Flex always-ready versus Premium pre-warmed](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed).

**The everyday analogy:** a taxi rank at a station late at night. When no cabs are waiting, the first passenger waits for one to drive in: that's the cold start. Always-ready instances are paying two drivers to wait at the rank. Where the analogy breaks: a taxi takes one fare at a time. One Functions instance serves many executions at once, so two warm instances cover a whole first wave of packers.

> **Boundary check:** always-ready removes the cold start for the first requests of a group, not for a burst bigger than those instances can absorb. Past that, on-demand instances still start cold, only faster with ReadyToRun.

**Edge cases and exceptions:**

- **Per-function scaling cuts both ways.** Always-ready instances for the `http` group don't warm the app's queue-triggered functions, which scale on their own.
- **The regional quota is shared.** A load test on another Flex app in the same subscription and region can use up the cores that label-print needs to scale out. Ask for a quota increase before peak, not on the day.
- **No slots means rollback is a redeploy.** Keep the previous package where the pipeline can find it.

> **Watch out!** Native AOT isn't a documented option for the Functions isolated worker; Microsoft's performance guidance for .NET functions is ReadyToRun plus the platform optimisations above. Don't promise AOT cold starts on Functions.

#### AKS

AKS gives you Kubernetes itself: node pools you size, DaemonSets, operators, service meshes, admission control, and node-level image caching and tuning. Choose it when you need those, not because containers need Kubernetes. ParcelPath doesn't run AKS, and two weeks before peak is not the time to start. The full trade-off, with a twelve-dimension scorecard, is in [The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook).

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

*Start at the top and stop at the first yes. Most ParcelPath APIs stop at Container Apps; the label printer stops at Functions.*

> **Mini-challenge:** Devika asks for a nightly job that recalculates delivery estimates for about 2 million open parcels (illustrative). It runs for about 40 minutes at 01:00, needs EF Core, and nobody waits on it. Where does it run?
>
> <details><summary>Answer</summary>
>
> Not as an always-on API replica, which would sit idle 23 hours a day, and not on AKS, which ParcelPath doesn't run. The natural fit is a scheduled job on the Container Apps environment the team already operates, which runs a container to completion on a cron schedule and costs nothing in between. Functions on Flex Consumption could work too, but a 40-minute single run sits awkwardly with per-execution time limits, so check the current limits first. Start-up time barely matters here, so plain JIT or ReadyToRun is fine: no Native AOT, and EF Core stays.
>
> </details>

| | App Service | Container Apps | Functions, Flex Consumption | AKS |
|---|---|---|---|---|
| Unit you deploy | Code or container | Container | Code package, container in preview | Container |
| Scale signal | Autoscale rules on plan metrics | KEDA: HTTP, TCP, events, cron | Event-driven, per function group | HPA, KEDA, cluster autoscaler |
| Scale to zero | No | Yes | Yes | With add-ons |
| Warm floor | Minimum instances | `minReplicas` | Always-ready instances | Minimum replicas and nodes |
| Safe rollout | Slots and swap | Revisions, traffic split | Site update strategy | Deployments, Argo or Flux |
| Windows | Yes | No | No | Windows node pools |
| You operate | Plan | Environment | Almost nothing | Cluster, nodes, add-ons |

## Boundaries, trade-offs and anti-patterns

### When to use it

- **SDK container publishing** for every standard ASP.NET Core, worker and console service. It gives non-root images on Microsoft bases with no Dockerfile to drift.
- **Chiseled images** for production by default; **`-extra`** when you need ICU or time zones; **composite** when start-up matters and you're framework-dependent.
- **ReadyToRun** for any service that scales out under load or restarts often, especially on a composite image.
- **Native AOT** for thin, stateless services with many replicas or frequent scale-from-zero: edge caches, gRPC fan-outs, queue workers, CLI tools and sidecars.
- **EF Core compiled models** for big models in services that start often.
- **Explicit warm-up gated by readiness** for every user-facing API.
- **Pre-scaling** for traffic you can predict, such as a 06:00 push or a sale start, with reactive rules on top.
- **The isolated worker on Flex Consumption** for new and migrated .NET functions.

### When NOT to use it

- **The SDK image at run time.** Ever.
- **Native AOT for EF Core services in production**, while EF's support is experimental.
- **Native AOT as an estate-wide mandate.** It's a per-service decision with a rubric.
- **Trimming a framework-dependent app** (it isn't possible), or trimming a reflection-heavy one to save a few megabytes.
- **TCP or default probes for APIs** whose first requests are slow. They admit cold replicas.
- **Liveness checks that call databases or downstream services.**
- **Scale-to-zero for latency-critical APIs** at peak. The cold-start cost lands on a user; the trade-off is in [Scale-to-zero cold start versus idle cost](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost).
- **Re-platforming two weeks before peak.** Fix the image, the start-up and the probes on the platform you have.
- **`latest` as a deploy tag**, or floating base tags in production.

### Hard boundaries and costs

- **Native AOT can't cross-compile between operating systems.** Linux AOT builds need a Linux agent with the native toolchain, or the `-aot` SDK image.
- **AOT binaries depend on the build host's libc version.** Build on the oldest distribution you'll run on.
- **ReadyToRun output is per runtime identifier** and bigger on disk. A wrong RID fails at start-up.
- **Chiseled images have no shell**; incident tooling must work without `exec`. Rehearse it.
- **Composite images couple your app to the exact framework build in the image.** Patch by rebuilding on the new base.
- **Flex Consumption is Linux-only, one app per plan, no slots, 30-second host start-up limit, and a shared regional core quota.**
- **The in-process Functions model and .NET 8 are out of support since 10 November 2026.** Linux Consumption can't run .NET 10, and retires on 30 September 2028.
- **Container Apps advises single revision mode with non-HTTP scale rules**, which limits traffic-split canaries for those apps.

> **Mini-challenge:** after its January move to Container Apps, someone proposes scale-to-zero for `returns-api` to save money. At night it gets a few requests an hour. By day, `retailer-portal` calls it synchronously while a retailer waits. Yes or no?
>
> <details><summary>Answer</summary>
>
> Not as a blanket rule. By day, a cold start would land on a retailer mid-click, so keep a warm minimum of at least one replica, and two if you want a zone failure to go unnoticed. At night, scale-to-zero is acceptable if the portal tolerates a slow first call and nothing else depends on it. A cron rule can hold the daytime floor and release it at night, which gets most of the saving without the cold start in business hours.
>
> </details>

> **How to choose:** Ship every service as a non-root chiseled image built by the SDK, pinned by digest. For EF-heavy or MVC services, publish ReadyToRun on a composite image and gate readiness on a real warm-up. For thin, stateless, high-replica services, publish Native AOT on `runtime-deps` chiseled, with zero AOT warnings as a build gate and tests against the published container. Host containerised APIs on Container Apps with HTTP probes, a warm minimum and a cron pre-scale for known peaks; event-driven .NET code on the isolated worker on Flex Consumption with always-ready instances; and leave App Service apps where they are until a planned migration.

## Templates, formulas and checklists

### Template 1: container defaults for every service

ParcelPath puts this in the repository root `Directory.Build.props`, so every service gets the same image rules. Services override only what they must.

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

- **`ContainerUser` set explicitly** is belt and braces; the SDK already defaults to the `app` UID.
- **The tag is never set here.** The pipeline passes `ContainerImageTag` with the build number, so `latest` never exists in the registry.
- **Base pinning by digest:** set `ContainerBaseImage` with an `@sha256:` digest in a generated props file that Renovate updates. Shape only: check how your update tool handles MSBuild properties.

### Template 2: the publish profiles

| Profile | Project properties | Base image | Used by |
|---|---|---|---|
| `jit-chiseled` | (none extra) | `aspnet:10.0-noble-chiseled` | Low-traffic internal APIs |
| `r2r-composite` | `PublishReadyToRun=true` | `aspnet:10.0-noble-chiseled-composite`, or `-composite-extra` | tracking-api, booking-api, most EF services |
| `aot` | `PublishAot=true`, `InvariantGlobalization=true` | `runtime-deps:10.0-noble-chiseled` (inferred) | tracking-edge, notification-worker |
| `functions-r2r` | `PublishReadyToRun=true`, `RuntimeIdentifier=linux-x64` | Flex Consumption code package | label-print |

### Template 3: the start-up budget

Every user-facing service records a budget in its README, measured in the rehearsal environment on a **fresh node and a fresh image version**:

| Link | Budget | How measured |
|---|---|---|
| Pull | 3 s | Container Apps system logs: pulling to pulled |
| Process start to listening | 1.5 s | App log: process start to "Now listening on" |
| Listening to warm | 2 s | App log: warm-up finished |
| Warm to ready | 1 s | Readiness period |
| **Total time-to-serve** | **under 8 s** | Replica scheduled to first sub-300 ms response |

### Formulas

**Warm headroom you need before a ramp.** Replicas added during a ramp are useless until they're ready, so the capacity you already have must absorb everything that arrives during that time:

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

Cutting time-to-serve from 25 s to 6 s cut the headroom needed for the same ramp by almost four times.

> **Boundary check:** the formula assumes a straight-line ramp and replicas that serve their full rate the instant they're ready. Real ramps are lumpy, cold replicas serve less, and the scaler only checks every 15 seconds. Round up and add a margin.

> **Mini-challenge:** next year's forecast doubles the ramp to about 42 requests a second per second. Per-replica capacity stays at about 100. How much headroom do you need at a 6-second time-to-serve, and how much if a bad change slips it back to 25 seconds?
>
> <details><summary>Answer</summary>
>
> At 6 seconds: 42 x 6 / 100 = 2.52, so 3 replicas, plus margin. At 25 seconds: 42 x 25 / 100 = 10.5, so 11 replicas. The slow start costs eight extra warm replicas for the same ramp, which is why time-to-serve belongs in the budget the pipeline checks.
>
> </details>

**Replicas for a steady rate** (Little's law, to set the HTTP concurrency target):

```text
concurrent requests = arrival rate x mean latency
replicas            = concurrent requests / target
                      concurrency per replica

2,500 req/s x 0.08 s = 200 concurrent
200 / 8 per replica  = 25 replicas at the top of peak
```

**Image pull time** (rough, for planning only): compressed layer bytes divided by effective throughput from the registry to a fresh node. Measure your own number in the rehearsal environment; don't trust a figure from a blog.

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

The table and column names in the KQL comment depend on how your environment sends logs; shape only, check the current docs. KQL itself is taught in the upcoming Observability and SRE track.

### Production checklist

- [ ] Image built by SDK container publishing or a reviewed multi-stage Dockerfile; never the SDK image at run time.
- [ ] Chiseled base (or `-extra` when ICU or tzdata is needed), pinned by digest, rebuilt automatically when Microsoft patches it.
- [ ] Runs as the numeric non-root UID on port 8080; nothing writes to `/app`.
- [ ] SBOM generated and image signed in the pipeline.
- [ ] Publish profile chosen with the rubric: ReadyToRun on composite, or Native AOT with zero warnings, or plain JIT with a reason.
- [ ] Native AOT services tested as the published container, with AOT and trim warnings failing the build.
- [ ] Start-up work bounded: no blocking secret loads, compiled EF model for large models, no migrations at start-up.
- [ ] HTTP startup, readiness and liveness probes defined; readiness gated on warm-up; liveness has no dependency checks.
- [ ] `HostOptions.ShutdownTimeout` below the platform's grace period; readiness fails on `SIGTERM`.
- [ ] Warm minimum and cron pre-scale sized with the headroom formula for known ramps.
- [ ] Time-to-serve measured on fresh nodes with a fresh image version, and tracked against the budget.
- [ ] Functions on the isolated worker, .NET 10, Flex Consumption, ReadyToRun, always-ready sized for the first wave.

## Azure and code implementation

### 1. tracking-api: ReadyToRun on a composite image, with honest readiness

The project file overrides only what's different from the repository defaults:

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

`Program.cs`, with the start-up path trimmed to what must happen before listening, a warm-up that runs a real query, and three probe endpoints:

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

What Sumedha changed, and what each change bought (illustrative, rehearsal environment):

| Change | Link it shortened | Before | After |
|---|---|---|---|
| SDK publish on `noble-chiseled-composite-extra` | Pull | 11 s | 1.8 s |
| ReadyToRun plus composite framework | Runtime and host | 2.5 s | 0.9 s |
| Lazy Key Vault reads, App Configuration snapshot | Config and secrets | 3 s | 1.0 s |
| Compiled EF model plus warm-up query | EF and first JIT | 2.5 s | 1.3 s |
| HTTP readiness, 1 s period | Probe wait | 6 s | about 1 s |
| **Time-to-serve** | | **25 s** | **about 6 s** |

The image went from 900 MB to about 120 MB. The cold replica tax mostly disappeared, because the warm-up query ran the hot path before readiness passed.

**Edge cases and exceptions:**

- **The warm-up throws.** If the warm-up query fails or hits its 30-second bound, `ExecuteAsync` throws, and the host's default behaviour for an unhandled `BackgroundService` exception is to stop. The container exits and restarts. That's right for one bad replica, but during a SQL outage it becomes a restart loop on every new replica, so alert on the warm-up failing by name.
- **Warm-up warms only what it runs.** The parcel-history endpoint uses a different query shape, so its first call is still cold. Add one warm-up call per hot query shape, not per endpoint.

> **War story:** Removing EF migrations from start-up was the quiet win. One service in the estate still ran `Database.Migrate()` in `Program.cs`, so 20 new replicas raced to migrate the same database during scale-out. Migrations belong in the pipeline ([Chapter 4](#net-efcore), and [Start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)).

### 2. tracking-edge: a Native AOT service in front of the cache

Retailer tracking widgets ask one question over and over: "What's the latest status for this parcel?" **Prachi Naik**, in her first year, pair-programmed a thin edge service with Sumedha on Tuesday. It answers from output cache and falls through to `tracking-api` on a miss. No EF Core, no MVC: a clear AOT candidate.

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

Why it's shaped this way:

- **`CreateSlimBuilder`**: HTTP only, because TLS ends at the Container Apps ingress.
- **Every wire type in `EdgeJsonContext`**, inserted first in the resolver chain, and the client reads with the generated `JsonTypeInfo`, never reflection.
- **`TypedResults`** so the Request Delegate Generator knows the concrete response types; no anonymous types.
- **Output caching and health checks** are both on the AOT-supported list.
- **Resilience on the `HttpClient`** belongs here too; the pattern is in [Chapter 5](#net-http-resilience). Check that whatever you add publishes without AOT warnings.

Build it on a Linux agent with the native toolchain, or inside Microsoft's AOT SDK image:

```bash
# On a Linux build agent (no cross-OS AOT): image straight to ACR
dotnet publish src/Tracking.Edge/Tracking.Edge.csproj -c Release -r linux-x64 \
  /t:PublishContainer -p ContainerImageTag="$BUILD_BUILDNUMBER"
```

Yatin's pipeline stage then starts the **published** container and runs the contract tests against it over HTTP, comparing responses with the OpenAPI schema, so an empty `{}` fails. Results in the rehearsal environment (illustrative): image about 40 MB, process start to listening in tens of milliseconds, working set well under half of the JIT build at the same request rate.

**Edge cases and exceptions:**

- **Not-found isn't cached.** Output caching's default policy caches only `200` responses to `GET` and `HEAD` requests without authentication. A mistyped tracking number goes to `tracking-api` every time. If that matters, add a short, deliberate policy for `404`s.
- **Each replica has its own cache.** Thirty replicas mean thirty caches, and a new replica starts empty. A shared store changes that; the trade-offs are in [Output caching for the public tracking endpoint](#net-http-resilience/h-output-caching-for-the-public-tracking-endpoint).
- **Fifteen seconds of staleness is a product decision.** A "delivered" status can lag by up to 15 seconds. Agree that with the product manager, not just in code review.

> **Mini-challenge:** in January, Prachi adds a `ParcelHistoryDto` and a new endpoint that returns it, but forgets to add it to `EdgeJsonContext`. Which step of the pipeline catches it: the compiler, the AOT publish warnings, or something else?
>
> <details><summary>Answer</summary>
>
> Probably something else. Nothing in the compiler or the AOT analysis checks that every returned type is registered in a `JsonSerializerContext`, and the JIT-based unit tests serialise happily. The published app fails when that endpoint serialises its response. The catch is Yatin's stage: contract tests against the published container, compared with the OpenAPI schema. That's exactly why the stage exists.
>
> </details>

### 3. Container Apps: probes, scale rules and a cron pre-scale

ParcelPath's infrastructure is Bicep (choosing between Bicep and Terraform is in [Bicep vs Terraform](#az-iac)). The tracking API's app, trimmed to the parts this chapter changed (shape only, check property names against the current API version):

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

How the pieces fit:

- **The cron rule** holds 24 replicas from 05:30 to 10:00 UK time; the HTTP rule adds more on top, up to the maximum of 30, when concurrency per replica passes 8. Container Apps scales on whichever rule asks for more.
- **`minReplicas: 12`** is the night-time floor, sized with the headroom formula for an unplanned ramp at the new 6-second time-to-serve. **`maxReplicas: 30`** is a deliberate ceiling that protects Azure SQL Database from too many connection pools; it was reached in the first rehearsal and not in the second.
- **Probes** are all HTTP; readiness checks every second, so a warm replica waits at most a second to join.
- **Single revision mode** means a new image only takes traffic after its replicas pass startup and readiness, at the old replica count.
- **The image is referenced by digest**, set by the pipeline.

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

*The pipeline is the only thing that builds images. The platform only pulls them, by digest, with its own identity.*

The managed identity used for the registry pull is explained in [App Service, Functions and Container Apps: the identity endpoint](#sec-managed-identity/h-app-service-functions-and-container-apps-the-identity-endpoint).

### 4. The pipeline step

The full multi-stage pipeline is [Chapter 9](#net-azure-devops). The container part is short, because the SDK does the work. Shape only: check task versions and your service connection name.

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

Signing and verifying the result is covered in [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images). When you need to scan before pushing, publish to `ContainerArchiveOutputPath`, scan the archive, then push it.

### 5. label-print: isolated worker on Flex Consumption

Tushar created a **new** Flex Consumption app beside the old one, because Flex doesn't support in-place migration from another plan. The project:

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

The versions are the ones Microsoft's isolated worker guide shows for .NET 10 in December 2026; let Dependabot or Renovate keep them current.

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

The plan and app, in Bicep. Shape only: `functionAppConfig` is the Flex-specific section that replaces several old app settings, so check the current schema.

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

Choices and their reasons:

- **Two always-ready instances for the HTTP group**: warehouses start shifts in waves, and the first click of a shift must not be a cold start. Two also survives a zone loss if you enable zone redundancy, which requires at least two.
- **2,048 MB instances**: Microsoft's recommended default, and enough concurrency per instance for a wave of packers.
- **Idempotent rendering by consignment**, so the double-click that used to print two labels now returns the same one. That's a fix in the code, not the platform.
- **ReadyToRun for `linux-x64`.** The placeholder setting is documented for plans that use `netFrameworkVersion`; on Flex that property is replaced by `functionAppConfig.runtime`, so the team didn't set it. Check the current Flex guidance before you do.
- **Bursts and database connections**: when Flex scales fast, connection pools multiply; see [Connection storms from Flex Consumption bursts](#sa-m13/h-q620-connection-storms-from-flex-consumption-bursts).

Result in the rehearsal (illustrative): the first label of a wave in under a second, because it lands on an always-ready instance; scale-out past the floor adds instances in a few seconds each.

### 6. The two App Service apps: leave them, but warm them

ParcelPath's two older services stay on App Service until after peak, then move to Container Apps in January:

- **retailer-portal**, an MVC app on App Service on Windows. MVC rules out Native AOT.
- **returns-api**, on App Service on Linux.

Three changes, all low-risk:

1. **Health check** on `/healthz/ready`, with `WEBSITE_HEALTHCHECK_MAXPINGFAILURES` lowered to 3, and at least two instances, because Health check can't reroute with one.
2. **Slot swap warm-up** pointed at the same path, so swaps don't hand cold instances to users.
3. **ReadyToRun** on both, published for the plan's architecture, and a scheduled autoscale profile that raises the instance count before the morning, just as the cron rule does on Container Apps.

> **War story:** A lazy token fetch on first request made every new App Service instance stall for several seconds on its first real call, exactly during scale-out. Warm-up that touches the real path, including token acquisition, is the fix; the full analysis is in [Lazy token fetch stalls new App Service instances](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances).

### The rehearsal on Thursday 10 December

At 06:00, the push replayed at the same volume. The cron rule had already brought `tracking-api` to 24 replicas at 05:30. During the ramp, the HTTP rule added 4 more, to 28; each was serving warm traffic about 6 seconds after it was scheduled. p99 peaked at **270 ms** (illustrative). `tracking-edge` absorbed most of the repeat lookups from cache, so `tracking-api` saw fewer requests than in the first rehearsal. The first label of the 06:00 warehouse wave printed in under a second.

Shirish's reply to the summary was one line: "Make the template the default for all 40." Tushar's ticket for that is in the January backlog, after peak.

## War stories

> **War story:** *The 25-second replica.* ParcelPath's own rehearsal. Scale-out fired on time, but each replica needed 25 seconds to serve: an 11-second pull of a 900 MB image built on the SDK, start-up code that loaded every secret synchronously, and a readiness probe on a 10-second tick. p99 hit 3.9 s for four minutes. **Lesson:** measure time-to-serve link by link, on fresh nodes, and fix the biggest link first. Scale rules can't compensate for slow replicas.

> **War story:** *Green tests, empty JSON.* A team moved a minimal API to Native AOT. Every test passed, because the tests ran the JIT build. In production, some responses were empty objects and one endpoint threw, because two response types weren't in the `JsonSerializerContext`. **Lesson:** AOT warnings are errors, and the contract tests run against the published container. The full analysis is in [Native AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed).

> **War story:** *The time zone that wasn't there.* A service moved to a plain chiseled image to save a few megabytes. In production, `TimeZoneInfo.FindSystemTimeZoneById("Europe/London")` threw, because chiseled images have no tzdata, and delivery windows showed an error instead of "between 10:00 and 12:00". **Lesson:** choose `-extra` when you need ICU or time zones, and run a smoke test of culture and time-zone code against the real image.

> **War story:** *The liveness probe that called the database.* A team made liveness check Azure SQL Database "to be safe". During a short failover, every replica failed liveness at once and restarted, so the recovery became an outage with a cold start on top. **Lesson:** liveness checks the process; readiness can check what this replica needs; nothing restarts because a shared dependency is slow.

> **War story:** *Nine hundred images and no SBOMs.* When a critical OpenSSL-style CVE lands, the question is "which images contain it?". An estate of SDK-based images with apt packages and no SBOMs takes days to answer. Chiseled bases cut the surface, and SBOMs make the answer a query. The full incident is in [Friday CVE across 900 images without SBOMs](#sa-m19/h-q938-friday-cve-across-900-images-without-sboms).

## Interview corner

**Q1. A service scales out on time, but new replicas don't help for 25 seconds. How do you find where the time goes?**

Split time-to-serve into links: decision, placement, image pull, process start, initialisation, warm-up and admission. I'd read the platform's system logs for scheduling and pull times, the app's own logs for "process started", "now listening" and "warm-up finished", and the probe configuration for the admission delay. At ParcelPath the split was 11 s pull, 2.5 s runtime, 3 s config and secrets, 2.5 s EF model and JIT, 6 s probe wait. Then fix the biggest link: a chiseled composite image built by the SDK cut the pull to under 2 s, ReadyToRun and a compiled EF model cut initialisation, and a 1-second HTTP readiness probe gated on warm-up cut admission. I'd measure on fresh nodes with a fresh image version, because a warm node hides the pull.

**Q2. ReadyToRun, trimming or Native AOT for an EF Core API?**

ReadyToRun, on a composite chiseled image. It precompiles most start-up code while keeping IL, so hot methods still reach tier 1 with dynamic PGO, and nothing in the code has to change. Trimming needs a self-contained app and fights EF Core's and other libraries' reflection, for a small win. Native AOT gives the best start-up and memory, but EF Core's NativeAOT support relies on precompiled queries, which the EF docs still call highly experimental and not for production, and dynamic LINQ can't be precompiled. For EF services I'd add a compiled model to cut model-building time. I'd use Native AOT for the thin services: an edge cache, a gRPC fan-out, a queue worker, with zero AOT warnings as a gate.

**Q3. What does "non-root by default" mean for .NET containers, exactly?**

Since .NET 8, every Linux .NET image has an `app` user with UID 1654, exposed as `APP_UID`, and the default port is 8080 so that user can bind it. Chiseled and distroless images run as that user by default, and so do images made by SDK container publishing, because `ContainerUser` defaults to it. The ordinary `aspnet` and `runtime` images still default to root in your own Dockerfile, so you add `USER $APP_UID`, using the number because `runAsNonRoot` can only check numeric users. Then I'd check what breaks: writes to `/app`, hard-coded port 80, local Data Protection keys, and the habit of `exec`-ing in, which chiseled images make impossible by having no shell.

**Q4. The label-printing function cold-starts and runs on the in-process model. What do you do?**

First, recognise it's a support problem, not just a latency one. The in-process model and .NET 8 both reached end of support on 10 November 2026, and Linux Consumption can't run .NET 10. So I'd move it to the isolated worker on .NET 10 in a new Flex Consumption app, because Flex can't be migrated into in place. Then the cold start: always-ready instances for the HTTP group sized for the first wave, ReadyToRun built for `linux-x64`, a cheap `Program.cs` because the host has 30 seconds to initialise, and current worker packages. I'd also make label rendering idempotent, because cold starts had caused double prints. I wouldn't promise Native AOT, which isn't a documented option for the isolated worker.

**Q5. Container Apps, App Service, Functions or AKS for a new .NET service?**

Stop at the first yes. Event-driven, bursty, short executions: Functions on the isolated worker, Flex Consumption. Needs Kubernetes APIs, operators or node-level control: AKS, with the team to run it. A containerised API or worker that wants KEDA scaling, scale to zero and revisions: Container Apps, which is where most of ParcelPath's 40 services live. A web app with Windows dependencies, or one that doesn't need containers: App Service, Windows or Linux. Then the second question is the same everywhere: what's the time-to-serve, and is there a warm floor sized for the ramps you know about? The platform choice rarely fixes a 900 MB image.

## Check your understanding

1. **Recall.** Name the seven links of time-to-serve, in order.

<details><summary>Answer</summary>

Decide, place, pull, start, initialise, warm, admit. Each has a different fix, which is why you measure them separately.

</details>

2. **What happens if** you set `InvariantGlobalization` to `true` on `tracking-api` to use the plain chiseled image?

<details><summary>Answer</summary>

Code that creates the `en-GB` culture throws, and UK delivery windows that need time-zone data fail, because plain chiseled has no ICU or tzdata. Use `-extra`, or move every time to UTC and format on the client first.

</details>

3. **Which would you choose** for an EF Core API that scales from 12 to 30 replicas every morning: Native AOT or ReadyToRun on a composite image?

<details><summary>Answer</summary>

ReadyToRun on a composite image, plus a compiled EF model and a real warm-up. EF Core's Native AOT support is still experimental and not for production, and dynamic LINQ can't be precompiled.

</details>

4. **What happens if** the readiness probe uses Container Apps' default TCP probe?

<details><summary>Answer</summary>

It passes as soon as Kestrel accepts connections, before the app is warm. New replicas get traffic while still cold and push the p99 up during every scale-out.

</details>

5. **Recall.** Why does Native AOT need tests against the published container, not just the source?

<details><summary>Answer</summary>

`dotnet run` and unit tests use the JIT, where reflection works. The AOT binary is a different program, and gaps such as an unregistered JSON type only show up there.

</details>

6. **Which would you choose:** a higher `minReplicas` all day, or a cron rule for the morning push?

<details><summary>Answer</summary>

The cron rule for a ramp you can predict, sized with the headroom formula, with a sensible minimum underneath for ramps you can't. A higher minimum all day pays for the morning's capacity at three in the afternoon too.

</details>

## Key takeaways

1. **Time-to-serve is the number that matters at peak.** Break it into links and fix the biggest first.
2. **Never run the SDK image.** Use SDK container publishing or a multi-stage build on a chiseled base, pinned by digest.
3. **Pick the .NET 10 tag deliberately:** chiseled by default, `-extra` for ICU or time zones, composite for start-up, `runtime-deps` for AOT.
4. **Non-root is the default only for chiseled images and SDK-published images.** Say `USER $APP_UID` everywhere else, and use port 8080.
5. **ReadyToRun on a composite image** is the pragmatic default for EF Core and MVC services.
6. **Native AOT is a per-service decision**: thin, stateless, high-replica services, zero warnings, tested as the published container. EF Core AOT is still experimental.
7. **Readiness means warm.** Gate it on a real warm-up, keep liveness free of dependencies, and keep probe periods short.
8. **Pre-scale for ramps you can predict**, and size the warm floor with ramp rate times time-to-serve.
9. **Functions: isolated worker on Flex Consumption.** In-process and .NET 8 ended on 10 November 2026; Linux Consumption can't run .NET 10.
10. **Don't re-platform before peak.** Fix images, start-up and probes where you are.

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
- Microsoft Learn: [Guide for running C# Azure Functions in an isolated worker process](https://learn.microsoft.com/en-us/azure/azure-functions/dotnet-isolated-process-guide) (supported versions, `Azure.Functions.Sdk`, performance optimisations) and [Migrate .NET apps from the in-process model to the isolated worker model](https://learn.microsoft.com/en-us/azure/azure-functions/migrate-dotnet-to-isolated-model)
- Microsoft Learn: [Azure Functions Flex Consumption plan hosting](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan), [App settings reference: Flex Consumption plan deprecations](https://learn.microsoft.com/en-us/azure/azure-functions/functions-app-settings) and [Migrate Consumption plan apps to Flex Consumption](https://learn.microsoft.com/azure/azure-functions/migration/migrate-plan-consumption-to-flex)
- Microsoft Learn: [.NET support policy](https://dotnet.microsoft.com/platform/support/policy)
